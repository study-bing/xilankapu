<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { settings } from '../../engine/settings.js'
import { bgm } from '../../engine/bgmEngine.js'

const props = defineProps({
  brand: { type: String, default: '西兰卡普' },
  halls: { type: Array, default: () => [] },
  currentId: { type: String, default: '' }
})
const emit = defineEmits(['go', 'map', 'coupons'])

const navEl = ref(null)
const thumb = ref({ left: 0, top: 0, width: 0, height: 0, ready: false })
const musicOn = ref(settings.music)
const guideOn = ref(settings.guide)

function toggleMusic() {
  settings.toggleMusic()
  bgm.setEnabled(settings.music)
  musicOn.value = settings.music
}

function toggleGuide() {
  settings.toggleGuide()
  guideOn.value = settings.guide
}

function place() {
  const nav = navEl.value
  if (!nav) return
  const current = nav.querySelector('button.on')
  if (!current) {
    thumb.value = { ...thumb.value, ready: false }
    return
  }
  const navBox = nav.getBoundingClientRect()
  const box = current.getBoundingClientRect()
  thumb.value = {
    left: box.left - navBox.left + nav.scrollLeft,
    top: box.top - navBox.top,
    width: box.width,
    height: box.height,
    ready: true
  }
}

onMounted(() => {
  nextTick(place)
  window.addEventListener('resize', place)
})
onBeforeUnmount(() => window.removeEventListener('resize', place))
watch(
  () => [props.currentId, props.halls.length],
  () => nextTick(place)
)
</script>

<template>
  <header class="hall-top">
    <button class="hall-brand" type="button" @click="emit('go', halls[0])">{{ brand }}</button>
    <nav ref="navEl" class="hall-capsules" aria-label="展厅">
      <i
        class="hall-thumb"
        :class="{ ready: thumb.ready }"
        :style="{ left: thumb.left + 'px', top: thumb.top + 'px', width: thumb.width + 'px', height: thumb.height + 'px' }"
      />
      <button
        v-for="hall in halls"
        :key="hall.id"
        type="button"
        :class="{ on: hall.id === currentId }"
        @click="emit('go', hall)"
      >
        <em>{{ hall.numeral }}</em>
        {{ hall.navLabel || hall.title }}
      </button>
    </nav>
    <div class="hall-tools">
      <router-link to="/portal/diy">定制工坊</router-link>
      <router-link to="/portal/rebirth">重生挑战</router-link>
      <button type="button" @click="emit('map')">地图</button>
      <button type="button" @click="emit('coupons')">礼遇</button>
      <button
        type="button"
        class="hall-toggle"
        :class="{ off: !musicOn }"
        :title="musicOn ? '关闭背景音乐' : '打开背景音乐'"
        @click="toggleMusic"
      >
        <i class="toggle-waves" aria-hidden="true" />
        <span>音乐</span>
      </button>
      <button
        type="button"
        class="hall-toggle"
        :class="{ off: !guideOn }"
        :title="guideOn ? '关闭讲解员' : '开启讲解员'"
        @click="toggleGuide"
      >
        <i class="toggle-face" aria-hidden="true" />
        <span>讲解</span>
      </button>
    </div>
  </header>
</template>
