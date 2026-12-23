import { deepClone } from './storageAdapter.js'
import { repriceProduct } from './costEngine.js'
import { buildSeedDb } from '../data/platformSeed.js'
import { LEGACY_COPY } from '../data/legacyCopy.js'

const KEY = 'xilan_platform_db'
const TMP = 'xilan_platform_db_tmp'
const AGENT_KEY = 'coze_demo_agents'
const SESSION_KEY = 'coze_demo_sessions'

export const INTERNAL_FIELDS = [
  'purchasePrice',
  'supplier',
  'purchaseSource',
  'scrapCost',
  'packagingCost',
  'packageCost',
  'otherFixedCost',
  'targetMargin',
  'internalDefectNote',
  'costScope',
  'purchaseDate',
  'pricing'
]

const DROP = new Set(INTERNAL_FIELDS)

let memory = null
const listeners = new Set()

function storage() {
  if (typeof localStorage === 'undefined') return null
  return localStorage
}

function parse(raw) {
  if (!raw) return null
  const data = JSON.parse(raw)
  if (!data || data.format !== 'xilan-db') return null
  return data
}

function commit(db) {
  const box = storage()
  if (!box) {
    memory = db
    return true
  }
  const text = JSON.stringify(db)
  JSON.parse(text)
  box.setItem(TMP, text)
  const echoed = box.getItem(TMP)
  const verified = JSON.parse(echoed)
  if (!verified || verified.format !== 'xilan-db') throw new Error('配置写回校验失败')
  box.setItem(KEY, echoed)
  box.removeItem(TMP)
  memory = verified
  return true
}

function emit() {
  const snapshot = deepClone(memory)
  listeners.forEach((fn) => fn(snapshot))
}

export function subscribePlatform(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function stripInternal(value) {
  if (Array.isArray(value)) return value.map(stripInternal)
  if (!value || typeof value !== 'object') return value
  const out = {}
  for (const [key, item] of Object.entries(value)) {
    if (DROP.has(key)) continue
    out[key] = stripInternal(item)
  }
  return out
}

export function toPublicSnapshot(db) {
  const source = db?.product ? db : { product: {}, exhibition: {} }
  const product = source.product || {}
  const activeCombos = new Set(
    (product.combos || []).filter((combo) => combo.enabled !== false && !combo.pricing?.paused).map((combo) => combo.id)
  )
  return {
    product: {
      gradeRules: stripInternal(product.gradeRules || {}),
      patterns: (product.patterns || []).filter((item) => item.enabled !== false).map(stripInternal),
      scraps: (product.scraps || []).filter((item) => item.enabled !== false).map(stripInternal),
      accessories: (product.accessories || []).filter((item) => item.enabled !== false).map(stripInternal),
      templates: (product.templates || []).filter((item) => item.enabled !== false).map(stripInternal),
      combos: (product.combos || [])
        .filter((combo) => activeCombos.has(combo.id))
        .map((combo) => ({
          id: combo.id,
          name: combo.name,
          templateId: combo.templateId,
          grade: combo.grade,
          productType: combo.productType,
          enabled: true,
          materials: (combo.materials || []).map((item) => ({
            accessoryId: item.accessoryId,
            required: !!item.required,
            minQty: item.minQty,
            maxQty: item.maxQty,
            defaultQty: item.defaultQty
          }))
        })),
      skus: (product.skus || []).filter((item) => item.enabled !== false).map(stripInternal),
      quotes: (product.quotes || [])
        .filter((item) => item.enabled && activeCombos.has(item.comboId))
        .map((item) => ({
          id: item.id,
          key: item.key,
          comboId: item.comboId,
          skuId: item.skuId,
          templateId: item.templateId,
          grade: item.grade,
          quantities: item.quantities,
          price: item.price,
          currency: item.currency || 'CNY',
          enabled: true
        }))
    },
    exhibition: stripInternal(source.exhibition || {})
  }
}

export function findReferences(db, kind, id) {
  const product = db?.product || {}
  const exhibition = db?.exhibition || {}
  const hits = []
  if (kind === 'pattern') {
    for (const scrap of product.scraps || []) {
      if (scrap.patternId === id) hits.push(`残片样本 ${scrap.id}`)
    }
    for (const item of exhibition.patternDisplay?.items || []) {
      if (item.patternId === id) hits.push('纹样展陈')
    }
    if ((exhibition.patternDisplay?.featuredIds || []).includes(id)) hits.push('纹样精选')
    if (exhibition.games?.puzzle?.patternId === id) hits.push('纹样拼图')
  }
  if (kind === 'scrap') {
    if ((exhibition.rebirth?.fragmentIds || []).includes(id)) hits.push('重生残片池')
  }
  if (kind === 'accessory') {
    for (const combo of product.combos || []) {
      if ((combo.materials || []).some((item) => item.accessoryId === id)) hits.push(`组合方案 ${combo.id}`)
    }
    for (const template of product.templates || []) {
      if ((template.accessoryAnchors || []).some((item) => item.accessoryId === id)) hits.push(`产品底板 ${template.id}`)
    }
  }
  if (kind === 'template') {
    for (const combo of product.combos || []) {
      if (combo.templateId === id) hits.push(`组合方案 ${combo.id}`)
    }
    for (const sku of product.skus || []) {
      if (sku.templateId === id) hits.push(`商品 ${sku.id}`)
    }
  }
  if (kind === 'combo') {
    for (const sku of product.skus || []) {
      if ((sku.comboIds || []).includes(id)) hits.push(`商品 ${sku.id}`)
    }
  }
  if (kind === 'sku') {
    if ((exhibition.productDisplay?.skuIds || []).includes(id)) hits.push('展厅产品')
    // 旧版首页精选（base.featuredSkuIds）前台已不渲染，后台也收进了「旧版首页配置」折叠块，
    // 这里不再把它算作引用：否则商品会提示「仍被引用」，学生却找不到地方解除。
    for (const work of exhibition.productDisplay?.works || []) {
      if (work.skuId === id) hits.push(`成品作品 ${work.title}`)
    }
  }
  return [...new Set(hits)]
}

export function findValueUsage(db, ref, skipKeys = ['uploads']) {
  if (!ref) return []
  const hits = []
  const walk = (node, path, parentKey) => {
    if (skipKeys.includes(parentKey)) return
    if (typeof node === 'string') {
      if (node === ref) hits.push(path || '配置')
      return
    }
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, `${path}[${index}]`, parentKey))
      return
    }
    if (node && typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) {
        if (skipKeys.includes(key)) continue
        walk(value, path ? `${path}.${key}` : key, key)
      }
    }
  }
  walk(db, '', '')
  return hits
}

function normalize(db) {
  repriceProduct(db.product)
  db.meta = db.meta || {}
  db.meta.updatedAt = new Date().toISOString()
  return db
}

const OLD_HALL_TITLES = {
  history: '历史文化',
  craft: '织造技艺',
  patterns: '纹样寓意',
  products: '产品与定制',
  interactive: '互动礼遇'
}

function upgradeSpatial(db) {
  if ((db.meta?.spatialVersion || 0) >= 1) return false
  const seed = buildSeedDb()
  db.exhibition = db.exhibition || {}
  db.exhibition.base = db.exhibition.base || {}
  if (!db.exhibition.base.welcome) db.exhibition.base.welcome = seed.exhibition.base.welcome
  if (!db.exhibition.map) db.exhibition.map = seed.exhibition.map
  const fresh = new Map((seed.exhibition.sections || []).map((item) => [item.id, item]))
  for (const section of db.exhibition.sections || []) {
    const src = fresh.get(section.id)
    if (!src) continue
    if (!section.numeral) section.numeral = src.numeral
    if (!section.navLabel) section.navLabel = src.navLabel
    if (!section.plaque || section.title === OLD_HALL_TITLES[section.id]) {
      section.title = src.title
      section.plaque = src.plaque
      section.numeral = src.numeral
      section.navLabel = src.navLabel
    }
    if (!section.scene?.image) section.scene = src.scene
    if (!section.hotspots?.length) section.hotspots = src.hotspots
    if (!String(section.path || '').includes('/hall/')) section.path = src.path
  }
  if (db.exhibition.popup?.actionTo === '/portal/interactive') {
    db.exhibition.popup.actionTo = '/portal/hall/interactive?spot=HZ-I1'
  }
  db.meta = db.meta || {}
  db.meta.spatialVersion = 1
  return true
}

/**
 * 各厅出厂默认封面（文件名主干）。只有底图还指向自己这张默认图时才替换，
 * 后台从素材库换过别的图（asset:// 或别的文件）一律不动。
 */
const DEFAULT_HALL_COVER = {
  history: 'hall-history',
  craft: 'hall-craft',
  patterns: 'hall-pattern',
  products: 'hall-product',
  interactive: 'hall-interactive'
}

const PREVIOUS_HOTSPOTS = {
  'HZ-H1': [6, 46, 34, 40], 'HZ-H2': [44, 8, 14, 48], 'HZ-H3': [76, 16, 18, 38],
  'HZ-C1': [28, 24, 40, 50], 'HZ-C2': [2, 44, 24, 38], 'HZ-C3': [54, 12, 40, 26],
  'HZ-P1': [34, 26, 32, 34], 'HZ-P2': [1, 18, 18, 42], 'HZ-P3': [62, 54, 32, 30],
  'HZ-D1': [2, 40, 50, 44], 'HZ-D2': [54, 36, 40, 44],
  'HZ-I1': [6, 50, 52, 38], 'HZ-I2': [62, 26, 28, 42], 'HZ-I3': [2, 28, 28, 24]
}

function upgradeHallCovers(db) {
  const version = db.meta?.hallCoverVersion || 0
  if (version >= 4) return false
  const seed = buildSeedDb()
  const fresh = new Map((seed.exhibition?.sections || []).map((item) => [item.id, item]))
  for (const section of db.exhibition?.sections || []) {
    const src = fresh.get(section.id)
    const stem = DEFAULT_HALL_COVER[section.id]
    if (!src?.scene?.image || !stem) continue
    const current = String(section.scene?.image || '')
    // 兼容离线包里不带前导斜杠的相对路径
    const isOldDefault = new RegExp(`^(?:\\./|/)?assets/halls/${stem}(?:-2)?\\.(png|jpe?g)$`, 'i').test(current)
    if (current && !isOldDefault && current !== src.scene.image) continue
    section.scene = { ...section.scene, ...src.scene }
    for (const spot of section.hotspots || []) {
      const previous = PREVIOUS_HOTSPOTS[spot.id]
      const target = src.hotspots.find((item) => item.id === spot.id)
      const fields = ['x', 'y', 'w', 'h']
      if (!previous || !target || !fields.every((field, index) => Number(spot[field]) === previous[index])) continue
      for (const field of fields) spot[field] = target[field]
    }
  }
  db.meta = db.meta || {}
  db.meta.hallCoverVersion = 4
  return true
}

/**
 * v1：给「跳转类」热区（定制台 / 残片重生）补上展签卡配图。
 * 这两个热区一直没有配图，展签卡上只剩一枚徽记，看着像空白；只补空字段，后台自己填过的不动。
 */
function upgradeHotspotCardImages(db) {
  if ((db.meta?.hotspotCardImageVersion || 0) >= 1) return false
  const seed = buildSeedDb()
  const fresh = new Map()
  for (const section of seed.exhibition?.sections || []) {
    for (const spot of section.hotspots || []) fresh.set(spot.id, spot)
  }
  for (const section of db.exhibition?.sections || []) {
    for (const spot of section.hotspots || []) {
      if (spot.image) continue
      const src = fresh.get(spot.id)
      if (src?.image) spot.image = src.image
    }
  }
  db.meta = db.meta || {}
  db.meta.hotspotCardImageVersion = 1
  return true
}


/**
 * v1：给工坊模板与重生挑战旧物补上「包裹式贴合套件」（wrapKit / wrap）。
 * 套件是离线烘焙好的贴合素材（遮罩 + 弧长 UV + 明暗 + 深度 + 叠层），前台按它把整块布裹到器物上。
 * 存量库里没有这两个字段，补上之后老机器不用清库就能用上新的贴合渲染。
 */
function upgradeWrapKits(db) {
  const version = db.meta?.wrapKitVersion || 0
  if (version >= 2) return false
  const seed = buildSeedDb()
  const replaceDefault = (target, source, field, file) => {
    if (target?.[field] === `/assets/game/${encodeURIComponent(file)}`) target[field] = source[field]
  }
  const previous = {
    potato: [52.58, 68.44, 40.39, 53.83, 1],
    hairpin: [42.51, 56.51, 24.24, 39.21, 1.3],
    necklace: [50.97, 79.78, 27.39, 15.23, .855],
    phone: [50.16, 49.41, 78.12, 72.98, .87],
    sachet: [51, 49.46, 73.09, 62.76, 1.267]
  }
  const updateKit = (item, source) => {
    if (!source?.wrapKit || ((version || item.wrapKit) && item.wrapKit !== source.wrapKit)) return
    const { center, extent, aspect } = item.wrap || {}
    const values = [center?.x, center?.y, extent?.width, extent?.height, aspect]
    const defaults = previous[source.wrapKit]
    item.wrapKit = source.wrapKit
    if (!item.wrap || defaults?.every((number, index) => values[index] === number)) item.wrap = source.wrap
    if (item.wrapKit === 'potato') {
      replaceDefault(item, source, 'image', '恩施小土豆原件.jpeg')
      replaceDefault(item, source, 'finalImage', '恩施小土豆成品图2.jpeg')
    } else if (item.wrapKit === 'sheep') {
      replaceDefault(item, source, 'finalImage', '小羊成品图1.jpeg')
      if (source.coatImage) replaceDefault(item, source, 'coatImage', '小羊外衣纹样图.jpg')
    }
  }
  const freshTemplates = new Map((seed.product?.templates || []).map((item) => [item.id, item]))
  for (const template of db.product?.templates || []) {
    updateKit(template, freshTemplates.get(template.id))
  }
  const freshBases = new Map((seed.exhibition?.rebirth?.bases || []).map((item) => [item.id, item]))
  for (const base of db.exhibition?.rebirth?.bases || []) {
    updateKit(base, freshBases.get(base.id))
  }
  for (const sku of db.product?.skus || []) {
    const source = seed.product.skus.find(item => item.id === sku.id)
    if (sku.id === 'SKU-011') replaceDefault(sku, source, 'cover', '小羊成品图1.jpeg')
    if (sku.id === 'SKU-012') {
      replaceDefault(sku, source, 'cover', '恩施小土豆成品图2.jpeg')
      if (sku.description === '给小土豆玩偶围一条织锦围兜，织片沿着玩偶的下半身裹一圈，再配上一顶草帽。\n\n围兜按玩偶身形收边，纹样正好压在最显眼的位置；帽子可加可不加。') sku.description = source.description
    }
  }
  const hat = db.product?.accessories?.find(item => item.id === 'ACC-013')
  if (hat?.name === '草帽' && hat.image === `/assets/products/${encodeURIComponent('草帽配件.png')}`) {
    const source = seed.product.accessories.find(item => item.id === hat.id)
    hat.name = source.name
    hat.image = source.image
  }
  const scraps = db.product?.scraps
  if (scraps && !scraps.some(item => item.id === 'SCR-009')) {
    scraps.unshift(seed.product.scraps.find(item => item.id === 'SCR-009'))
  }
  db.meta = db.meta || {}
  db.meta.wrapKitVersion = 2
  return true
}

/**
 * v1：给各厅热区补「自己的正文 / 配图」字段。
 * 只补存量库里从没出现过的字段（undefined），后台已经填过或主动清空（''）的一律不动。
 * 不补的话，旧库里的热区仍然只有 panel，三个热区点开还是同一份整厅面板。
 */
function upgradeHotspotContent(db) {
  if ((db.meta?.hotspotContentVersion || 0) >= 1) return false
  const seed = buildSeedDb()
  const fresh = new Map()
  for (const section of seed.exhibition?.sections || []) {
    for (const spot of section.hotspots || []) fresh.set(spot.id, spot)
  }
  for (const section of db.exhibition?.sections || []) {
    for (const spot of section.hotspots || []) {
      const src = fresh.get(spot.id)
      if (spot.body === undefined) spot.body = src?.body || ''
      if (spot.image === undefined) spot.image = src?.image || ''
    }
  }
  db.meta = db.meta || {}
  db.meta.hotspotContentVersion = 1
  return true
}

/**
 * v2：给「配图为空」的热区补种子里的默认图。
 * 旧库（以及任何一台已经打开过页面的机器）里热区配图是 ''，只改种子数据不会生效，
 * 弹窗会一直是纯文字；所以这里把空值补上。
 * 只补空值：后台自己上传或填过的图（asset:// 或路径）一律不动。
 * v2 用于把早期离线包已经写死 v1 版本号、但当时种子还没有配图的旧库再补一次。
 * 代价：谁在后台主动清空过配图，会被补回一次；补完这个版本号就锁住，再清空不会被覆盖。
 */
function upgradeHotspotImages(db) {
  if ((db.meta?.hotspotImageVersion || 0) >= 2) return false
  const seed = buildSeedDb()
  const fresh = new Map()
  for (const section of seed.exhibition?.sections || []) {
    for (const spot of section.hotspots || []) fresh.set(spot.id, spot)
  }
  for (const section of db.exhibition?.sections || []) {
    for (const spot of section.hotspots || []) {
      if (spot.image) continue
      const src = fresh.get(spot.id)
      if (src?.image) spot.image = src.image
    }
  }
  db.meta = db.meta || {}
  db.meta.hotspotImageVersion = 2
  return true
}

/**
 * v2：撤掉所有热区的动态缩略图（media）。
 * 热区样式会把 media 铺满整个热区矩形并压暗叠层，而热区框往往比底图上的展项还大：
 *   · HZ-I3「残片重生」配的是白底棚拍图（2048×1152），在暗金展厅里变成一整块灰白板；
 *   · HZ-D2「定制台」配的是满铺织片（1000×1000），直接盖住展台和右侧玻璃展柜。
 * 所以热区一律回到和其他热区一致的「光环 + 光柱 + 铭牌」隐形样式，点击跳转不受影响。
 * 老库里 media 字段还在，只改种子数据不会生效，所以这里把存量库里的 media 全部清掉。
 * v2 相对 v1 扩大到全部热区：已经跑过 v1（只清 HZ-I3）的机器会再跑一次，把 HZ-D2 也清掉。
 */
function upgradeHotspotMedia(db) {
  if ((db.meta?.hotspotMediaVersion || 0) >= 2) return false
  for (const section of db.exhibition?.sections || []) {
    for (const spot of section.hotspots || []) {
      if (spot.media) spot.media = ''
    }
  }
  db.meta = db.meta || {}
  db.meta.hotspotMediaVersion = 2
  return true
}

/** v2：给模板补织物面四角（旧数据也升级），并把香囊底板换成空白坯布图。 */
function upgradeProduct(db) {
  if ((db.meta?.productVersion || 0) >= 4) return false
  const seed = buildSeedDb()
  const map = new Map((seed.product.templates || []).map((item) => [item.id, item]))
  for (const tpl of db.product?.templates || []) {
    const src = map.get(tpl.id)
    if (!src) continue
    if (!tpl.quad && src.quad) tpl.quad = src.quad
    if (tpl.id === 'TPL-001') {
      tpl.image = src.image
      tpl.region = src.region
      tpl.anchor = src.anchor
      tpl.surfaceSize = src.surfaceSize
      tpl.accessoryAnchors = src.accessoryAnchors
      tpl.defaultLayerWidthPct = src.defaultLayerWidthPct
    }
  }
  // 残片素材换成新织片图
  const scrapMap = new Map((seed.product.scraps || []).map((item) => [item.id, item]))
  for (const scrap of db.product?.scraps || []) {
    if (!['SCR-001', 'SCR-002', 'SCR-003'].includes(scrap.id)) continue
    const src = scrapMap.get(scrap.id)
    if (src) scrap.image = src.image
  }
  // 商品封面与底图保持一致
  const skuMap = new Map((seed.product.skus || []).map((item) => [item.id, item]))
  for (const sku of db.product?.skus || []) {
    const src = skuMap.get(sku.id)
    if (src && sku.id === 'SKU-001') sku.cover = src.cover
  }
  db.meta = db.meta || {}
  db.meta.productVersion = 4
  return true
}

/**
 * v1：香囊挂饰的「金属挂扣」从必选 1 件改成可选（默认 0 件）。
 * 老库里它仍是必选，光改种子数据不会生效，所以这里直接把存量库改掉。
 * 改完必须重算报价：数量范围一变，报价键跟着变，不重算的话新组合查不到价，页面会显示「待定」。
 */
function upgradeOptionalAccessory(db) {
  if ((db.meta?.optionalAccessoryVersion || 0) >= 1) return false
  const combo = (db.product?.combos || []).find((item) => item.id === 'BOM-001')
  const item = (combo?.materials || []).find((row) => row.accessoryId === 'ACC-002')
  if (item) {
    item.required = false
    item.minQty = 0
    item.maxQty = 1
    item.defaultQty = 0
  }
  db.meta = db.meta || {}
  db.meta.optionalAccessoryVersion = 1
  if (db.product) repriceProduct(db.product)
  return true
}

/**
 * v1：香囊底板开放在线拼接；v2：所有带成品图的底板都开放。
 * 只补缺省值，不动已经写成 false 的底板（留一个只展示样例的口子）。
 */
function upgradeSpliceFlag(db) {
  if ((db.meta?.spliceFlagVersion || 0) >= 2) return false
  for (const tpl of db.product?.templates || []) {
    if (tpl.allowSplice === undefined) tpl.allowSplice = true
  }
  db.meta = db.meta || {}
  db.meta.spliceFlagVersion = 2
  return true
}

/** v1：旧库补齐重生挑战新配置（海报引导文案/二维码位/购买位/分享文案、附件1残片、拼接精选），不覆盖后台已有编辑。 */
function upgradeRebirth(db) {
  if ((db.meta?.rebirthVersion || 0) >= 1) return false
  const seed = buildSeedDb()
  db.exhibition = db.exhibition || {}
  db.exhibition.rebirth = db.exhibition.rebirth || {}
  const seedRebirth = seed.exhibition?.rebirth || {}
  const rebirth = db.exhibition.rebirth
  rebirth.opening = rebirth.opening || {}
  rebirth.draw = rebirth.draw || {}
  rebirth.stitch = rebirth.stitch || {}
  rebirth.poster = rebirth.poster || {}
  const seedPoster = seedRebirth.poster || {}
  for (const key of ['guideCopy', 'qrSrc', 'buyLink', 'shareText']) {
    if (rebirth.poster[key] === undefined || rebirth.poster[key] === null) {
      rebirth.poster[key] = seedPoster[key]
    }
  }
  const oldFragments = Array.isArray(rebirth.draw.fragments) ? rebirth.draw.fragments : []
  const have = new Set(oldFragments.map((item) => item.id))
  const extra = (seedRebirth.draw?.fragments || []).filter((item) => item.id.startsWith('FRAG-') && !have.has(item.id))
  if (extra.length) rebirth.draw.fragments = [...oldFragments, ...extra]
  const display = db.exhibition.patternDisplay || (db.exhibition.patternDisplay = {})
  if (!Array.isArray(display.splicingFeaturedIds)) {
    display.splicingFeaturedIds = seed.exhibition?.patternDisplay?.splicingFeaturedIds || []
  }
  db.meta = db.meta || {}
  db.meta.rebirthVersion = 1
  return true
}

/**
 * v1：把仍是旧默认文案的字段换成扩写后的新文案（历史、技艺、纹样寓意、商品与作品说明）。
 * 只替换「与旧默认文案一字不差」的字段：后台改过哪怕一个字的，一律不动。
 * 织机热点新增的「要点」points 是新字段，只在缺失时补齐，后台清空过（空数组）就不再补。
 * 不做这一步的话，只改种子数据对已经打开过页面的机器不生效，前台还是那几句短文案。
 */
function syncCopy(node, oldNode, newNode) {
  if (!node || oldNode === null || oldNode === undefined || newNode === null || newNode === undefined) return false
  let changed = false
  if (Array.isArray(oldNode)) {
    if (!Array.isArray(node)) return false
    oldNode.forEach((oldItem, index) => {
      if (typeof oldItem === 'string') {
        const fresh = newNode[index]
        if (typeof fresh === 'string' && node[index] === oldItem && fresh !== oldItem) {
          node[index] = fresh
          changed = true
        }
        return
      }
      const byId = oldItem && oldItem.id
      const target = byId ? node.find((row) => row && row.id === byId) : node[index]
      const fresh = byId ? (newNode || []).find((row) => row && row.id === byId) : newNode[index]
      if (target && fresh) changed = syncCopy(target, oldItem, fresh) || changed
    })
    return changed
  }
  if (typeof oldNode !== 'object') return false
  for (const [key, oldValue] of Object.entries(oldNode)) {
    const fresh = newNode[key]
    if (oldValue && typeof oldValue === 'object') {
      changed = syncCopy(node[key], oldValue, fresh) || changed
    } else if (typeof oldValue === 'string' && typeof fresh === 'string' && node[key] === oldValue && fresh !== oldValue) {
      node[key] = fresh
      changed = true
    }
  }
  return changed
}

function upgradeCopy(db) {
  if ((db.meta?.copyVersion || 0) >= 1) return false
  const seed = buildSeedDb()
  const legacy = LEGACY_COPY
  const exhibition = db.exhibition || {}
  const product = db.product || {}
  const seedExhibition = seed.exhibition || {}
  const seedProduct = seed.product || {}
  let changed = false
  changed = syncCopy(exhibition.craft, legacy.craft, seedExhibition.craft) || changed
  changed = syncCopy(exhibition.sections, legacy.sections, seedExhibition.sections) || changed
  changed = syncCopy(exhibition.historyItems, legacy.history, seedExhibition.historyItems) || changed
  changed = syncCopy(product.patterns, legacy.patterns, seedProduct.patterns) || changed
  changed = syncCopy(product.skus, legacy.skus, seedProduct.skus) || changed
  changed = syncCopy(exhibition.productDisplay?.works, legacy.works, seedExhibition.productDisplay?.works) || changed

  // 纹样「展出短文案」的默认值与纹样寓意同源，按纹样 id 对齐后再比
  const oldMeaning = new Map(legacy.patterns.map((item) => [item.id, item.meaning]))
  const newMeaning = new Map((seedProduct.patterns || []).map((item) => [item.id, item.meaning]))
  for (const item of exhibition.patternDisplay?.items || []) {
    if (!item.shortCopy || item.shortCopy !== oldMeaning.get(item.patternId)) continue
    const fresh = newMeaning.get(item.patternId)
    if (fresh && fresh !== item.shortCopy) {
      item.shortCopy = fresh
      changed = true
    }
  }

  // 织机热点「要点」：新字段，缺失才补
  const seedSpots = new Map((seedExhibition.craft?.loom?.hotspots || []).map((item) => [item.id, item]))
  for (const spot of exhibition.craft?.loom?.hotspots || []) {
    if (spot.points !== undefined) continue
    const fresh = seedSpots.get(spot.id)?.points
    if (fresh?.length) {
      spot.points = [...fresh]
      changed = true
    }
  }

  db.meta = db.meta || {}
  db.meta.copyVersion = 1
  return true
}

/**
 * v1：工坊换成四件套（小羊 / 小土豆 / 发簪 / 项链）。
 * 老库里的香囊、杯垫、卡套、拼贴画整体下架（记录保留，历史订单与作品引用不受影响），
 * 四件新商品按种子补进来；展厅产品陈列、首页精选与锦物定制厅文案一起对齐。
 * 后台已经存在的新记录不覆盖：只补缺失的，管理员改过的位置、大小、配件都留着。
 */
function upgradeWorkshop(db) {
  if ((db.meta?.workshopVersion || 0) >= 1) return false
  const seed = buildSeedDb()
  const product = db.product || (db.product = {})
  const seedProduct = seed.product || {}
  const keysOf = (list) => new Set((list || []).map((item) => item.id))
  const fresh = {
    templates: keysOf(seedProduct.templates),
    combos: keysOf(seedProduct.combos),
    skus: keysOf(seedProduct.skus),
    accessories: keysOf(seedProduct.accessories)
  }
  for (const tpl of product.templates || []) if (!fresh.templates.has(tpl.id)) tpl.enabled = false
  for (const combo of product.combos || []) if (!fresh.combos.has(combo.id)) combo.enabled = false
  for (const sku of product.skus || []) if (!fresh.skus.has(sku.id)) sku.enabled = false
  for (const acc of product.accessories || []) if (!fresh.accessories.has(acc.id)) acc.enabled = false

  const merge = (name, list) => {
    const target = product[name] || (product[name] = [])
    const have = keysOf(target)
    for (const item of seedProduct[name] || []) {
      if (!have.has(item.id)) target.push(deepClone(item))
    }
  }
  merge('templates', product.templates)
  merge('combos', product.combos)
  merge('skus', product.skus)
  merge('accessories', product.accessories)

  const exhibition = db.exhibition || (db.exhibition = {})
  const seedExhibition = seed.exhibition || {}
  if (exhibition.productDisplay) {
    exhibition.productDisplay.skuIds = [...(seedExhibition.productDisplay?.skuIds || [])]
    const works = exhibition.productDisplay.works || (exhibition.productDisplay.works = [])
    const freshWorks = new Map((seedExhibition.productDisplay?.works || []).map((item) => [item.id, item]))
    for (const work of works) {
      const src = freshWorks.get(work.id)
      if (src) work.skuId = src.skuId
    }
    const have = keysOf(works)
    for (const work of seedExhibition.productDisplay?.works || []) {
      if (!have.has(work.id)) works.push(deepClone(work))
    }
  }
  if (exhibition.base) exhibition.base.featuredSkuIds = [...(seedExhibition.base?.featuredSkuIds || [])]

  // 锦物定制厅文案：只替换与旧默认一字不差的字段
  const dbSection = (exhibition.sections || []).find((item) => item.id === 'products')
  const legacySection = (LEGACY_COPY.sections || []).find((item) => item.id === 'products')
  const seedSection = (seedExhibition.sections || []).find((item) => item.id === 'products')
  if (dbSection && legacySection && seedSection) syncCopy(dbSection, legacySection, seedSection)

  // 重生挑战的旧物：小羊与小土豆补上贴合素材
  const seedBases = new Map((seedExhibition.rebirth?.bases || []).map((item) => [item.id, item]))
  for (const base of exhibition.rebirth?.bases || []) {
    const src = seedBases.get(base.id)
    if (src?.fit && !base.fit) base.fit = deepClone(src.fit)
  }

  db.meta = db.meta || {}
  db.meta.workshopVersion = 1
  // 重算报价：老库里残缺的组合（比如手工导入的数据）不该拖垮整次升级
  try {
    repriceProduct(db.product)
  } catch (error) {
    console.warn('[platform] 工坊升级后重算报价失败，保留原有报价', error)
  }
  return true
}

export function ensureDb() {
  if (memory) return memory
  const box = storage()
  if (box) {
    try {
      const parsed = parse(box.getItem(KEY))
      if (parsed) {
        memory = parsed
        if (
          upgradeSpatial(memory) |
          upgradeProduct(memory) |
          upgradeRebirth(memory) |
          upgradeOptionalAccessory(memory) |
          upgradeSpliceFlag(memory) |
          upgradeHotspotContent(memory) |
          upgradeHotspotImages(memory) |
          upgradeHotspotMedia(memory) |
          upgradeCopy(memory) |
          upgradeHallCovers(memory) |
          upgradeHotspotCardImages(memory) |
          upgradeWrapKits(memory) |
          upgradeWorkshop(memory)
        ) {
          try {
            commit(memory)
          } catch (error) {
            console.warn('[platform] 展厅空间配置尚未写回', error)
          }
        }
        return memory
      }
    } catch (error) {
      console.warn('[platform] 主配置无法读取，尝试临时副本', error)
      try {
        const rescued = parse(box.getItem(TMP))
        if (rescued) {
          memory = rescued
          upgradeSpatial(memory)
          upgradeProduct(memory)
          upgradeRebirth(memory)
          upgradeOptionalAccessory(memory)
          upgradeSpliceFlag(memory)
          upgradeHotspotContent(memory)
          upgradeHotspotImages(memory)
          upgradeHotspotMedia(memory)
          upgradeCopy(memory)
          upgradeHallCovers(memory)
          upgradeHotspotCardImages(memory)
          upgradeWrapKits(memory)
          upgradeWorkshop(memory)
          commit(memory)
          return memory
        }
      } catch {
        /* 继续使用默认配置 */
      }
    }
  }
  memory = normalize(buildSeedDb())
  try {
    commit(memory)
  } catch (error) {
    console.warn('[platform] 默认配置尚未写入本机', error)
  }
  return memory
}

export function getDb() {
  return deepClone(ensureDb())
}

export function updateDb(mutator) {
  const next = deepClone(ensureDb())
  mutator(next)
  normalize(next)
  commit(next)
  emit()
  return deepClone(next)
}

export function replaceDb(db) {
  const next = normalize(deepClone(db))
  next.format = 'xilan-db'
  commit(next)
  emit()
  return deepClone(next)
}

export function resetDb() {
  return replaceDb(buildSeedDb())
}

export function exportBundle() {
  const box = storage()
  let agents = []
  let sessions = {}
  if (box) {
    try {
      agents = JSON.parse(box.getItem(AGENT_KEY) || '[]')
    } catch {
      agents = []
    }
    try {
      sessions = JSON.parse(box.getItem(SESSION_KEY) || '{}')
    } catch {
      sessions = {}
    }
  }
  return {
    format: 'xilan-platform',
    exportedAt: new Date().toISOString(),
    platform: getDb(),
    agents,
    sessions
  }
}

export function importBundle(bundle) {
  if (!bundle || bundle.format !== 'xilan-platform' || !bundle.platform?.product) {
    throw new Error('这不是可识别的平台配置文件')
  }
  replaceDb(bundle.platform)
  const box = storage()
  if (box && Array.isArray(bundle.agents)) box.setItem(AGENT_KEY, JSON.stringify(bundle.agents))
  if (box && bundle.sessions && typeof bundle.sessions === 'object') {
    box.setItem(SESSION_KEY, JSON.stringify(bundle.sessions))
  }
  return getDb()
}

export function nextSerial(list, prefix) {
  let max = 0
  const matcher = new RegExp(`^${prefix}-(\\d+)$`)
  for (const item of list || []) {
    const matched = String(item.id || '').match(matcher)
    if (matched) max = Math.max(max, Number(matched[1]))
  }
  return `${prefix}-${String(max + 1).padStart(3, '0')}`
}

export function bindPlatformStorage() {
  if (typeof window === 'undefined') return
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY || !event.newValue) return
    try {
      const parsed = parse(event.newValue)
      if (!parsed) return
      memory = parsed
      emit()
    } catch (error) {
      console.warn('[platform] 跨标签页同步失败', error)
    }
  })
}
