<script setup>
import { onBeforeUnmount, onMounted } from 'vue'

defineProps({
  eyebrow: { type: String, default: '' },
  title: { type: String, default: '' }
})
const emit = defineEmits(['close'])

function onKey(event) {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="hall-modal-mask" @click.self="emit('close')">
    <section class="hall-archive" role="dialog" :aria-label="title">
      <i class="archive-corner tl" aria-hidden="true" />
      <i class="archive-corner tr" aria-hidden="true" />
      <i class="archive-corner bl" aria-hidden="true" />
      <i class="archive-corner br" aria-hidden="true" />
      <header>
        <p>{{ eyebrow }}</p>
        <h2>{{ title }}</h2>
        <button type="button" aria-label="关闭" @click="emit('close')">关闭</button>
      </header>
      <div class="hall-archive-body">
        <slot />
      </div>
    </section>
  </div>
</template>
