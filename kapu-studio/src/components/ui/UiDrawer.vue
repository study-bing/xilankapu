<script setup>
import { onBeforeUnmount, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { useThemeAnchor } from './themeAnchor.js'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  width: { type: [Number, String], default: 480 },
  side: {
    type: String,
    default: 'right',
    validator: (value) => ['left', 'right'].includes(value)
  }
})
const emit = defineEmits(['close'])
const { anchor, theme, syncTheme } = useThemeAnchor()

function close() {
  emit('close')
}

function onKeydown(event) {
  if (event.key === 'Escape' && props.open) close()
}

watch(
  () => props.open,
  (open) => {
    document.body.style.overflow = open ? 'hidden' : ''
    if (open) {
      syncTheme()
      window.addEventListener('keydown', onKeydown)
    } else {
      window.removeEventListener('keydown', onKeydown)
    }
  }
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <span ref="anchor" hidden />
  <Teleport to="body">
    <div
      v-if="open"
      class="ui-drawer-mask"
      :class="`from-${side}`"
      :data-theme="theme"
      @click.self="close"
    >
      <aside
        class="ui-drawer"
        :style="{ width: typeof width === 'number' ? `min(${width}px, 100%)` : width }"
        role="dialog"
        aria-modal="true"
        :aria-label="title || '抽屉'"
      >
        <header class="ui-drawer-head">
          <slot name="header">
            <div class="min-w-0 flex-1">
              <h3>{{ title }}</h3>
              <p v-if="subtitle">{{ subtitle }}</p>
            </div>
          </slot>
          <button class="ui-close" type="button" aria-label="关闭" @click="close">
            <X :size="17" />
          </button>
        </header>
        <div class="ui-drawer-body scroll-thin">
          <slot />
        </div>
        <footer v-if="$slots.footer" class="ui-drawer-foot">
          <slot name="footer" />
        </footer>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped>
.ui-drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  background: var(--ui-mask, rgba(17, 20, 28, 0.38));
  animation: fadeIn 0.18s ease;
}
.from-right { justify-content: flex-end; }
.from-left { justify-content: flex-start; }
.ui-drawer {
  max-width: 94vw;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--ui-surface);
  color: var(--ui-text);
  box-shadow: -18px 0 44px -24px rgba(16, 24, 40, 0.35);
  animation: slideInRight 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}
.from-left .ui-drawer { box-shadow: 18px 0 44px -24px rgba(16, 24, 40, 0.35); }
.ui-drawer-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 20px 14px;
  border-bottom: 1px solid var(--ui-border);
}
.ui-drawer-head h3 { margin: 0; font-size: 15px; font-weight: 600; }
.ui-drawer-head p { margin: 4px 0 0; font-size: 11.5px; color: var(--ui-text-3); }
.ui-drawer-body { flex: 1; min-height: 0; overflow-y: auto; padding: 16px 20px 20px; }
.ui-drawer-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid var(--ui-border);
  background: var(--ui-surface-2);
}
.ui-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  color: var(--ui-text-3);
  flex: 0 0 auto;
}
.ui-close:hover { background: var(--ui-hover, var(--ui-surface-2)); color: var(--ui-text); }
.ui-close:focus-visible {
  outline: 2px solid var(--a-gold, var(--ui-primary));
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .ui-drawer-mask,
  .ui-drawer {
    animation: none;
  }
}
</style>
