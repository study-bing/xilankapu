<script setup>
defineProps({
  index: { type: Number, default: 1 },
  total: { type: Number, default: 1 },
  prev: { type: Object, default: null },
  next: { type: Object, default: null }
})
const emit = defineEmits(['go', 'exhibits'])
</script>

<template>
  <nav class="hall-dock" aria-label="巡览">
    <button type="button" :disabled="!prev" @click="prev && emit('go', prev)">上一厅</button>
    <div class="hall-progress">
      <span>第 {{ index }} 厅 / 共 {{ total }} 厅</span>
      <i><b :style="{ width: total ? (index / total) * 100 + '%' : '0%' }" /></i>
    </div>
    <button type="button" @click="emit('exhibits')">展项速览</button>
    <button type="button" :disabled="!next" @click="next && emit('go', next)">下一厅</button>
  </nav>
</template>
