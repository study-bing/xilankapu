<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { resolveAssetUrl } from '../../utils/assetUrl.js'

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

function onKey(event) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="hall-modal-mask" @click.self="emit('close')">
    <section class="hall-map" role="dialog" aria-label="展厅总览">
      <header>
        <p>五厅总览</p>
        <button type="button" aria-label="关闭" @click="emit('close')">关闭</button>
      </header>
      <h2>一图走完五厅</h2>
      <div class="hall-map-board">
        <img v-if="bg" :src="bg" alt="五厅鸟瞰" />
        <button
          v-for="hall in halls"
          :key="hall.id"
          type="button"
          class="hall-map-spot"
          :class="{ on: hall.id === currentId }"
          :style="{ left: spotOf(hall.id).x + '%', top: spotOf(hall.id).y + '%' }"
          @click="emit('go', hall)"
        >
          <em>{{ hall.numeral }}</em>
          <span>{{ hall.plaque || hall.title }}</span>
        </button>
      </div>
    </section>
  </div>
</template>
