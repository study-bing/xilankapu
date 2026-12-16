<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { resolveAssetUrl } from '../utils/assetUrl.js'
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
  surfaceLabel: { type: String, default: '织物面' }
})
const emit = defineEmits(['update:layers', 'select', 'ready'])

const canvasRef = ref(null)
const local = ref([])
const selectedId = ref('')
const rejected = ref(false)
const imageCache = new Map()
const baseImage = ref(null)
const view = ref(null)
const cssSize = ref({ w: 600, h: 460 })
let drag = null
let past = []
let future = []
let rejectTimer = 0
let resizeObserver = null

function clone(value) {
  return JSON.parse(JSON.stringify(value))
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
}

function commit() {
  emit('update:layers', clone(local.value))
}

function undo() {
  if (!past.length) return
  future.push(clone(local.value))
  local.value = past.pop()
  commit()
  draw()
}

function redo() {
  if (!future.length) return
  past.push(clone(local.value))
  local.value = future.pop()
  commit()
  draw()
}

/* ---------------- 视口与坐标 ---------------- */

/** 织物面模式下把镜头推到织物面上，产品不会缩在画面一角。 */
function measureView() {
  const image = baseImage.value
  const { w, h } = cssSize.value
  if (!image || !props.quad || props.quad.length < 4 || !w || !h) {
    view.value = null
    return
  }
  const bbox = quadBBox(props.quad)
  const bw = bbox.width / 100
  const bh = bbox.height / 100
  const cx = (bbox.x + bbox.width / 2) / 100
  const cy = (bbox.y + bbox.height / 2) / 100
  const ratio = (w / h) * (image.height / image.width) // 目标 view.w / view.h
  let vw = bw * 1.62
  let vh = bh * 1.62
  if (vw / vh < ratio) vw = vh * ratio
  else vh = vw / ratio
  vw = Math.min(1, vw)
  vh = Math.min(1, vh)
  let x = cx - vw / 2
  let y = cy - vh / 2
  x = clamp(x, 0, 1 - vw)
  y = clamp(y, 0, 1 - vh)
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
  const hw = size.x / 2
  const hh = size.y / 2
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

function drawGuides(ctx) {
  if (!props.quad || props.quad.length < 4 || props.readonly) return
  const q = quadPx()
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(q[0].x, q[0].y)
  for (let i = 1; i < q.length; i += 1) ctx.lineTo(q[i].x, q[i].y)
  ctx.closePath()
  ctx.setLineDash([5, 6])
  ctx.lineWidth = 1
  ctx.strokeStyle = `rgba(122, 92, 58, ${0.3})`
  ctx.stroke()
  // 四角刻线
  ctx.setLineDash([])
  ctx.strokeStyle = `rgba(143, 48, 73, ${0.42})`
  ctx.lineWidth = 1.6
  for (const p of q) {
    ctx.beginPath()
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2)
    ctx.stroke()
  }
  // 经纬参考线
  ctx.setLineDash([2, 7])
  ctx.strokeStyle = `rgba(90, 74, 56, ${0.14})`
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

function drawSelection(ctx, layer) {
  const pts = handlePoints(layer)
  const corners = pts.filter((p) => p.type === 'scale')
  const rot = pts.find((p) => p.type === 'rotate')
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(corners[0].x, corners[0].y)
  for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y)
  ctx.closePath()
  ctx.strokeStyle = rejected.value ? 'rgba(143, 48, 73, 0.95)' : 'rgba(40, 90, 88, 0.85)'
  ctx.lineWidth = 1.6
  ctx.setLineDash([5, 4])
  ctx.stroke()
  if (rot) {
    ctx.beginPath()
    ctx.moveTo(rot.anchor.x, rot.anchor.y)
    ctx.lineTo(rot.x, rot.y)
    ctx.setLineDash([])
    ctx.strokeStyle = 'rgba(40, 90, 88, 0.6)'
    ctx.stroke()
  }
  ctx.setLineDash([])
  for (const p of pts) {
    ctx.beginPath()
    ctx.fillStyle = p.type === 'rotate' ? '#285a58' : '#fff'
    ctx.strokeStyle = '#285a58'
    ctx.lineWidth = 1.5
    ctx.arc(p.x, p.y, p.type === 'rotate' ? 6.5 : 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

async function draw() {
  const canvas = canvasRef.value
  if (!canvas) return
  const cssW = canvas.clientWidth || 600
  const cssH = canvas.clientHeight || 460
  cssSize.value = { w: cssW, h: cssH }
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(cssW * dpr)
  canvas.height = Math.round(cssH * dpr)
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#f7f2e8'
  ctx.fillRect(0, 0, cssW, cssH)

  const base = baseImage.value
  if (!base) return
  paintBase(ctx, cssW, cssH)

  const surfacePatches = []

  for (const layer of local.value) {
    const image = await cached(layer.src)
    if (!image) continue
    if (isSurface(layer)) {
      drawSurfaceLayer(ctx, image, layer, quadPx(), { seed: hashOf(layer) })
      surfacePatches.push(layer)
    } else if (layer.kind === 'accessory') {
      const c = project({ x: layer.x, y: layer.y })
      const size = sizePct({ x: layer.width, y: layer.height })
      drawAccessoryLayer(ctx, image, { x: c.x, y: c.y, w: size.x, h: size.y, rotation: layer.rotation || 0 }, { readonly: props.readonly, quad: props.quad ? quadPx() : null })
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
      paintBase(ctx, cssW, cssH, true)
      ctx.restore()
    }
  }

  drawGuides(ctx)

  if (props.showRegion && !props.quad && props.region) {
    const a = project({ x: props.region.x, y: props.region.y })
    const size = sizePct({ x: props.region.width, y: props.region.height })
    ctx.save()
    ctx.strokeStyle = rejected.value ? '#8F3049' : '#B98746'
    ctx.setLineDash([6, 5])
    ctx.lineWidth = rejected.value ? 2.4 : 1.4
    ctx.strokeRect(a.x, a.y, size.x, size.y)
    ctx.restore()
  }

  const current = local.value.find((item) => item.id === selectedId.value)
  if (current && !props.readonly) drawSelection(ctx, current)
}

function paintBase(ctx, cssW, cssH, reuse = false) {
  const base = baseImage.value
  if (!base) return
  if (!view.value) {
    if (!reuse) {
      ctx.fillStyle = '#f3ede3'
      ctx.fillRect(0, 0, cssW, cssH)
    }
    drawContain(ctx, base, cssW, cssH)
    return
  }
  const v = view.value
  ctx.drawImage(base, v.x * base.width, v.y * base.height, v.w * base.width, v.h * base.height, 0, 0, cssW, cssH)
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
      canvasRef.value.setPointerCapture(event.pointerId)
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
  canvasRef.value.setPointerCapture(event.pointerId)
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
    const baked = clampLayerToFace(next, props.quad)
    const index = local.value.findIndex((item) => item.id === layer.id)
    if (index >= 0) local.value.splice(index, 1, baked)
    const stuck = Math.abs(baked.w - next.w) > 1e-4
    if (stuck) {
      rejected.value = true
      clearTimeout(rejectTimer)
      rejectTimer = window.setTimeout(() => {
        rejected.value = false
        draw()
      }, 380)
    }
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
  const index = local.value.findIndex((item) => item.id === layer.id)
  if (index >= 0) local.value.splice(index, 1, result.layer)
  if (result.rejected) {
    rejected.value = true
    clearTimeout(rejectTimer)
    rejectTimer = window.setTimeout(() => {
      rejected.value = false
      draw()
    }, 420)
  }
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
    const baked = clampLayerToFace(next, props.quad)
    const index = local.value.findIndex((item) => item.id === layer.id)
    if (index >= 0) local.value.splice(index, 1, baked)
  } else {
    const index = local.value.findIndex((item) => item.id === layer.id)
    if (index >= 0) {
      local.value.splice(index, 1, {
        ...layer,
        width: clamp(layer.width * factor, 4, 120),
        height: clamp(layer.height * factor, 4, 120)
      })
    }
  }
  draw()
  clearTimeout(drag?.timer)
  commit()
}

async function exportPng() {
  const resolved = {}
  for (const layer of local.value) resolved[layer.src] = await resolveAssetUrl(layer.src)
  const baseSrc = await resolveAssetUrl(props.baseSrc)
  const canvas = await renderComposite({
    baseSrc,
    layers: local.value,
    resolved,
    quad: props.quad,
    width: 1600
  })
  return canvasToPng(canvas)
}

function measureLayer(layer) {
  if (!layer || !baseImage.value) return null
  const { w, h } = cssSize.value
  const corners = isSurface(layer) ? surfaceCorners(layer) : (() => {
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
  })()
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
    baseImage.value = src ? await cachedBase(src) : null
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
})

const stageEl = ref(null)
function measure() {
  const canvas = canvasRef.value
  if (!canvas) return
  measureView()
  draw()
}

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', measure)
})

defineExpose({ exportPng, undo, redo, redraw: draw, measureLayer })
</script>

<template>
  <div ref="stageEl" class="splice-canvas">
    <canvas
      ref="canvasRef"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @wheel="onWheel"
    />
    <span v-if="guides && quad && !readonly" class="splice-canvas-label">{{ surfaceLabel }}</span>
  </div>
</template>
