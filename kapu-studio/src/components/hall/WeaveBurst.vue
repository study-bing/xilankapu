<script setup>
import { onMounted, ref } from 'vue'

const still = ref(false)
const pieces = Array.from({ length: 16 }, (_, index) => ({
  left: 6 + ((index * 37) % 88),
  delay: (index % 8) * 0.035,
  dx: ((index % 2 === 0 ? -1 : 1) * (18 + (index % 5) * 14)) + 'px',
  rot: ((index * 23) % 70) - 35 + 'deg',
  tone: index % 3
}))

onMounted(() => {
  still.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
})
</script>

<template>
  <div v-if="!still" class="weave-burst" aria-hidden="true">
    <i
      v-for="(piece, index) in pieces"
      :key="index"
      :class="'tone-' + piece.tone"
      :style="{
        left: piece.left + '%',
        animationDelay: piece.delay + 's',
        '--dx': piece.dx,
        '--rot': piece.rot
      }"
    />
  </div>
</template>
