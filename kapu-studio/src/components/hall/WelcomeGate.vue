<script setup>
/**
 * 迎宾序幕：暗墨丝绸帷幕上，Canvas 实时绘制流动的鎏金与朱砂丝线经纬网。
 *
 * - 主按钮「推开织锦之门」：播放锦匣开启 + 梭子声，丝绸帷幕向两侧拉开（1.1s）后进入大屏；
 * - 右上角「直接入馆」：不播帷幕，直接进入；
 * - 系统开了「减少动态效果」或性能降级时，只画一帧静态丝线，不起循环；
 * - 底图与热点都不在这里，大屏底图仍由 HallStage 提供。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { sound } from '../../engine/soundEngine.js'
import { settings } from '../../engine/settings.js'

const props = defineProps({
  brand: { type: String, default: '西兰卡普' },
  welcome: { type: Object, default: () => ({}) }
})
const emit = defineEmits(['enter', 'opening'])

const rootEl = ref(null)
const canvasEl = ref(null)
const leaving = ref(false)

const title = computed(() => props.welcome.title || props.brand)
const verse = computed(() => props.welcome.verse || '经线不断，纬线成花。\n一块铺盖，盖过百年日子。')

let raf = 0
let timer = 0
let dpr = 1
let size = { w: 0, h: 0 }
let reduce = false
let threads = []

function build() {
  const { w, h } = size
  const warp = Math.max(18, Math.round(w / 46))
  const weft = Math.max(10, Math.round(h / 52))
  threads = []
  for (let i = 0; i < warp; i += 1) {
    threads.push({ axis: 'x', at: ((i + 0.5) / warp) * w, amp: 5 + (i % 5) * 1.6, phase: i * 0.7, crimson: false, speed: 26 + (i % 7) * 9 })
  }
  for (let i = 0; i < weft; i += 1) {
    threads.push({ axis: 'y', at: ((i + 0.5) / weft) * h, amp: 4 + (i % 4) * 1.4, phase: i * 1.1, crimson: i % 3 === 1, speed: 18 + (i % 5) * 7 })
  }
}

function threadPath(ctx, thread, t) {
  const { w, h } = size
  const step = 36
  ctx.beginPath()
  if (thread.axis === 'x') {
    for (let y = -step; y <= h + step; y += step) {
      const x = thread.at + Math.sin(y * 0.006 + t * 0.5 + thread.phase) * thread.amp
      if (y === -step) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
  } else {
    for (let x = -step; x <= w + step; x += step) {
      const y = thread.at + Math.sin(x * 0.005 + t * 0.4 + thread.phase) * thread.amp
      if (x === -step) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
  }
}

/** 中央八瓣花：两个错开 45° 的方框 + 八片花瓣 + 同心圆，全部用细金线勾勒。 */
function rosette(ctx, t) {
  const { w, h } = size
  const cx = w / 2
  const cy = h * 0.47
  const r = Math.min(w, h) * 0.36
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(t * 0.02)
  ctx.lineWidth = 1
  for (let k = 0; k < 2; k += 1) {
    ctx.save()
    ctx.rotate((k * Math.PI) / 4)
    ctx.strokeStyle = 'rgba(217, 178, 111, 0.2)'
    ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44)
    ctx.restore()
  }
  ctx.strokeStyle = 'rgba(166, 44, 59, 0.28)'
  for (let i = 0; i < 8; i += 1) {
    ctx.save()
    ctx.rotate((i * Math.PI) / 4)
    ctx.beginPath()
    ctx.ellipse(r * 0.5, 0, r * 0.5, r * 0.17, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
  ctx.strokeStyle = 'rgba(245, 223, 169, 0.16)'
  for (const k of [0.3, 0.52, 0.98]) {
    ctx.beginPath()
    ctx.arc(0, 0, r * k, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}

function paint(now) {
  const canvas = canvasEl.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  const t = (now || 0) / 1000
  const { w, h } = size
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  // 经纬底线
  ctx.lineWidth = 1
  for (const thread of threads) {
    threadPath(ctx, thread, t)
    ctx.strokeStyle = thread.crimson ? 'rgba(166, 44, 59, 0.26)' : 'rgba(217, 178, 111, 0.13)'
    ctx.stroke()
  }
  // 沿丝线流动的高光：像梭子带着一段亮线划过
  for (const thread of threads) {
    threadPath(ctx, thread, t)
    ctx.setLineDash([70, 260])
    ctx.lineDashOffset = -t * thread.speed
    ctx.strokeStyle = thread.crimson ? 'rgba(201, 59, 77, 0.6)' : 'rgba(245, 223, 169, 0.5)'
    ctx.stroke()
  }
  ctx.setLineDash([])
  rosette(ctx, t)
}

function frame(now) {
  raf = requestAnimationFrame(frame)
  paint(now)
}

function resize() {
  const root = rootEl.value
  const canvas = canvasEl.value
  if (!root || !canvas) return
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  size = { w: root.clientWidth, h: root.clientHeight }
  canvas.width = Math.round(size.w * dpr)
  canvas.height = Math.round(size.h * dpr)
  build()
  paint(performance.now())
}

function sync() {
  if (raf) {
    cancelAnimationFrame(raf)
    raf = 0
  }
  if (reduce || settings.liteFx) return
  raf = requestAnimationFrame(frame)
}

function enter() {
  if (leaving.value) return
  leaving.value = true
  emit('opening')
  sound.playUnbox()
  sound.playShuttle()
  if (reduce) {
    emit('enter')
    return
  }
  timer = window.setTimeout(() => emit('enter'), 1100)
}

function skip() {
  if (leaving.value) return
  leaving.value = true
  // fast：没有帷幕拉开的过程，展厅立刻露面，入场点亮也就不用等门缝
  emit('opening', { fast: true })
  sound.playShuttle()
  emit('enter')
}

onMounted(() => {
  reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  resize()
  window.addEventListener('resize', resize)
  sync()
})

onBeforeUnmount(() => {
  if (raf) cancelAnimationFrame(raf)
  window.clearTimeout(timer)
  window.removeEventListener('resize', resize)
})
</script>

<template>
  <section ref="rootEl" class="gate" :class="{ leaving }" aria-label="展厅入口">
    <div class="gate-doors" aria-hidden="true">
      <div class="gate-door left" />
      <div class="gate-door right" />
    </div>
    <canvas ref="canvasEl" class="gate-threads" aria-hidden="true" />

    <button class="gate-skip" type="button" @click="skip">直接入馆</button>

    <div class="gate-copy">
      <div class="gate-seal" aria-hidden="true">西兰</div>
      <p class="gate-kicker">
        <span class="gate-kicker-line" />
        {{ welcome.kicker || '土家织锦 · 国家级非物质文化遗产' }}
        <span class="gate-kicker-line is-right" />
      </p>
      <h1 class="gate-title">
        <span v-for="(ch, i) in title.split('')" :key="i" :style="{ animationDelay: 0.3 + i * 0.09 + 's' }">{{ ch }}</span>
      </h1>
      <p class="gate-verse">{{ verse }}</p>
      <div class="gate-actions">
        <button class="gate-enter m-btn m-btn-primary gold-sheen" type="button" @click="enter">
          {{ welcome.button || '推开织锦之门' }}
        </button>
        <span class="gate-hint">{{ welcome.hint || '五厅漫游 · 纹样定制 · 残片重生' }}</span>
      </div>
    </div>

    <div class="gate-corner tl" aria-hidden="true" />
    <div class="gate-corner tr" aria-hidden="true" />
    <div class="gate-corner bl" aria-hidden="true" />
    <div class="gate-corner br" aria-hidden="true" />
  </section>
</template>
