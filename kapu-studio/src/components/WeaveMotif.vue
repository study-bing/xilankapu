<script setup>
import { computed } from 'vue'

const props = defineProps({
  tone: { type: String, default: 'light' },
  size: { type: Number, default: 44 },
  opacity: { type: Number, default: 1 }
})

const COLORS = {
  light: '#ffffff',
  dark: '#1f2a5c',
  red: '#a8392a',
  gold: '#b98a2e',
  teal: '#1f6f6b'
}

const color = computed(() => (COLORS[props.tone] || COLORS.light).replace('#', '%23'))

const svg = computed(
  () =>
    `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'%3E%3Cg fill='none' stroke='${color.value}' stroke-width='1.5' stroke-linecap='square'%3E%3Cpath d='M22 2 42 22 22 42 2 22Z'/%3E%3Cpath d='M22 11 33 22 22 33 11 22Z'/%3E%3Cpath d='M22 2v7M22 35v7M2 22h7M35 22h7'/%3E%3C/g%3E%3C/svg%3E")`
)
</script>

<template>
  <div
    class="weave-motif"
    :style="{
      backgroundImage: svg,
      backgroundSize: `${size}px ${size}px`,
      opacity
    }"
  />
</template>

<style scoped>
.weave-motif {
  position: absolute;
  inset: 0;
  background-repeat: repeat;
  pointer-events: none;
}
</style>
