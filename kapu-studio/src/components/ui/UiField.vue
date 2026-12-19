<script setup>
defineProps({
  label: { type: String, default: '' },
  hint: { type: String, default: '' },
  error: { type: String, default: '' },
  required: { type: Boolean, default: false }
})
</script>

<template>
  <div class="ui-field">
    <div v-if="label" class="ui-field-label">
      {{ label }}
      <span v-if="required" class="req">*</span>
      <span v-if="hint && !error" class="ui-field-hint">{{ hint }}</span>
    </div>
    <slot />
    <p v-if="error" class="ui-field-error">{{ error }}</p>
    <p v-else-if="hint && !label" class="ui-field-hint">{{ hint }}</p>
  </div>
</template>

<style scoped>
.ui-field { display: grid; gap: 6px; }
.ui-field-label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 15px;
  font-weight: 600;
  color: var(--ui-text-2);
}
.req { color: var(--danger, #9f1239); }
.ui-field-hint { font-size: 13px; font-weight: 400; color: var(--ui-text-3); }
.ui-field-error { margin: 0; font-size: 13.5px; color: var(--danger, #9f1239); }
</style>
