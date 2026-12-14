<script setup>
import UiButton from '../ui/UiButton.vue'
import UiDrawer from '../ui/UiDrawer.vue'

defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '编辑' }
})
const emit = defineEmits(['close', 'save'])
</script>

<template>
  <UiDrawer :open="open" :title="title" :width="520" @close="emit('close')">
    <slot />
    <template #footer>
      <UiButton size="sm" @click="emit('close')">取消</UiButton>
      <UiButton size="sm" variant="primary" @click="emit('save')">保存</UiButton>
    </template>
  </UiDrawer>
</template>
