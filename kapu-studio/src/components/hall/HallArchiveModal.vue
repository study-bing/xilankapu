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
