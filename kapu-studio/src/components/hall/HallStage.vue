<script setup>
/**
 * 大屏舞台：底图 + 热点 + 3D 氛围三层。
 *
 * 1. 底图与后台配置的热点坐标完全沿用（spot.x/y/w/h 百分比），拖拽平移、鼠标视差也保留；
 * 2. 微 3D 透视：鼠标移动时舞台按 perspective(1400px) 轻微倾斜，限制在 ±1.5° 以内，触屏不倾斜；
 * 3. 有弹窗打开时（focus）镜头微推近 scale(1.06) 并压暗虚化，关闭后回弹。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Plus } from 'lucide-vue-next'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import HallParticles3D from './HallParticles3D.vue'
import { sound } from '../../engine/soundEngine.js'

const props = defineProps({
  scene: { type: Object, default: () => ({}) },
  hotspots: { type: Array, default: () => [] },
  activeHotspot: { type: String, default: '' },
  title: { type: String, default: '' },
  hallKey: { type: String, default: '' },
  /** 有弹窗打开：暂停粒子循环 */
  paused: { type: Boolean, default: false },
  /** 有弹窗打开：镜头微推近 + 暗角虚化 */
  focus: { type: Boolean, default: false }
})
const emit = defineEmits(['open'])

const bg = ref('')
const stageEl = ref(null)
const offset = ref({ x: 0, y: 0 })
const parallax = ref({ x: 0, y: 0 })
const tilt = ref({ x: 0, y: 0 })
const torch = ref({ x: 50, y: 45 })
const world = ref({ width: 0, height: 0 })
const dragging = ref(false)
const coarse = ref(false)
let origin = null
let observer = null

const TILT_LIMIT = 1.5

const ar = computed(() => {
  const width = Number(props.scene?.width) || 1280
  const height = Number(props.scene?.height) || 720
  return width / height
})

const worldStyle = computed(() => {
  const transform = [
    `translate(calc(-50% + ${offset.value.x + parallax.value.x}px), calc(-50% + ${offset.value.y + parallax.value.y}px))`,
    `perspective(1400px)`,
    `rotateX(${tilt.value.y}deg)`,
    `rotateY(${tilt.value.x}deg)`
  ].join(' ')
  return {
    '--ar': ar.value,
    width: world.value.width ? `${world.value.width}px` : undefined,
    height: world.value.height ? `${world.value.height}px` : undefined,
    transform
  }
})

watch(
  () => props.scene?.image,
  async (src) => {
    bg.value = src ? await resolveAssetUrl(src) : ''
    offset.value = { x: 0, y: 0 }
    parallax.value = { x: 0, y: 0 }
    tilt.value = { x: 0, y: 0 }
  },
  { immediate: true }
)

const anchors = {
  'HZ-H1': [22, 35, true], 'HZ-H2': [58, 84], 'HZ-H3': [36, 50, true],
  'HZ-C1': [54, 71], 'HZ-C2': [42, 72], 'HZ-C3': [44, 40, true],
  'HZ-P1': [50, 98], 'HZ-P2': [65, 87], 'HZ-P3': [91, 15],
  'HZ-D1': [29, 23], 'HZ-D2': [20, 51, true],
  'HZ-I1': [45, 76], 'HZ-I2': [45, 64, true], 'HZ-I3': [42, 64]
}

const pins = computed(() => props.hotspots.map((spot) => {
  const anchor = props.scene.image?.endsWith('-woven.jpg') && anchors[spot.id]
  const [horizontal, vertical, left] = anchor || [50, 50, Number(spot.x) + spot.w / 2 > 60]
  return {
    spot, left,
    style: {
      left: `${spot.x}%`, top: `${spot.y}%`, width: `${spot.w}%`, height: `${spot.h}%`,
      '--pin-x': `${horizontal}%`, '--pin-y': `${vertical}%`
    }
  }
}))

function measure() {
  const stage = stageEl.value
  if (!stage) return
  const w = stage.clientWidth
  const h = stage.clientHeight
  const ratio = ar.value || 16 / 9
  world.value = {
    width: Math.max(w, h * ratio),
    height: Math.max(h, w / ratio)
  }
  offset.value = clamp(offset.value)
}

function limits() {
  const stage = stageEl.value
  if (!stage || !world.value.width) return { x: 0, y: 0 }
  return {
    x: Math.max(0, (world.value.width - stage.clientWidth) / 2),
    y: Math.max(0, (world.value.height - stage.clientHeight) / 2)
  }
}

function clamp(next) {
  const bound = limits()
  return {
    x: Math.max(-bound.x, Math.min(bound.x, next.x)),
    y: Math.max(-bound.y, Math.min(bound.y, next.y))
  }
}

function onDown(event) {
  if (event.target.closest('.hall-hotspot')) return
  dragging.value = true
  origin = { x: event.clientX - offset.value.x, y: event.clientY - offset.value.y, pointer: event.pointerId }
  stageEl.value?.setPointerCapture?.(event.pointerId)
}

function onMove(event) {
  if (stageEl.value && !coarse.value) {
    const box = stageEl.value.getBoundingClientRect()
    torch.value = {
      x: ((event.clientX - box.left) / box.width) * 100,
      y: ((event.clientY - box.top) / box.height) * 100
    }
  }
  if (dragging.value && origin) {
    offset.value = clamp({ x: event.clientX - origin.x, y: event.clientY - origin.y })
    return
  }
  if (coarse.value || !stageEl.value || !world.value.width) return
  const rect = stageEl.value.getBoundingClientRect()
  const px = (event.clientX - rect.left) / rect.width - 0.5
  const py = (event.clientY - rect.top) / rect.height - 0.5
  parallax.value = {
    x: px * world.value.width * -0.024,
    y: py * world.value.height * -0.024
  }
  tilt.value = {
    x: Math.max(-TILT_LIMIT, Math.min(TILT_LIMIT, px * TILT_LIMIT * 2)),
    y: Math.max(-TILT_LIMIT, Math.min(TILT_LIMIT, -py * TILT_LIMIT * 2))
  }
}

function onUp() {
  dragging.value = false
  origin = null
}

function onLeave() {
  if (!dragging.value) {
    parallax.value = { x: 0, y: 0 }
    tilt.value = { x: 0, y: 0 }
  }
}

function hover() {
  sound.playHover()
}

onMounted(() => {
  coarse.value = window.matchMedia('(pointer: coarse)').matches
  measure()
  if (typeof ResizeObserver !== 'undefined' && stageEl.value) {
    observer = new ResizeObserver(() => measure())
    observer.observe(stageEl.value)
  } else {
    window.addEventListener('resize', measure)
  }
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', measure)
})

watch(ar, () => measure())
</script>

<template>
  <div
    ref="stageEl"
    class="hall-stage"
    :class="{ dragging, 'is-focused': focus }"
    :style="{ '--tx': torch.x + '%', '--ty': torch.y + '%' }"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @pointerleave="onLeave"
  >
    <div class="hall-stage-world" :style="worldStyle">
      <div class="hall-stage-zoom">
        <div class="hall-stage-plate" :style="{ backgroundImage: bg ? `url(${bg})` : 'none' }">
          <button
            v-for="{ spot, left, style } in pins"
            :key="spot.id"
            class="hall-hotspot"
            :class="{
              'is-left': left,
              'is-active': activeHotspot && spot.id === activeHotspot
            }"
            type="button"
            :style="style"
            :aria-label="spot.label"
            @pointerdown.stop
            @pointerenter="hover"
            @focus="hover"
            @click.stop="emit('open', spot)"
          >
            <span class="hotspot-pin" aria-hidden="true">
              <Plus :size="17" />
              <b>{{ spot.label }}</b>
            </span>
          </button>
        </div>
      </div>
    </div>
    <HallParticles3D :hall-key="hallKey" :paused="paused" />
    <div class="hall-vignette" aria-hidden="true" />
    <div class="hall-torch" aria-hidden="true" />
  </div>
</template>
