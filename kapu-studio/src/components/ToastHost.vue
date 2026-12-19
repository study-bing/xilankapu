<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-vue-next'
import { useToast } from '../utils/toast.js'

const route = useRoute()
const { toasts, dismiss } = useToast()

const icons = { success: CheckCircle2, error: AlertCircle, info: Info }

// ToastHost 挂在 App 根部、本身不在各 Shell 的主题容器里，需要按当前路由显式继承主题，
// 否则后台的保存/报错提示会掉回 :root 的 Studio 冷色令牌。
const theme = computed(() => {
  const path = route.path || ''
  // /studio 挂载在 AdminShell 下，与后台共用 admin 主题；编排页独立全宽用 studio 主题
  if (path.startsWith('/admin') || path === '/studio' || path === '/studio/') return 'admin'
  if (path.startsWith('/studio/')) return 'studio'
  return 'portal'
})
</script>

<template>
  <Teleport to="body">
    <div class="toast-host" :data-theme="theme">
      <TransitionGroup name="toast">
        <div v-for="t in toasts" :key="t.id" class="toast" :class="`toast-${t.type}`">
          <component :is="icons[t.type] || Info" :size="16" class="shrink-0" />
          <span class="flex-1">{{ t.message }}</span>
          <button class="toast-close" type="button" aria-label="关闭提示" @click="dismiss(t.id)">
            <X :size="13" />
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-host {
  position: fixed;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 200;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  pointer-events: none;
}
.toast {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 38px;
  padding: 8px 12px;
  border-radius: 9px;
  background: var(--ui-surface);
  color: var(--ui-text);
  font-size: 16px;
  box-shadow: var(--shadow-pop);
  border: 1px solid var(--ui-border);
  pointer-events: auto;
  max-width: 420px;
}
.toast-success {
  color: var(--success-ink);
  border-color: color-mix(in srgb, var(--success-ink, var(--ui-text-3)) 24%, var(--ui-border));
}
.toast-error {
  color: var(--danger-ink);
  border-color: color-mix(in srgb, var(--danger-ink) 28%, var(--ui-border));
}
.toast-info {
  color: var(--ui-text-2);
}
.toast-close {
  color: var(--ui-text-3);
  display: inline-flex;
  padding: 2px;
  border-radius: 4px;
}
.toast-close:hover {
  background: var(--ui-line-soft);
  color: var(--ui-text);
}
.toast-close:focus-visible {
  outline: 2px solid var(--a-gold, var(--ui-primary));
  outline-offset: 2px;
}
.toast-enter-active,
.toast-leave-active {
  transition: all 0.22s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.97);
}
@media (prefers-reduced-motion: reduce) {
  .toast-enter-active,
  .toast-leave-active {
    transition: none;
  }
}
</style>
