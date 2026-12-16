<script setup>
import { ref } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  placeholder: { type: String, default: '输入后按 Enter 添加' },
  tone: { type: String, default: 'default' }
})
const emit = defineEmits(['update:modelValue'])

const draft = ref('')

function commit(raw) {
  const parts = String(raw || '')
    .split(/[,，、;；\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (!parts.length) return
  const next = [...props.modelValue]
  parts.forEach((p) => {
    if (!next.includes(p)) next.push(p)
  })
  emit('update:modelValue', next)
  draft.value = ''
}

function onKeydown(e) {
  if (e.key === 'Enter' || e.key === ',' || e.key === '，') {
    e.preventDefault()
    commit(draft.value)
  } else if (e.key === 'Backspace' && !draft.value && props.modelValue.length) {
    emit('update:modelValue', props.modelValue.slice(0, -1))
  }
}

function remove(tag) {
  emit(
    'update:modelValue',
    props.modelValue.filter((t) => t !== tag)
  )
}
</script>

<template>
  <div class="tag-input" :class="`tone-${tone}`">
    <span v-for="tag in modelValue" :key="tag" class="tag-item">
      {{ tag }}
      <button class="tag-x" @click="remove(tag)"><X :size="10" /></button>
    </span>
    <input
      v-model="draft"
      class="tag-field"
      :placeholder="modelValue.length ? '' : placeholder"
      @keydown="onKeydown"
      @blur="commit(draft)"
      @paste="
        (e) => {
          const text = e.clipboardData?.getData('text')
          if (text && /[,，、;；\s]/.test(text)) {
            e.preventDefault()
            commit(text)
          }
        }
      "
    />
  </div>
</template>

<style scoped>
.tag-input {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  min-height: 36px;
  padding: 4px 8px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-input);
  background: var(--ui-surface);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.tag-input:focus-within {
  border-color: var(--ui-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-primary) 12%, transparent);
}
.tag-item {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 24px;
  padding: 0 4px 0 8px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, var(--a-gold) 30%, transparent);
  background: var(--ui-primary-soft);
  color: var(--ui-primary);
  font-size: 12px;
  line-height: 1;
}
.tone-danger .tag-item {
  background: var(--danger-soft);
  color: var(--danger-ink);
  border-color: color-mix(in srgb, var(--danger) 26%, transparent);
}
.tag-x {
  display: inline-flex;
  padding: 2px;
  border-radius: 3px;
  color: inherit;
  opacity: 0.55;
}
.tag-x:hover {
  opacity: 1;
  background: color-mix(in srgb, currentColor 12%, transparent);
}
.tag-field {
  flex: 1;
  min-width: 90px;
  border: none;
  outline: none;
  font-size: 12.5px;
  height: 24px;
  background: transparent;
}
.tag-field::placeholder {
  color: var(--chat-placeholder);
}
</style>
