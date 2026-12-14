<script setup>
import UiModal from './ui/UiModal.vue'

defineOptions({ inheritAttrs: false })
</script>

<template>
  <UiModal v-bind="$attrs">
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
    <slot />
  </UiModal>
</template>
