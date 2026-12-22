<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { resolveAssetUrl } from '../utils/assetUrl.js'
import { fitContour } from '../data/fitContours.js'
import { buildReliefAlpha, createFitContext, drawFittedFlatPatch, drawFittedPatch, fitContains, toAlphaCanvas } from '../engine/fitPatch.js'
import { loadWrapKit, modelMaps, paintContour, renderWrap } from '../engine/wrapKit.js'
import {
  bilinearPoint,
  canvasToPng,
  clamp,
  clampLayerToFace,
  drawAccessoryLayer,
  drawContain,
  drawLayer,
  drawSurfaceLayer,
  faceFrame,
  hitLayer,
  loadImage,
  quadBBox,
  quadUv,
  reboundLayer,
  renderComposite
} from '../engine/spliceCanvas.js'

const props = defineProps({
  baseSrc: { type: String, default: '' },
  /** 织物面四角（图片百分比，[左上,右上,右下,左下]）。给了就走「缝在面上」的渲染。 */
  quad: { type: Array, default: null },
  region: { type: Object, default: () => ({ x: 20, y: 20, width: 60, height: 60 }) },
  layers: { type: Array, default: () => [] },
  limits: {
    type: Object,
    default: () => ({ rotMin: -30, rotMax: 30, scaleMin: 0.5, scaleMax: 1.5 })
  },
  readonly: { type: Boolean, default: false },
  showRegion: { type: Boolean, default: true },
  guides: { type: Boolean, default: false },
  surfaceLabel: { type: String, default: '织物面' },
  /** 暗室色调：黑曜石底 + 鎏金允许区 + 朱砂越界提示。只影响画布上的辅助线与底色，不碰校验与合成。 */
  dark: { type: Boolean, default: false },
  /** 可选色调覆盖（后台试拼预览传入当前展厅主色/鎏金），不传则沿用前台读取 --m-* 的旧逻辑。 */
  tone: { type: Object, default: null },
  /** 安全区（允许区）辅助线开关。默认开，保持各页面现状。 */
  safeArea: { type: Boolean, default: true },
  /**
   * 贴合素材：{ mask, depth, contour, bulge, shade }。
   * 给了就走「织片跟着器物曲面走」的渲染——按遮罩裁成器物上能缝的形状，沿轮廓走缝线。
   * contour 可以是轮廓名（见 fitContours.js）或直接的 { lines } 数据。
   */
  fit: { type: Object, default: null },
  /**
   * 包裹式贴合套件 id（public/assets/products/wrap/<id>/）。给了就走「整块布裹在器物上」的渲染：
   * 织片在布面坐标里摆放，渲染时按 UV 场采样到器物表面，明暗乘回，配件与绣线盖在最上层。
   * 与 fit 同时存在时以 wrapKit 为准。
   */
  wrapKit: { type: String, default: '' },
  detail: { type: Boolean, default: false }
})
const emit = defineEmits(['update:layers', 'select', 'ready', 'history', 'reject', 'drop'])

const canvasRef = ref(null)
const local = ref([])
const selectedId = ref('')
const rejected = ref(false)
const renderError = ref('')
const imageCache = new Map()
const baseImage = ref(null)
const fitContext = ref(null)
/** 包裹式贴合套件（加载好的） */
const wrap = ref(null)
/** 主体轮廓（抠图）：底图按它裁成器物本身，器物外的白色背景不露在暗场里 */
const fitAlpha = ref(null)
const view = ref(null)
const cssSize = ref({ w: 600, h: 460 })
let drag = null
let drawSeq = 0
let past = []
let future = []
let rejectTimer = 0
let lastRejectEmit = 0
let resizeObserver = null

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

/* ---------------- 色调 ---------------- */

const LIGHT_TONE = {
  bg: '#f7f2e8',
  bgDeep: '#f3ede3',
  guide: 'rgba(122, 92, 58, 0.3)',
  corner: 'rgba(143, 48, 73, 0.42)',
  grid: 'rgba(90, 74, 56, 0.14)',
  select: 'rgba(40, 90, 88, 0.85)',
  stem: 'rgba(40, 90, 88, 0.6)',
  handleFill: '#ffffff',
  handleStroke: '#285a58',
  rotateFill: '#285a58',
  region: '#B98746',
  rejected: '#8F3049',
  vignette: ''
}

function hexToRgb(hex) {
  const value = String(hex || '').trim().replace('#', '')
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value
  if (full.length !== 6) return null
  const n = Number.parseInt(full, 16)
  if (Number.isNaN(n)) return null
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function alpha(hex, a) {
  const rgb = hexToRgb(hex)
  return rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})` : hex
}

/** 暗室色调跟着后台主题走：优先用显式传入的 tone，其次读 data-museum / .portal-root 上的 --m-*。 */
function readTone() {
  if (!props.dark) return LIGHT_TONE
  const host = canvasRef.value?.closest?.('[data-museum="1"]') || document.querySelector('.portal-root')
  const style = host ? window.getComputedStyle(host) : null
  const pick = (name, fallback) => (style?.getPropertyValue(name) || '').trim() || fallback
  const provided = props.tone || {}
  const gold = (typeof provided.gold === 'string' && provided.gold.trim()) || pick('--m-gold', '#d9b26f')
  const crimson = (typeof provided.crimson === 'string' && provided.crimson.trim()) || pick('--m-crimson', '#a62c3b')
  return {
    bg: '#0d0b09',
    bgDeep: '#120f0c',
    guide: alpha(gold, 0.62),
    corner: alpha(gold, 0.95),
    grid: alpha(gold, 0.13),
    select: alpha(gold, 0.92),
    stem: alpha(gold, 0.6),
    handleFill: '#17130f',
    handleStroke: gold,
    rotateFill: gold,
    region: gold,
    rejected: crimson,
    vignette: 0.68
  }
}

/** 底图像素 → 画布像素。贴合渲染整张在底图坐标系里做，最后按这个换算贴上去。 */
function baseToScreen() {
  const base = baseImage.value
  const { w, h } = cssSize.value
  if (!base) return { s: 1, tx: 0, ty: 0 }
  if (!view.value) {
    const s = Math.min(w / base.width, h / base.height)
    return { s, tx: (w - base.width * s) / 2, ty: (h - base.height * s) / 2 }
  }
  const v = view.value
  const s = w / (v.w * base.width)
  return { s, tx: -v.x * base.width * s, ty: -v.y * base.height * s }
}

/** 载入遮罩/深度，生成贴合上下文。素材没给或加载失败就退回普通的面贴图。 */
async function buildFit() {
  // 包裹模式的贴合上下文与主体轮廓都由套件给，别被旧式贴合素材的监听清掉
  if (props.wrapKit) return
  fitContext.value = null
  fitAlpha.value = null
  const fit = props.fit
  if (!fit?.mask || !baseImage.value) return
  const mask = await cached(fit.mask)
  const depth = fit.depth ? await cached(fit.depth) : null
  const alpha = fit.alpha ? await cached(fit.alpha) : null
  if (!mask) return
  const contour = typeof fit.contour === 'string' ? fitContour(fit.contour) : fit.contour
  fitContext.value = createFitContext({
    baseImage: baseImage.value,
    maskImage: mask,
    depthImage: depth,
    contour,
    bulge: fit.bulge,
    shade: fit.shade
  })
  fitAlpha.value = toAlphaCanvas(alpha)
}

/** 织片中心必须落在可缝区域里：越界就沿「落点 → 区域中心」退到最近的合法位置。 */
function clampToFit(layer) {
  const fit = fitContext.value
  if (!fit || !props.quad) return { layer, blocked: false }
  const point = bilinearPoint(props.quad, layer.u, layer.v)
  if (fitContains(fit, point.x, point.y)) return { layer, blocked: false }
  const center = { x: (fit.center.x / fit.bw) * 100, y: (fit.center.y / fit.bh) * 100 }
  let low = 0
  let high = 1
  let best = null
  for (let i = 0; i < 12; i += 1) {
    const mid = (low + high) / 2
    const sample = {
      x: point.x + (center.x - point.x) * mid,
      y: point.y + (center.y - point.y) * mid
    }
    if (fitContains(fit, sample.x, sample.y)) {
      best = sample
      high = mid
    } else {
      low = mid
    }
  }
  if (!best) return { layer, blocked: true }
  const uv = quadUv(props.quad, best)
  return { layer: { ...layer, u: uv.u, v: uv.v }, blocked: true }
}

/** 贴合模式下，把织片约束成「面内 + 中心落在可缝区域里」。 */
function settleSurfaceLayer(next) {
  const inFace = clampLayerToFace(next, props.quad)
  const fitted = clampToFit(inFace)
  return { layer: fitted.layer, blocked: Math.abs(inFace.w - next.w) > 1e-4 || fitted.blocked }
}

/** 平面模型（没有织物面四角）的同一套约束：残片中心必须落在可缝区域里。 */
function settleFlatLayer(next) {
  if (wrap.value) {
    const bounds = wrap.value.extent
    const horizontal = clamp(next.x, bounds.x, bounds.x + bounds.width)
    const vertical = clamp(next.y, bounds.y, bounds.y + bounds.height)
    return { layer: { ...next, x: horizontal, y: vertical }, blocked: false }
  }
  const fit = fitContext.value
  if (!fit) return { layer: next, blocked: false }
  if (fitContains(fit, next.x, next.y)) return { layer: next, blocked: false }
  const center = { x: (fit.center.x / fit.bw) * 100, y: (fit.center.y / fit.bh) * 100 }
  let low = 0
  let high = 1
  let best = null
  for (let i = 0; i < 12; i += 1) {
    const mid = (low + high) / 2
    const sample = { x: next.x + (center.x - next.x) * mid, y: next.y + (center.y - next.y) * mid }
    if (fitContains(fit, sample.x, sample.y)) {
      best = sample
      high = mid
    } else {
      low = mid
    }
  }
  if (!best) return { layer: next, blocked: true }
  return { layer: { ...next, x: best.x, y: best.y }, blocked: true }
}

function notifyHistory() {
  emit('history', { past: past.length, future: future.length })
}

async function cached(src) {
  if (!src) return null
  const url = await resolveAssetUrl(src)
  if (!url) return null
  if (imageCache.has(url)) return imageCache.get(url)
  try {
    const image = await loadImage(url)
    imageCache.set(url, image)
    return image
  } catch {
    return null
  }
}

function remember() {
  past.push(clone(local.value))
  if (past.length > 12) past.shift()
  future = []
  notifyHistory()
}

function commit() {
  emit('update:layers', clone(local.value))
}

function undo() {
  if (!past.length) return
  future.push(clone(local.value))
  restoreLayers(past.pop())
  commit()
  notifyHistory()
  draw()
}

function redo() {
  if (!future.length) return
  past.push(clone(local.value))
  restoreLayers(future.pop())
  commit()
  notifyHistory()
  draw()
}

function restoreLayers(snapshot) {
  const accessories = local.value.filter(layer => layer.kind === 'accessory')
  local.value = [...snapshot.filter(layer => layer.kind !== 'accessory'), ...accessories]
}

function clearSelection() {
  if (!selectedId.value) return
  selectedId.value = ''
  emit('select', null)
  draw()
}

/* ---------------- 视口与坐标 ---------------- */

/** 织物面模式下把镜头推到织物面上，产品不会缩在画面一角。 */
function measureView() {
  const image = baseImage.value
  const { w, h } = cssSize.value
  const hasQuad = !!props.quad && props.quad.length === 4
  // 贴合素材可以指定取景框：发簪的可缝区域太小，只框它会糊；小土豆的帽子在可缝区域之外
  const whole = wrap.value && !props.detail
  const bbox = whole ? { x: 0, y: 0, width: 100, height: 100 } : props.fit?.view || wrap.value?.extent || fitContext.value?.box || (hasQuad ? quadBBox(props.quad) : null)
  if (!image || !bbox || !w || !h) {
    view.value = null
    return
  }
  const bw = bbox.width / 100
  const bh = bbox.height / 100
  const cx = (bbox.x + bbox.width / 2) / 100
  const cy = (bbox.y + bbox.height / 2) / 100
  const ratio = (w / h) * (image.height / image.width) // 目标 view.w / view.h
  // 目标：把可缝区域放大铺满画布，但先各自夹到图片范围内。
  // 包裹模式的底图是器物照片，放大倍数收一点，四周多留些器物，照片本身的像素才够用
  const zoom = wrap.value ? 1.52 : 1.62
  let vw = whole ? 1.06 : Math.min(1, bw * zoom)
  let vh = whole ? 1.06 : Math.min(1, bh * zoom)
  // 再按画布比例对齐。另一侧因此超出图片时不必裁掉：视图可以比图片大，
  // 多出来的部分露出画布底色，底图绝不被拉变形
  if (vw / vh > ratio) vh = vw / ratio
  else vw = vh * ratio
  let x = cx - vw / 2
  let y = cy - vh / 2
  if (vw <= 1) x = clamp(x, 0, 1 - vw)
  if (vh <= 1) y = clamp(y, 0, 1 - vh)
  view.value = { x, y, w: vw, h: vh }
}

function project(pct) {
  const { w, h } = cssSize.value
  const image = baseImage.value
  if (!image) return { x: 0, y: 0 }
  if (!view.value) {
    const s = Math.min(w / image.width, h / image.height)
    const ox = (w - image.width * s) / 2
    const oy = (h - image.height * s) / 2
    return { x: ox + (pct.x / 100) * image.width * s, y: oy + (pct.y / 100) * image.height * s }
  }
  return {
    x: ((pct.x / 100 - view.value.x) / view.value.w) * w,
    y: ((pct.y / 100 - view.value.y) / view.value.h) * h
  }
}

function unproject(clientX, clientY) {
  const canvas = canvasRef.value
  const rect = canvas.getBoundingClientRect()
  const { w, h } = cssSize.value
  const px = clientX - rect.left
  const py = clientY - rect.top
  const image = baseImage.value
  if (!image) return { x: 50, y: 50 }
  if (!view.value) {
    const s = Math.min(w / image.width, h / image.height)
    const ox = (w - image.width * s) / 2
    const oy = (h - image.height * s) / 2
    return { x: ((px - ox) / s / image.width) * 100, y: ((py - oy) / s / image.height) * 100 }
  }
  return {
    x: (view.value.x + (px / w) * view.value.w) * 100,
    y: (view.value.y + (py / h) * view.value.h) * 100
  }
}

function quadPx() {
  return (props.quad || []).map((p) => project(p))
}

/** 百分比点 → 织物面的仿射坐标（u,v）。 */
function faceUv(pct) {
  const f = faceFrame(props.quad.map((p) => p))
  const dx = pct.x - f.o.x
  const dy = pct.y - f.o.y
  const det = f.ex.x * f.ey.y - f.ex.y * f.ey.x || 1
  return {
    u: (dx * f.ey.y - dy * f.ey.x) / det,
    v: (dy * f.ex.x - dx * f.ex.y) / det
  }
}

function sizePct(pct) {
  const a = project({ x: 0, y: 0 })
  const b = project({ x: pct.x, y: pct.y })
  return { x: Math.abs(b.x - a.x), y: Math.abs(b.y - a.y) }
}

/** 面坐标 → 屏幕像素 */
function faceToPx(u, v) {
  const q = quadPx()
  if (!q.length) return { x: 0, y: 0 }
  return bilinearPoint(q, u, v)
}

/* ---------------- 绘制 ---------------- */

function handlePoints(layer) {
  if (isSurface(layer) && props.quad) {
    const corners = surfaceCorners(layer)
    const rad = ((layer.rotation || 0) * Math.PI) / 180
    const center = faceToPx(layer.u, layer.v)
    const topMid = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 }
    const lift = 26
    const dir = { x: Math.sin(rad), y: -Math.cos(rad) }
    return [
      ...corners.map((p, i) => ({ ...p, type: 'scale', corner: i })),
      { x: topMid.x + dir.x * lift, y: topMid.y + dir.y * lift, type: 'rotate', corner: -1, anchor: topMid, center }
    ]
  }
  const rad = ((Number(layer.rotation) || 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const c = project({ x: layer.x, y: layer.y })
  const size = sizePct({ x: layer.width, y: layer.height })
  const hw = wrap.value ? Math.min(size.x / 2, cssSize.value.w * .33) : size.x / 2
  const hh = wrap.value ? Math.min(size.y / 2, cssSize.value.h * .32) : size.y / 2
  const pts = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh]
  ].map(([x, y], i) => ({
    x: c.x + x * cos - y * sin,
    y: c.y + x * sin + y * cos,
    type: 'scale',
    corner: i
  }))
  const lift = 26
  pts.push({
    x: c.x + Math.sin(rad) * (hh + lift) * 1,
    y: c.y - Math.cos(rad) * (hh + lift),
    type: 'rotate',
    corner: -1,
    anchor: { x: c.x + Math.sin(rad) * hh, y: c.y - Math.cos(rad) * hh },
    center: c
  })
  return pts
}

function isSurface(layer) {
  return layer?.kind === 'pattern' && props.quad && layer.u != null
}

function surfaceCorners(layer) {
  const rad = ((layer.rotation || 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const hw = (layer.w || 0.4) / 2
  const hh = (layer.h || 0.4) / 2
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh]
  ].map(([x, y]) => faceToPx(layer.u + x * cos - y * sin, layer.v + x * sin + y * cos))
}

function drawGuides(ctx, tone) {
  if (props.readonly || !props.safeArea) return
  if (fitContext.value) return drawFitGuides(ctx, tone)
  if (!props.quad || props.quad.length < 4) return
  const q = quadPx()
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(q[0].x, q[0].y)
  for (let i = 1; i < q.length; i += 1) ctx.lineTo(q[i].x, q[i].y)
  ctx.closePath()
  if (rejected.value) {
    // 越界：朱砂柔光描边 + 面内淡红，提示「这里放不下」
    ctx.save()
    ctx.shadowColor = tone.rejected
    ctx.shadowBlur = 22
    ctx.fillStyle = alpha(tone.rejected, 0.1)
    ctx.fill()
    ctx.strokeStyle = tone.rejected
    ctx.lineWidth = 2.2
    ctx.stroke()
    ctx.restore()
  }
  ctx.setLineDash([5, 6])
  ctx.lineWidth = 1
  ctx.strokeStyle = tone.guide
  ctx.stroke()
  // 四角刻线
  ctx.setLineDash([])
  ctx.strokeStyle = tone.corner
  ctx.lineWidth = 1.6
  for (const p of q) {
    ctx.beginPath()
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2)
    ctx.stroke()
  }
  // 经纬参考线
  ctx.setLineDash([2, 7])
  ctx.strokeStyle = tone.grid
  ctx.lineWidth = 1
  for (let i = 1; i < 4; i += 1) {
    const t = i / 4
    const a = bilinearPoint(q, t, 0)
    const b = bilinearPoint(q, t, 1)
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    const c = bilinearPoint(q, 0, t)
    const d = bilinearPoint(q, 1, t)
    ctx.beginPath()
    ctx.moveTo(c.x, c.y)
    ctx.lineTo(d.x, d.y)
    ctx.stroke()
  }
  ctx.restore()
}

/** 贴合模式的辅助线：直接描可缝区域轮廓，织片就是照着这条线缝的。 */
function drawFitGuides(ctx, tone) {
  const fit = fitContext.value
  const t = baseToScreen()
  ctx.save()
  ctx.translate(t.tx, t.ty)
  ctx.scale(t.s, t.s)
  ctx.beginPath()
  for (const line of fit.lines) {
    if (line.length < 2) continue
    ctx.moveTo(line[0].x, line[0].y)
    for (let i = 1; i < line.length; i += 1) ctx.lineTo(line[i].x, line[i].y)
    ctx.closePath()
  }
  if (rejected.value) {
    ctx.save()
    ctx.shadowColor = tone.rejected
    ctx.shadowBlur = 18
    ctx.fillStyle = alpha(tone.rejected, 0.1)
    ctx.fill()
    ctx.strokeStyle = tone.rejected
    ctx.lineWidth = 2.2 / t.s
    ctx.stroke()
    ctx.restore()
  }
  ctx.setLineDash([5 / t.s, 6 / t.s])
  ctx.lineWidth = 1 / t.s
  ctx.strokeStyle = tone.guide
  ctx.stroke()
  ctx.restore()
}

function drawSelection(ctx, layer, tone) {
  const pts = handlePoints(layer)
  const corners = pts.filter((p) => p.type === 'scale')
  const rot = pts.find((p) => p.type === 'rotate')
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(corners[0].x, corners[0].y)
  for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y)
  ctx.closePath()
  if (rejected.value) {
    ctx.shadowColor = tone.rejected
    ctx.shadowBlur = 16
  }
  ctx.strokeStyle = rejected.value ? alpha(tone.rejected, 0.95) : tone.select
  ctx.lineWidth = 1.6
  ctx.setLineDash([5, 4])
  ctx.stroke()
  ctx.shadowBlur = 0
  if (rot) {
    ctx.beginPath()
    ctx.moveTo(rot.anchor.x, rot.anchor.y)
    ctx.lineTo(rot.x, rot.y)
    ctx.setLineDash([])
    ctx.strokeStyle = tone.stem
    ctx.stroke()
  }
  ctx.setLineDash([])
  for (const p of pts) {
    ctx.beginPath()
    ctx.fillStyle = p.type === 'rotate' ? tone.rotateFill : tone.handleFill
    ctx.strokeStyle = tone.handleStroke
    ctx.lineWidth = 1.5
    ctx.arc(p.x, p.y, p.type === 'rotate' ? 6.5 : 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

/** 暗室聚光：把视线收在织物面上。面内保持原色，面外（产品照的背景）压暗成暗室。 */
function drawSpotlight(ctx, w, h, tone) {
  let cx = w / 2
  let cy = h * 0.48
  let inner = Math.min(w, h) * 0.3
  if (props.quad && props.quad.length >= 4) {
    const q = quadPx()
    const xs = q.map((p) => p.x)
    const ys = q.map((p) => p.y)
    const x0 = Math.min(...xs)
    const x1 = Math.max(...xs)
    const y0 = Math.min(...ys)
    const y1 = Math.max(...ys)
    cx = (x0 + x1) / 2
    cy = (y0 + y1) / 2
    inner = Math.hypot(x1 - x0, y1 - y0) / 2
  }
  const outer = Math.max(Math.hypot(w, h) * 0.62, inner * 1.4)
  const a = typeof tone.vignette === 'number' ? tone.vignette : 0.5
  const g = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer)
  g.addColorStop(0, 'rgba(6, 5, 4, 0)')
  g.addColorStop(0.5, `rgba(6, 5, 4, ${(a * 0.45).toFixed(3)})`)
  g.addColorStop(1, `rgba(6, 5, 4, ${a})`)
  ctx.save()
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

function flagRejected() {
  const wasRejected = rejected.value
  rejected.value = true
  clearTimeout(rejectTimer)
  rejectTimer = window.setTimeout(() => {
    rejected.value = false
    draw()
  }, 420)
  // 拖拽时每个 pointermove 都可能越界，这里只通知一次：
  // 第一次越界立即提示，之后同一段越界里最多 1.5 秒再提示一次，避免提示条刷屏。
  const now = Date.now()
  if (!wasRejected || now - lastRejectEmit > 1500) {
    lastRejectEmit = now
    emit('reject')
  }
}

async function draw() {
  const canvas = canvasRef.value
  if (!canvas) return
  // 重绘是异步的（要等图层图片）。同一帧里如果又来了一次重绘，旧的那次就作废，
  // 否则它恢复后会把图层画回旧位置，在画布上留下一块残影。
  const seq = ++drawSeq
  const cssW = canvas.clientWidth || 600
  const cssH = canvas.clientHeight || 460
  cssSize.value = { w: cssW, h: cssH }
  measureView()
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(cssW * dpr)
  canvas.height = Math.round(cssH * dpr)
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const tone = readTone()
  ctx.fillStyle = tone.bg
  ctx.fillRect(0, 0, cssW, cssH)

  const base = baseImage.value
  if (!base) return
  let composite = null
  if (wrap.value) {
    try {
      composite = await renderWrap(wrap.value, local.value, cached)
    } catch (error) {
      if (seq === drawSeq) renderError.value = error.message
      return
    }
    if (seq !== drawSeq) return
    renderError.value = ''
    if (props.dark) {
      const glow = ctx.createRadialGradient(cssW / 2, cssH * .46, 0, cssW / 2, cssH * .46, Math.max(cssW, cssH) * .62)
      glow.addColorStop(0, '#40332a')
      glow.addColorStop(1, tone.bg)
      ctx.fillStyle = glow
      ctx.fillRect(0, 0, cssW, cssH)
      ctx.shadowColor = 'rgba(0,0,0,.55)'
      ctx.shadowOffsetY = 12
      ctx.shadowBlur = 22
    }
  }
  paintBase(ctx, cssW, cssH, false, tone, composite)
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = ctx.shadowOffsetY = 0

  const surfacePatches = []

  for (const layer of local.value) {
    if (wrap.value && (layer.kind === 'pattern' || layer.kind === 'accessory')) continue
    const image = await cached(layer.src)
    if (seq !== drawSeq) return
    if (!image) continue
    if (isSurface(layer)) {
      if (fitContext.value && props.quad) {
        drawFittedPatch(ctx, image, layer, props.quad, fitContext.value, baseToScreen(), {
          seed: hashOf(layer),
          baseImage: base,
          readonly: props.readonly
        })
      } else {
        drawSurfaceLayer(ctx, image, layer, quadPx(), { seed: hashOf(layer) })
        surfacePatches.push(layer)
      }
    } else if (layer.kind === 'accessory') {
      const c = project({ x: layer.x, y: layer.y })
      const size = sizePct({ x: layer.width, y: layer.height })
      drawAccessoryLayer(ctx, image, { x: c.x, y: c.y, w: size.x, h: size.y, rotation: layer.rotation || 0 }, { readonly: props.readonly, quad: props.quad ? quadPx() : null })
    } else if (layer.kind === 'pattern' && fitContext.value) {
      // 平面模型 + 贴合素材（重生挑战缝合台）：残片跟着器物曲面走，并被可缝区域裁切
      drawFittedFlatPatch(ctx, image, layer, fitContext.value, baseToScreen(), {
        seed: hashOf(layer),
        baseImage: base,
        readonly: props.readonly
      })
    } else {
      drawLayer(ctx, image, layer, flatFrame())
    }
  }

  // 把底布光影乘回织片
  if (surfacePatches.length && base) {
    for (const layer of surfacePatches) {
      const corners = surfaceCorners(layer)
      if (!corners.length) continue
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(corners[0].x, corners[0].y)
      for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y)
      ctx.closePath()
      ctx.clip()
      ctx.globalCompositeOperation = 'multiply'
      ctx.globalAlpha = 0.3
      paintBase(ctx, cssW, cssH, true, tone)
      ctx.restore()
    }
  }

  if (tone.vignette) drawSpotlight(ctx, cssW, cssH, tone)

  drawGuides(ctx, tone)

  if (props.showRegion && !props.quad && !fitContext.value && !wrap.value && props.region && props.safeArea) {
    const a = project({ x: props.region.x, y: props.region.y })
    const size = sizePct({ x: props.region.width, y: props.region.height })
    ctx.save()
    if (rejected.value) {
      ctx.shadowColor = tone.rejected
      ctx.shadowBlur = 18
    }
    ctx.strokeStyle = rejected.value ? tone.rejected : tone.region
    ctx.setLineDash([6, 5])
    ctx.lineWidth = rejected.value ? 2.4 : 1.4
    ctx.strokeRect(a.x, a.y, size.x, size.y)
    ctx.restore()
  }

  const current = local.value.find((item) => item.id === selectedId.value)
  if (current && !props.readonly && current.kind !== 'accessory') drawSelection(ctx, current, tone)
}

function paintBase(ctx, cssW, cssH, reuse = false, tone = LIGHT_TONE, image = null) {
  const base = image || baseImage.value
  if (!base) return
  if (!view.value) {
    if (!reuse) {
      ctx.fillStyle = tone.bgDeep
      ctx.fillRect(0, 0, cssW, cssH)
    }
    drawContain(ctx, base, cssW, cssH)
    return
  }
  const v = view.value
  const sx = v.x * base.width
  const sy = v.y * base.height
  const sw = v.w * base.width
  const sh = v.h * base.height
  if (reuse || !fitAlpha.value) {
    ctx.drawImage(base, sx, sy, sw, sh, 0, 0, cssW, cssH)
    return
  }
  // 有主体轮廓时先在离屏画布上把底图裁成器物本身再贴上来：
  // 器物之外的白色背景不会在暗场里露出一块方框
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const off = document.createElement('canvas')
  off.width = Math.max(1, Math.round(cssW * dpr))
  off.height = Math.max(1, Math.round(cssH * dpr))
  const octx = off.getContext('2d')
  octx.setTransform(dpr, 0, 0, dpr, 0, 0)
  octx.drawImage(base, sx, sy, sw, sh, 0, 0, cssW, cssH)
  octx.globalCompositeOperation = 'destination-in'
  octx.drawImage(fitAlpha.value, sx, sy, sw, sh, 0, 0, cssW, cssH)
  ctx.drawImage(off, 0, 0, cssW, cssH)
}

/** 平面模式下底图的 contain 位置 */
function flatFrame() {
  const base = baseImage.value
  const { w, h } = cssSize.value
  if (!base) return { x: 0, y: 0, w, h }
  const s = Math.min(w / base.width, h / base.height)
  return {
    x: (w - base.width * s) / 2,
    y: (h - base.height * s) / 2,
    w: base.width * s,
    h: base.height * s
  }
}

function hashOf(layer) {
  const key = String(layer?.id || layer?.src || 'x')
  let sum = 0
  for (let i = 0; i < key.length; i += 1) sum = (sum * 31 + key.charCodeAt(i)) % 9973
  return sum || 1
}

/* ---------------- 交互 ---------------- */

function hitTest(pct) {
  for (let i = local.value.length - 1; i >= 0; i -= 1) {
    const layer = local.value[i]
    // 配件由工坊按底板锚点摆放，前台只读：命中也不选中，
    // 否则会出现选中框，还会被误拖、误缩放，和「位置由工坊预设」的说法对不上。
    if (layer.kind === 'accessory') continue
    if (wrap.value) {
      const { width, height, paint } = wrap.value
      const column = Math.floor(pct.x * width / 100)
      const row = Math.floor(pct.y * height / 100)
      if (column >= 0 && column < width && paint[row * width + column] > 80) return layer
      continue
    }
    if (isSurface(layer)) {
      const uv = faceUv(pct)
      const rad = (-(layer.rotation || 0) * Math.PI) / 180
      const du = uv.u - layer.u
      const dv = uv.v - layer.v
      const u = du * Math.cos(rad) - dv * Math.sin(rad)
      const v = du * Math.sin(rad) + dv * Math.cos(rad)
      if (Math.abs(u) <= (layer.w || 0.4) / 2 && Math.abs(v) <= (layer.h || 0.4) / 2) return layer
    } else if (hitLayer(layer, pct.x, pct.y)) {
      return layer
    }
  }
  return null
}

function nearestHandle(layer, clientX, clientY) {
  const rect = canvasRef.value.getBoundingClientRect()
  const px = clientX - rect.left
  const py = clientY - rect.top
  let best = null
  for (const point of handlePoints(layer)) {
    const d = Math.hypot(point.x - px, point.y - py)
    if (d < 12 && (!best || d < best.d)) best = { point, d }
  }
  return best?.point || null
}

function capture(event) {
  try {
    canvasRef.value?.setPointerCapture?.(event.pointerId)
  } catch {
    // 合成事件没有可捕获的指针，忽略即可
  }
}

function onPointerDown(event) {
  if (props.readonly) return
  const pct = unproject(event.clientX, event.clientY)
  const current = local.value.find((item) => item.id === selectedId.value)
  if (current) {
    const handle = nearestHandle(current, event.clientX, event.clientY)
    if (handle) {
      remember()
      const rect = canvasRef.value.getBoundingClientRect()
      drag = {
        type: handle.type,
        corner: handle.corner,
        id: current.id,
        start: { x: event.clientX - rect.left, y: event.clientY - rect.top },
        origin: clone(current)
      }
      capture(event)
      return
    }
  }
  const hit = hitTest(pct)
  if (hit?.id !== selectedId.value) {
    selectedId.value = hit?.id || ''
    emit('select', hit || null)
    draw()
  }
  if (!hit) return
  remember()
  const rect = canvasRef.value.getBoundingClientRect()
  drag = {
    type: 'move',
    id: hit.id,
    start: { x: event.clientX - rect.left, y: event.clientY - rect.top },
    origin: clone(hit),
    startUv: props.quad ? faceUv(pct) : null
  }
  capture(event)
}

function onPointerMove(event) {
  const rect = canvasRef.value.getBoundingClientRect()
  const px = event.clientX - rect.left
  const py = event.clientY - rect.top
  if (!drag) {
    if (props.readonly) return
    const current = local.value.find((item) => item.id === selectedId.value)
    const near = current ? nearestHandle(current, event.clientX, event.clientY) : null
    canvasRef.value.style.cursor = near ? 'nwse-resize' : hitTest(unproject(event.clientX, event.clientY)) ? 'grab' : 'default'
    return
  }
  const layer = drag.origin
  const pct = unproject(event.clientX, event.clientY)
  const next = { ...layer }
  if (isSurface(layer)) {
    if (drag.type === 'move') {
      const uv = faceUv(pct)
      next.u = layer.u + (uv.u - drag.startUv.u)
      next.v = layer.v + (uv.v - drag.startUv.v)
    } else if (drag.type === 'rotate') {
      const center = faceToPx(layer.u, layer.v)
      const a0 = Math.atan2(drag.start.y - center.y, drag.start.x - center.x)
      const a1 = Math.atan2(py - center.y, px - center.x)
      next.rotation = clamp(layer.rotation + ((a1 - a0) * 180) / Math.PI, props.limits.rotMin, props.limits.rotMax)
    } else {
      const center = faceToPx(layer.u, layer.v)
      const d0 = Math.hypot(drag.start.x - center.x, drag.start.y - center.y) || 1
      const d1 = Math.hypot(px - center.x, py - center.y)
      const scale = clamp((layer.w / (layer.baseW || layer.w)) * (d1 / d0), props.limits.scaleMin, props.limits.scaleMax)
      const ratio = layer.h / layer.w
      next.w = (layer.baseW || layer.w) * scale
      next.h = next.w * ratio
    }
    const settled = settleSurfaceLayer(next)
    const index = local.value.findIndex((item) => item.id === layer.id)
    if (index >= 0) local.value.splice(index, 1, settled.layer)
    if (settled.blocked) flagRejected()
    draw()
    return
  }

  if (drag.type === 'move') {
    const dx = ((px - drag.start.x) / cssSize.value.w) * (view.value ? view.value.w : 1) * 100
    const dy = ((py - drag.start.y) / cssSize.value.h) * (view.value ? view.value.h : 1) * 100
    next.x = clamp(layer.x + dx, 0, 100)
    next.y = clamp(layer.y + dy, 0, 100)
  } else if (drag.type === 'rotate') {
    const center = project({ x: layer.x, y: layer.y })
    const a0 = Math.atan2(drag.start.y - center.y, drag.start.x - center.x)
    const a1 = Math.atan2(py - center.y, px - center.x)
    next.rotation = clamp(layer.rotation + ((a1 - a0) * 180) / Math.PI, props.limits.rotMin, props.limits.rotMax)
  } else {
    const center = project({ x: layer.x, y: layer.y })
    const d0 = Math.hypot(drag.start.x - center.x, drag.start.y - center.y) || 1
    const d1 = Math.hypot(px - center.x, py - center.y)
    const base = layer.baseWidth || layer.width
    const baseH = layer.baseHeight || layer.height
    const scale = clamp((layer.width / base) * (d1 / d0), props.limits.scaleMin, props.limits.scaleMax)
    next.width = base * scale
    next.height = baseH * scale
  }
  const result = reboundLayer(layer, next, view.value ? null : props.region)
  const settled = settleFlatLayer(result.layer)
  const index = local.value.findIndex((item) => item.id === layer.id)
  if (index >= 0) local.value.splice(index, 1, settled.layer)
  if (result.rejected || settled.blocked) flagRejected()
  draw()
}

function onPointerUp() {
  if (!drag) return
  drag = null
  commit()
}

function onWheel(event) {
  if (props.readonly) return
  const layer = local.value.find((item) => item.id === selectedId.value)
  if (!layer) return
  event.preventDefault()
  const factor = event.deltaY > 0 ? 0.96 : 1.04
  if (isSurface(layer)) {
    const next = { ...layer }
    next.w = clamp(layer.w * factor, 0.08, 1)
    next.h = clamp(layer.h * factor, 0.08, 1)
    const settled = settleSurfaceLayer(next)
    const index = local.value.findIndex((item) => item.id === layer.id)
    if (index >= 0) local.value.splice(index, 1, settled.layer)
  } else {
    const index = local.value.findIndex((item) => item.id === layer.id)
    if (index >= 0) {
      const scale = wrap.value ? clamp(layer.width * factor / layer.baseWidth, props.limits.scaleMin, props.limits.scaleMax) : null
      local.value.splice(index, 1, {
        ...layer,
        width: scale ? layer.baseWidth * scale : clamp(layer.width * factor, 4, 120),
        height: scale ? layer.baseHeight * scale : clamp(layer.height * factor, 4, 120)
      })
    }
  }
  draw()
  clearTimeout(drag?.timer)
  commit()
}

async function exportPng() {
  if (props.wrapKit) return canvasToPng(await renderWrap(await loadWrapKit(props.wrapKit), local.value))
  const resolved = {}
  for (const layer of local.value) resolved[layer.src] = await resolveAssetUrl(layer.src)
  const baseSrc = await resolveAssetUrl(props.baseSrc)
  const canvas = await renderComposite({
    baseSrc,
    layers: local.value,
    resolved,
    quad: props.quad,
    width: 1600,
    fitContext: fitContext.value
  })
  return canvasToPng(canvas)
}

/** 3D 浮雕预览用：合成图 + 主体透明度图（露在主体外的配件也算进去）+ 主体深度图。 */
async function exportRelief() {
  if (props.wrapKit) {
    const kit = await loadWrapKit(props.wrapKit)
    const canvas = await renderWrap(kit, local.value)
    return { image: await canvasToPng(canvas), ...await modelMaps(kit, local.value) }
  }
  const image = await exportPng()
  const fit = props.fit
  const ctx = fitContext.value
  if (!ctx || !fit?.alpha) return { image, alpha: '', depth: '' }
  const alphaImage = await cached(fit.alpha)
  if (!alphaImage) return { image, alpha: '', depth: '' }
  const extras = []
  for (const layer of local.value) {
    if (layer.kind !== 'accessory') continue
    const item = await cached(layer.src)
    if (!item) continue
    extras.push({
      image: item,
      x: layer.x,
      y: layer.y,
      width: layer.width,
      height: layer.height,
      rotation: layer.rotation || 0
    })
  }
  const canvas = buildReliefAlpha({ alphaImage, extras, bw: ctx.bw, bh: ctx.bh })
  return {
    image,
    alpha: canvas ? await canvasToPng(canvas) : '',
    depth: fit.bodyDepth ? await resolveAssetUrl(fit.bodyDepth) : ''
  }
}

/** 图层四角在画布盒里的像素坐标（左上 → 右上 → 右下 → 左下，已含旋转）。 */
function layerCornersPx(layer) {
  if (!layer || !baseImage.value) return null
  if (isSurface(layer)) return surfaceCorners(layer)
  const c = project({ x: layer.x, y: layer.y })
  const size = sizePct({ x: layer.width, y: layer.height })
  const rad = ((layer.rotation || 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return [
    [-size.x / 2, -size.y / 2],
    [size.x / 2, -size.y / 2],
    [size.x / 2, size.y / 2],
    [-size.x / 2, size.y / 2]
  ].map(([x, y]) => ({ x: c.x + x * cos - y * sin, y: c.y + x * sin + y * cos }))
}

/**
 * 图层四角，相对画布盒的百分比（0~100）。
 * 缝合特效这类叠加层用它定位，拿到的是带旋转的真实四角，而不是外包矩形。
 */
function layerCorners(layer) {
  const corners = layerCornersPx(layer)
  if (!corners) return null
  const { w, h } = cssSize.value
  return corners.map((p) => ({ x: (p.x / w) * 100, y: (p.y / h) * 100 }))
}

function measureLayer(layer) {
  const corners = layerCornersPx(layer)
  if (!corners) return null
  const { w, h } = cssSize.value
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  return {
    cx: ((x0 + Math.max(...xs)) / 2 / w) * 100,
    cy: ((y0 + Math.max(...ys)) / 2 / h) * 100,
    w: ((Math.max(...xs) - x0) / w) * 100,
    h: ((Math.max(...ys) - y0) / h) * 100,
    rotation: 0
  }
}

function onResize() {
  draw()
}

/**
 * 把一张图层按落点放进画布（素材库拖拽上画布用）。
 * 落点先换算成面坐标 / 图片百分比，再走与拖拽相同的约束：面内夹紧、平面模式回弹到最近合法位置。
 * 同 id 的图层（比如织片）会被替换，不叠加第二块。
 */
function addLayerAt(layer, clientX, clientY) {
  if (props.readonly || !layer) return null
  const pct = unproject(clientX, clientY)
  const next = { ...layer }
  let placed = next
  let blocked = false
  if (isSurface(next)) {
    const uv = faceUv(pct)
    next.u = uv.u
    next.v = uv.v
    const settled = settleSurfaceLayer(next)
    placed = settled.layer
    blocked = settled.blocked
  } else {
    next.x = clamp(pct.x, 0, 100)
    next.y = clamp(pct.y, 0, 100)
    const result = reboundLayer(null, next, view.value ? null : props.region)
    const settled = settleFlatLayer(result.layer)
    placed = settled.layer
    blocked = result.rejected || settled.blocked
  }
  remember()
  const index = local.value.findIndex((item) => item.id === placed.id)
  if (index >= 0) local.value.splice(index, 1, placed)
  else local.value.push(placed)
  selectedId.value = placed.id
  emit('select', placed)
  if (blocked) flagRejected()
  commit()
  draw()
  return placed
}

function onDrop(event) {
  if (props.readonly) return
  emit('drop', { x: event.clientX, y: event.clientY })
}

let readySent = false

watch(
  () => props.layers,
  (value) => {
    if (drag) return
    local.value = clone(value || [])
    draw()
  },
  { deep: true, immediate: true }
)

watch(
  () => props.baseSrc,
  async (src) => {
    // 包裹模式的底图、坐标都以套件为准，baseSrc 只在没有套件时用
    if (props.wrapKit) return
    baseImage.value = src ? await cachedBase(src) : null
    await buildFit()
    // 先画一次把画布尺寸量出来，贴合素材到了之后视图才能对准可缝区域
    draw()
    measureView()
    draw()
    if (!readySent && baseImage.value) {
      readySent = true
      emit('ready', { width: baseImage.value.width, height: baseImage.value.height })
    }
  },
  { immediate: true }
)

watch(
  () => props.fit,
  async () => {
    await buildFit()
    draw()
    measureView()
    draw()
  },
  { deep: true }
)

watch(
  () => props.wrapKit,
  async (id) => {
    wrap.value = null
    if (!id) return
    baseImage.value = null
    fitAlpha.value = null
    fitContext.value = null
    try {
      const kit = await loadWrapKit(id)
      if (props.wrapKit !== id) return
      wrap.value = kit
      // 底图换成套件自带的那张：图层百分比、视口、导出都以它为准，坐标才对得上
      baseImage.value = kit.baseImage
      fitAlpha.value = null
    } catch (error) {
      if (props.wrapKit !== id) return
      wrap.value = null
      renderError.value = '贴合素材未加载，请通过本机启动脚本打开完整展厅。'
      console.warn('贴合套件无法加载', error)
      return
    }
    measureView()
    draw()
    if (!readySent && baseImage.value) {
      readySent = true
      emit('ready', { width: baseImage.value.width, height: baseImage.value.height })
    }
  },
  { immediate: true }
)

watch(
  () => [props.quad, props.readonly],
  () => {
    measureView()
    draw()
  },
  { deep: true }
)

watch(
  () => [props.dark, props.safeArea, props.tone, props.detail],
  () => draw()
)

async function cachedBase(src) {
  const url = await resolveAssetUrl(src)
  if (!url) return null
  if (imageCache.has(url)) return imageCache.get(url)
  try {
    const image = await loadImage(url)
    imageCache.set(url, image)
    return image
  } catch {
    return null
  }
}

onMounted(() => {
  measureView()
  measure()
  if (typeof ResizeObserver !== 'undefined' && stageEl.value) {
    resizeObserver = new ResizeObserver(() => measure())
    resizeObserver.observe(stageEl.value)
  } else {
    window.addEventListener('resize', measure)
  }
  draw()
  notifyHistory()
})

const stageEl = ref(null)
function measure() {
  const canvas = canvasRef.value
  if (!canvas) return
  measureView()
  draw()
}

onBeforeUnmount(() => {
  clearTimeout(rejectTimer)
  resizeObserver?.disconnect()
  window.removeEventListener('resize', measure)
})

defineExpose({
  exportPng,
  exportRelief,
  undo,
  redo,
  redraw: draw,
  measureLayer,
  layerCorners,
  addLayerAt,
  clearSelection,
  fitOutline() {
    const { w, h } = cssSize.value
    if (wrap.value) {
      return paintContour(wrap.value).map(point => {
        const pixel = project(point)
        return { x: pixel.x * 100 / w, y: pixel.y * 100 / h }
      })
    }
    const fit = fitContext.value
    if (!fit?.lines?.length) return null
    const t = baseToScreen()
    const line = fit.lines.reduce((best, item) => (item.length > best.length ? item : best), [])
    return line.map((p) => ({ x: (p.x * t.s + t.tx) * 100 / w, y: (p.y * t.s + t.ty) * 100 / h }))
  }
})
</script>

<template>
  <div
    ref="stageEl"
    class="splice-canvas"
    :class="{ 'is-dark': dark }"
    @dragover.prevent
    @drop.prevent="onDrop"
  >
    <canvas
      ref="canvasRef"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @wheel="onWheel"
    />
    <span v-if="renderError" class="splice-canvas-label" role="alert">{{ renderError }}</span>
    <span v-else-if="guides && quad && !readonly" class="splice-canvas-label">{{ surfaceLabel }}</span>
  </div>
</template>
