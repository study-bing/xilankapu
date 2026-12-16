<script setup>
const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  kind: {
    type: String,
    default: 'input',
    validator: (value) => ['input', 'textarea', 'select'].includes(value)
  },
  type: { type: String, default: 'text' },
  placeholder: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  rows: { type: [Number, String], default: 3 },
  // v-model.number 会在组件上以 modelModifiers 透传，需要手动处理，否则 select 的值会变成字符串
  modelModifiers: { type: Object, default: () => ({}) }
})
const emit = defineEmits(['update:modelValue'])

// number 输入要把字符串转回数字，否则后台 v-model.number 的成本/尺寸会变成字符串拼接；
// 留空时保留 ''，让输入框能被清空而不跳成 0
function onInput(event) {
  const raw = event.target.value
  const numeric = props.type === 'number' || props.modelModifiers.number
  if (numeric) {
    emit('update:modelValue', raw === '' ? '' : Number(raw))
    return
  }
  emit('update:modelValue', raw)
}
</script>

<template>
  <textarea
    v-if="kind === 'textarea'"
    class="ui-input is-area"
    :value="modelValue"
    :placeholder="placeholder"
    :disabled="disabled"
    :rows="rows"
    @input="onInput"
  />
  <select
    v-else-if="kind === 'select'"
    class="ui-input is-select"
    :value="modelValue"
    :disabled="disabled"
    @change="onInput"
  >
    <slot />
  </select>
  <input
    v-else
    class="ui-input"
    :type="type"
    :value="modelValue"
    :placeholder="placeholder"
    :disabled="disabled"
    @input="onInput"
  />
</template>

<style scoped>
.ui-input {
  width: 100%;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-radius-ctrl, 8px);
  background: var(--ui-surface);
  padding: 0 11px;
  height: 36px;
  font-size: 13.5px;
  color: var(--ui-text);
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.ui-input::placeholder { color: var(--ui-placeholder, var(--ui-text-3)); }
.ui-input:hover { border-color: var(--ui-text-3); }
.ui-input:focus {
  border-color: var(--ui-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-primary) 16%, transparent);
}
.ui-input:focus-visible {
  outline: 2px solid var(--a-gold, var(--ui-primary));
  outline-offset: 1px;
}
.ui-input:disabled { opacity: 0.55; cursor: not-allowed; }
.is-area {
  height: auto;
  min-height: 76px;
  padding: 9px 11px;
  line-height: 1.65;
  resize: vertical;
}
.is-select {
  appearance: none;
  cursor: pointer;
  padding-right: 30px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238B90A0' stroke-width='2.4' stroke-linecap='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 10px center;
}
@media (prefers-reduced-motion: reduce) {
  .ui-input { transition: none; }
}
</style>
