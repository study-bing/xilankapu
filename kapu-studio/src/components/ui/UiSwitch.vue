<script setup>
const props = defineProps({
  modelValue: { type: Boolean, default: false },
  label: { type: String, default: '' },
  hint: { type: String, default: '' },
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['update:modelValue'])

function onChange(event) {
  emit('update:modelValue', event.target.checked)
}
</script>

<template>
  <label class="ui-switch-row" :class="{ 'is-bare': !label }">
    <span v-if="label" class="ui-switch-text">
      <span class="t">{{ label }}</span>
      <span v-if="hint" class="h">{{ hint }}</span>
    </span>
    <span class="ui-switch" :class="{ on: modelValue, 'is-disabled': disabled }">
      <input
        type="checkbox"
        role="switch"
        :checked="modelValue"
        :disabled="disabled"
        :aria-label="label || '开关'"
        :aria-checked="modelValue"
        @change="onChange"
      />
      <i class="knob" aria-hidden="true" />
    </span>
  </label>
</template>

<style scoped>
.ui-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  cursor: pointer;
}
.ui-switch-row.is-bare { gap: 0; }
.ui-switch-text { display: grid; gap: 2px; min-width: 0; }
.ui-switch-text .t { font-size: 13px; font-weight: 500; color: var(--ui-text); }
.ui-switch-text .h { font-size: 11.5px; line-height: 1.4; color: var(--ui-text-3); }
.ui-switch {
  position: relative;
  flex: 0 0 auto;
  width: 36px;
  height: 20px;
  border-radius: 999px;
  background: var(--ui-border-strong);
  transition: background 0.18s ease;
}
.ui-switch input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}
.ui-switch .knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--ui-surface);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.18);
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}
.ui-switch.on { background: var(--ui-primary); }
.ui-switch.on .knob { transform: translateX(16px); }
.ui-switch.is-disabled { opacity: 0.5; }
.ui-switch-row:hover .ui-switch:not(.is-disabled) { filter: brightness(0.97); }
.ui-switch input:focus-visible + .knob {
  box-shadow: 0 0 0 2px var(--ui-surface), 0 0 0 4px var(--a-gold, var(--ui-primary));
}
@media (prefers-reduced-motion: reduce) {
  .ui-switch,
  .ui-switch .knob {
    transition: none;
  }
}
</style>
