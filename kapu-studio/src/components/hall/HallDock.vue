<script setup>
/**
 * 底部悬浮药丸 Dock：后台启用的五大展区 + 鎏金激活光条。
 * 光条位置靠测量当前项的盒模型得到，切换展厅时由 HallView 触发梭子声与经纬光幕转场。
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight, LayoutList } from 'lucide-vue-next'

const props = defineProps({
  halls: { type: Array, default: () => [] },
  currentId: { type: String, default: '' },
  prev: { type: Object, default: null },
  next: { type: Object, default: null }
})
const emit = defineEmits(['go', 'exhibits'])

const navEl = ref(null)
const bar = ref({ left: 0, top: 0, width: 0, height: 0, ready: false })

function place() {
  const nav = navEl.value
  if (!nav) return
  const current = nav.querySelector('button.on')
  if (!current) {
    bar.value = { ...bar.value, ready: false }
    return
  }
  const navBox = nav.getBoundingClientRect()
  const box = current.getBoundingClientRect()
  bar.value = {
    left: box.left - navBox.left + nav.scrollLeft,
    top: box.top - navBox.top,
    width: box.width,
    height: box.height,
    ready: true
  }
}

onMounted(() => {
  nextTick(place)
  window.addEventListener('resize', place)
})
onBeforeUnmount(() => window.removeEventListener('resize', place))
watch(
  () => [props.currentId, props.halls.length],
  () => nextTick(place)
)
</script>

<template>
  <nav class="hall-dock" aria-label="巡览">
    <button class="hall-dock-arrow" type="button" :disabled="!prev" aria-label="上一厅" @click="prev && emit('go', prev)">
      <ChevronLeft :size="16" />
    </button>
    <div ref="navEl" class="hall-dock-nav">
      <i
        class="hall-dock-bar"
        :class="{ ready: bar.ready }"
        :style="{ left: bar.left + 'px', top: bar.top + 'px', width: bar.width + 'px', height: bar.height + 'px' }"
        aria-hidden="true"
      />
      <button
        v-for="hall in halls"
        :key="hall.id"
        type="button"
        class="hall-dock-item"
        :class="{ on: hall.id === currentId }"
        @click="emit('go', hall)"
      >
        <em>{{ hall.numeral }}</em>{{ hall.navLabel || hall.title }}
      </button>
    </div>
    <button class="hall-dock-arrow" type="button" :disabled="!next" aria-label="下一厅" @click="next && emit('go', next)">
      <ChevronRight :size="16" />
    </button>
    <i class="hall-tool-sep" aria-hidden="true" />
    <button class="hall-dock-more" type="button" @click="emit('exhibits')"><LayoutList :size="15" />展项速览</button>
  </nav>
</template>
