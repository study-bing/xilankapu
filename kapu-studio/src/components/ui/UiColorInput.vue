<script setup>
import { computed } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' }
})
const emit = defineEmits(['update:modelValue'])

// 色块只认真实色值；输入框允许半途中英文，失焦时统一成 #RRGGBB
const swatch = computed(() => (/^#[0-9a-f]{6}$/i.test(props.modelValue) ? props.modelValue : '#000000'))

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
    <label class="ui-color-swatch" :style="{ background: swatch }" :title="modelValue">
      <input type="color" :value="swatch" @input="onPick" />
    </label>
    <input class="ui-color-hex" :value="modelValue" spellcheck="false" maxlength="7" @input="onType" @blur="onBlur" />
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
</style>
