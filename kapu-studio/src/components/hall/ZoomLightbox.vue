<script setup>
/**
 * 高清暗室鉴赏灯箱：滚轮缩放（1×~5×）+ 拖拽平移 + 双击复位，右侧铭牌由插槽传入。
 * 浮层 Teleport 到 .portal-root：展柜弹窗本身 overflow:hidden 且带 transform，
 * 留在弹窗里会被裁掉、也盖不住整屏。
 * ESC 用捕获阶段拦截并停止传播，避免同一下按键把底下的展柜弹窗一起关掉。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-vue-next'
import MuseumFrame from './MuseumFrame.vue'
import { sound } from '../../engine/soundEngine.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'

const props = defineProps({
  /** 素材引用（asset://… 或站内路径）或已解析的地址 */
  src: { type: String, default: '' },
  alt: { type: String, default: '' }
})
const emit = defineEmits(['close'])

const target = typeof document !== 'undefined' ? document.querySelector('.portal-root') : null
const url = ref('')
watch(
  () => props.src,
  async (src) => {
    url.value = src ? await resolveAssetUrl(src) : ''
  },
  { immediate: true }
)
const scale = ref(1)
const offset = ref({ x: 0, y: 0 })
const dragging = ref(false)
const stage = ref(null)
let start = null

function clampScale(value) {
  return Math.min(5, Math.max(1, value))
}
function reset() {
  scale.value = 1
  offset.value = { x: 0, y: 0 }
}
function zoomBy(factor) {
  const next = clampScale(scale.value * factor)
  if (next === scale.value) return
  scale.value = next
  if (next === 1) offset.value = { x: 0, y: 0 }
}
function onWheel(event) {
  zoomBy(event.deltaY < 0 ? 1.16 : 1 / 1.16)
}
function clampOffset(x, y) {
  const box = stage.value ? stage.value.getBoundingClientRect() : null
  const limitX = box ? ((scale.value - 1) * box.width) / 2 : 0
  const limitY = box ? ((scale.value - 1) * box.height) / 2 : 0
  return { x: Math.min(limitX, Math.max(-limitX, x)), y: Math.min(limitY, Math.max(-limitY, y)) }
}
function onDown(event) {
  if (scale.value <= 1) return
  dragging.value = true
  start = { x: event.clientX - offset.value.x, y: event.clientY - offset.value.y }
  try {
    stage.value?.setPointerCapture?.(event.pointerId)
  } catch {
    // 合成事件没有可捕获的指针，忽略即可
  }
}
function onMove(event) {
  if (!dragging.value || !start) return
  offset.value = clampOffset(event.clientX - start.x, event.clientY - start.y)
}
function onUp() {
  dragging.value = false
  start = null
}
function toggle() {
  if (scale.value > 1) reset()
  else scale.value = 2
}
function close() {
  sound.playClose()
  emit('close')
}
function onKey(event) {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  close()
}

onMounted(() => {
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('pointerup', onUp)
  sound.playOpen()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('pointerup', onUp)
})
</script>

<template>
  <Teleport to=".portal-root" :disabled="!target">
    <div class="ex-mask" data-museum="1" @click.self="close">
      <MuseumFrame as="section" class="ex-panel ex-lightbox" :inner="false">
        <button class="ex-icon-btn ex-close" type="button" aria-label="关闭" @click="close">
          <X :size="18" />
        </button>
        <div
          ref="stage"
          class="ex-lightbox-stage"
          :class="{ 'is-zoomed': scale > 1, 'is-dragging': dragging }"
          @wheel.prevent="onWheel"
          @pointerdown="onDown"
          @pointermove="onMove"
          @dblclick="toggle"
        >
          <img
            :src="url"
            :alt="alt"
            draggable="false"
            :style="{ '--s': scale, '--tx': `${offset.x}px`, '--ty': `${offset.y}px` }"
          />
          <div class="ex-lightbox-tools" @pointerdown.stop @dblclick.stop>
            <button class="ex-icon-btn" type="button" aria-label="放大" @click="zoomBy(1.25)">
              <ZoomIn :size="17" />
            </button>
            <button class="ex-icon-btn" type="button" aria-label="缩小" @click="zoomBy(0.8)">
              <ZoomOut :size="17" />
            </button>
            <button class="ex-icon-btn" type="button" aria-label="复位" @click="reset">
              <RotateCcw :size="17" />
            </button>
          </div>
          <span class="ex-lightbox-zoom">{{ Math.round(scale * 100) }}%</span>
        </div>
        <aside class="ex-side">
          <slot />
        </aside>
      </MuseumFrame>
    </div>
  </Teleport>
</template>
