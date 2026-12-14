<script setup>
import { ref, watch } from 'vue'
import { resolveAssetUrl } from '../utils/assetUrl.js'

const props = defineProps({
  src: { type: String, default: '' },
  alt: { type: String, default: '' }
})

const url = ref('')

watch(
  () => props.src,
  async (src) => {
    url.value = src ? await resolveAssetUrl(src) : ''
  },
  { immediate: true }
)
</script>

<template>
  <img v-if="url" :src="url" :alt="alt" />
</template>
