<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Box, Crosshair, Grid3x3, Redo2, RotateCcw, Shield, Undo2, ZoomIn } from 'lucide-vue-next'
import AssetImage from '../../components/AssetImage.vue'
import SpliceCanvas from '../../components/SpliceCanvas.vue'
import DiyPreview3D from '../../components/hall/DiyPreview3D.vue'
import { defaultQuantities } from '../../engine/costEngine.js'
import { layerInside, layerInsideFace, quadBBox } from '../../engine/spliceCanvas.js'
import { selectedKit } from '../../engine/wrapKit.js'
import { sound } from '../../engine/soundEngine.js'
import { useProductStore } from '../../stores/productStore.js'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { yuan } from '../../utils/format.js'
import { useToast } from '../../utils/toast.js'

const route = useRoute()
const router = useRouter()
const products = useProductStore()
const session = useWorkSessionStore()
const toast = useToast()

const canvasRef = ref(null)
const grade = ref(String(route.query.grade || ''))
const quantities = ref({})
const layers = ref([])
const hydrated = ref(false)
const scanning = ref(false)
const aspect = ref(2048 / 1152)
const tab = ref('pattern')
const mode = ref('2d')
const safeArea = ref(true)
const detail = ref(false)
const history = ref({ past: 0, future: 0 })
const rejecting = ref(false)
const pendingGrade = ref('')
const previewUrl = ref('')
/** 3D 浮雕素材：{ alpha, depth }，由画布导出；没有贴合素材时为 null。 */
const relief = ref(null)
const draggingScrap = ref(null)
const shownPrice = ref(null)

let rejectTimer = 0
let previewTimer = 0
let priceRaf = 0

const sku = computed(() => (products.publicProduct.skus || []).find((item) => item.id === route.params.skuId))
const grades = computed(() =>
  (sku.value?.comboIds || [])
    .map((id) => (products.publicProduct.combos || []).find((item) => item.id === id))
    .filter(Boolean)
)
const combo = computed(() => grades.value.find((item) => item.grade === grade.value) || grades.value[0] || null)
const template = computed(() => (products.publicProduct.templates || []).find((item) => item.id === sku.value?.templateId))
const hasFinal = computed(() => !!template.value?.finalImage)
/** 有成品图的底板默认只做静态展示；后台在底板上勾了「允许在线拼接」才走画布。 */
const allowSplice = computed(() => !hasFinal.value || !!template.value?.allowSplice)
const wrapKit = computed(() => selectedKit(template.value?.wrapKit || '', layers.value))
/** 包裹式贴合套件：织片在布面坐标里摆，渲染时裹到器物上；此时不再走「织物面四角」那套。 */
const wrap = computed(() => template.value?.wrap || null)
const quad = computed(() => (wrapKit.value ? null : template.value?.quad?.length === 4 ? template.value.quad : null))
const accessories = computed(() => products.publicProduct.accessories || [])
const scraps = computed(() => (products.publicProduct.scraps || []).filter((item) => item.grade === combo.value?.grade))
const limits = computed(() => ({
  rotMin: template.value?.rotation?.min ?? -28,
  rotMax: template.value?.rotation?.max ?? 28,
  scaleMin: template.value?.scale?.min ?? 0.4,
  scaleMax: template.value?.scale?.max ?? 1.4
}))
/** 公开报价只走 productStore.quoteFor；位置、旋转、缩放不进这个计算。 */
const quote = computed(() => (combo.value ? products.quoteFor(combo.value.id, quantities.value) : null))

function fitsProduct(acc) {
  const types = acc.productTypes || []
  const allowed = acc.allowedGrades || []
  return (
    (!types.length || types.includes(sku.value?.productType)) &&
    (!allowed.length || allowed.includes(combo.value?.grade))
  )
}

const lines = computed(() =>
  (combo.value?.materials || [])
    .map((item) => {
      const acc = accessories.value.find((row) => row.id === item.accessoryId)
      return {
        id: item.accessoryId,
        name: acc?.name || item.accessoryId,
        category: acc?.category || '',
        unit: acc?.unit || '件',
        image: acc?.image || '',
        visible: !!acc?.visibleLayer && !!acc?.image && fitsProduct(acc),
        qty: Number(quantities.value[item.accessoryId] || 0),
        min: item.minQty,
        max: item.maxQty,
        required: !!item.required
      }
    })
    .filter((item) => item.max > 0)
)
const visibleAccessories = computed(() => lines.value.filter((item) => item.visible))
const pattern = computed(() => layers.value.find((item) => item.kind === 'pattern'))
const patternScrap = computed(() =>
  pattern.value ? (products.publicProduct.scraps || []).find((item) => item.id === pattern.value.scrapId) : null
)
const accessoryCount = computed(() => layers.value.filter((item) => item.kind === 'accessory').length)
const gradeRules = computed(() =>
  (products.publicProduct.gradeRules?.levels || []).find((item) => item.grade === combo.value?.grade)
)
const wantedPattern = computed(() => String(route.query.pattern || route.query.patternId || ''))
const previewCrop = computed(() => {
  if (!allowSplice.value) return 'auto'
  if (wrapKit.value || template.value?.fit) return 'none'
  if (!quad.value) return 'none'
  const box = quadBBox(quad.value)
  return { x: box.x / 100, y: box.y / 100, w: box.width / 100, h: box.height / 100 }
})
const priceText = computed(() => (shownPrice.value == null ? '待定' : yuan(shownPrice.value)))

watch(
  () => quote.value?.price ?? null,
  (next, previous) => {
    window.cancelAnimationFrame(priceRaf)
    if (next == null) {
      shownPrice.value = null
      return
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (previous == null || still) {
      shownPrice.value = next
      return
    }
    const from = shownPrice.value ?? next
    const start = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - start) / 420)
      shownPrice.value = from + (next - from) * (1 - (1 - t) ** 3)
      if (t < 1) priceRaf = window.requestAnimationFrame(step)
      else shownPrice.value = next
    }
    priceRaf = window.requestAnimationFrame(step)
  },
  { immediate: true }
)

function surfaceSize() {
  const preset = template.value?.surfaceSize
  const w = preset?.w ?? 0.56
  const h = preset?.h ?? w
  return { w, h }
}

/** 包裹模式下织片的默认宽度：按可缝区域外接框铺满（留一点余量，边缘靠遮罩裁齐）。 */
function wrapWidth() {
  if (!wrap.value) return template.value?.defaultLayerWidthPct || 32
  const { width, height } = wrap.value.extent
  return Math.max(width, height / wrap.value.aspect) * 1.06
}

function makePatternLayer(scrap) {
  const { w, h } = surfaceSize()
  let layer
  if (quad.value) {
    layer = {
      id: 'pattern',
      kind: 'pattern',
      scrapId: scrap.id,
      src: scrap.image,
      u: 0.5,
      v: 0.5,
      w,
      h,
      baseW: w,
      baseH: h,
      rotation: 0
    }
  } else {
    const width = wrapWidth()
    const height = width * (wrap.value?.aspect || aspect.value)
    layer = {
      id: 'pattern',
      kind: 'pattern',
      scrapId: scrap.id,
      src: scrap.image,
      x: wrap.value?.center?.x ?? template.value?.anchor?.x ?? 50,
      y: wrap.value?.center?.y ?? template.value?.anchor?.y ?? 50,
      width,
      height,
      baseWidth: width,
      baseHeight: height,
      rotation: 0
    }
  }
  return layer
}

function accessoryGeometry(anchor, index) {
  const point = index > 0 && anchor?.second ? anchor.second : { x: anchor?.x ?? 50, y: anchor?.y ?? 22 }
  const width = anchor?.widthPct || 8
  // anchor.aspect 是配件图自身的高宽比：按它摆，配件才不会被拉扁
  const ratio = anchor?.aspect || 1
  return { x: point.x, y: point.y, width, height: width * aspect.value * ratio }
}

function syncAccessories() {
  const keep = layers.value.filter((item) => item.kind === 'pattern')
  const previous = new Map(layers.value.map((item) => [item.id, item]))
  const extra = []
  for (const item of combo.value?.materials || []) {
    const acc = accessories.value.find((row) => row.id === item.accessoryId)
    const qty = Number(quantities.value[item.accessoryId] || 0)
    if (!acc?.visibleLayer || !acc.image || !fitsProduct(acc) || qty <= 0) continue
    const anchor = (template.value?.accessoryAnchors || []).find((row) => row.accessoryId === acc.id)
    for (let index = 0; index < qty; index += 1) {
      const id = `acc-${acc.id}-${index}`
      const old = previous.get(id)
      if (old) {
        extra.push(old)
        continue
      }
      const geo = accessoryGeometry(anchor, index)
      extra.push({
        id,
        kind: 'accessory',
        accessoryId: acc.id,
        src: acc.image,
        x: geo.x,
        y: geo.y,
        width: geo.width,
        height: geo.height,
        baseWidth: geo.width,
        baseHeight: geo.height,
        rotation: 0
      })
    }
  }
  layers.value = [...keep, ...extra]
}

/** 离开当前这次编辑时收掉选中框：换织片、切 3D、生成预览都调用，虚线框不会一直挂在画布上。 */
function dropSelection() {
  canvasRef.value?.clearSelection?.()
}

/** 恢复旧设计稿时把数量夹回当前等级与后台上下限：后台改了范围，旧稿不能把越界数量带回来。 */
function clampQuantities(saved) {
  const next = defaultQuantities(combo.value?.materials || [])
  for (const item of combo.value?.materials || []) {
    const old = Number(saved?.[item.accessoryId])
    if (Number.isFinite(old)) next[item.accessoryId] = Math.min(item.maxQty, Math.max(item.minQty, old))
  }
  return next
}

function selectScrap(scrap) {
  // 只在完全不能拼的成品样例商品上拦截：允许拼接的成品（如香囊）照常放上画布
  if (!allowSplice.value) {
    toast.info('这件商品仅展示成品，请回到选品页选择可拼接的器物', 4600)
    return
  }
  layers.value = [makePatternLayer(scrap), ...layers.value.filter((item) => item.kind !== 'pattern')]
  showFinal.value = false
  dropSelection()
  nextTick(() => canvasRef.value?.redraw?.())
}

function clearPattern() {
  layers.value = layers.value.filter((item) => item.kind !== 'pattern')
  dropSelection()
}

function setQty(row, delta) {
  const next = Math.min(row.max, Math.max(row.min, row.qty + delta))
  quantities.value = { ...quantities.value, [row.id]: next }
  syncAccessories()
}

function centerPattern() {
  const layer = pattern.value
  if (!layer) return
  if (layer.u != null) {
    layer.u = 0.5
    layer.v = 0.5
    layer.rotation = 0
  } else {
    layer.x = wrap.value?.center?.x ?? template.value?.anchor?.x ?? 50
    layer.y = wrap.value?.center?.y ?? template.value?.anchor?.y ?? 50
    layer.rotation = 0
  }
  nextTick(() => canvasRef.value?.redraw?.())
}

/** 回到默认大小、默认锚点与 0° 角。 */
function resetPattern() {
  const layer = pattern.value
  if (!layer) return
  if (layer.u != null) {
    const { w, h } = surfaceSize()
    layer.u = 0.5
    layer.v = 0.5
    layer.w = w
    layer.h = h
    layer.baseW = w
    layer.baseH = h
    layer.rotation = 0
  } else {
    const width = wrapWidth()
    layer.x = wrap.value?.center?.x ?? template.value?.anchor?.x ?? 50
    layer.y = wrap.value?.center?.y ?? template.value?.anchor?.y ?? 50
    layer.width = width
    layer.height = width * (wrap.value?.aspect || aspect.value)
    layer.baseWidth = width
    layer.baseHeight = layer.height
    layer.rotation = 0
  }
  nextTick(() => canvasRef.value?.redraw?.())
}

function remember() {
  if (!sku.value || !combo.value || !template.value) return
  session.setDesign({
    skuId: sku.value.id,
    skuName: sku.value.name,
    productType: sku.value.productType,
    grade: combo.value.grade,
    comboId: combo.value.id,
    baseSrc: template.value.image,
    finalImage: allowSplice.value ? '' : template.value.finalImage || '',
    region: template.value.region,
    quad: quad.value,
    limits: limits.value,
    layers: layers.value,
    quantities: quantities.value,
    price: quote.value?.price ?? null,
    lines: lines.value.filter((item) => item.qty > 0).map((item) => ({ name: item.name, qty: item.qty })),
    salesMode: sku.value.salesMode,
    purchaseUrl: sku.value.purchaseUrl
  })
}

function applyQuantities(keep) {
  if (!combo.value) return
  const next = defaultQuantities(combo.value.materials)
  if (keep) {
    // 换等级后数量按新等级的后台上下限夹紧，保证报价键始终落在已公开的档位上
    for (const item of combo.value.materials) {
      const old = quantities.value[item.accessoryId]
      if (old != null) next[item.accessoryId] = Math.min(item.maxQty, Math.max(item.minQty, Number(old)))
    }
  }
  quantities.value = next
  syncAccessories()
}

/** 切换等级前先算清楚保留什么、移除什么、哪些数量要按新上限调整。 */
function planGrade(next) {
  const target = grades.value.find((item) => item.grade === next)
  if (!target || !combo.value || target.grade === combo.value.grade) return null
  const keep = []
  const remove = []
  const adjust = []
  const current = pattern.value
  if (current) {
    const scrap = (products.publicProduct.scraps || []).find((item) => item.id === current.scrapId)
    if (scrap && scrap.grade !== next) remove.push(`织片「${scrap.name}」（${scrap.grade} 级残片，${next} 级用另一批）`)
    else keep.push('织片的位置、大小与角度')
  } else if (accessoryCount.value === 0) {
    keep.push('画布是空的，切换后从新等级重新开始')
  }
  for (const item of target.materials || []) {
    const old = quantities.value[item.accessoryId]
    if (old == null) continue
    const value = Math.min(item.maxQty, Math.max(item.minQty, Number(old)))
    if (value !== Number(old)) {
      const name = accessories.value.find((row) => row.id === item.accessoryId)?.name || item.accessoryId
      adjust.push(`${name} ${old} → ${value}（${next} 级范围 ${item.minQty}–${item.maxQty}）`)
    }
  }
  if (!remove.length && !adjust.length && current) keep.push('配件数量')
  return { target, keep, remove, adjust }
}

const gradePlan = computed(() => planGrade(pendingGrade.value))

function askGrade(next) {
  if (next === combo.value?.grade) return
  pendingGrade.value = next
}

function confirmGrade() {
  const plan = gradePlan.value
  pendingGrade.value = ''
  if (!plan) return
  if (plan.remove.length) clearPattern()
  grade.value = plan.target.grade
  applyQuantities(true)
  toast.success(`已切换到 ${plan.target.grade} 级`)
}

function onReady(size) {
  if (size?.width && size?.height) aspect.value = size.width / size.height
}

function onReject() {
  rejecting.value = true
  clearTimeout(rejectTimer)
  rejectTimer = window.setTimeout(() => {
    rejecting.value = false
  }, 420)
}

function onDragStart(scrap, event) {
  draggingScrap.value = scrap
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData('text/plain', scrap.id)
  }
}

function onDragEnd() {
  draggingScrap.value = null
}

function onCanvasDrop(point) {
  const scrap = draggingScrap.value
  draggingScrap.value = null
  if (!scrap || !allowSplice.value) return
  canvasRef.value?.addLayerAt(makePatternLayer(scrap), point.x, point.y)
}

/** 织片是否全部落在允许区内（生成前最后一道校验）。 */
function illegalLayers() {
  // 包裹模式：织片可以铺满整件器物，越界由可缝遮罩裁齐，不做允许区校验
  if (wrapKit.value) return []
  return layers.value.filter((layer) => {
    if (layer.kind !== 'pattern') return false
    if (quad.value && layer.u != null) return !layerInsideFace(layer, quad.value)
    return !layerInside(layer, template.value?.region)
  })
}

let previewRequest = 0
async function refreshPreview() {
  const request = ++previewRequest
  try {
    if (!allowSplice.value) {
      previewUrl.value = await resolveAssetUrl(template.value.finalImage)
      relief.value = null
      return
    }
    const out = await canvasRef.value?.exportRelief()
    if (request !== previewRequest || mode.value !== '3d') return
    const { image, ...maps } = out || {}
    previewUrl.value = image || ''
    relief.value = maps.alpha ? maps : null
  } catch {
    if (request !== previewRequest) return
    mode.value = '2d'
    toast.error('成品合成失败，请检查本地图片后重试')
    previewUrl.value = ''
    relief.value = null
  }
}

function schedulePreview() {
  clearTimeout(previewTimer)
  previewTimer = window.setTimeout(refreshPreview, 450)
}

/** 可拼接的商品也留一个成品样照入口：拼到一半想对一眼真实成品，不用再退回商品页。 */
const showFinal = ref(false)
const finalView = computed(() => showFinal.value && !!template.value?.finalImage && mode.value === '2d')
function toggleFinal() {
  if (!template.value?.finalImage) return
  showFinal.value = !showFinal.value
  if (showFinal.value && mode.value !== '2d') mode.value = '2d'
}

function setMode(next) {
  if (next === mode.value) return
  dropSelection()
  showFinal.value = false
  mode.value = next
  if (next === '3d') {
    previewUrl.value = ''
    relief.value = null
    refreshPreview()
  } else {
    // 切回 2D：3D 组件随 v-if 卸载，WebGL 资源在它的 onBeforeUnmount 里全部释放
    clearTimeout(previewTimer)
    previewUrl.value = ''
    relief.value = null
  }
}

/** 从展厅「以此纹样去定制」带进来的纹样：匹配才按默认锚点放上画布，不匹配只提示。 */
function applyWantedPattern() {
  const id = wantedPattern.value
  if (!id) return
  const name = (products.publicProduct.patterns || []).find((item) => item.id === id)?.name || id
  if (!allowSplice.value) {
    toast.info(`这件商品仅展示成品，无法拼接「${name}」`)
  } else {
    const all = products.publicProduct.scraps || []
    const scrap = all.find((item) => item.patternId === id && item.grade === combo.value?.grade)
    if (scrap) {
      if (pattern.value?.scrapId !== scrap.id) {
        selectScrap(scrap)
        toast.success(`已把「${name}」放到默认位置，可以直接拖动调整`)
      }
    } else {
      const other = all.find((item) => item.patternId === id)
      if (other) {
        toast.info(`「${name}」只有 ${other.grade} 级残片，这件商品的 ${combo.value?.grade} 级用不了；可在右侧切换等级后再选`, 4200)
      } else {
        toast.info(`「${name}」暂时没有可用的残片，请从左侧织片库另选一块`, 4200)
      }
    }
  }
  // 参数用完即清，避免返回或刷新时重复提示、覆盖已经调好的位置
  const query = { ...route.query }
  delete query.pattern
  delete query.patternId
  router.replace({ path: route.path, query })
}

watch(
  [layers, quantities],
  () => {
    if (!hydrated.value) return
    remember()
    if (mode.value === '3d') schedulePreview()
  },
  { deep: true }
)

/** 进页面或换商品时把状态对齐到当前路由：先恢复会话，再处理带进来的纹样。 */
function hydrate() {
  hydrated.value = false
  detail.value = false
  showFinal.value = false
  grade.value = String(route.query.grade || '')
  history.value = { past: 0, future: 0 }
  pendingGrade.value = ''
  mode.value = '2d'
  previewUrl.value = ''
  relief.value = null
  const saved = session.session.design
  if (saved?.skuId === route.params.skuId && saved.layers?.length) {
    grade.value = saved.grade || combo.value?.grade || 'A'
    quantities.value = clampQuantities(saved.quantities)
    layers.value = (saved.layers || []).map((item) => {
      if (item.kind === 'pattern' && wrap.value && item.u != null) {
        return makePatternLayer({ id: item.scrapId, image: item.src })
      }
      if (item.kind === 'pattern' && item.u == null && quad.value) {
        // 旧版设计稿（图片百分比）迁移到织物面坐标
        const bbox = quad.value
        const xs = bbox.map((p) => p.x)
        const ys = bbox.map((p) => p.y)
        const x0 = Math.min(...xs)
        const y0 = Math.min(...ys)
        const bw = Math.max(...xs) - x0
        const bh = Math.max(...ys) - y0
        const w = Math.min(0.9, (item.width || 28) / bw)
        const h = Math.min(0.9, (item.height || 28) / bh)
        return { ...item, u: (item.x - x0) / bw, v: (item.y - y0) / bh, w, h, baseW: w, baseH: h, rotation: 0 }
      }
      return item
    })
    // 配件图层按夹紧后的数量重建：旧稿里多出来的配件不能跟着回到画布上
    syncAccessories()
  } else if (combo.value) {
    if (!grades.value.some((item) => item.grade === grade.value)) grade.value = combo.value.grade
    layers.value = []
    applyQuantities(false)
  }
  hydrated.value = true
  if (sku.value && combo.value && template.value) applyWantedPattern()
}

onMounted(hydrate)

// 同一组件换商品（浏览器前进后退、展厅直链）不会重新挂载，这里补一次对齐
watch(
  () => route.params.skuId,
  (next, previous) => {
    if (next !== previous) hydrate()
  }
)

// 同一件商品又带进来一个纹样参数：只处理纹样，不重置已经调好的画布
watch(
  () => `${route.query.pattern || ''}|${route.query.patternId || ''}`,
  (next, previous) => {
    if (next === previous || !next.replace('|', '')) return
    if (sku.value && combo.value && template.value) applyWantedPattern()
  }
)

onBeforeUnmount(() => {
  clearTimeout(rejectTimer)
  clearTimeout(previewTimer)
  window.cancelAnimationFrame(priceRaf)
})

function preview() {
  if (scanning.value) return
  if (!template.value) {
    toast.error('这件商品还没有配置可拼的底板')
    return
  }
  if (allowSplice.value && !pattern.value && accessoryCount.value === 0) {
    toast.error('先挑一块织片，或确认衣帽配件已选中')
    return
  }
  if (allowSplice.value && illegalLayers().length) {
    toast.error('织片超出了可拼区域，请先拖回金色虚线框内')
    return
  }
  dropSelection()
  remember()
  sound.playSuccess()
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still) {
    router.push('/portal/diy/preview')
    return
  }
  scanning.value = true
  window.setTimeout(() => router.push('/portal/diy/preview'), 760)
}
</script>

<template>
  <div v-if="!sku" class="wk-missing" data-museum="1">
    <h1>这件商品暂时不能定制</h1>
    <p>它可能已经下架，或者还没有配置可用的底板。</p>
    <button class="m-btn m-btn-gold" type="button" @click="router.push('/portal/diy')">返回选品</button>
  </div>

  <div v-else class="wk-root" data-museum="1">
    <header class="wk-bar">
      <button class="wk-back" type="button" @click="router.push('/portal/diy')">← 选品</button>
      <div class="wk-bar-title">
        <p>定制工作台 · {{ sku.productType }}</p>
        <h1>{{ sku.name }}</h1>
      </div>
      <ol class="wk-steps">
        <li class="done"><b>01</b>选器物与等级</li>
        <li class="on" aria-current="step"><b>02</b>织片拼接高定</li>
        <li><b>03</b>作品封存预览</li>
      </ol>
      <div class="wk-bar-price">
        <span>合计</span>
        <strong>{{ priceText }}</strong>
      </div>
      <button class="m-btn m-btn-gold gold-sheen" type="button" :disabled="!quote || scanning" @click="preview">
        生成我的高定作品
      </button>
    </header>

    <div class="wk-body">
      <aside class="wk-lib">
        <div class="wk-tabs" role="tablist">
          <button class="wk-tab" :class="{ on: tab === 'pattern' }" type="button" @click="tab = 'pattern'">主纹样</button>
          <button class="wk-tab" :class="{ on: tab === 'accessory' }" type="button" @click="tab = 'accessory'">可见配件</button>
          <button class="wk-tab" :class="{ on: tab === 'material' }" type="button" @click="tab = 'material'">材料清单</button>
        </div>

        <div v-if="tab === 'pattern'" class="wk-lib-body">
          <p class="wk-lib-head">{{ combo?.grade }} 级织片 · {{ gradeRules?.title || '按等级取材' }}</p>
          <p v-if="!allowSplice" class="wk-lib-note">
            这件商品仅展示成品。想自己拼，请点「← 选品」换一件可拼接的器物。
          </p>
          <button
            v-for="item in scraps"
            :key="item.id"
            class="wk-scrap"
            :class="{ on: pattern?.scrapId === item.id }"
            type="button"
            :disabled="!allowSplice"
            :draggable="allowSplice"
            @click="selectScrap(item)"
            @dragstart="onDragStart(item, $event)"
            @dragend="onDragEnd"
          >
            <span class="wk-scrap-thumb"><AssetImage :src="item.image" :alt="item.name" /></span>
            <span class="wk-scrap-copy">
              <b>{{ item.name }}</b>
              <small>{{ item.publicDefectNote }}</small>
              <em v-if="item.widthMm && item.heightMm">{{ item.widthMm }} × {{ item.heightMm }} mm</em>
            </span>
            <i class="wk-scrap-pick">{{ !allowSplice ? '仅展示' : pattern?.scrapId === item.id ? '已放上' : '放上去' }}</i>
          </button>
          <p v-if="!scraps.length" class="wk-empty">这个等级还没有可拼的织片，换一个等级看看。</p>
          <p v-if="allowSplice" class="wk-lib-foot">织片都是从整匹织锦上裁下的残料，纹样未必闭合，边缘留着缝份。点一下或拖到画布上都可以。</p>
          <p v-else class="wk-lib-foot">这里的织片只作取材说明，不会拼到画布上。</p>
        </div>

        <div v-else-if="tab === 'accessory'" class="wk-lib-body">
          <p class="wk-lib-head">会出现在成品上的配件</p>
          <p v-if="!allowSplice" class="wk-lib-note">成品图不随配件数量变化，这里加减只影响清单与报价。</p>
          <div v-for="row in visibleAccessories" :key="row.id" class="wk-acc">
            <span class="wk-scrap-thumb"><AssetImage :src="row.image" :alt="row.name" /></span>
            <span class="wk-scrap-copy">
              <b>{{ row.name }}</b>
              <small>{{ row.category }} · 已放 {{ row.qty }} / {{ row.max }}</small>
            </span>
            <button class="wk-mini" type="button" :disabled="row.max === row.min" @click="setQty(row, row.qty >= row.max ? -1 : 1)">{{ row.qty >= row.max ? '取下一件' : '加一件' }}</button>
          </div>
          <p v-if="!visibleAccessories.length" class="wk-empty">这件商品没有会出现在成品上的可选配件。</p>
          <p class="wk-lib-foot">配件位置由工坊按底板预设摆放，数量在右侧调整。</p>
        </div>

        <div v-else class="wk-lib-body">
          <p class="wk-lib-head">{{ combo?.name || '当前等级' }} · 公开物料</p>
          <div v-for="row in lines" :key="row.id" class="wk-mat">
            <span>
              <b>{{ row.name }}</b>
              <small>{{ row.category }} · {{ row.required ? '必选' : '可选' }}</small>
            </span>
            <em>{{ row.qty }} {{ row.unit }}</em>
          </div>
          <p class="wk-lib-foot">这里只列公开物料与数量，不含成本信息。</p>
        </div>
      </aside>

      <section class="wk-stage" :class="{ 'is-rejecting': rejecting, scanning }">
        <div class="wk-stage-head">
          <div class="wk-mode">
            <button class="wk-mode-btn" :class="{ on: mode === '2d' }" type="button" @click="setMode('2d')">
              <Grid3x3 :size="15" />
              {{ allowSplice ? '2D 精准拼接' : '成品展示' }}
            </button>
            <button class="wk-mode-btn" :class="{ on: mode === '3d' }" type="button" @click="setMode('3d')">
              <Box :size="15" />
              3D 立体预览
            </button>
          </div>
          <div class="wk-stage-side">
            <button
              v-if="template?.finalImage"
              type="button"
              class="wk-final-btn"
              :class="{ on: finalView }"
              @click="toggleFinal"
            >
              {{ finalView ? '回到拼接' : '看成品样照' }}
            </button>
            <span class="wk-stage-tag">
              <template v-if="finalView">成品样照 · 仅作参考</template>
              <template v-else-if="mode === '3d'">{{ allowSplice ? '实时合成图 · 3D 预览' : '成品 · 3D 预览' }}</template>
              <template v-else>{{ allowSplice ? '暗室聚光 · 2D' : '成品展示' }}</template>
            </span>
          </div>
        </div>

        <div class="wk-canvas" :class="{ 'is-hidden': mode !== '2d' }">
          <div v-if="!allowSplice" class="wk-final">
            <AssetImage class="wk-final-photo" :src="template.finalImage" :alt="sku.name" />
            <span class="wk-final-badge">原件 + 配件 · 成品展示</span>
          </div>
          <SpliceCanvas
            v-if="allowSplice && template"
            v-show="!finalView"
            :key="template.id"
            ref="canvasRef"
            v-model:layers="layers"
            :base-src="template.image"
            :quad="quad"
            :region="template.region"
            :fit="wrapKit ? null : template.fit"
            :wrap-kit="wrapKit"
            :detail="detail"
            :limits="limits"
            :safe-area="safeArea"
            guides
            dark
            @ready="onReady"
            @history="history = $event"
            @reject="onReject"
            @drop="onCanvasDrop"
          />
          <div v-else-if="!template" class="wk-stage-empty">
            <p>这件商品还没有配置可拼的底板</p>
          </div>
          <div v-if="finalView" class="wk-final wk-final-overlay">
            <AssetImage class="wk-final-photo" :src="template.finalImage" :alt="sku.name" />
            <span class="wk-final-badge">款式参考 · 不是当前拼接结果</span>
          </div>
          <div
            v-if="template && allowSplice && !wrapKit && !finalView && !pattern && accessoryCount === 0"
            class="wk-stage-empty"
          >
            <p>挑一块织片，放到器物面上</p>
            <small>点左侧织片，或直接拖到画布上</small>
          </div>
        </div>

        <div v-if="mode === '3d'" class="wk-3d-wrap">
          <DiyPreview3D
            v-if="previewUrl"
            :image="previewUrl"
            :product-type="sku.productType"
            :crop="previewCrop"
            :relief="relief"
          />
          <p v-else class="wk-3d-wait">正在合成当前画布…</p>
        </div>

        <i v-if="scanning" class="wk-scan" />

        <div v-if="mode === '2d' && allowSplice && template && !finalView" class="wk-tools">
          <div class="wk-tool-group">
            <button type="button" :disabled="!history.past" @click="canvasRef?.undo()">
              <Undo2 :size="15" />
              撤销
            </button>
            <button type="button" :disabled="!history.future" @click="canvasRef?.redo()">
              <Redo2 :size="15" />
              重做
            </button>
          </div>
          <div class="wk-tool-group">
            <button type="button" :disabled="!pattern" @click="centerPattern">
              <Crosshair :size="15" />
              居中
            </button>
            <button type="button" :disabled="!pattern" @click="resetPattern">
              <RotateCcw :size="15" />
              重置
            </button>
            <button type="button" :disabled="!pattern" @click="clearPattern">取下织片</button>
          </div>
          <div class="wk-tool-group">
            <button v-if="wrapKit" type="button" :class="{ 'is-on': detail }" @click="detail = !detail">
              <ZoomIn :size="15" />{{ detail ? '看全貌' : '看细节' }}
            </button>
            <button v-else type="button" :class="{ 'is-on': safeArea }" @click="safeArea = !safeArea">
              <Shield :size="15" />
              安全区
            </button>
          </div>
          <p class="wk-hint">{{ pattern ? '拖动调整花位 · 滚轮缩放 · 顶部圆点旋转' : '选一块织片，查看拼接效果' }}</p>
        </div>
      </section>

      <aside class="wk-ticket">
        <header class="wk-ticket-head">
          <p class="wk-kicker">高定清单</p>
          <h2>{{ sku.productType }}</h2>
        </header>

        <div class="wk-grade">
          <span>残片等级</span>
          <div class="wk-grade-tabs">
            <button
              v-for="item in grades"
              :key="item.id"
              type="button"
              :class="{ on: item.grade === combo?.grade }"
              @click="askGrade(item.grade)"
            >
              {{ item.grade }}
            </button>
          </div>
        </div>
        <p v-if="gradeRules" class="wk-rule">{{ gradeRules.rule }}</p>

        <div class="wk-rows">
          <div v-for="row in lines" :key="row.id" class="wk-row">
            <span class="wk-row-name">
              {{ row.name }}
              <small>{{ row.required ? '必选' : '可选' }}</small>
            </span>
            <span class="wk-stepper">
              <button type="button" :disabled="row.qty <= row.min" :aria-label="`减少${row.name}`" @click="setQty(row, -1)">−</button>
              <b>{{ row.qty }}</b>
              <button type="button" :disabled="row.qty >= row.max" :aria-label="`增加${row.name}`" @click="setQty(row, 1)">+</button>
            </span>
          </div>
        </div>

        <div class="wk-sum">
          <div>
            <span>本次选配</span>
            <small>{{ patternScrap?.name || '未选织片' }}<template v-if="accessoryCount"> · 附件 {{ accessoryCount }} 件</template></small>
          </div>
          <strong>{{ priceText }}</strong>
        </div>
        <p class="wk-note">价格含织片、配件与包装。位置、旋转、缩放不影响价格；提交后由工坊复核缝制方案。</p>
        <button class="wk-cta" type="button" :disabled="!quote || scanning" @click="preview">生成我的高定作品</button>
        <p v-if="!quote" class="wk-note is-warn">当前选配还没有公开报价，可以继续体验，但不能生成作品。</p>
      </aside>
    </div>

    <div v-if="pendingGrade && gradePlan" class="wk-confirm-mask" @click.self="pendingGrade = ''">
      <div class="wk-confirm" role="dialog" aria-label="切换等级">
        <p class="wk-kicker">切换等级</p>
        <h2>{{ combo?.grade }} 级 → {{ pendingGrade }} 级</h2>
        <ul>
          <li v-for="item in gradePlan.keep" :key="item" class="is-keep">保留：{{ item }}</li>
          <li v-for="item in gradePlan.remove" :key="item" class="is-remove">移除：{{ item }}</li>
          <li v-for="item in gradePlan.adjust" :key="item" class="is-adjust">调整：{{ item }}</li>
        </ul>
        <div class="wk-confirm-actions">
          <button class="m-btn m-btn-ghost" type="button" @click="pendingGrade = ''">先不换</button>
          <button class="m-btn m-btn-gold" type="button" @click="confirmGrade">确认切换</button>
        </div>
      </div>
    </div>
  </div>
</template>
