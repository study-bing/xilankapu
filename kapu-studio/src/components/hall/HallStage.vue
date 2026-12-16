<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { resolveAssetUrl } from '../../utils/assetUrl.js'

const props = defineProps({
  scene: { type: Object, default: () => ({}) },
  hotspots: { type: Array, default: () => [] },
  activeHotspot: { type: String, default: '' },
  title: { type: String, default: '' }
})
const emit = defineEmits(['open'])

const DUST = [7, 15, 23, 31, 40, 49, 58, 66, 74, 82, 90, 96]

const bg = ref('')
const stageEl = ref(null)
const offset = ref({ x: 0, y: 0 })
const parallax = ref({ x: 0, y: 0 })
const torch = ref({ x: 50, y: 45 })
const world = ref({ width: 0, height: 0 })
const dragging = ref(false)
const coarse = ref(false)
let origin = null
let observer = null

const ar = computed(() => {
  const width = Number(props.scene?.width) || 1280
  const height = Number(props.scene?.height) || 720
  return width / height
})

const worldStyle = computed(() => ({
  '--ar': ar.value,
  width: world.value.width ? `${world.value.width}px` : undefined,
  height: world.value.height ? `${world.value.height}px` : undefined,
  transform: `translate(calc(-50% + ${offset.value.x + parallax.value.x}px), calc(-50% + ${offset.value.y + parallax.value.y}px))`
}))

watch(
  () => props.scene?.image,
  async (src) => {
    bg.value = src ? await resolveAssetUrl(src) : ''
    offset.value = { x: 0, y: 0 }
    parallax.value = { x: 0, y: 0 }
  },
  { immediate: true }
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
}

function onUp() {
  dragging.value = false
  origin = null
}

function onLeave() {
  if (!dragging.value) parallax.value = { x: 0, y: 0 }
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
    :class="{ dragging }"
    :style="{ '--tx': torch.x + '%', '--ty': torch.y + '%' }"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @pointerleave="onLeave"
  >
    <div class="hall-stage-world" :style="worldStyle">
      <div class="hall-stage-plate" :style="{ backgroundImage: bg ? `url(${bg})` : 'none' }">
        <button
          v-for="spot in hotspots"
          :key="spot.id"
          class="hall-hotspot"
          :class="{
            'edge-l': spot.x < 12,
            'edge-r': spot.x > 86,
            'edge-t': spot.y < 14,
            'is-active': activeHotspot && spot.id === activeHotspot
          }"
          type="button"
          :style="{ left: spot.x + '%', top: spot.y + '%', width: spot.w + '%', height: spot.h + '%' }"
          :aria-label="spot.label"
          @pointerdown.stop
          @click.stop="emit('open', spot)"
        >
          <i />
          <span>{{ spot.label }}</span>
        </button>
      </div>
    </div>
    <div class="hall-vignette" aria-hidden="true" />
    <div class="hall-torch" aria-hidden="true" />
    <div class="hall-dust" aria-hidden="true">
      <i
        v-for="(left, index) in DUST"
        :key="index"
        :style="{
          left: left + '%',
          animationDelay: -index * 0.85 + 's',
          animationDuration: 8 + (index % 5) + 's'
        }"
      />
    </div>
  </div>
</template>
