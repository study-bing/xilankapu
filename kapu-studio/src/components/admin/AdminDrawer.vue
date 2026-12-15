<script setup>
import UiButton from '../ui/UiButton.vue'
import UiDrawer from '../ui/UiDrawer.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '编辑' },
  subtitle: { type: String, default: '' },
  size: {
    type: String,
    default: 'md',
    validator: (value) => ['md', 'lg'].includes(value)
  },
  saveText: { type: String, default: '保存' },
  hint: { type: String, default: '' }
})
const emit = defineEmits(['close', 'save'])
</script>

<template>
  <UiDrawer
    :open="open"
    :title="title"
    :subtitle="subtitle"
    :width="props.size === 'lg' ? 640 : 520"
    @close="emit('close')"
  >
    <div class="a-drawer-form">
      <slot />
    </div>
    <template #footer>
      <span v-if="hint" class="a-drawer-foot-hint">{{ hint }}</span>
      <UiButton size="md" @click="emit('close')">取消</UiButton>
      <UiButton size="md" variant="primary" @click="emit('save')">{{ saveText }}</UiButton>
    </template>
  </UiDrawer>
</template>
