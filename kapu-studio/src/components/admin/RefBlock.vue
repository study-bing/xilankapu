<script setup>
import UiButton from '../ui/UiButton.vue'
defineProps({
  refs: { type: Array, default: () => [] }
})
const emit = defineEmits(['close'])
</script>

<template>
  <div v-if="refs.length" class="a-modal-mask" @click.self="emit('close')">
    <div class="a-modal">
      <header><h3>仍被引用，不能删除</h3></header>
      <div class="body">
        <ul>
          <li v-for="item in refs" :key="item">{{ item }}</li>
        </ul>
        <p>可以先停用，或解除这些关联后再删除。</p>
        <UiButton size="sm" variant="primary" @click="emit('close')">知道了</UiButton>
      </div>
    </div>
  </div>
</template>
