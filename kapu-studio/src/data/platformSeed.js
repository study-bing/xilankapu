import { allAssets, assetCatalog } from './assetCatalog.js'

const byId = Object.fromEntries(allAssets().map((item) => [item.id, item.path]))
const byName = Object.fromEntries(allAssets().map((item) => [item.name, item.path]))

const pathOf = (id) => byId[id]
const named = (name) => byName[name]
const sheepPhoto = '/assets/products/wrap/sheep/finished.jpg'
const potatoPhoto = '/assets/products/wrap/potato/finished.jpg'
const potatoBlank = '/assets/products/wrap/potato-bare/base.jpg'
const potatoWrap = { center: { x: 50, y: 68 }, extent: { width: 64, height: 17 }, aspect: 1 }

const MEANINGS = {
  'PAT-001': '八瓣花纹是土家织锦里常见的团花。花瓣向八方舒展，织在被面或服饰上，说的是花开满堂、家业兴旺。\n\n八瓣要左右对称，每一瓣占的纱数相同，花心才稳。它常作被面中心的团花，也适合裁成小件。',
  'PAT-002': '凤穿牡丹把凤鸟和牡丹织在同一朵花心里。凤来花开，常用于礼聘与节庆，取吉祥富贵、姻缘和美之意。\n\n凤羽和花瓣都要靠断纬分段换色，是最考验数纱功夫的纹样之一，常见于嫁妆被面。',
  'PAT-003': '南瓜花纹藤叶绵密、果实累累。土家人用它祝愿仓廪丰足、子孙绵延。\n\n藤蔓要连续不断，果与叶之间靠底经隔开，远看是一片热闹的绿意。',
  'PAT-004': '台台虎纹以虎护佑孩童。虎头夸张、四肢有力，织在小孩用的织物上，是驱邪护生的图案。\n\n虎纹多用对比强烈的色块，轮廓要一格不差，才显得出虎的憨猛。常见于童被、童帽和挂饰。',
  'PAT-005': '小龙花纹把龙形化进花枝。龙在山里不是权势的符号，而是求雨、守水和生生不息。\n\n龙身用连续的钩线表现，蜿蜒不断，织的时候要一气呵成，中途断纱就会露出接痕。',
  'PAT-006': '尖菊花纹花瓣细长，经得起霜。织锦上的菊花说的是长久、清亮，也常送给出门的人。\n\n细长花瓣最吃纱数：每片花瓣的宽窄差一格，整朵花就散了。',
  'PAT-007': '梅花纹在冬末报春。枝干转折处要靠断纬留白，花开的位置才站得住。\n\n梅枝的转折是纹样里的难点，留白处露出底经，花瓣才显得干净。',
  'PAT-008': '梭罗花在土家叙事里与日月相关。花心如轮，织的是守望与光明，不让夜里的活计失去方向。\n\n花心常织成放射的轮形，中心对称，织娘要在反面把每一圈的纱数数得一样。',
  'PAT-009': '燕子纹取燕来春回、衔泥归巢。适合小件饰物，把家宅安宁织进可以随身的尺寸里。\n\n燕尾分叉、翅膀对称，尺寸小却结构完整，常用在香囊、卡套这类手掌大小的物件上。',
  'PAT-010': '石毕纹是钩状几何连续纹。钩与钩相扣，结构比写实的花更严谨，说的是连绵和彼此牵住。\n\n它可以无限延展，是拼接时最好用的纹样：两片残片的钩角对上了，花纹就能接着往下走。',
  'PAT-011': '苗花纹花叶层叠，像山坡上同时开着的好几样花。它记录的是山野繁茂，也是邻里之间的来往。\n\n层叠的花叶让画面饱满，色块之间靠底经分界，是被面上最热闹的那类纹样。',
  'PAT-012': '蝴蝶花纹以蝶恋花。翅膀的对称要左右数纱一致，稍有偏差，蝴蝶就像要飞出格子。\n\n蝶翅的花斑最考配色：深浅色纱交替，才能织出翅膀的轻盈。',
  'PAT-013': '金勾莲纹用勾连的莲瓣一路延展。莲出淤泥，勾连不断，常被读成情谊和日子都不要断掉。\n\n勾莲横向可以连续拼接，适合做带状装饰和包边。',
  'PAT-014': '阳雀花纹是报春的鸟。阳雀一叫，山里的织季也就近了，图案里留着对新生的期待。\n\n鸟身用块面表现，羽翼靠断纬分段，织出来的阳雀饱满而安静。',
  'PAT-015': '鸡盒子纹把鸡的形象收进适合纹样的方框。鸡守时、报晓，也和丰收、家宅的吉祥绑在一起。\n\n方框让纹样规整好拼，鸡形在框内取正，适合做对称的摆件和小件。'
}

const GRADES = {
  'PAT-001': ['A', 'B'],
  'PAT-002': ['A'],
  'PAT-003': ['A', 'B'],
  'PAT-004': ['A', 'B'],
  'PAT-005': ['A', 'B', 'C'],
  'PAT-006': ['B', 'C'],
  'PAT-007': ['A', 'B'],
  'PAT-008': ['A'],
  'PAT-009': ['B', 'C'],
  'PAT-010': ['B', 'C'],
  'PAT-011': ['A', 'B', 'C'],
  'PAT-012': ['A', 'B'],
  'PAT-013': ['A', 'B'],
  'PAT-014': ['A'],
  'PAT-015': ['B', 'C']
}

const SIZES = {
  'PAT-001': [128, 128],
  'PAT-002': [156, 168],
  'PAT-003': [140, 132],
  'PAT-004': [118, 146],
  'PAT-005': [132, 150],
  'PAT-006': [110, 124],
  'PAT-007': [120, 136],
  'PAT-008': [148, 148],
  'PAT-009': [96, 112],
  'PAT-010': [160, 84],
  'PAT-011': [136, 136],
  'PAT-012': [124, 108],
  'PAT-013': [172, 96],
  'PAT-014': [130, 142],
  'PAT-015': [112, 112]
}

const CONFESSIONS = [
  '我是从经线上退下来的一截色纬，花心的位置还记得。',
  '边缘不齐，可钩纹还扣在一起，请给我一个新的框。',
  '我曾是被面上一小块牡丹，现在只剩下花瓣的转折。',
  '断纬停在这里，不是结束，是等下一针把它接上。',
  '颜色有一点旧了，日光晒过的那一面更沉。',
  '我从一整匹里被剪下来，还想再碰到一件用得上的旧物。',
  '纱线有点松，缝的时候请把我压实。',
  '我身上还有阳雀的半只翅膀，另一只要靠你补。',
  '别把我藏进抽屉。钉在包上、挂在身上，我都愿意。',
  '这一小片虎纹，原来是护小孩的，现在也可以护一件旧物。',
  '我缺了一个角。缺角的地方，正好留给针脚。',
  '经线还在，纬线断了几处。你看得见的纹理，就是我的来处。',
  '请不要把我熨平。起伏是织的时候留下的。',
  '我在暗处待得够久了，想被缝到亮处去。',
  '花纹不完整，才好跟另一件旧东西长在一起。',
  '如果位置偏了，就再挪一挪。我等得起。',
  '这一针下去，我就不再只是余料。',
  '把我缝稳。稳了，才算重生。'
]

// 重生挑战残片池：附件4拼接纹样 + 附件1原始纹样，自白文案循环复用
const REBIRTH_FRAGMENTS = (() => {
  const splice = assetCatalog.splicing.map((item, index) => ({
    id: item.id,
    image: item.path,
    line: CONFESSIONS[index % CONFESSIONS.length]
  }))
  const patterns = assetCatalog.patterns.map((item, index) => ({
    id: `FRAG-${item.id}`,
    image: item.path,
    line: CONFESSIONS[(splice.length + index) % CONFESSIONS.length]
  }))
  return [...splice, ...patterns]
})()

function pattern(asset) {
  const [widthMm, heightMm] = SIZES[asset.id]
  return {
    id: asset.id,
    name: asset.name,
    image: asset.path,
    vectorImage: '',
    source: '西兰卡普纹样图录',
    meaning: MEANINGS[asset.id],
    widthMm,
    heightMm,
    allowedGrades: GRADES[asset.id],
    enabled: true
  }
}

function material(accessoryId, required, minQty, maxQty, defaultQty) {
  return { accessoryId, required, minQty, maxQty, defaultQty }
}

const historyCopy = [
  ['织锦的家', '西兰卡普在土家语里是“花铺盖”。它首先是家里的物：被面、服饰、嫁妆，白天盖、夜里看，纹样就这样被记住。\n\n在还没有图案印刷的年代，一家的审美和祝愿都织在被面上：姑娘出嫁要带走几床，孩子满月要盖新的。纹样一代传一代，靠的不是画谱，而是家里那几床铺盖。'],
  ['西兰和白果花', '传说里的西兰姑娘想把一百种花都织出来。百花里缺了半夜才开的白果花，她去守，也因此把“把看不见的花织出来”变成了这门手艺的性格。\n\n故事里她没能把白果花织完，手艺却留了下来。后来的织娘把这份执念织进了每一幅锦：越是难见到的花，越要一格一格数着纱织出来。'],
  ['斜织机前的人', '老式斜织机把人的腰和经线连在一起。力度在身体上，花纹在数纱里，一幅锦往往要坐很多天。\n\n织娘要一边稳住经线的张力，一边挑经、投纬、打纬。身体是机架的一部分，所以织锦既是力气活，也是耐心活。'],
  ['通经不断', '经线从机头牵到机尾，全程不断。断的是纬：哪一段要成花，色纬就只在那一段往返。\n\n这套做法叫通经断纬。它让一幅锦上可以并置多种颜色，纹样边界干净利落，代价是每一段都要重新数纱。'],
  ['反面才看得到手', '织娘坐在反面挑花。正面暂时是沉默的，等整幅翻过来，花才同时出现。这是西兰卡普最难被一眼看懂的地方。\n\n做的人看不见成品，只能靠手感和记忆校对。正因为如此，翻面那一刻的核对格外重要：偏了一格，就得拆掉重来。'],
  ['颜色从哪里来', '传统用色讲究对比：深红、靛蓝、明黄、墨绿常常并置。颜色先要服帖，纹样才跳得出来。\n\n土家织锦的配色不追求柔和过渡，而是让色块彼此顶住。深底衬亮花，亮底压深线，远看是块面，近看是纱线。'],
  ['嫁妆上的纹样', '织锦进入婚嫁，不是装饰清单，而是把祝福织进布上。凤穿牡丹、阳雀、莲钩，各说各的好话。\n\n被面是嫁妆里最要紧的一件，往往从姑娘小时候就开始织。纹样选什么、颜色配什么，都由长辈和织娘一起商量。'],
  ['口传的稿', '很多纹样没有先画在纸上。织娘靠口传和手里的纱数，把钩、花、鸟一格格挑出来。\n\n学徒先学数纱，再学看别人织了一半的布。图案记在手上，也记在口诀里：这一格压几根、那一格留几根，说错一句就错一格。'],
  ['二〇〇六年', '2006 年，土家族织锦技艺列入第一批国家级非物质文化遗产名录（编号 Ⅷ-18，申报地区为湖南省湘西土家族苗族自治州）。这一年之后，它不再只活在织房，也要在公共场合被准确讲述。\n\n列入名录意味着这门手艺有了明确的保护对象：传承人、传习所、织房和合作社，都成为记录与延续它的节点。', true],
  ['传习与合作社', '传习所、合作社和家庭织房并行。年轻人学的不只是挑花，还有如何给一幅锦写清楚它的名字和来路。\n\n今天学织锦，先要学会把一块布说清楚：用的什么纹样、什么等级、哪一段是手工挑的。说得清楚，手艺才算传下去。'],
  ['从被面到随身物', '整匹被面之外，香囊、小包、挂饰把纹样裁进日常尺寸。裁下来的边角，也不必当作废料。\n\n纹样从床榻走到随身，尺寸变小，讲究不变：钩与钩要相扣，色块之间要留出底经。残片则被重新组织成新的画面。'],
  ['今日的展厅', '展厅把历史、技艺、纹样和可以动手的定制放在一起。看完可以拼、可以问、也可以坐下来缝一片。\n\n数字化不是替手艺找捷径，而是让更多人先看懂它：知道经线为什么不断、纬线为什么停，再去摸那块布，感受就不一样了。']
]

export function buildSeedDb() {
  const patterns = assetCatalog.patterns.map(pattern)
  const scraps = [
    ['SCR-001', 'PAT-002', 'SPL-001', 'A', 86, 92, '主纹完整，边缘整齐。', '左缘有一处短纬，不进入主纹。'],
    ['SCR-002', 'PAT-004', 'SPL-002', 'A', 78, 96, '虎纹轮廓清楚，适合小件。', '右下角纱线略松，缝前可收一针。'],
    ['SCR-003', 'PAT-014', 'SPL-003', 'A', 80, 88, '阳雀花纹清楚，色泽均匀。', '上沿有轻微起毛，不影响拼贴。'],
    ['SCR-004', 'PAT-001', 'SPL-004', 'B', 74, 74, '八瓣花可见，局部色纱略跳。', '花心右侧有两针色差。'],
    ['SCR-005', 'PAT-007', 'SPL-005', 'B', 70, 82, '梅花枝干完整，适合杯垫与卡套。', '一处纬线露白，已标在背面。'],
    ['SCR-006', 'PAT-012', 'SPL-006', 'B', 76, 68, '蝴蝶一翼完整，另一翼略浅。', '浅色来自染料不匀，不是后补。'],
    ['SCR-007', 'PAT-010', 'SPL-007', 'C', 90, 48, '钩纹还在，适合拼贴重组。', '两端裁切不齐，需留缝份。'],
    ['SCR-008', 'PAT-015', 'SPL-008', 'C', 64, 64, '纹样残段清楚，适合做再生拼贴。', '缺一角，公开说明已写明。']
  ].map(([id, patternId, imageId, grade, widthMm, heightMm, publicDefectNote, internalDefectNote]) => ({
    id,
    name: `${patterns.find((item) => item.id === patternId).name}残片`,
    patternId,
    image: pathOf(imageId),
    grade,
    widthMm,
    heightMm,
    ruleVersion: 'GRD-001',
    publicDefectNote,
    internalDefectNote,
    enabled: true
  }))

  scraps.unshift({
    id: 'SCR-009', name: '红蓝菱花织片', patternId: 'PAT-001', grade: 'A',
    image: '/assets/products/wrap/sheep/diamond.jpg', ruleVersion: 'GRD-001',
    publicDefectNote: '红蓝钩边，金色菱花。', internalDefectNote: '', enabled: true
  })

  const accessories = [
    ['ACC-011', '针线包', '工具耗材', '份', 1.1, false, '', '恩施西兰工坊物料', ['玩偶挂饰', '发簪', '项链'], 1],
    ['ACC-012', '云纹铃铛围兜', '可见配件', '件', 6.8, true, named('云纹铃铛配件'), '恩施西兰工坊物料', ['玩偶挂饰'], 2],
    ['ACC-013', '织锦尖帽', '可见配件', '件', 4.2, true, '/assets/products/wrap/potato/hat.png', '恩施西兰工坊物料', ['玩偶挂饰'], 3],
    ['ACC-014', '玩偶素坯', '底板材料', '件', 12, false, '', '恩施西兰工坊物料', ['玩偶挂饰'], 4],
    ['ACC-015', '发簪素坯', '底板材料', '件', 9.5, false, '', '恩施西兰工坊物料', ['发簪'], 5],
    ['ACC-016', '项链银托', '底板材料', '件', 15, false, '', '恩施西兰工坊物料', ['项链'], 6]
  ].map(([id, name, category, unit, purchasePrice, visibleLayer, image, supplier, productTypes, sort]) => ({
    id,
    name,
    category,
    unit,
    purchasePrice,
    supplier,
    purchaseDate: '2026-03-18',
    productTypes,
    allowedGrades: ['A', 'B', 'C'],
    visibleLayer,
    image,
    enabled: true,
    sort
  }))

  // 贴合素材：遮罩划出器物上真正能缝的范围，深度图给出曲面起伏，轮廓是缝线走向。
  // 有了它，织片会跟着器物曲面走、被可缝区域裁切、沿轮廓压线，而不是整块浮在图上。
  const FIT = {
    小羊: { mask: pathOf('FIT-001'), depth: pathOf('FIT-002'), alpha: pathOf('FIT-003'), bodyDepth: pathOf('FIT-004'), contour: '小羊', bulge: 0.3, shade: 0.55 },
    // view 是画布取景框（图片百分比）：可缝区域太小或配件在区域之外时用它兜住
    小土豆: { mask: pathOf('FIT-005'), depth: pathOf('FIT-006'), alpha: pathOf('FIT-007'), bodyDepth: pathOf('FIT-008'), contour: '小土豆', bulge: 0.4, shade: 0.55, view: { x: 26, y: 33, width: 48, height: 64 } },
    发簪: { mask: pathOf('FIT-009'), depth: pathOf('FIT-010'), alpha: pathOf('FIT-011'), bodyDepth: pathOf('FIT-012'), contour: '发簪', bulge: 0.25, shade: 0.5, view: { x: 33.4, y: 28.7, width: 37, height: 44.1 } },
    项链: { mask: pathOf('FIT-013'), depth: pathOf('FIT-014'), alpha: pathOf('FIT-015'), bodyDepth: pathOf('FIT-016'), contour: '项链', bulge: 0.3, shade: 0.5, view: { x: 32.1, y: 45.7, width: 29, height: 34.6 } }
  }

  // 织物面四角直接取可缝区域的外接框（图片百分比，左上 → 右上 → 右下 → 左下）
  const boxQuad = (x, y, w, h) => [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h }
  ]

  const templates = [
    {
      id: 'TPL-011',
      name: '小羊玩偶底板',
      productType: '玩偶挂饰',
      image: named('小羊原件'),
      finalImage: sheepPhoto,
      allowSplice: true,
      allowedGrades: ['A', 'B'],
      region: { x: 11.52, y: 12.16, width: 86.74, height: 81.53 },
      quad: boxQuad(11.52, 12.16, 86.74, 81.53),
      anchor: { x: 51.44, y: 54.82 },
      defaultLayerWidthPct: 62,
      surfaceSize: { w: 1, h: 1 },
      scale: { min: 0.4, max: 1.2, default: 1 },
      rotation: { min: -20, max: 20, default: 0 },
      accessoryAnchors: [
        // aspect = 配件图的高宽比，用来按原比例摆放
        { accessoryId: 'ACC-012', x: 52, y: 57, widthPct: 35, aspect: 1.108 }
      ],
      wrapKit: 'sheep',
      // 包裹式贴合：可缝区域中心与外接框（套件底图百分比），织片默认铺满它
      wrap: { center: { x: 52.66, y: 52.81 }, extent: { width: 90.13, height: 81.37 } , aspect: 0.805 },
      fit: FIT.小羊,
      enabled: true
    },
    {
      id: 'TPL-012',
      name: '小土豆玩偶底板',
      productType: '玩偶挂饰',
      image: potatoBlank,
      finalImage: potatoPhoto,
      allowSplice: true,
      allowedGrades: ['A', 'B'],
      region: { x: 32.81, y: 67.97, width: 34.69, height: 26.95 },
      quad: boxQuad(32.81, 67.97, 34.69, 26.95),
      anchor: { x: 50.53, y: 82.97 },
      defaultLayerWidthPct: 34,
      surfaceSize: { w: 1, h: 1 },
      scale: { min: 0.5, max: 1.2, default: 1 },
      rotation: { min: -15, max: 15, default: 0 },
      accessoryAnchors: [
        { accessoryId: 'ACC-013', x: 50.4, y: 46, widthPct: 42, aspect: 0.478 }
      ],
      wrapKit: 'potato',
      // 包裹式贴合：可缝区域中心与外接框（套件底图百分比），织片默认铺满它
      wrap: potatoWrap,
      fit: FIT.小土豆,
      enabled: true
    },
    {
      id: 'TPL-013',
      name: '发簪底板',
      productType: '发簪',
      image: named('发簪素坯'),
      finalImage: named('发簪成品图'),
      allowSplice: true,
      allowedGrades: ['A'],
      region: { x: 29.91, y: 39.33, width: 8.43, height: 12.85 },
      quad: boxQuad(29.91, 39.33, 8.43, 12.85),
      anchor: { x: 34.09, y: 45.91 },
      defaultLayerWidthPct: 10,
      surfaceSize: { w: 1, h: 1 },
      scale: { min: 0.6, max: 1.2, default: 1 },
      rotation: { min: -12, max: 12, default: 0 },
      accessoryAnchors: [],
      wrapKit: 'hairpin',
      // 包裹式贴合：可缝区域中心与外接框（套件底图百分比），织片默认铺满它
      wrap: { center: { x: 22, y: 37 }, extent: { width: 14, height: 31 }, aspect: 1256 / 544 },
      fit: FIT.发簪,
      enabled: true
    },
    {
      id: 'TPL-014',
      name: '项链底板',
      productType: '项链',
      image: named('项链素坯'),
      finalImage: named('项链成品图'),
      allowSplice: true,
      allowedGrades: ['A'],
      region: { x: 39.78, y: 59.53, width: 13.42, height: 12.07 },
      quad: boxQuad(39.78, 59.53, 13.42, 12.07),
      anchor: { x: 46.34, y: 64.86 },
      defaultLayerWidthPct: 14,
      surfaceSize: { w: 1, h: 1 },
      scale: { min: 0.6, max: 1.2, default: 1 },
      rotation: { min: -12, max: 12, default: 0 },
      accessoryAnchors: [],
      wrapKit: 'necklace',
      // 包裹式贴合：可缝区域中心与外接框（套件底图百分比），织片默认铺满它
      wrap: { center: { x: 50, y: 80 }, extent: { width: 42, height: 15 }, aspect: 840 / 1428 },
      fit: FIT.项链,
      enabled: true
    }
  ]

  const combos = [
    {
      id: 'BOM-011',
      templateId: 'TPL-011',
      grade: 'A',
      name: 'A 级小羊织锦外衣',
      productType: '玩偶挂饰',
      materials: [
        material('ACC-014', true, 1, 1, 1),
        material('ACC-011', true, 1, 1, 1),
        material('ACC-012', false, 0, 1, 1)
      ],
      scrapCost: 12,
      packagingCost: 3,
      otherFixedCost: 0,
      costScope: '含残片、配件与包装',
      targetMargin: 0.4,
      pricingMode: 'auto',
      fixedPrice: 0,
      enabled: true
    },
    {
      id: 'BOM-012',
      templateId: 'TPL-011',
      grade: 'B',
      name: 'B 级小羊织锦外衣',
      productType: '玩偶挂饰',
      materials: [
        material('ACC-014', true, 1, 1, 1),
        material('ACC-011', true, 1, 1, 1),
        material('ACC-012', false, 0, 1, 1)
      ],
      scrapCost: 8,
      packagingCost: 3,
      otherFixedCost: 0,
      costScope: '含残片、配件与包装',
      targetMargin: 0.4,
      pricingMode: 'auto',
      fixedPrice: 0,
      enabled: true
    },
    {
      id: 'BOM-013',
      templateId: 'TPL-012',
      grade: 'A',
      name: 'A 级小土豆织锦围兜',
      productType: '玩偶挂饰',
      materials: [
        material('ACC-014', true, 1, 1, 1),
        material('ACC-011', true, 1, 1, 1),
        material('ACC-013', false, 0, 1, 1)
      ],
      scrapCost: 9,
      packagingCost: 3,
      otherFixedCost: 0,
      costScope: '含残片、配件与包装',
      targetMargin: 0.4,
      pricingMode: 'auto',
      fixedPrice: 0,
      enabled: true
    },
    {
      id: 'BOM-014',
      templateId: 'TPL-012',
      grade: 'B',
      name: 'B 级小土豆织锦围兜',
      productType: '玩偶挂饰',
      materials: [
        material('ACC-014', true, 1, 1, 1),
        material('ACC-011', true, 1, 1, 1),
        material('ACC-013', false, 0, 1, 1)
      ],
      scrapCost: 6,
      packagingCost: 3,
      otherFixedCost: 0,
      costScope: '含残片、配件与包装',
      targetMargin: 0.4,
      pricingMode: 'auto',
      fixedPrice: 0,
      enabled: true
    },
    {
      id: 'BOM-015',
      templateId: 'TPL-013',
      grade: 'A',
      name: 'A 级织锦发簪',
      productType: '发簪',
      materials: [material('ACC-015', true, 1, 1, 1), material('ACC-011', true, 1, 1, 1)],
      scrapCost: 6,
      packagingCost: 4,
      otherFixedCost: 0,
      costScope: '含残片、素坯与包装',
      targetMargin: 0.4,
      pricingMode: 'auto',
      fixedPrice: 0,
      enabled: true
    },
    {
      id: 'BOM-016',
      templateId: 'TPL-014',
      grade: 'A',
      name: 'A 级织锦项链',
      productType: '项链',
      materials: [material('ACC-016', true, 1, 1, 1), material('ACC-011', true, 1, 1, 1)],
      scrapCost: 6,
      packagingCost: 4,
      otherFixedCost: 0,
      costScope: '含残片、银托与包装',
      targetMargin: 0.4,
      pricingMode: 'auto',
      fixedPrice: 0,
      enabled: true
    }
  ]

  const skus = [
    {
      id: 'SKU-011',
      name: '小羊织锦外衣',
      productType: '玩偶挂饰',
      cover: sheepPhoto,
      description: '给小羊玩偶缝一件织锦外衣：织片顺着玩偶的身形包过去，头顶和尾巴的羊毛露在外面。\n\n外衣按可缝区域收边，纹样的主花落在背部正中；可以再加一条云纹铃铛围兜。',
      templateId: 'TPL-011',
      comboIds: ['BOM-011', 'BOM-012'],
      salesMode: 'both',
      purchaseUrl: '',
      enabled: true,
      showPrice: true,
      sort: 1
    },
    {
      id: 'SKU-012',
      name: '恩施小土豆织锦围兜',
      productType: '玩偶挂饰',
      cover: potatoPhoto,
      description: '一圈织锦围兜，沿着圆鼓鼓的身子收边，下面垂着红色流苏。\n\n还可以配一顶织锦尖帽，让帽檐和围兜上的花纹彼此呼应。',
      templateId: 'TPL-012',
      comboIds: ['BOM-013', 'BOM-014'],
      salesMode: 'reserve',
      purchaseUrl: '',
      enabled: true,
      showPrice: true,
      sort: 2
    },
    {
      id: 'SKU-013',
      name: '织锦发簪',
      productType: '发簪',
      cover: named('发簪成品图'),
      description: '把一小块织锦嵌进簪头的四叶形托里，簪身保持素色。\n\n织片按簪头的形状收边，纹样虽小，钩角与花心仍然完整。',
      templateId: 'TPL-013',
      comboIds: ['BOM-015'],
      salesMode: 'reserve',
      purchaseUrl: '',
      enabled: true,
      showPrice: true,
      sort: 3
    },
    {
      id: 'SKU-014',
      name: '织锦项链',
      productType: '项链',
      cover: named('项链成品图'),
      description: '把织锦嵌进银托里的贝母位，挂在颈间。\n\n织片按银托的形状收边，四周压一圈暗线固定，凑近能看清纱线的走向。',
      templateId: 'TPL-014',
      comboIds: ['BOM-016'],
      salesMode: 'reserve',
      purchaseUrl: '',
      enabled: true,
      showPrice: true,
      sort: 4
    }
  ]

  const works = [
    ['WRK-001', '小羊', named('小羊 1'), '整件小羊摆件，纹样缝在外衣上。\n\n外衣按玩偶身形收边，纹样的主花落在背部正中。', 'SKU-011'],
    ['WRK-002', '小羊侧面', named('小羊 2'), '同一系列的另一种缝法，耳朵与身子分开收边。\n\n侧面能看清织片是怎么顺着玩偶的弧度包过去的。', 'SKU-011'],
    ['WRK-003', '小羊坐姿', named('小羊 3'), '坐姿更稳，适合作为重生挑战里的旧物对照。\n\n重心压在底部，织片在膝部留出折角，不易起皱。', ''],
    ['WRK-004', '香囊', named('香囊 1'), '可悬挂的香囊，正面留有织片的位置。\n\n收口处用细绳系紧，织片四周压一圈暗线固定。', ''],
    ['WRK-005', '香囊背面', named('香囊 2'), '背面收口清楚，能看见手工缝线。\n\n背面的针脚不藏，正好让人看见这块织片是怎么被缝稳的。', ''],
    ['WRK-006', '恩施小土豆', named('恩施小土豆成品图1'), '圆滚滚的布偶，配上织锦围兜和草帽。\n\n围兜按玩偶身形收边，帽子上的纹样取团花。', 'SKU-012'],
    ['WRK-007', '恩施小土豆组合', named('恩施小土豆成品图2'), '一组三个，体量接近，适合并排陈列。\n\n三只的围兜纹样各不相同，放在一起能看出纹样的搭配。', ''],
    ['WRK-008', '恩施小土豆细节', named('恩施小土豆成品图3'), '近看能分辨织锦围兜和素布的接缝。\n\n接缝处用手缝压边，纱线的走向在光下看得清。', ''],
    ['WRK-009', '手机包', named('手机包'), '翻盖手机包，包盖是一块完整织片。\n\n包盖翻下时纹样朝外，打开后露出素布里衬。', ''],
    ['WRK-010', '单肩包', named('单肩包'), '单肩包包身用织锦做主面。\n\n主面取纹样最完整的一段，背带和底边用素布加固。', ''],
    ['WRK-011', '织锦发簪', named('发簪成品图'), '簪头嵌进一小块织锦，簪身保持素色。\n\n织片按簪头的形状收边，凑近能看清钩角与花心。', 'SKU-013'],
    ['WRK-012', '织锦项链', named('项链成品图'), '银托里嵌进织锦，挂在颈间。\n\n四周压一圈暗线固定，纱线的走向在光下看得清。', 'SKU-014']
  ].map(([id, title, image, caption, skuId], index) => ({
    id,
    title,
    image,
    caption,
    skuId,
    showPrice: false,
    sort: index + 1,
    enabled: true
  }))

  return {
    format: 'xilan-db',
    meta: {
      version: 1,
      spatialVersion: 1,
      orderSeq: 0,
      updatedAt: '',
      // 离线包直接内置完整本地配置：带上已跑完的升级版本号，
      // 新环境首次打开即与本地一致，不再逐项配置。
      productVersion: 4,
      workshopVersion: 1,
      wrapKitVersion: 2,
      rebirthVersion: 1,
      optionalAccessoryVersion: 1,
      hotspotContentVersion: 1,
      hotspotImageVersion: 2,
      copyVersion: 1
    },
    product: {
      gradeRules: {
        version: 'GRD-001',
        levels: [
          { grade: 'A', title: '纹样完整', rule: '主纹清楚、色差小，适合挂饰和需要完整露出图案的小件。' },
          { grade: 'B', title: '局部起伏', rule: '有局部跳线或轻微色差，适合杯垫、卡套和第一次上手。' },
          { grade: 'C', title: '残片重组', rule: '残片特征明显，适合拼贴和重生创作，不要求纹样闭合。' }
        ]
      },
      patterns,
      scraps,
      accessories,
      templates,
      combos,
      skus,
      quotes: []
    },
    exhibition: {
      base: {
        brand: '西兰卡普',
        subtitle: '土家织锦的经纬与再生',
        logo: '',
        hero: pathOf('PAT-002'),
        heroCaption: '凤穿牡丹',
        theme: {
          background: '#F6F2EB',
          primary: '#8F3049',
          secondary: '#285A58',
          accent: '#B98746'
        },
        primaryAction: { label: '进入岁月织史厅', to: '/portal/hall/history' },
        secondaryAction: { label: '动手定制', to: '/portal/diy' },
        welcome: {
          kicker: '土家织锦',
          title: '西兰卡普',
          verse: '经线不断，纬线成花。\n一块铺盖，盖过百年日子。',
          button: '织锦启门 · 入厅参观',
          hint: '五厅漫游 · 纹样定制 · 残片重生'
        },
        featuredPatternIds: ['PAT-002', 'PAT-004', 'PAT-014'],
        featuredSkuIds: ['SKU-011', 'SKU-012', 'SKU-013'],
        footer: '西兰卡普数字化平台 · 土家族织锦'
      },
      map: {
        image: '/assets/halls/hall-map.png',
        width: 1280,
        height: 720,
        spots: [
          { id: 'history', x: 18, y: 30 },
          { id: 'craft', x: 48, y: 22 },
          { id: 'patterns', x: 80, y: 28 },
          { id: 'products', x: 24, y: 72 },
          { id: 'interactive', x: 74, y: 68 }
        ]
      },
      sections: [
        {
          id: 'history',
          numeral: '壹',
          navLabel: '历史',
          title: '岁月织史',
          plaque: '岁月织史厅',
          intro: '从花铺盖到国家级非遗，十二条线索看西兰卡普如何留在生活里。\n\n它先是土家人盖在身上的被面、穿在身上的衣裳、陪嫁的铺盖，后来才成为被记录、被讲述的手艺。卷轴按时间把这些线索串起来，图廊里是可以凑近看的织片。',
          path: '/portal/hall/history',
          enabled: true,
          sort: 1,
          scene: { image: '/assets/halls/hall-history.jpg', width: 1280, height: 720 },
          hotspots: [
            {
              id: 'HZ-H1',
              label: '织史卷轴',
              panel: 'history',
              image: pathOf('HIS-005'),
              body: '十二段织史按时间排在卷轴上：从土家语里“花铺盖”的家常用度，到 2006 年列入国家级非物质文化遗产名录。',
              x: 6, y: 46, w: 34, h: 40
            },
            {
              id: 'HZ-H2',
              label: '非遗光柱',
              panel: 'history',
              image: pathOf('HIS-001'),
              body: '光柱下是 2006 年的节点。土家族织锦技艺列入第一批国家级非物质文化遗产名录之后，它不再只活在织房，也要在公共场合被准确讲述。',
              x: 44, y: 8, w: 14, h: 48
            },
            {
              id: 'HZ-H3',
              label: '壁上织锦',
              panel: 'history',
              image: pathOf('HIS-006'),
              body: '墙上挂的是可以凑近看的织片。经线从机头到机尾不断，色纬只在成花的那一段往返，凑近能看清色块是怎么分段的。',
              x: 76, y: 16, w: 18, h: 38
            }
          ]
        },
        {
          id: 'craft',
          numeral: '贰',
          navLabel: '技艺',
          title: '通经技艺',
          plaque: '通经技艺厅',
          intro: '通经断纬、反面挑织，以及一台织机上真正被手碰到的部位。\n\n这一厅把织造拆成三张展台：斜织机可以逐个点开看部位，通经断纬与反面挑织按步骤拆解，最后用一面对比镜看手工与机织的差别。',
          path: '/portal/hall/craft',
          enabled: true,
          sort: 2,
          scene: { image: '/assets/halls/hall-craft-2.jpg', width: 1280, height: 720 },
          hotspots: [
            {
              id: 'HZ-C1',
              label: '斜织机',
              panel: 'craft',
              image: pathOf('HIS-003'),
              body: '老式斜织机把人的腰和经线连在一起。打开这台织机，可以逐个看经线、纬线和腰部受力三个部位。',
              x: 28, y: 24, w: 40, h: 50
            },
            {
              id: 'HZ-C2',
              label: '彩丝经纬',
              panel: 'craft',
              image: pathOf('HIS-004'),
              body: '经线贯穿全幅，色纬按花部往返：花在哪里，纬就停在哪里。这就是通经断纬。',
              x: 2, y: 44, w: 24, h: 38
            },
            {
              id: 'HZ-C3',
              label: '技法灯箱',
              panel: 'craft',
              image: pathOf('HIS-002'),
              body: '织娘坐在反面挑花，正面暂时是沉默的。等整幅翻过来，花才同时出现。',
              x: 54, y: 12, w: 40, h: 26
            }
          ]
        },
        {
          id: 'patterns',
          numeral: '叁',
          navLabel: '纹样',
          title: '纹样寓意',
          plaque: '纹样寓意厅',
          intro: '先看寓意长卷，再看十五种原纹样，最后看它们被拼起来的样子。\n\n纹样不是装饰，而是把愿望织进布里：凤穿牡丹说富贵，台台虎护孩童，阳雀报春。点开任意一块，都能凑近看纱线怎么走。',
          path: '/portal/hall/patterns',
          enabled: true,
          sort: 3,
          scene: { image: '/assets/halls/hall-pattern-2.jpg', width: 1280, height: 720 },
          hotspots: [
            {
              id: 'HZ-P1',
              label: '寓意长卷',
              panel: 'patterns',
              image: pathOf('MEAN-001'),
              body: '长卷按寓意排开纹样：凤穿牡丹说吉祥富贵，台台虎护孩童，阳雀报春，石毕纹钩钩相扣。',
              x: 34, y: 26, w: 32, h: 34
            },
            {
              id: 'HZ-P2',
              label: '原纹样',
              panel: 'patterns',
              image: pathOf('PAT-002'),
              body: '十五种原纹样逐一陈列，每一种都标了尺寸和适合的品级，可以凑近看纱线怎么走。',
              x: 1, y: 18, w: 18, h: 42
            },
            {
              id: 'HZ-P3',
              label: '拼接纹样',
              panel: 'patterns',
              image: pathOf('SPL-006'),
              body: '把两种纹样接成一块新布面，钩与钩要相扣，边角留出缝份。',
              x: 62, y: 54, w: 32, h: 30
            }
          ]
        },
        {
          id: 'products',
          numeral: '肆',
          navLabel: '产品',
          title: '锦物定制',
          plaque: '锦物定制厅',
          intro: '成品陈列和可以当场改纹样的小件，放在同一面墙上。\n\n左边是做好的锦物：小羊、小土豆、发簪和项链；右边是定制台，可以挑纹样、换等级，当场看效果。',
          path: '/portal/hall/products',
          enabled: true,
          sort: 4,
          scene: { image: '/assets/halls/hall-product-2.jpg', width: 1280, height: 720 },
          hotspots: [
            { id: 'HZ-D1', label: '锦物展柜', panel: 'products', image: pathOf('PRD-001'), body: '展柜里是已经做好的小件：小羊、小土豆、发簪和项链，每件都能在定制台换成别的纹样。', x: 2, y: 40, w: 50, h: 44 },
            { id: 'HZ-D2', label: '定制台', panel: 'products', to: '/portal/diy', image: pathOf('PRD-014'), body: '', x: 54, y: 36, w: 40, h: 44 }
          ]
        },
        {
          id: 'interactive',
          numeral: '伍',
          navLabel: '互动',
          title: '织趣礼遇',
          plaque: '织趣礼遇厅',
          intro: '拼一块纹样，或答几道织造的问题，领取展厅礼遇券。\n\n拼图把打乱的纹样格拼回原位，问答考的是刚刚看过的织造常识；完成任一项，就能领一张到店可用的礼遇券。',
          path: '/portal/hall/interactive',
          enabled: true,
          sort: 5,
          scene: { image: '/assets/halls/hall-interactive.jpg', width: 1280, height: 720 },
          hotspots: [
            { id: 'HZ-I1', label: '纹样拼图', panel: 'interactive', image: pathOf('PAT-001'), body: '把打乱的纹样格拼回原位。拼图归位后，可以领取展厅互动券。', x: 6, y: 50, w: 52, h: 38 },
            { id: 'HZ-I2', label: '礼遇兑换', panel: 'interactive', image: named('香囊成品图1'), body: '答对四道织造问题，或完成拼图，就能领一张展厅互动券，到店定制时出示抵扣。', x: 62, y: 26, w: 28, h: 42 },
            { id: 'HZ-I3', label: '残片重生', panel: 'interactive', to: '/portal/rebirth', image: named('背景图1'), body: '', x: 2, y: 28, w: 28, h: 24 }
          ]
        }
      ],
      historyItems: historyCopy.map(([title, body, milestone], index) => ({
        id: `HIS-${String(index + 1).padStart(3, '0')}`,
        assetId: `HIS-${String(index + 1).padStart(3, '0')}`,
        image: pathOf(`HIS-${String(index + 1).padStart(3, '0')}`),
        title,
        body,
        year: milestone ? '2006' : '',
        milestone: !!milestone,
        source: '西兰卡普展陈文稿',
        sort: index + 1,
        enabled: true
      })),
      craft: {
        intro: '西兰卡普的难度不在机子多大，而在经线不断、纬线只在该开花的地方停住，并且人始终坐在反面。\n\n一幅锦从整经到落机，要经过数纱、挑经、断纬、打纬几道来回。织娘看不见正面的花，只能凭手里的纱数和心里的图稿，把色纬一段一段送到位。\n\n所以这门手艺的判断力长在手上：花心偏一格、钩角松一针，正面翻过来才看得出来。下面三张展台，分别从织机、经纬和手工与机织的差别，把这套做法拆开看。',
        topics: [
          {
            id: 'CRAFT-01',
            title: '通经断纬',
            intro: '经线贯穿全幅，色纬按花部往返。花在哪里，纬就停在哪里。\n\n这是西兰卡普区别于其他织锦的核心做法：花纹不是印上去的，也不是整幅换色，而是靠色纬在局部一段一段织出来的。',
            steps: [
              { title: '整经', body: '经线从机头牵到机尾，保持连续、张力均匀。\n\n整经是整幅锦的地基：根数数错，后面每一格都会错；张力不匀，织到一半就会起皱。' },
              { title: '数纱', body: '按纹样记下每一段色纬要盖住的纱数。\n\n织娘心里有一张格子图：这一格是花心，那一格是钩角，各要压几根经、留几根底经，都得在手上数清楚。' },
              { title: '断纬', body: '色纬只在成纹区域来回，不穿过整个门幅。\n\n到花边就折返，换下一种颜色接着织。颜色与颜色之间靠底经隔开，纹样的边界因此干净利落。' },
              { title: '打纬', body: '用打纬刀把色纬拍实，花纹才立得住。\n\n打纬的力道要匀：太轻，色纬浮在表面；太重，经线被压得变形。每打一次，花纹就更实一分。' }
            ]
          },
          {
            id: 'CRAFT-02',
            title: '反面挑织',
            intro: '织娘面对的是反面。正面的花，要等心里的纱数没有错，才会同时显出来。\n\n这是西兰卡普最难被一眼看懂的地方：做的人看不见成品，只能靠手感和记忆校对。一幅锦织到一半时，正面还只是零散的色块。',
            steps: [
              { title: '坐到反面', body: '人在织机背面，看见的是经线的挑压，不是完成的花。\n\n正面的花此刻是“反的”：织娘要靠手感的顺序，在脑子里把它翻过来。' },
              { title: '依稿挑经', body: '按口传或图稿挑起该垫色纬的经线。\n\n很多纹样没有先画在纸上，靠的是口传心授和一遍遍重复的纱数。挑错一根，花就错一格。' },
              { title: '分段成花', body: '一种颜色织完，再换下一种，花是分区长出来的。\n\n所以花纹不是一次成像，而是随着换色一段一段补齐；看反面，像看一幅正在拼的图。' },
              { title: '翻面核对', body: '一段落成后翻到正面，核对花心、钩角有没有偏。\n\n这是整道工序里唯一能“看见结果”的时刻，也是最考验人的一关：偏了就得拆掉重来。' }
            ]
          }
        ],
        loom: {
          image: pathOf('HIS-005'),
          hotspots: [
            {
              id: 'HS-001',
              x: 48,
              y: 36,
              title: '经线',
              body: '从机头拉到机尾的纵向纱线，整幅织造过程中一根也不许断。\n\n经线是这幅锦的骨架：它决定门幅的宽窄，也决定花纹能站多稳。整经时张力要均匀，哪一根松了，织到后面就会起皱、花位跟着走样。\n\n因为经线贯穿全幅、始终不断，花纹只能靠纬线来分段——这就是“通经断纬”里“通经”的由来。',
              points: ['贯穿全幅，织造全程不断', '决定门幅宽窄与花位稳定', '张力不匀会起皱、花位走样']
            },
            {
              id: 'HS-002',
              x: 62,
              y: 58,
              title: '纬线',
              body: '横向穿行的色纱。织到花纹边缘就折返，不穿过整个门幅，所以叫断纬。\n\n一种颜色只负责它该出现的那几格，织完这一段就停下来，换下一种颜色接着织。底部的经线始终露在外面，纹样的边界因此格外清楚。\n\n断纬让同一幅锦上可以并置多种颜色而不互相干扰，代价是每一段都要重新数纱、重新起头。',
              points: ['到花边折返，不穿过整个门幅', '一种颜色只织它该在的那一段', '换色要重新数纱、重新起头']
            },
            {
              id: 'HS-003',
              x: 30,
              y: 62,
              title: '腰部受力',
              body: '斜织机把经线的张力交到织娘腰上，人就成了机架的一部分。\n\n经线一头系在机头，另一头靠腰间的织带绷住。织娘要一边稳住这根弦，一边腾出手挑经、投纬、打纬；身体稍一松，经线就塌，花位跟着乱。\n\n这种“以身为机”的做法，是老式斜织机最特别的地方：力度在身体上，花纹在数纱里，一幅锦往往要坐上很多天。',
              points: ['经线张力靠腰间的织带绷住', '身体一松，经线就塌、花位就乱', '一幅锦常常要坐上很多天']
            }
          ]
        },
        compare: {
          handTitle: '手工挑织',
          handBody: '一块花要数纱、挑经、断纬、打纬，四道来回全靠一双手。速度慢，钩角和色块的边界由手决定，每一幅的呼吸都不完全一样。\n\n手工织出来的布面有轻微的起伏，色纱之间留着人手的力道；同一款纹样织两遍，也找不出完全相同的两块。\n\n它省不下时间，却把判断留在了现场：花纹怎么走、颜色何时停，都是织娘当下决定的。',
          handImage: pathOf('HIS-004'),
          machineTitle: '机织',
          machineBody: '机器能把纹样重复得更稳、更快，适合成匹生产。同一款花可以连续织出几十米，尺寸和颜色都保持一致。\n\n它省下的是时间，留不住的是挑花时那一点临时的判断：机器按固定的程序走，不会因为花心偏了一格就停下来重数。\n\n机织锦更适合做量产的日用与礼品，手工挑织则适合需要“这一幅只属于这一幅”的场合。',
          machineImage: pathOf('HIS-008')
        },
        video: {
          enabled: true,
          src: named('AI拼接视频'),
          poster: pathOf('PAT-014'),
          caption: '纹样如何被重新接到一件旧物上。'
        }
      },
      mediaNotes: {},
      uploads: [],
      patternDisplay: {
        meaningIds: ['MEAN-001', 'MEAN-002', 'MEAN-003', 'MEAN-004', 'MEAN-005', 'MEAN-006'],
        featuredIds: ['PAT-002', 'PAT-004', 'PAT-014', 'PAT-008'],
        items: assetCatalog.patterns.map((asset) => ({
          patternId: asset.id,
          enabled: true,
          shortCopy: MEANINGS[asset.id],
          touch: asset.id === 'PAT-004' || asset.id === 'PAT-014' || asset.id === 'PAT-002' ? '适合上手触摸边缘' : '以观看为主',
          sort: Number(asset.id.slice(4))
        })),
        splicingIds: assetCatalog.splicing.map((item) => item.id),
        splicingFeaturedIds: assetCatalog.splicing.slice(0, 8).map((item) => item.id)
      },
      productDisplay: {
        skuIds: ['SKU-011', 'SKU-012', 'SKU-013', 'SKU-014'],
        works
      },
      games: {
        puzzle: {
          id: 'GAME-001',
          title: '纹样拼图',
          patternId: 'PAT-001',
          grid: 3,
          rewardCopy: '拼图归位。这块八瓣花又完整了。',
          enabled: true
        },
        quiz: {
          id: 'GAME-002',
          title: '织造问答',
          passCount: 4,
          enabled: true,
          questions: [
            {
              id: 'Q-001',
              question: '西兰卡普最核心的织法是哪一种？',
              options: ['通经断纬', '缂丝通纬', '平纹连纬'],
              answer: 0,
              explanation: '经线贯穿，色纬在花部折返，称为通经断纬。'
            },
            {
              id: 'Q-002',
              question: '织娘挑花时，人通常坐在哪一面？',
              options: ['正面', '反面', '机侧看完成稿'],
              answer: 1,
              explanation: '传统是反面挑织，正面的花要等翻面才同时看见。'
            },
            {
              id: 'Q-003',
              question: '土家族织锦技艺哪一年列入国家级非物质文化遗产名录？',
              options: ['1998 年', '2006 年', '2014 年'],
              answer: 1,
              explanation: '2006 年，土家族织锦技艺列入第一批国家级非物质文化遗产名录。'
            },
            {
              id: 'Q-004',
              question: '西兰卡普是哪个民族的织锦？',
              options: ['苗族', '土家族', '侗族'],
              answer: 1,
              explanation: '西兰卡普是土家族织锦，土家语里有“花铺盖”的意思。'
            },
            {
              id: 'Q-005',
              question: '阳雀花纹常被用来表达什么？',
              options: ['报春与新生', '军阵与威仪', '海浪与远航'],
              answer: 0,
              explanation: '阳雀报春，纹样里放着对新生和时节的期待。'
            }
          ]
        }
      },
      coupon: {
        id: 'CPN-001',
        name: '展厅互动券',
        amount: 10,
        threshold: 99,
        validFrom: '2026-01-01',
        validTo: '2026-12-31',
        claimCondition: '完成本场拼图，或织造问答达到过关题数',
        limitCount: 1,
        notice: '每人每场可领一张。预约到店定制时出示即可抵扣。'
      },
      popup: {
        enabled: true,
        delaySeconds: 8,
        frequency: 'once_per_session',
        title: '动手之后，有一张礼遇券',
        body: '完成纹样拼图，或答对织造问答，即可领取展厅互动券。规则以互动区公示为准。',
        actionLabel: '去互动区',
        actionTo: '/portal/hall/interactive?spot=HZ-I1'
      },
      rebirth: {
        opening: {
          title: '一块残片，正在等待它的第二次生命。',
          body: '暗处有一批从织机上退下来的纹样。抽到哪一块，就带它去找一件旧物。',
          button: '点击解救残片',
          background: named('背景图1')
        },
        draw: {
          title: '抽一块属于这次的残片',
          button: '带它去重生',
          redraw: '再抽一块',
          fragments: REBIRTH_FRAGMENTS
        },
        bases: [
          // fit：这块旧物有贴合素材，残片会跟着器物曲面走并被可缝区域裁切；
          // center / piece 是残片的默认落点与默认大小（图片百分比）。
          { id: 'BASE-001', name: '小羊', image: named('小羊原件'), finalImage: sheepPhoto, coatImage: scraps[0].image, region: { x: 36, y: 40, width: 36, height: 38 }, wrapKit: 'sheep', wrap: templates[0].wrap, fit: { ...FIT.小羊, center: { x: 51.44, y: 54.82 }, piece: 62 } },
          { id: 'BASE-002', name: '香囊', image: named('香囊原件'), finalImage: named('香囊成品图1'), region: { x: 32, y: 28, width: 36, height: 42 }, wrapKit: 'sachet', wrap: { center: { x: 49, y: 46 }, extent: { width: 41, height: 24 }, aspect: 370 / 620 } },
          { id: 'BASE-003', name: '恩施小土豆', image: potatoBlank, finalImage: potatoPhoto, region: { x: 30, y: 26, width: 40, height: 42 }, wrapKit: 'potato', wrap: potatoWrap, fit: { ...FIT.小土豆, center: { x: 50.53, y: 82.97 }, piece: 34 } },
          { id: 'BASE-004', name: '手机包', image: named('手机包原件'), finalImage: named('手机包成品图'), region: { x: 30, y: 32, width: 40, height: 36 }, wrapKit: 'phone', wrap: { center: { x: 57, y: 59 }, extent: { width: 68, height: 64 }, aspect: 390 / 408 } },
          { id: 'BASE-005', name: '单肩包', image: named('单肩包原件'), finalImage: named('单肩包成品图'), region: { x: 26, y: 28, width: 48, height: 44 }, wrapKit: 'tote', wrap: { center: { x: 49.91, y: 70.71 }, extent: { width: 69.45, height: 46.07 } , aspect: 0.779 } },
        ],
        stitch: {
          title: '把它缝回去',
          button: '生成我的重生作品'
        },
        poster: {
          slogan: '不完美，才够特别',
          guideCopy: '扫码抽同款西兰卡普织片DIY手作，亲手完成你的重生作品。',
          qrSrc: '',
          frame: named('条框1'),
          linkLabel: '西兰卡普展厅',
          link: '',
          buyLink: '',
          shareText: '我用一块西兰卡普残片完成了重生，你也来抽一块试试。'
        }
      }
    }
  }
}
