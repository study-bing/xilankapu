<script setup>
import { AlertTriangle } from 'lucide-vue-next'
import BaseModal from './BaseModal.vue'

defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, default: '确认操作' },
  message: { type: String, default: '' },
  confirmText: { type: String, default: '确认' },
  danger: { type: Boolean, default: false }
})
const emit = defineEmits(['update:modelValue', 'confirm'])
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :width="400"
    :show-head="false"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="flex gap-3 pt-5">
      <div class="confirm-icon" :class="{ danger }">
        <AlertTriangle :size="18" />
      </div>
      <div class="min-w-0">
        <h4 class="text-[14.5px] font-semibold">{{ title }}</h4>
        <p class="mt-1 text-[12.5px] text-[var(--text-2)] leading-relaxed">{{ message }}</p>
      </div>
    </div>
    <div class="flex justify-end gap-2 mt-5">
      <button class="btn btn-ghost" @click="emit('update:modelValue', false)">取消</button>
      <button class="btn" :class="danger ? 'btn-danger' : 'btn-primary'" @click="emit('confirm')">
        {{ confirmText }}
      </button>
    </div>
  </BaseModal>
</template>

<style scoped>
.confirm-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--warn-soft);
  color: #b45309;
  flex: 0 0 auto;
}
.confirm-icon.danger {
  background: var(--danger-soft);
  color: var(--danger);
}
</style>
