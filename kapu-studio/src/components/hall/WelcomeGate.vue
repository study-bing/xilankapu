<script setup>
import { onMounted, ref } from 'vue'
import { resolveAssetUrl } from '../../utils/assetUrl.js'

const props = defineProps({
  brand: { type: String, default: '西兰卡普' },
  welcome: { type: Object, default: () => ({}) },
  image: { type: String, default: '' }
})
const emit = defineEmits(['enter', 'opening'])

const bg = ref('')
const leaving = ref(false)
const reduce = ref(false)

onMounted(async () => {
  reduce.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  bg.value = props.image ? await resolveAssetUrl(props.image) : ''
})

function enter() {
  if (leaving.value) return
  if (reduce.value) {
    emit('enter')
    return
  }
  leaving.value = true
  emit('opening')
  window.setTimeout(() => emit('enter'), 1040)
}
</script>

<template>
  <section class="welcome-gate" :class="{ leaving }" aria-label="展厅入口">
    <div class="welcome-bg" :style="bg ? { backgroundImage: `url(${bg})` } : null" />
    <div class="welcome-shade" />
    <div class="welcome-doors" aria-hidden="true">
      <i class="leaf left" />
      <i class="leaf right" />
    </div>
    <div class="welcome-copy">
      <p class="welcome-kicker">{{ welcome.kicker || '土家织锦' }}</p>
      <h1>{{ welcome.title || brand }}</h1>
      <p class="welcome-verse">{{ welcome.verse }}</p>
      <button class="welcome-enter" type="button" @click="enter">{{ welcome.button || '织锦启门 · 入厅参观' }}</button>
      <p class="welcome-hint">{{ welcome.hint }}</p>
    </div>
  </section>
</template>
