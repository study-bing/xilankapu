<script setup>
import { computed } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue'])

// 色块只认真实色值；无效输入不再兜底成误导性的纯黑，而是显示透明占位纹理。
// 输入框允许半途中英文，失焦时统一成 #RRGGBB。
const swatch = computed(() => (/^#[0-9a-f]{6}$/i.test(props.modelValue) ? props.modelValue.toUpperCase() : ''))
const pickerValue = computed(() => swatch.value || '#000000')

function commit(value) {
  emit('update:modelValue', value)
}
function onPick(event) {
  commit(event.target.value.toUpperCase())
}
function onType(event) {
  const raw = event.target.value.trim()
  const next = raw.startsWith('#') ? raw : `#${raw}`
  commit(next.toUpperCase())
}
function onBlur(event) {
  const raw = event.target.value.trim().replace(/^#/, '')
  if (/^[0-9a-f]{6}$/i.test(raw)) commit(`#${raw.toUpperCase()}`)
}
</script>

<template>
  <div class="ui-color">
    <label
      class="ui-color-swatch"
      :class="{ 'is-invalid': !swatch }"
      :style="swatch ? { background: swatch } : undefined"
      :title="swatch ? modelValue : '颜色值无效，点击重新选择'"
    >
      <input type="color" :value="pickerValue" aria-label="选择颜色" @input="onPick" />
    </label>
    <input
      class="ui-color-hex"
      :value="modelValue"
      aria-label="颜色十六进制值"
      placeholder="#RRGGBB"
      spellcheck="false"
      maxlength="7"
      @input="onType"
      @blur="onBlur"
    />
  </div>
</template>

<style scoped>
.ui-color {
  display: flex;
  align-items: center;
  gap: 8px;
}
.ui-color-swatch {
  position: relative;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  border-radius: var(--ui-radius-ctrl);
  border: 1px solid var(--ui-border-strong);
  box-shadow: inset 0 0 0 3px var(--ui-surface);
  cursor: pointer;
  overflow: hidden;
}
.ui-color-swatch input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.ui-color-swatch.is-invalid {
  background: repeating-linear-gradient(
    135deg,
    var(--ui-surface-2) 0 6px,
    var(--ui-border-strong) 6px 7px
  );
}
.ui-color-swatch:has(input:focus-visible),
.ui-color-swatch:focus-within {
  outline: 2px solid var(--a-gold, var(--ui-primary));
  outline-offset: 2px;
}
.ui-color-hex {
  flex: 1;
  min-width: 0;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-radius-ctrl);
  background: var(--ui-surface);
  color: var(--ui-text);
  font-family: var(--mono, ui-monospace, monospace);
  font-size: 12.5px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.ui-color-hex:focus {
  border-color: var(--ui-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-primary) 16%, transparent);
}
.ui-color-hex:focus-visible {
  outline: 2px solid var(--a-gold, var(--ui-primary));
  outline-offset: 1px;
}
@media (prefers-reduced-motion: reduce) {
  .ui-color-hex { transition: none; }
}
</style>
