<script setup>
import UiButton from '../ui/UiButton.vue'
import UiModal from '../ui/UiModal.vue'

defineProps({
  refs: { type: Array, default: () => [] }
})
const emit = defineEmits(['close'])
</script>

<template>
  <UiModal
    :model-value="refs.length > 0"
    title="仍被引用，不能删除"
    subtitle="请先停用，或解除下面的关联后再尝试删除。"
    :width="460"
    @close="emit('close')"
    @update:model-value="(value) => !value && emit('close')"
  >
    <ul v-if="refs.length" class="ref-list scroll-thin">
      <li v-for="item in refs" :key="item">{{ item }}</li>
    </ul>
    <template #footer>
      <UiButton size="sm" variant="primary" @click="emit('close')">知道了</UiButton>
    </template>
  </UiModal>
</template>

<style scoped>
.ref-list {
  margin: 0;
  padding: 10px 12px 10px 28px;
  max-height: 260px;
  overflow: auto;
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--ui-surface-2);
  color: var(--ui-text-2);
  font-size: 13px;
  line-height: 1.7;
}
.ref-list li + li {
  margin-top: 2px;
}
</style>
