<script setup>
defineProps({
  tone: {
    type: String,
    default: 'neutral',
    validator: (value) => ['neutral', 'primary', 'success', 'warn', 'danger'].includes(value)
  },
  dot: { type: Boolean, default: false }
})
</script>

<template>
  <span class="ui-badge" :class="`is-${tone}`">
    <i v-if="dot" class="dot" />
    <slot />
  </span>
</template>

<style scoped>
.ui-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 21px;
  padding: 0 7px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 500;
  white-space: nowrap;
}
.dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.is-neutral { background: var(--ui-line-soft, #f2f4f7); color: var(--ui-text-2); }
.is-primary { background: var(--ui-primary-soft); color: var(--ui-primary); }
.is-success { background: var(--success-soft, #ecfdf5); color: var(--success-ink, #0b8f6a); }
.is-warn { background: var(--warn-soft, #fffbeb); color: var(--warn-ink, #b45309); }
.is-danger { background: var(--danger-soft, #fef2f2); color: var(--danger, #ef4444); }
</style>
