<script setup>
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { useThemeAnchor } from './themeAnchor.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  width: { type: [Number, String], default: 520 },
  closeOnMask: { type: Boolean, default: true },
  showHead: { type: Boolean, default: true }
})
const emit = defineEmits(['update:modelValue', 'close'])
const { anchor, theme, syncTheme } = useThemeAnchor()

function close() {
  emit('update:modelValue', false)
  emit('close')
}

function onKeydown(event) {
  if (event.key === 'Escape' && props.modelValue) close()
}

function onMask(event) {
  if (event.target === event.currentTarget && props.closeOnMask) close()
}

watch(
  () => props.modelValue,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
    if (open) syncTheme()
  }
)

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <span ref="anchor" hidden />
  <Teleport to="body">
    <div v-if="modelValue" class="ui-mask" :data-theme="theme" @click="onMask">
      <div
        class="ui-modal"
        :style="{ maxWidth: typeof width === 'number' ? width + 'px' : width }"
        role="dialog"
        aria-modal="true"
        :aria-label="title || '弹窗'"
      >
        <div v-if="showHead" class="ui-modal-head">
          <div class="min-w-0">
            <div class="ui-modal-title">{{ title }}</div>
            <div v-if="subtitle" class="ui-modal-sub">{{ subtitle }}</div>
          </div>
          <button class="ui-close" type="button" aria-label="关闭" @click="close">
            <X :size="17" />
          </button>
        </div>
        <div class="ui-modal-body scroll-thin">
          <slot />
        </div>
        <div v-if="$slots.footer" class="ui-modal-foot">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ui-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--ui-mask, rgba(17, 20, 28, 0.42));
  backdrop-filter: blur(2px);
  animation: fadeIn 0.18s ease;
}
.ui-modal {
  width: 100%;
  display: flex;
  flex-direction: column;
  max-height: calc(100vh - 48px);
  overflow: hidden;
  background: var(--ui-surface);
  color: var(--ui-text);
  border-radius: 14px;
  box-shadow: var(--shadow-pop, 0 12px 32px -8px rgba(16, 24, 40, 0.16));
  animation: modalIn 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}
.ui-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px 14px;
}
.ui-modal-title { font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
.ui-modal-sub { margin-top: 3px; font-size: 13.5px; color: var(--ui-text-3); }
.ui-modal-body { padding: 4px 20px 18px; overflow-y: auto; }
.ui-modal-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 13px 20px;
  border-top: 1px solid var(--ui-border);
  background: var(--ui-surface-2);
}
.ui-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin: -4px -4px 0 0;
  border-radius: 7px;
  color: var(--ui-text-3);
}
.ui-close:hover { background: var(--ui-hover, var(--ui-surface-2)); color: var(--ui-text); }
.ui-close:focus-visible {
  outline: 2px solid var(--a-gold, var(--ui-primary));
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .ui-mask,
  .ui-modal {
    animation: none;
  }
}
</style>
