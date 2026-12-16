<script setup>
defineProps({
  variant: {
    type: String,
    default: 'secondary',
    validator: (value) => ['primary', 'secondary', 'ghost', 'danger', 'accent'].includes(value)
  },
  size: {
    type: String,
    default: 'md',
    validator: (value) => ['sm', 'md', 'lg'].includes(value)
  },
  loading: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  type: { type: String, default: 'button' },
  as: { type: String, default: 'button' }
})
</script>

<template>
  <component
    :is="as"
    class="ui-btn"
    :class="[`is-${variant}`, `is-${size}`, { 'is-loading': loading }]"
    :type="as === 'button' ? type : undefined"
    :disabled="as === 'button' ? disabled || loading : undefined"
    :aria-busy="loading || undefined"
  >
    <i v-if="loading" class="ui-spin" aria-hidden="true" />
    <slot />
  </component>
</template>

<style scoped>
.ui-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid transparent;
  border-radius: var(--ui-radius-ctrl);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}
.ui-btn:active:not(:disabled) { transform: translateY(0.5px); }
.ui-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.ui-btn:focus-visible {
  outline: 2px solid var(--a-gold, var(--ui-primary));
  outline-offset: 2px;
}
.is-sm { height: 30px; padding: 0 10px; font-size: 12.5px; gap: 4px; }
.is-md { height: 36px; padding: 0 14px; font-size: 13.5px; }
.is-lg { height: 42px; padding: 0 20px; font-size: 14.5px; }
.is-primary {
  background: var(--ui-primary);
  color: var(--ui-on-primary, #fff);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.06);
}
.is-primary:hover:not(:disabled) { background: var(--ui-primary-hover); }
.is-secondary {
  background: var(--ui-surface);
  border-color: var(--ui-border-strong);
  color: var(--ui-text-2);
}
.is-secondary:hover:not(:disabled) { color: var(--ui-text); background: var(--ui-hover, var(--ui-surface-2)); }
.is-ghost { background: transparent; color: var(--ui-text-2); }
.is-ghost:hover:not(:disabled) { background: var(--ui-primary-soft); color: var(--ui-text); }
.is-danger { background: var(--danger-soft, #fef2f2); color: var(--danger, #ef4444); }
.is-danger:hover:not(:disabled) { filter: brightness(0.97); }
.is-accent { background: var(--ui-accent); color: var(--ui-on-primary, #fff); }
.is-accent:hover:not(:disabled) { filter: brightness(0.92); }
.ui-spin {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  border-right-color: transparent;
  animation: ui-spin 0.7s linear infinite;
}
@keyframes ui-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .ui-btn { transition: none; }
  .ui-btn:active:not(:disabled) { transform: none; }
  .ui-spin { animation-duration: 1.6s; }
}
</style>
