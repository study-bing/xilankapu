<script setup>
/**
 * 极简悬浮顶栏：左侧馆徽 + 当前展厅编号与名称，右侧黑曜石胶囊按钮组。
 * 展厅之间的切换交给底部 Dock，这里只放工具。
 */
import { ref } from 'vue'
import { Gauge, Hammer, Map, MessageCircle, Music, RotateCcw, Settings, Ticket, Volume2, VolumeX } from 'lucide-vue-next'
import { settings } from '../../engine/settings.js'
import { bgm } from '../../engine/bgmEngine.js'
import { sound } from '../../engine/soundEngine.js'

defineProps({
  brand: { type: String, default: '西兰卡普' },
  current: { type: Object, default: null },
  index: { type: Number, default: 1 }
})
const emit = defineEmits(['home', 'map', 'coupons'])

const musicOn = ref(settings.music)
const sfxOn = ref(settings.sfx)
const liteOn = ref(settings.liteFx)
const guideOn = ref(settings.guide)

function toggleMusic() {
  settings.toggleMusic()
  bgm.setEnabled(settings.music)
  musicOn.value = settings.music
}

function toggleSfx() {
  settings.toggleSfx()
  sfxOn.value = settings.sfx
  if (sfxOn.value) sound.playShuttle()
}

function toggleLite() {
  settings.toggleLiteFx()
  liteOn.value = settings.liteFx
}

function toggleGuide() {
  settings.toggleGuide()
  guideOn.value = settings.guide
}
</script>

<template>
  <header class="hall-top">
    <button class="hall-brand" type="button" title="回到第一厅" @click="emit('home')">
      <span class="hall-crest" aria-hidden="true">西</span>
      <span class="hall-brand-text">
        <b>{{ brand }}</b>
        <span>HALL {{ String(index).padStart(2, '0') }} · {{ current?.navLabel || current?.title || '展厅' }}</span>
      </span>
    </button>

    <div class="hall-tools">
      <button class="hall-tool" type="button" @click="emit('map')"><Map :size="15" />导览图</button>
      <button class="hall-tool" type="button" @click="emit('coupons')"><Ticket :size="15" />礼遇券</button>
      <i class="hall-tool-sep" aria-hidden="true" />
      <button
        class="hall-tool"
        :class="musicOn ? 'is-on' : 'is-off'"
        type="button"
        :title="musicOn ? '关闭背景音乐' : '打开背景音乐'"
        @click="toggleMusic"
      >
        <Music :size="15" />音乐
      </button>
      <button
        class="hall-tool"
        :class="sfxOn ? 'is-on' : 'is-off'"
        type="button"
        :title="sfxOn ? '关闭音效' : '打开音效'"
        @click="toggleSfx"
      >
        <Volume2 v-if="sfxOn" :size="15" /><VolumeX v-else :size="15" />音效
      </button>
      <button
        class="hall-tool"
        :class="guideOn ? 'is-on' : 'is-off'"
        type="button"
        :title="guideOn ? '关闭讲解员' : '开启讲解员'"
        @click="toggleGuide"
      >
        <MessageCircle :size="15" />讲解
      </button>
      <button
        class="hall-tool"
        :class="liteOn ? 'is-on' : 'is-off'"
        type="button"
        :title="liteOn ? '已开启性能降级（关闭毛玻璃与粒子循环）' : '开启性能降级'"
        @click="toggleLite"
      >
        <Gauge :size="15" />降级
      </button>
      <i class="hall-tool-sep" aria-hidden="true" />
      <router-link class="hall-tool" to="/portal/diy"><Hammer :size="15" />定制工坊</router-link>
      <router-link class="hall-tool" to="/portal/rebirth"><RotateCcw :size="15" />重生挑战</router-link>
      <router-link class="hall-tool" to="/admin"><Settings :size="15" />后台</router-link>
    </div>
  </header>
</template>
