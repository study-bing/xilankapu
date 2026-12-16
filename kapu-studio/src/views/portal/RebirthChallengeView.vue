<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AssetImage from '../../components/AssetImage.vue'
import SpliceCanvas from '../../components/SpliceCanvas.vue'
import { renderPoster } from '../../engine/posterCanvas.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'

const STARS = [8, 16, 24, 33, 41, 49, 58, 66, 74, 82, 90, 96]

const exhibition = useExhibitionStore()
const session = useWorkSessionStore()
const canvasRef = ref(null)
const stitching = ref(false)
const stitchBox = ref(null)
const posterUrl = ref('')
const faceUp = ref(false)
const spoken = ref('')
const speaking = ref(false)
const rebirth = computed(() => exhibition.publicExhibition.rebirth || {})
const state = computed(() => session.session.rebirth)
const fragment = computed(() => (rebirth.value.draw?.fragments || []).find((item) => item.id === state.value.fragmentId))
const base = computed(() => (rebirth.value.bases || []).find((item) => item.id === state.value.baseId))
const bright = computed(() => Number(state.value.step) >= 3)

let speakTimer = 0
let speakTick = 0
let stitchTimer = 0

function prefersStill() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function stopSpeak() {
  window.clearTimeout(speakTimer)
  window.clearInterval(speakTick)
  speaking.value = false
}

function revealLine(text) {
  stopSpeak()
  const line = text || ''
  if (prefersStill()) {
    faceUp.value = true
    spoken.value = line
    return
  }
  faceUp.value = false
  spoken.value = ''
  window.requestAnimationFrame(() => {
    faceUp.value = true
  })
  speakTimer = window.setTimeout(() => {
    let index = 0
    speaking.value = true
    speakTick = window.setInterval(() => {
      index += 1
      spoken.value = line.slice(0, index)
      if (index >= line.length) {
        speaking.value = false
        window.clearInterval(speakTick)
      }
    }, 46)
  }, 680)
}

watch(
  () => [state.value.step, state.value.fragmentId],
  () => {
    if (state.value.step === 2 && fragment.value) revealLine(fragment.value.line)
    else stopSpeak()
  },
  { immediate: true }
)

function drawOne(force) {
  const pool = rebirth.value.draw?.fragments || []
  if (!pool.length) return
  if (state.value.fragmentId && !force) {
    session.patchRebirth({ step: 2 })
    return
  }
  const pick = pool[Math.floor(Math.random() * pool.length)]
  session.patchRebirth({ fragmentId: pick.id, step: 2, baseId: '', layers: [], stitched: false })
  posterUrl.value = ''
}

function chooseBase(item) {
  const width = Math.min(30, item.region.width * 0.55)
  session.patchRebirth({
    baseId: item.id,
    step: 3,
    stitched: false,
    layers: [
      {
        id: 'fragment',
        kind: 'pattern',
        src: item.coatImage || fragment.value.image,
        x: item.region.x + item.region.width / 2,
        y: item.region.y + item.region.height / 2,
        width,
        height: width,
        baseWidth: width,
        baseHeight: width,
        rotation: 0
      }
    ]
  })
}

function onLayers(next) {
  session.patchRebirth({ layers: next })
}

async function stitch() {
  if (stitching.value) return
  stitching.value = true
  await canvasRef.value?.redraw?.()
  const layer = (state.value.layers || []).find((item) => item.kind === 'pattern') || state.value.layers?.[0]
  stitchBox.value = prefersStill() ? null : canvasRef.value?.measureLayer?.(layer) || null
  window.clearTimeout(stitchTimer)
  stitchTimer = window.setTimeout(() => {
    stitching.value = false
    stitchBox.value = null
    session.patchRebirth({ stitched: true })
  }, prefersStill() ? 0 : 1300)
}

async function makePoster() {
  const after = base.value?.finalImage
    ? await resolveAssetUrl(base.value.finalImage)
    : await canvasRef.value?.exportPng()
  const before = await resolveAssetUrl(base.value?.image)
  const frame = rebirth.value.poster?.frame ? await resolveAssetUrl(rebirth.value.poster.frame) : ''
  const link = rebirth.value.poster?.link || window.location.href
  posterUrl.value = await renderPoster({
    beforeSrc: before,
    afterSrc: after,
    slogan: rebirth.value.poster?.slogan,
    frameSrc: frame,
    link
  })
  session.patchRebirth({ step: 4 })
}

function download() {
  const link = document.createElement('a')
  link.href = posterUrl.value
  link.download = '西兰卡普重生海报.png'
  link.click()
}

async function copyLink() {
  const link = rebirth.value.poster?.link || window.location.href
  try {
    await navigator.clipboard.writeText(link)
  } catch {
    window.prompt('复制这段链接', link)
  }
}

onBeforeUnmount(() => {
  stopSpeak()
  window.clearTimeout(stitchTimer)
})
</script>

<template>
  <section :class="bright ? 'stage-light' : 'stage-dark'">
    <div v-if="state.step === 1" class="rebirth-sky" aria-hidden="true">
      <i
        v-for="(left, index) in STARS"
        :key="left"
        :style="{ left: left + '%', animationDelay: -index * 0.55 + 's', animationDuration: 6 + (index % 4) + 's' }"
      />
    </div>
    <div class="rebirth-phone">
      <div v-if="state.step === 1" class="stage-card">
        <AssetImage v-if="rebirth.opening?.background" class="rebirth-hero" :src="rebirth.opening.background" alt="" />
        <h1>{{ rebirth.opening?.title }}</h1>
        <p>{{ rebirth.opening?.body }}</p>
        <button class="p-btn p-btn-accent" type="button" @click="drawOne(false)">{{ rebirth.opening?.button || '去看残片' }}</button>
      </div>

      <div v-else-if="state.step === 2 && fragment" class="stage-card">
        <h1>{{ rebirth.draw?.title }}</h1>
        <div class="flip-scene" :class="{ on: faceUp }">
          <div class="flip-card">
            <div class="flip-face flip-front">
              <AssetImage class="rebirth-hero" :src="fragment.image" :alt="fragment.id" />
            </div>
            <div class="flip-face flip-back">织锦残片</div>
          </div>
        </div>
        <p class="confession">{{ spoken }}<i v-if="speaking" class="confession-caret" /></p>
        <div class="hero-actions">
          <button class="p-btn p-btn-ghost" type="button" style="color: #f6f2eb; border-color: rgba(246,242,235,.3)" @click="drawOne(true)">
            {{ rebirth.draw?.redraw || '再抽一块' }}
          </button>
          <button class="p-btn p-btn-accent" type="button" @click="session.patchRebirth({ step: 3 })">{{ rebirth.draw?.button || '带它去缝' }}</button>
        </div>
      </div>

      <div v-else-if="state.step === 3 && base" class="stage-card">
        <div class="poster-sheet">
          <div class="tool-row">
            <button class="p-btn p-btn-ghost" type="button" @click="session.patchRebirth({ step: 2 })">换一件旧物</button>
            <button class="p-btn p-btn-ghost" type="button" :disabled="stitching" @click="stitch">缝一针</button>
          </div>
          <div class="canvas-frame rebirth-stage">
            <AssetImage
              v-if="base.finalImage"
              class="rebirth-final"
              :src="base.finalImage"
              :alt="base.name"
            />
            <SpliceCanvas
              v-else
              ref="canvasRef"
              :layers="state.layers"
              :base-src="base.image"
              :region="base.region"
              :limits="{ rotMin: -35, rotMax: 35, scaleMin: 0.45, scaleMax: 1.6 }"
              @update:layers="onLayers"
            />
            <svg v-if="stitchBox" class="stitch-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
              <rect
                :x="stitchBox.cx - stitchBox.w / 2"
                :y="stitchBox.cy - stitchBox.h / 2"
                :width="Math.max(stitchBox.w, 0.5)"
                :height="Math.max(stitchBox.h, 0.5)"
                :transform="`rotate(${stitchBox.rotation} ${stitchBox.cx} ${stitchBox.cy})`"
                pathLength="100"
                vector-effect="non-scaling-stroke"
              />
            </svg>
          </div>
          <button class="p-btn p-btn-primary" type="button" style="margin-top: 12px" :disabled="!state.stitched" @click="makePoster">
            {{ rebirth.stitch?.button || '生成海报' }}
          </button>
        </div>
      </div>

      <div v-else-if="state.step === 3" class="stage-card">
        <h1>{{ rebirth.stitch?.title || '选一件旧物' }}</h1>
        <div class="card-grid" style="grid-template-columns: 1fr 1fr">
          <button v-for="item in rebirth.bases || []" :key="item.id" class="mat-card" type="button" style="padding: 0" @click="chooseBase(item)">
            <AssetImage :src="item.image" :alt="item.name" />
            <div class="mat-body"><h3>{{ item.name }}</h3></div>
          </button>
        </div>
      </div>

      <div v-else class="poster-sheet poster-reveal">
        <img v-if="posterUrl" class="poster-unfold" :src="posterUrl" alt="重生海报" />
        <i v-if="posterUrl" class="cinnabar-seal poster-seal">重生</i>
        <div class="hero-actions">
          <button class="p-btn p-btn-primary" type="button" @click="download">下载海报</button>
          <button class="p-btn p-btn-ghost" type="button" @click="copyLink">复制链接</button>
          <button class="p-btn p-btn-ghost" type="button" @click="session.patchRebirth({ step: 1, fragmentId: '', baseId: '', layers: [], stitched: false })">再来一次</button>
        </div>
      </div>
    </div>
  </section>
</template>
