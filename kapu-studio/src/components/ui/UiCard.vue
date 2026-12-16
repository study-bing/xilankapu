<script setup>
defineProps({
  padding: {
    type: String,
    default: 'md',
    validator: (value) => ['none', 'sm', 'md'].includes(value)
  },
  hoverable: { type: Boolean, default: false }
})
</script>

<template>
  <div class="ui-card" :class="[`pad-${padding}`, { 'is-hover': hoverable }]">
    <slot />
  </div>
</template>

<style scoped>
.ui-card {
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-card);
  box-shadow: var(--shadow-sm, none);
}
.pad-sm { padding: 12px 14px; }
.pad-md { padding: 16px; }
.is-hover { transition: box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease; }
.is-hover:hover {
  transform: translateY(-2px);
  border-color: var(--ui-border-strong);
  box-shadow: var(--shadow-card, 0 12px 28px -20px rgba(16, 24, 40, 0.28));
}
@media (prefers-reduced-motion: reduce) {
  .is-hover { transition: none; }
  .is-hover:hover { transform: none; }
}
</style>
