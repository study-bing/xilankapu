<script setup>
/**
 * 大屏舞台：底图 + 热点 + 3D 氛围三层。
 *
 * 1. 底图与后台配置的热点坐标完全沿用（spot.x/y/w/h 百分比），拖拽平移、鼠标视差也保留；
 * 2. 微 3D 透视：鼠标移动时舞台按 perspective(1400px) 轻微倾斜，限制在 ±1.5° 以内，触屏不倾斜；
 * 3. 粒子层交给 HallParticles3D；热点是「鎏金展签卡」——缩略图 + 铭牌 + 查看提示，背后一圈扩散涟漪，悬停整块热区亮起并触发微交互音效；
 * 4. 有弹窗打开时（focus）镜头微推近 scale(1.06) 并压暗虚化，关闭后回弹。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
const thumbs = ref({})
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

/**
 * 热区展签卡上的缩略图：优先用后台填的动态图，其次用热区自己的配图。
 * 底图换成平铺纹样后，热区如果还是「隐形按钮」，整厅看上去就没有可点的东西；
 * 所以每张卡片都带一张图 + 铭牌 + 「查看」提示，图片可能是 asset://，要异步换成真实地址。
 */
watch(
  () => props.hotspots,
  async (list) => {
    const next = {}
    for (const spot of list || []) {
      const src = spot.media || spot.image
      next[spot.id] = src ? await resolveAssetUrl(src) : ''
    }
    thumbs.value = next
  },
  { immediate: true, deep: true }
)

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
            v-for="spot in hotspots"
            :key="spot.id"
            class="hall-hotspot"
            :class="{
              'is-link': !!spot.to,
              'is-active': activeHotspot && spot.id === activeHotspot
            }"
            type="button"
            :style="{ left: spot.x + '%', top: spot.y + '%', width: spot.w + '%', height: spot.h + '%' }"
            :aria-label="spot.label"
            @pointerdown.stop
            @pointerenter="hover"
            @focus="hover"
            @click.stop="emit('open', spot)"
          >
            <span class="hotspot-card">
              <span class="hotspot-thumb">
                <img v-if="thumbs[spot.id]" :src="thumbs[spot.id]" alt="" loading="lazy" aria-hidden="true" />
                <i v-else class="hotspot-emblem" aria-hidden="true" />
              </span>
              <span class="hotspot-plate">
                <b>{{ spot.label }}</b>
                <em>{{ spot.to ? '前往' : '查看' }}</em>
              </span>
            </span>
            <i class="hotspot-ring" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
    <HallParticles3D :hall-key="hallKey" :paused="paused" />
    <div class="hall-vignette" aria-hidden="true" />
    <div class="hall-torch" aria-hidden="true" />
  </div>
</template>
