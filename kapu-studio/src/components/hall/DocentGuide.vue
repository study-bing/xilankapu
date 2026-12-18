<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { bgm } from '../../engine/bgmEngine.js'
import { publicPath, resolveAssetUrl } from '../../utils/assetUrl.js'

const props = defineProps({
  hallId: { type: String, default: '' },
  steps: { type: Array, default: () => [] },
  activeHotspot: { type: String, default: '' }
})
const emit = defineEmits(['navigate', 'highlight'])

const index = ref(0)
const speaking = ref(false)
const avatar = ref('')

const step = computed(() => props.steps[index.value] || null)
const total = computed(() => props.steps.length)
const progress = computed(() => (total.value ? ((index.value + 1) / total.value) * 100 : 0))

let utter = null
let audio = null
let speakToken = 0
let retryListener = null

async function loadAvatar() {
  avatar.value = await resolveAssetUrl('/assets/guide/docent.png')
}

function clearGestureRetry() {
  if (!retryListener || typeof window === 'undefined') return
  window.removeEventListener('pointerdown', retryListener, true)
  window.removeEventListener('keydown', retryListener, true)
  retryListener = null
}

function armGestureRetry(text, stepIndex, token) {
  if (typeof window === 'undefined') return
  clearGestureRetry()
  retryListener = () => {
    clearGestureRetry()
    if (token === speakToken) playVoice(text, stepIndex)
  }
  window.addEventListener('pointerdown', retryListener, true)
  window.addEventListener('keydown', retryListener, true)
}

function stopAll() {
  speakToken += 1
  clearGestureRetry()
  if (audio) {
    audio.onplaying = null
    audio.onended = null
    audio.onerror = null
    audio.pause()
    audio.currentTime = 0
  }
  if (typeof window.speechSynthesis !== 'undefined') window.speechSynthesis.cancel()
  speaking.value = false
}

function fallbackSpeak(text, token) {
  if (token !== speakToken || !text || typeof window.speechSynthesis === 'undefined') {
    if (token === speakToken) speaking.value = false
    return
  }
  window.speechSynthesis.cancel()
  utter = new SpeechSynthesisUtterance(text)
  utter.lang = 'zh-CN'
  utter.rate = 0.92
  utter.pitch = 0.95
  utter.volume = 0.95
  const zh = window.speechSynthesis.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith('zh'))
  utter.voice = zh.find((v) => /ting|mandarin|china|中文|普通话/i.test(v.name)) || zh[0]
  utter.onstart = () => {
    if (token === speakToken) speaking.value = true
  }
  utter.onend = utter.onerror = () => {
    if (token === speakToken) speaking.value = false
  }
  window.speechSynthesis.speak(utter)
}

function playVoice(text, stepIndex) {
  stopAll()
  const token = ++speakToken
  const url = publicPath(`/assets/guide/voices/${props.hallId}-${stepIndex}.mp3`)
  const el = new Audio(url)
  audio = el
  el.onplaying = () => {
    if (token === speakToken) speaking.value = true
  }
  el.onended = () => {
    if (token === speakToken) speaking.value = false
  }
  el.onerror = () => {
    if (token === speakToken) fallbackSpeak(text, token)
  }
  el.play().catch((err) => {
    if (token !== speakToken) return
    if (err?.name === 'AbortError') return
    if (err?.name === 'NotAllowedError') {
      speaking.value = false
      armGestureRetry(text, stepIndex, token)
      return
    }
    fallbackSpeak(text, token)
  })
}

function goto(i) {
  if (!total.value) return
  index.value = Math.max(0, Math.min(total.value - 1, i))
  const s = step.value
  emit('highlight', s?.hotspotId || '')
  playVoice(s?.speech || '', index.value)
}

function next() {
  if (index.value < total.value - 1) goto(index.value + 1)
  else emit('navigate', 'next-hall')
}
function prev() {
  goto(index.value - 1)
}

watch(
  () => props.hallId,
  () => {
    index.value = 0
    const s = props.steps[0]
    emit('highlight', s?.hotspotId || '')
    playVoice(s?.speech || '', 0)
  }
)

watch(
  () => props.steps.length,
  () => {
    index.value = 0
    const s = props.steps[0]
    emit('highlight', s?.hotspotId || '')
  }
)

watch(speaking, (on) => bgm.setDucked(on), { immediate: true })

onMounted(() => {
  loadAvatar()
  const s = props.steps[0]
  emit('highlight', s?.hotspotId || '')
  playVoice(s?.speech || '', 0)
})

onBeforeUnmount(() => {
  stopAll()
  bgm.setDucked(false)
})
</script>

<template>
  <aside class="docent" :class="{ 'is-speaking': speaking }">
    <!-- 白色讲解气泡：在织娘左侧，尾尖指向角色 -->
    <div class="docent-bubble">
      <div class="docent-head">
        <span class="docent-step">{{ index + 1 }} / {{ total }}</span>
        <strong>{{ step?.title || '讲解' }}</strong>
      </div>
      <p class="docent-speech">{{ step?.speech }}</p>
      <div class="docent-foot">
        <button type="button" :disabled="index === 0" @click="prev">‹ 上一讲</button>
        <div class="docent-progress"><i :style="{ width: progress + '%' }" /></div>
        <button type="button" @click="next">{{ index === total - 1 ? '下一厅 ›' : '下一讲 ›' }}</button>
      </div>
    </div>

    <!-- 织娘立绘：AI 生成 2.5D PNG，离线随包携带 -->
    <div class="docent-mascot">
      <img v-if="avatar" :src="avatar" alt="织娘讲解员西兰" />
      <span class="docent-name">织娘 · 西兰</span>
    </div>
  </aside>
</template>

<style scoped>
/* 暗金博物馆：黑曜石磨砂气泡 + 鎏金描边。令牌来自 HallView 根节点的 data-museum="1"。 */
.docent {
  position: absolute;
  right: 22px;
  bottom: 78px;
  z-index: 24;
  display: flex;
  align-items: flex-end;
  gap: 10px;
  pointer-events: auto;
}
.docent-bubble {
  position: relative;
  width: min(360px, 46vw);
  background: var(--m-glass-strong);
  border: 1px solid var(--m-gold-line);
  border-radius: 18px;
  padding: 14px 16px 12px;
  box-shadow: 0 22px 44px -22px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(245, 223, 169, 0.12);
  backdrop-filter: var(--m-blur);
  -webkit-backdrop-filter: var(--m-blur);
}
/* 气泡尾尖：指向右下的织娘 */
.docent-bubble::after {
  content: "";
  position: absolute;
  right: -9px;
  bottom: 26px;
  width: 16px;
  height: 16px;
  background: var(--m-glass-strong);
  border-right: 1px solid var(--m-gold-line);
  border-top: 1px solid var(--m-gold-line);
  transform: rotate(45deg);
}
.docent-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.docent-step {
  flex: 0 0 auto;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--m-gold-light);
  background: var(--m-crimson-soft);
  border: 1px solid var(--m-gold-line);
  border-radius: 8px;
  padding: 2px 8px;
}
.docent-head strong {
  flex: 1;
  font-family: var(--m-serif);
  font-size: 14px;
  letter-spacing: 0.06em;
  color: var(--m-ink-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.docent-tts {
  flex: 0 0 auto;
  font-size: 11px;
  border: 1px solid var(--m-gold-line);
  color: var(--m-gold-light);
  background: transparent;
  border-radius: 999px;
  padding: 3px 10px;
}
.docent-tts.on {
  background: var(--m-crimson);
  color: var(--m-ink-1);
}
.docent-speech {
  font-size: 13px;
  line-height: 1.75;
  color: var(--m-ink-2);
  min-height: 56px;
}
.docent-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}
.docent-foot button {
  font-size: 12px;
  color: var(--m-gold-light);
  background: rgba(217, 178, 111, 0.1);
  border: 1px solid var(--m-gold-line);
  border-radius: 10px;
  padding: 6px 10px;
  white-space: nowrap;
  transition: border-color 0.2s ease, background 0.2s ease;
}
.docent-foot button:hover:not(:disabled) {
  border-color: var(--m-gold);
  background: rgba(217, 178, 111, 0.18);
}
.docent-foot button:disabled {
  opacity: 0.35;
}
.docent-progress {
  flex: 1;
  height: 5px;
  border-radius: 999px;
  background: var(--m-surface-2);
  overflow: hidden;
}
.docent-progress i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--m-crimson), var(--m-gold));
  transition: width 0.35s ease;
}
.docent-mascot {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 0 0 auto;
  width: 96px;
  animation: mascot-bob 4.5s ease-in-out infinite;
}
.docent.is-speaking .docent-mascot {
  animation-duration: 2.2s;
}
.docent-mascot img {
  width: 96px;
  height: auto;
  display: block;
  filter: drop-shadow(0 12px 16px rgba(0, 0, 0, 0.55));
}
.docent-name {
  margin-top: 2px;
  font-size: 11.5px;
  letter-spacing: 0.04em;
  color: var(--m-gold-light);
  background: var(--m-glass-strong);
  border: 1px solid var(--m-gold-line);
  padding: 2px 10px;
  border-radius: 999px;
  white-space: nowrap;
}
@keyframes mascot-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-5px); }
}
@media (max-width: 900px) {
  .docent { right: 12px; bottom: 72px; }
  .docent-bubble { width: 52vw; }
  .docent-mascot, .docent-mascot img { width: 72px; }
}
</style>
