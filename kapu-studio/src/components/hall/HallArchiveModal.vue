<script setup>
/**
 * 全屏沉浸展柜弹窗：黑曜石毛玻璃 + MuseumFrame 鎏金回纹四角 + 顶部暖金聚光。
 * ESC、点遮罩、关闭键都能关；打开 / 关闭触发展柜滑开与收合的微交互音效。
 * 内部业务内容由外部通过 slot 传入（五大展区视图，Phase 3 再逐个重做）。
 */
import { onBeforeUnmount, onMounted } from 'vue'
import { X } from 'lucide-vue-next'
import MuseumFrame from './MuseumFrame.vue'
import { sound } from '../../engine/soundEngine.js'

defineProps({
  eyebrow: { type: String, default: '' },
  title: { type: String, default: '' }
})
const emit = defineEmits(['close'])

function close() {
  sound.playClose()
  emit('close')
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
    <MuseumFrame as="section" class="hall-archive" :inner="false" role="dialog" :aria-label="title">
      <header>
        <p>{{ eyebrow }}</p>
        <h2>{{ title }}</h2>
        <button class="hall-modal-close" type="button" aria-label="关闭" @click="close"><X :size="16" /></button>
      </header>
      <div class="hall-archive-body m-scroll">
        <slot />
      </div>
    </MuseumFrame>
  </div>
</template>
