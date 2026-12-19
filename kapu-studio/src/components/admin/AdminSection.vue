<script setup>
defineProps({
  title: { type: String, default: '' },
  description: { type: String, default: '' }
})
</script>

<template>
  <section class="admin-section">
    <header v-if="title || $slots.actions" class="admin-section-head">
      <div class="txt">
        <h3 v-if="title">{{ title }}</h3>
        <p v-if="description">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="ops"><slot name="actions" /></div>
    </header>
    <div class="admin-section-body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.admin-section {
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-card);
  box-shadow: var(--shadow-sm, none);
  overflow: hidden;
}
.admin-section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 24px 12px;
  border-bottom: 1px solid var(--ui-border);
}
.admin-section-head .txt { display: grid; gap: 3px; min-width: 0; }
.admin-section-head h3 { margin: 0; font-size: 17px; font-weight: 600; color: var(--ui-text); letter-spacing: 0.01em; }
.admin-section-head p { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--ui-text-3); }
.admin-section-head .ops { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.admin-section-body { display: grid; gap: 16px; padding: 18px 24px 22px; }
@media (max-width: 720px) {
  .admin-section-head { padding: 14px 16px 10px; flex-wrap: wrap; }
  .admin-section-body { padding: 14px 16px 18px; gap: 14px; }
}
</style>
