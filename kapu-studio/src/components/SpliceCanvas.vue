<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { resolveAssetUrl } from '../utils/assetUrl.js'
import {
  canvasToPng,
  clamp,
  drawContain,
  drawLayer,
  hitLayer,
  layerInside,
  loadImage,
  reboundLayer,
  renderComposite
} from '../engine/spliceCanvas.js'

const props = defineProps({
  baseSrc: { type: String, default: '' },
  region: { type: Object, default: () => ({ x: 20, y: 20, width: 60, height: 60 }) },
  layers: { type: Array, default: () => [] },
  limits: {
    type: Object,
    default: () => ({ rotMin: -30, rotMax: 30, scaleMin: 0.5, scaleMax: 1.5 })
  },
  readonly: { type: Boolean, default: false },
  showRegion: { type: Boolean, default: true }
})
const emit = defineEmits(['update:layers'])

const canvasRef = ref(null)
const local = ref([])
const selectedId = ref('')
const rejected = ref(false)
const imageCache = new Map()
let frame = { x: 0, y: 0, w: 1, h: 1 }
let drag = null
let past = []
let future = []
let rejectTimer = 0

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
  if (past.length > 10) past.shift()
  future = []
}

function undo() {
  if (!past.length) return
  future.push(clone(local.value))
  local.value = past.pop()
  emit('update:layers', clone(local.value))
  draw()
}

function redo() {
  if (!future.length) return
  past.push(clone(local.value))
  local.value = future.pop()
  emit('update:layers', clone(local.value))
  draw()
}

function toPercent(event) {
  const rect = canvasRef.value.getBoundingClientRect()
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top
  return {
    x: ((x - frame.x) / frame.w) * 100,
    y: ((y - frame.y) / frame.h) * 100
  }
}

function handlePoints(layer) {
  const corners = [
    { id: 'nw', x: layer.x - layer.width / 2, y: layer.y - layer.height / 2 },
    { id: 'ne', x: layer.x + layer.width / 2, y: layer.y - layer.height / 2 },
    { id: 'se', x: layer.x + layer.width / 2, y: layer.y + layer.height / 2 },
    { id: 'sw', x: layer.x - layer.width / 2, y: layer.y + layer.height / 2 }
  ]
  const lift = Math.max(4, (18 / frame.h) * 100)
  return [
    ...corners.map((item) => ({ ...item, type: 'scale' })),
    { id: 'rot', type: 'rotate', x: layer.x, y: layer.y - layer.height / 2 - lift }
  ]
}

async function draw() {
  const canvas = canvasRef.value
  if (!canvas) return
  const cssW = canvas.clientWidth || 600
  const cssH = canvas.clientHeight || 480
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(cssW * dpr)
  canvas.height = Math.round(cssH * dpr)
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#F3EDE3'
  ctx.fillRect(0, 0, cssW, cssH)
  const base = await cached(props.baseSrc)
  frame = base ? drawContain(ctx, base, cssW, cssH) : { x: 24, y: 24, w: cssW - 48, h: cssH - 48 }
  if (!base) {
    ctx.strokeStyle = '#E6DEC8'
    ctx.strokeRect(frame.x, frame.y, frame.w, frame.h)
  }
  for (const layer of local.value) {
    const image = await cached(layer.src)
    if (image) drawLayer(ctx, image, layer, frame)
  }
  if (props.showRegion && props.region) {
    const region = props.region
    ctx.save()
    ctx.strokeStyle = rejected.value ? '#8F3049' : '#B98746'
    ctx.setLineDash([6, 5])
    ctx.lineWidth = rejected.value ? 2.4 : 1.4
    ctx.strokeRect(
      frame.x + (region.x / 100) * frame.w,
      frame.y + (region.y / 100) * frame.h,
      (region.width / 100) * frame.w,
      (region.height / 100) * frame.h
    )
    ctx.restore()
  }
  const current = local.value.find((item) => item.id === selectedId.value)
  if (current && !props.readonly) {
    for (const point of handlePoints(current)) {
      const px = frame.x + (point.x / 100) * frame.w
      const py = frame.y + (point.y / 100) * frame.h
      ctx.beginPath()
      ctx.fillStyle = point.type === 'rotate' ? '#285A58' : '#fff'
      ctx.strokeStyle = '#8F3049'
      ctx.lineWidth = 1.5
      ctx.arc(px, py, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }
}

function replaceLayer(next, origin) {
  const result = reboundLayer(origin, next, props.region)
  const index = local.value.findIndex((item) => item.id === next.id)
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

function onPointerDown(event) {
  if (props.readonly) return
  const point = toPercent(event)
  const current = local.value.find((item) => item.id === selectedId.value)
  if (current) {
    const handle = handlePoints(current).find((item) => Math.hypot(item.x - point.x, item.y - point.y) < 4)
    if (handle) {
      remember()
      drag = { type: handle.type, id: current.id, start: point, origin: clone(current) }
      canvasRef.value.setPointerCapture(event.pointerId)
      return
    }
  }
  const hit = [...local.value].reverse().find((layer) => hitLayer(layer, point.x, point.y))
  selectedId.value = hit?.id || ''
  if (!hit) {
    draw()
    return
  }
  remember()
  drag = { type: 'move', id: hit.id, start: point, origin: clone(hit) }
  canvasRef.value.setPointerCapture(event.pointerId)
  draw()
}

function onPointerMove(event) {
  if (!drag) return
  const point = toPercent(event)
  const origin = drag.origin
  const next = { ...origin }
  if (drag.type === 'move') {
    next.x = origin.x + (point.x - drag.start.x)
    next.y = origin.y + (point.y - drag.start.y)
  } else if (drag.type === 'rotate') {
    const a0 = Math.atan2(drag.start.y - origin.y, drag.start.x - origin.x)
    const a1 = Math.atan2(point.y - origin.y, point.x - origin.x)
    next.rotation = clamp(origin.rotation + ((a1 - a0) * 180) / Math.PI, props.limits.rotMin, props.limits.rotMax)
  } else {
    const d0 = Math.hypot(drag.start.x - origin.x, drag.start.y - origin.y) || 1
    const d1 = Math.hypot(point.x - origin.x, point.y - origin.y)
    const base = origin.baseWidth || origin.width
    const baseH = origin.baseHeight || origin.height
    const scale = clamp((origin.width / base) * (d1 / d0), props.limits.scaleMin, props.limits.scaleMax)
    next.width = base * scale
    next.height = baseH * scale
  }
  if (!layerInside(next, props.region) && drag.type !== 'move') {
    /* reboundLayer 会把缩放和旋转一起拉回 */
  }
  replaceLayer(next, origin)
}

function onPointerUp() {
  if (!drag) return
  drag = null
  emit('update:layers', clone(local.value))
}

async function exportPng() {
  const resolved = {}
  for (const layer of local.value) resolved[layer.src] = await resolveAssetUrl(layer.src)
  const baseSrc = await resolveAssetUrl(props.baseSrc)
  const canvas = await renderComposite({
    baseSrc,
    layers: local.value,
    resolved,
    width: 1600
  })
  return canvasToPng(canvas)
}

function onResize() {
  draw()
}

watch(
  () => props.layers,
  (value) => {
    if (drag) return
    local.value = clone(value || [])
    draw()
  },
  { deep: true, immediate: true }
)

watch(() => [props.baseSrc, props.region, props.showRegion], () => draw(), { deep: true })

onMounted(() => {
  window.addEventListener('resize', onResize)
  draw()
})
onBeforeUnmount(() => window.removeEventListener('resize', onResize))

function measureLayer(layer) {
  const canvas = canvasRef.value
  if (!canvas || !layer || !frame.w || !frame.h) return null
  const cssW = canvas.clientWidth || 1
  const cssH = canvas.clientHeight || 1
  const cx = frame.x + (layer.x / 100) * frame.w
  const cy = frame.y + (layer.y / 100) * frame.h
  const w = (layer.width / 100) * frame.w
  const h = (layer.height / 100) * frame.h
  return {
    cx: (cx / cssW) * 100,
    cy: (cy / cssH) * 100,
    w: (w / cssW) * 100,
    h: (h / cssH) * 100,
    rotation: layer.rotation || 0
  }
}

defineExpose({ exportPng, undo, redo, redraw: draw, measureLayer })
</script>

<template>
  <canvas
    ref="canvasRef"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
  />
</template>
