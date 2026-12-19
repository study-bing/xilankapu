<script setup>
import { computed } from 'vue'
import { Check } from 'lucide-vue-next'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  // 支持 ['A', 'B'] 或 [{ value: 'a', label: '甲' }]
  options: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['update:modelValue'])

const items = computed(() =>
  props.options.map((item) =>
    typeof item === 'string' ? { value: item, label: item } : { value: item.value, label: item.label ?? item.value }
  )
)

function toggle(value) {
  if (props.disabled) return
  const set = new Set(props.modelValue || [])
  if (set.has(value)) set.delete(value)
  else set.add(value)
  emit('update:modelValue', items.value.map((item) => item.value).filter((item) => set.has(item)))
}
</script>

<template>
  <div class="ui-chips">
    <button
      v-for="item in items"
      :key="item.value"
      type="button"
      class="ui-chip"
      :class="{ on: (modelValue || []).includes(item.value) }"
      :disabled="disabled"
      :aria-pressed="(modelValue || []).includes(item.value)"
      @click="toggle(item.value)"
    >
      <Check v-if="(modelValue || []).includes(item.value)" :size="12" />
      {{ item.label }}
    </button>
    <span v-if="!items.length" class="ui-chips-empty">暂无可选项</span>
  </div>
</template>

<style scoped>
.ui-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.ui-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 34px;
  padding: 0 11px;
  border: 1px solid var(--ui-border-strong);
  border-radius: 999px;
  background: var(--ui-surface);
  color: var(--ui-text-2);
  font-size: 15px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.ui-chip:hover:not(:disabled) { border-color: var(--ui-text-3); color: var(--ui-text); }
.ui-chip:focus-visible {
  outline: 2px solid var(--a-gold, var(--ui-primary));
  outline-offset: 2px;
}
.ui-chip.on {
  background: var(--ui-primary-soft);
  border-color: color-mix(in srgb, var(--ui-primary) 45%, transparent);
  color: var(--ui-primary);
  font-weight: 550;
}
.ui-chip:disabled { opacity: 0.55; cursor: not-allowed; }
.ui-chips-empty { font-size: 13.5px; color: var(--ui-text-3); }
@media (prefers-reduced-motion: reduce) {
  .ui-chip { transition: none; }
}
</style>
