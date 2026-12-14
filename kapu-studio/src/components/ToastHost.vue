<script setup>
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-vue-next'
import { useToast } from '../utils/toast.js'

const { toasts, dismiss } = useToast()

const icons = { success: CheckCircle2, error: AlertCircle, info: Info }
</script>

<template>
  <Teleport to="body">
    <div class="toast-host">
      <TransitionGroup name="toast">
        <div v-for="t in toasts" :key="t.id" class="toast" :class="`toast-${t.type}`">
          <component :is="icons[t.type] || Info" :size="16" class="shrink-0" />
          <span class="flex-1">{{ t.message }}</span>
          <button class="toast-close" @click="dismiss(t.id)"><X :size="13" /></button>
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
  color: var(--text);
  font-size: 13px;
  box-shadow: var(--shadow-pop);
  border: 1px solid var(--border);
  pointer-events: auto;
  max-width: 420px;
}
.toast-success {
  color: var(--success-ink);
}
.toast-error {
  color: var(--danger-ink);
}
.toast-info {
  color: var(--text-2);
}
.toast-close {
  color: var(--text-3);
  display: inline-flex;
  padding: 2px;
  border-radius: 4px;
}
.toast-close:hover {
  background: var(--ui-line-soft);
  color: var(--text);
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
</style>
