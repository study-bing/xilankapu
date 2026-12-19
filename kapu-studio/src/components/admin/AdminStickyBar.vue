<script setup>
defineProps({
  hint: { type: String, default: '' }
})
</script>

<template>
  <div class="admin-sticky">
    <p v-if="hint" class="hint">{{ hint }}</p>
    <div class="ops"><slot /></div>
  </div>
</template>

<style scoped>
.admin-sticky {
  position: sticky;
  bottom: 16px;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 4px;
  padding: 12px 16px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-radius-card);
  background: color-mix(in srgb, var(--ui-surface-2) 88%, transparent);
  backdrop-filter: saturate(1.5) blur(10px);
  box-shadow: 0 -1px 0 var(--ui-border), var(--shadow-pop, 0 10px 24px -18px rgba(16, 24, 40, 0.4));
}
.hint { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--ui-text-3); }
.ops { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
@media (max-width: 720px) {
  .admin-sticky {
    bottom: 8px;
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }
  .ops {
    width: 100%;
    justify-content: flex-end;
    flex-wrap: wrap;
  }
}
</style>
