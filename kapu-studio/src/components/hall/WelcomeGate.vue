<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { bgm } from '../../engine/bgmEngine.js'

const props = defineProps({
  brand: { type: String, default: '西兰卡普' },
  welcome: { type: Object, default: () => ({}) },
  image: { type: String, default: '' }
})
const emit = defineEmits(['enter', 'opening'])

const bg = ref('')
const leaving = ref(false)
const reduce = ref(false)
const ready = ref(false)
const bgCanvas = ref(null)
const scrimCanvas = ref(null)
const rootEl = ref(null)
const tilt = ref({ x: 0, y: 0 })

let image = null
let progress = 0
let raf = 0
let startAt = 0
let pointer = { x: 0, y: 0, active: false }
let dpr = 1
let size = { w: 0, h: 0 }
let needsScrim = false
let scrimRaf = 0

const warpLines = Array.from({ length: 42 }, (_, i) => i)
const motifs = ['八瓣花', '凤穿牡丹', '台台虎', '阳雀花', '金勾莲', '梭罗花', '蝴蝶花', '小龙花']

const verse = computed(() => props.welcome.verse || '经线不断，纬线成花。\n一块铺盖，盖过百年日子。')

onMounted(async () => {
  reduce.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  bg.value = props.image ? await resolveAssetUrl(props.image) : ''
  if (bg.value) {
    image = await loadImage(bg.value)
  }
  if (reduce.value) {
    progress = 1
    ready.value = true
  }
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('pointermove', onPointer, { passive: true })
  window.addEventListener('pointerleave', onLeave)
  if (!reduce.value) {
    startAt = performance.now()
    raf = requestAnimationFrame(loop)
  } else {
    paint()
  }
})

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function resize() {
  const root = rootEl.value
  if (!root) return
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  size = { w: root.clientWidth, h: root.clientHeight }
  for (const canvas of [bgCanvas.value, scrimCanvas.value]) {
    if (!canvas) continue
    canvas.width = Math.round(size.w * dpr)
    canvas.height = Math.round(size.h * dpr)
    canvas.style.width = `${size.w}px`
    canvas.style.height = `${size.h}px`
  }
  paint()
}

function paint() {
  paintBg()
  paintScrim()
}

function paintBg() {
  const canvas = bgCanvas.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, size.w, size.h)
  if (!image) {
    ctx.fillStyle = '#1c1916'
    ctx.fillRect(0, 0, size.w, size.h)
    return
  }
  const scale = Math.max(size.w / image.width, size.h / image.height)
  const w = image.width * scale
  const h = image.height * scale
  ctx.drawImage(image, (size.w - w) / 2, (size.h - h) / 2, w, h)
}

function noise(x, y) {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return v - Math.floor(v)
}

function paintScrim() {
  const canvas = scrimCanvas.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, size.w, size.h)
  // 暗场
  const grad = ctx.createLinearGradient(0, 0, size.w * 0.4, size.h)
  grad.addColorStop(0, 'rgba(22, 17, 14, 0.9)')
  grad.addColorStop(0.55, 'rgba(22, 17, 14, 0.82)')
  grad.addColorStop(1, 'rgba(16, 12, 10, 0.94)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size.w, size.h)

  // 经线
  ctx.save()
  for (let i = 0; i < warpLines.length; i += 1) {
    const x = ((i + 0.5) / warpLines.length) * size.w
    const a = 0.05 + (i % 5) * 0.012
    ctx.strokeStyle = `rgba(214, 176, 108, ${a})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, size.h)
    ctx.stroke()
  }
  ctx.restore()

  // 织造进度：一格格把暗场挖开（留一层薄纱，避免掀开后台词糊在照片上）
  const cols = 46
  const rows = 26
  const cw = size.w / cols
  const ch = size.h / rows
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  const p = progress
  for (let c = 0; c < cols; c += 1) {
    for (let r = 0; r < rows; r += 1) {
      const wave = (c / cols) * 0.78 + (r / rows) * 0.16 + noise(c, r) * 0.1
      if (p * 1.05 < wave) continue
      const alpha = Math.min(1, (p * 1.05 - wave) * 6) * 0.78
      ctx.fillStyle = `rgba(0,0,0,${alpha})`
      ctx.fillRect(c * cw - 0.5, r * ch - 0.5, cw + 1, ch + 1)
    }
  }
  ctx.restore()

  // 静态压暗：中央椭光、上下渐层，保证标题与印章始终立得住
  ctx.save()
  const vg = ctx.createRadialGradient(size.w * 0.5, size.h * 0.46, size.w * 0.05, size.w * 0.5, size.h * 0.5, size.w * 0.78)
  vg.addColorStop(0, 'rgba(16, 12, 10, 0.42)')
  vg.addColorStop(0.55, 'rgba(14, 10, 9, 0.2)')
  vg.addColorStop(1, 'rgba(9, 7, 6, 0.62)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, size.w, size.h)

  const top = ctx.createLinearGradient(0, 0, 0, size.h * 0.3)
  top.addColorStop(0, 'rgba(12, 9, 8, 0.62)')
  top.addColorStop(1, 'rgba(12, 9, 8, 0)')
  ctx.fillStyle = top
  ctx.fillRect(0, 0, size.w, size.h * 0.3)

  const bottom = ctx.createLinearGradient(0, size.h * 0.58, 0, size.h)
  bottom.addColorStop(0, 'rgba(10, 7, 6, 0)')
  bottom.addColorStop(1, 'rgba(9, 6, 5, 0.78)')
  ctx.fillStyle = bottom
  ctx.fillRect(0, size.h * 0.58, size.w, size.h * 0.42)
  ctx.restore()

  // 指针处的一盏灯：随鼠标走，暖光提亮局部
  if (pointer.active) {
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    const r = Math.min(size.w, size.h) * 0.3
    const g = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, r)
    g.addColorStop(0, 'rgba(0,0,0,0.55)')
    g.addColorStop(0.5, 'rgba(0,0,0,0.26)')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(pointer.x, pointer.y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    const glow = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, r * 1.15)
    glow.addColorStop(0, 'rgba(236, 200, 126, 0.22)')
    glow.addColorStop(0.45, 'rgba(214, 150, 96, 0.08)')
    glow.addColorStop(1, 'rgba(232, 196, 122, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(pointer.x - r * 1.2, pointer.y - r * 1.2, r * 2.4, r * 2.4)
    ctx.restore()
  }
}

function loop(now) {
  const t = Math.min(1, (now - startAt) / 2400)
  progress = 1 - Math.pow(1 - t, 2.2)
  paintScrim()
  if (t >= 1) {
    ready.value = true
    raf = 0
    return
  }
  raf = requestAnimationFrame(loop)
}

function scheduleScrim() {
  if (scrimRaf) return
  scrimRaf = requestAnimationFrame(() => {
    scrimRaf = 0
    paintScrim()
  })
}

function onPointer(event) {
  if (leaving.value) return
  const rect = rootEl.value?.getBoundingClientRect()
  if (!rect) return
  pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top, active: true }
  tilt.value = {
    x: ((event.clientX - rect.left) / rect.width - 0.5) * -6,
    y: ((event.clientY - rect.top) / rect.height - 0.5) * 5
  }
  scheduleScrim()
}

function onLeave() {
  pointer.active = false
  tilt.value = { x: 0, y: 0 }
  scheduleScrim()
}

function enter() {
  if (leaving.value) return
  bgm.unlock()
  emit('opening')
  if (reduce.value) {
    emit('enter')
    return
  }
  leaving.value = true
  pointer.active = false
  startAt = performance.now()
  const from = progress
  const dur = 720
  const finish = (now) => {
    const t = Math.min(1, (now - startAt) / dur)
    progress = from + (1 - from) * t
    paintScrim()
    if (t < 1) requestAnimationFrame(finish)
  }
  requestAnimationFrame(finish)
  window.setTimeout(() => emit('enter'), 1120)
}

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  cancelAnimationFrame(scrimRaf)
  window.removeEventListener('resize', resize)
  window.removeEventListener('pointermove', onPointer)
  window.removeEventListener('pointerleave', onLeave)
})
</script>

<template>
  <section
    ref="rootEl"
    class="gate"
    :class="{ leaving, ready }"
    aria-label="展厅入口"
  >
    <canvas ref="bgCanvas" class="gate-bg" />
    <canvas ref="scrimCanvas" class="gate-scrim" />

    <div class="gate-warp" aria-hidden="true">
      <i v-for="n in warpLines" :key="n" :style="{ left: ((n - 0.5) / warpLines.length) * 100 + '%', transitionDelay: (n % 12) * 0.03 + 's' }" />
    </div>

    <div class="gate-copy" :style="{ transform: `rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)` }">
      <p class="gate-kicker">
        <span class="gate-kicker-line" />
        {{ welcome.kicker || '土家织锦 · 国家级非物质文化遗产' }}
      </p>
      <h1 class="gate-title">
        <span v-for="(ch, i) in (welcome.title || brand).split('')" :key="i" :style="{ animationDelay: 0.32 + i * 0.09 + 's' }">{{ ch }}</span>
      </h1>
      <p class="gate-verse">{{ verse }}</p>
      <div class="gate-actions">
        <button class="gate-enter" type="button" @click="enter">
          <span class="gate-enter-ico" aria-hidden="true">
            <i /><i /><i />
          </span>
          {{ welcome.button || '织锦启门 · 入厅参观' }}
        </button>
        <span class="gate-hint">{{ welcome.hint || '拖动鼠标，光会跟着梭子走' }}</span>
      </div>
    </div>

    <div class="gate-side" aria-hidden="true">西兰卡普 · 花铺盖</div>

    <div class="gate-seal" aria-hidden="true">西兰</div>

    <div class="gate-motifs" aria-hidden="true">
      <div class="gate-motifs-track">
        <span v-for="(m, i) in [...motifs, ...motifs]" :key="i">{{ m }}<i>◆</i></span>
      </div>
    </div>

    <div class="gate-corner tl" aria-hidden="true" />
    <div class="gate-corner tr" aria-hidden="true" />
    <div class="gate-corner bl" aria-hidden="true" />
    <div class="gate-corner br" aria-hidden="true" />
  </section>
</template>
