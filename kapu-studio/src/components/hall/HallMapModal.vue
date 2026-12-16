<script setup>
/**
 * 全馆暗金全息导览：鸟瞰图 + 发光路径 + 当前厅脉冲光环 + 各馆简介与一键传送。
 * 鸟瞰底图与点位坐标都来自后台配置（map.image / map.spots），这里不改数据。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import MuseumFrame from './MuseumFrame.vue'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { sound } from '../../engine/soundEngine.js'

const props = defineProps({
  map: { type: Object, default: () => ({}) },
  halls: { type: Array, default: () => [] },
  currentId: { type: String, default: '' }
})
const emit = defineEmits(['close', 'go'])

const bg = ref('')

watch(
  () => props.map?.image,
  async (src) => {
    bg.value = src ? await resolveAssetUrl(src) : ''
  },
  { immediate: true }
)

function spotOf(id) {
  return (props.map?.spots || []).find((item) => item.id === id) || { x: 50, y: 50 }
}

const pathPoints = computed(() =>
  props.halls
    .map((hall) => {
      const spot = spotOf(hall.id)
      return `${spot.x},${spot.y}`
    })
    .join(' ')
)

function close() {
  sound.playClose()
  emit('close')
}

function go(hall) {
  if (hall.id === props.currentId) {
    close()
    return
  }
  sound.playShuttle()
  emit('go', hall)
}

function onKey(event) {
  if (event.key === 'Escape') close()
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  sound.playOpen()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="hall-modal-mask" data-museum="1" @click.self="close">
    <MuseumFrame as="section" class="hall-map" role="dialog" aria-label="全馆导览">
      <header>
        <p>全馆导览</p>
        <button class="hall-modal-close" type="button" aria-label="关闭" @click="close"><X :size="16" /></button>
      </header>
      <h2>一图走完 {{ halls.length }} 厅</h2>
      <div class="hall-map-body m-scroll">
        <div class="hall-map-left">
        <div class="hall-map-board">
          <img v-if="bg" :src="bg" alt="五厅鸟瞰" />
          <svg class="hall-map-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline :points="pathPoints" />
          </svg>
          <button
            v-for="hall in halls"
            :key="hall.id"
            type="button"
            class="hall-map-spot"
            :class="{ on: hall.id === currentId }"
            :style="{ left: spotOf(hall.id).x + '%', top: spotOf(hall.id).y + '%' }"
            @click="go(hall)"
          >
            <em>{{ hall.numeral }}</em>
            <span>{{ hall.plaque || hall.title }}</span>
          </button>
        </div>
        <p class="hall-map-legend">虚线为参观动线 · 点击点位或右侧卡片可直接传送</p>
        </div>
        <div class="hall-map-list">
          <button
            v-for="hall in halls"
            :key="hall.id"
            type="button"
            class="hall-map-card"
            :class="{ on: hall.id === currentId }"
            @click="go(hall)"
          >
            <em>{{ hall.numeral }}</em>
            <div>
              <b>{{ hall.plaque || hall.title }}</b>
              <p>{{ hall.intro }}</p>
            </div>
            <i>{{ hall.id === currentId ? '当前所在' : '传送 ›' }}</i>
          </button>
        </div>
      </div>
    </MuseumFrame>
  </div>
</template>
