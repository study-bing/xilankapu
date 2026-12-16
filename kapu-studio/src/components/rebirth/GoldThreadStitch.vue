<script setup>
/**
 * 金线穿梭缝合特效：沿残片四边逐针画出鎏金锁边针脚，针尖撒金色星尘。
 *
 * 纯 Canvas 2D 叠加层（pointer-events: none），盖在拼接画布上：
 * 只负责「看」，不参与拼接校验，也不参与导出合成——海报上的针脚由海报引擎按同一套几何重画。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { buildStitches, drawStitches } from './stitchPath.js'

const props = defineProps({
  /** 残片四角（百分比，相对本层宽高） */
  corners: { type: Array, default: null },
  /** true：开始逐针缝合 */
  active: { type: Boolean, default: false },
  /** true：已缝合，直接画满 */
  done: { type: Boolean, default: false },
  duration: { type: Number, default: 2600 }
})
const emit = defineEmits(['done', 'stitch'])

const canvasRef = ref(null)
const gold = ref('#d9b26f')
const finished = ref(false)

let raf = 0
let observer = null
let sparks = []
let lastIndex = -1
let startedAt = 0
let tailUntil = 0
let progress = 0

/** 金线跟着后台主题走：读最近的 data-museum 容器上的 --m-gold。 */
function readGold() {
  const host = canvasRef.value?.closest?.('[data-museum="1"]') || document.querySelector('.portal-root')
  const style = host ? window.getComputedStyle(host) : null
  return (style?.getPropertyValue('--m-gold') || '').trim() || '#d9b26f'
}

function still() {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function box() {
  const canvas = canvasRef.value
  if (!canvas) return null
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  return width && height ? { width, height } : null
}

function cornersPx() {
  const size = box()
  if (!size || !props.corners || props.corners.length < 4) return null
  return props.corners.map((p) => ({ x: (p.x / 100) * size.width, y: (p.y / 100) * size.height }))
}

function pitchOf(corners) {
  const lens = corners.map((p, i) => {
    const next = corners[(i + 1) % corners.length]
    return Math.hypot(next.x - p.x, next.y - p.y)
  })
  return Math.max(9, Math.min(18, Math.min(...lens) / 11))
}

function spawn(tip) {
  for (let i = 0; i < 2; i += 1) {
    sparks.push({
      x: tip.x + (Math.random() - 0.5) * 4,
      y: tip.y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 1.5,
      vy: -Math.random() * 1.3 - 0.2,
      life: 1,
      size: 0.8 + Math.random() * 1.6
    })
  }
  if (sparks.length > 220) sparks.splice(0, sparks.length - 220)
}

function paintSparks(ctx) {
  if (!sparks.length) return
  ctx.save()
  ctx.fillStyle = gold.value
  for (const spark of sparks) {
    spark.x += spark.vx
    spark.y += spark.vy
    spark.vy += 0.03
    spark.life -= 0.03
    if (spark.life <= 0) continue
    ctx.globalAlpha = Math.max(0, spark.life)
    ctx.beginPath()
    ctx.arc(spark.x, spark.y, spark.size, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  sparks = sparks.filter((spark) => spark.life > 0)
}

function paintNeedle(ctx, tip) {
  if (!tip) return
  ctx.save()
  ctx.fillStyle = '#fff6dc'
  ctx.shadowColor = gold.value
  ctx.shadowBlur = 12
  ctx.beginPath()
  ctx.arc(tip.x, tip.y, 2.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 246, 220, 0.85)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(tip.x - 7, tip.y)
  ctx.lineTo(tip.x + 7, tip.y)
  ctx.moveTo(tip.x, tip.y - 7)
  ctx.lineTo(tip.x, tip.y + 7)
  ctx.stroke()
  ctx.restore()
}

function paint() {
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  const size = box()
  if (!ctx || !size) return
  ctx.setTransform(canvas.width / size.width, 0, 0, canvas.height / size.height, 0, 0)
  ctx.clearRect(0, 0, size.width, size.height)
  const corners = cornersPx()
  if (!corners) return
  const tip = drawStitches(ctx, buildStitches(corners, pitchOf(corners)), {
    progress,
    color: gold.value,
    highlight: '#f6e4b6',
    width: 2.4,
    glow: 7
  })
  if (tip) {
    if (tip.index !== lastIndex) {
      lastIndex = tip.index
      if (tip.index % 3 === 0) emit('stitch', tip.index)
    }
    spawn(tip)
  }
  paintSparks(ctx)
  paintNeedle(ctx, tip)
}

function resize() {
  const canvas = canvasRef.value
  const size = box()
  if (!canvas || !size) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const width = Math.round(size.width * dpr)
  const height = Math.round(size.height * dpr)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  paint()
}

function tick(now) {
  progress = Math.min(1, (now - startedAt) / props.duration)
  paint()
  // 缝完后留一小段尾巴，让针尖的星尘自然落完
  if (progress >= 1 && (!sparks.length || now > tailUntil)) {
    finish()
    return
  }
  raf = window.requestAnimationFrame(tick)
}

function begin() {
  window.cancelAnimationFrame(raf)
  if (still()) {
    finish()
    return
  }
  progress = 0
  sparks = []
  lastIndex = -1
  finished.value = false
  startedAt = performance.now()
  tailUntil = startedAt + props.duration + 900
  raf = window.requestAnimationFrame(tick)
}

function finish() {
  window.cancelAnimationFrame(raf)
  progress = 1
  sparks = []
  paint()
  finished.value = true
  emit('done')
}

/** 不在缝合中：按 done 状态画满或清空。 */
function settle() {
  window.cancelAnimationFrame(raf)
  sparks = []
  progress = props.done ? 1 : 0
  finished.value = !!props.done
  paint()
}

watch(
  () => props.active,
  (on) => {
    if (on) begin()
    else if (!props.done) settle()
  }
)
watch(
  () => props.done,
  () => {
    if (!props.active) settle()
  }
)
watch(
  () => props.corners,
  () => {
    if (!props.active) settle()
  },
  { deep: true }
)

onMounted(() => {
  gold.value = readGold()
  resize()
  if (typeof ResizeObserver !== 'undefined' && canvasRef.value) {
    observer = new ResizeObserver(() => resize())
    observer.observe(canvasRef.value)
  }
  if (props.active) begin()
  else settle()
})

onBeforeUnmount(() => {
  window.cancelAnimationFrame(raf)
  observer?.disconnect()
  observer = null
  sparks = []
})
</script>

<template>
  <div class="rb-stitch" :class="{ 'is-done': done || finished }" aria-hidden="true">
    <canvas ref="canvasRef" />
  </div>
</template>
