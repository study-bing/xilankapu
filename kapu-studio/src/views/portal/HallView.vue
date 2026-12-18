<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AssetImage from '../../components/AssetImage.vue'
import WelcomeGate from '../../components/hall/WelcomeGate.vue'
import HallTopBar from '../../components/hall/HallTopBar.vue'
import HallStage from '../../components/hall/HallStage.vue'
import HallDock from '../../components/hall/HallDock.vue'
import HallMapModal from '../../components/hall/HallMapModal.vue'
import HallArchiveModal from '../../components/hall/HallArchiveModal.vue'
import MyCouponsModal from '../../components/hall/MyCouponsModal.vue'
import DocentGuide from '../../components/hall/DocentGuide.vue'
import { scriptForHall } from '../../data/guideScript.js'
import { settings } from '../../engine/settings.js'
import { bgm } from '../../engine/bgmEngine.js'
import { sound } from '../../engine/soundEngine.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import HistoryView from './HistoryView.vue'
import CraftView from './CraftView.vue'
import PatternGalleryView from './PatternGalleryView.vue'
import ProductShowcaseView from './ProductShowcaseView.vue'
import InteractiveHubView from './InteractiveHubView.vue'

const PANELS = {
  history: HistoryView,
  craft: CraftView,
  patterns: PatternGalleryView,
  products: ProductShowcaseView,
  interactive: InteractiveHubView
}

const route = useRoute()
const router = useRouter()
const exhibition = useExhibitionStore()
const gate = ref(typeof sessionStorage !== 'undefined' && sessionStorage.getItem('xilan_gate_passed') !== '1')
if (!gate.value) bgm.setEnabled(settings.music)
const revealing = ref(false)
/** 入场黑场：门还在时把展厅压暗；dawning 为真时开始由暗到亮。 */
const dawnDark = ref(gate.value)
const dawning = ref(false)
const switching = ref(false)
const mapOpen = ref(false)
const couponsOpen = ref(false)
const drawer = ref(false)
const archive = ref(null)
const guideHotspot = ref('')

const view = computed(() => exhibition.publicExhibition || {})
const base = computed(() => view.value.base || {})
const halls = computed(() =>
  (view.value.sections || []).filter((item) => item.enabled !== false).slice().sort((a, b) => a.sort - b.sort)
)
const hall = computed(() => {
  const key = String(route.params.hallKey || '')
  return halls.value.find((item) => item.id === key) || halls.value[0] || null
})
const guideSteps = computed(() => scriptForHall(hall.value?.id || ''))

function onGuideNavigate(direction) {
  if (direction === 'next-hall' && nextHall.value) go(nextHall.value)
}
const index = computed(() => Math.max(0, halls.value.findIndex((item) => item.id === hall.value?.id)))
const prevHall = computed(() => halls.value[index.value - 1] || null)
const nextHall = computed(() => halls.value[index.value + 1] || null)
const panel = computed(() => (archive.value ? PANELS[archive.value.panel] || null : null))
/**
 * 热区只要挂了整厅面板，点开就显示面板：历史时间卷与图廊、技艺步骤、纹样图廊、产品展柜、拼图问答。
 * 热区上填的正文和配图只是没有面板时的兜底导览卡，不能顶替面板——
 * 否则「非遗光柱」只剩一张图、历史图廊的很多张图看不到，「纹样拼图」也只剩静态图、棋盘和问答都进不去。
 */
/**
 * 把当前热区 id 传给展项面板：同一个厅的几个热区打开的是同一套整厅展项，
 * 面板按热区定位到对应部分（如斜织机→织机解构、纹样拼图→棋盘、礼遇兑换→礼券），
 * 避免点不同热区都从同一页顶部开始、看起来像点了同一个东西。
 */
const panelProps = computed(() => (panel.value && archive.value ? { focusSpot: archive.value.id } : {}))
/** 只有没挂面板的热区，才用热区自己的正文 / 配图兜底 */
const spotContent = computed(() => {
  const spot = archive.value
  if (!spot || panel.value || (!spot.body && !spot.image)) return null
  return {
    image: spot.image || '',
    paragraphs: String(spot.body || '')
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
  }
})
/** 有弹窗打开：粒子循环暂停；热点弹窗打开：镜头微推近 */
const modalOpen = computed(() => Boolean(archive.value) || mapOpen.value || couponsOpen.value)

function go(target) {
  if (!target) return
  const path = target.path || `/portal/hall/${target.id}`
  mapOpen.value = false
  drawer.value = false
  archive.value = null
  if (route.fullPath !== path) router.push(path)
}

let revealTimer = 0
let switchTimer = 0
let dawnTimer = 0
let dawnEndTimer = 0

/** 入场「由暗到亮」：门后先压着黑场，门缝一开就褪黑、亮光晕，同时响一次入场音效。 */
function startDawn(fast) {
  dawnDark.value = true
  dawning.value = false
  window.clearTimeout(dawnTimer)
  window.clearTimeout(dawnEndTimer)
  const delay = fast ? 0 : 320
  dawnTimer = window.setTimeout(() => {
    dawning.value = true
    sound.playDawn()
  }, delay)
  dawnEndTimer = window.setTimeout(() => {
    dawnDark.value = false
    dawning.value = false
  }, delay + 2000)
  return delay + 2000
}

function opening(options) {
  revealing.value = true
  bgm.setEnabled(settings.music)
  // 镜头推近的动画要撑到黑场褪完再撤，否则中途撤掉会闪回「门后」的暗态
  const span = startDawn(Boolean(options?.fast))
  window.clearTimeout(revealTimer)
  revealTimer = window.setTimeout(() => {
    revealing.value = false
  }, span)
}

function enter() {
  gate.value = false
  sessionStorage.setItem('xilan_gate_passed', '1')
  window.dispatchEvent(new Event('xilan-entered'))
  const first = halls.value[0]
  if (first && !route.params.hallKey) router.replace(first.path)
}

function replay() {
  window.clearTimeout(dawnTimer)
  window.clearTimeout(dawnEndTimer)
  gate.value = true
  dawnDark.value = true
  dawning.value = false
}

onBeforeUnmount(() => {
  window.clearTimeout(revealTimer)
  window.clearTimeout(switchTimer)
  window.clearTimeout(dawnTimer)
  window.clearTimeout(dawnEndTimer)
})

function openSpot(spot) {
  drawer.value = false
  if (spot?.to) {
    router.push(spot.to)
    return
  }
  archive.value = spot
}

function openInteractive() {
  couponsOpen.value = false
  const target = halls.value.find((item) => item.id === 'interactive')
  const spot = (target?.hotspots || []).find((item) => item.panel === 'interactive' && !item.to)
  if (!target) return
  drawer.value = false
  if (hall.value?.id === target.id) {
    archive.value = spot || null
    return
  }
  router.push({ path: target.path, query: spot ? { spot: spot.id } : {} })
}

watch(
  () => hall.value?.id,
  (id, prev) => {
    archive.value = null
    drawer.value = false
    if (!prev || !id || prev === id || gate.value) return
    switching.value = true
    sound.playShuttle()
    window.clearTimeout(switchTimer)
    switchTimer = window.setTimeout(() => {
      switching.value = false
    }, 550)
  }
)

watch(
  () => [hall.value?.id, route.query.spot],
  () => {
    const id = String(route.query.spot || '')
    if (!id || !hall.value) return
    const spot = (hall.value.hotspots || []).find((item) => item.id === id)
    if (spot) archive.value = spot.to ? null : spot
    if (spot?.to) router.push(spot.to)
  },
  { immediate: true }
)
</script>

<template>
  <div class="hall-root" data-museum="1" :class="{ 'is-gated': gate, 'is-revealing': revealing, 'is-switching': switching }">
    <HallStage
      v-if="hall"
      :scene="hall.scene"
      :hotspots="hall.hotspots || []"
      :active-hotspot="guideHotspot"
      :title="hall.plaque || hall.title"
      :hall-key="hall.id"
      :paused="modalOpen"
      :focus="Boolean(archive)"
      @open="openSpot"
    />
    <div class="hall-sweep" aria-hidden="true" />
    <div class="hall-dawn" :class="{ 'is-dark': dawnDark, 'is-dawning': dawning }" aria-hidden="true">
      <i class="hall-dawn-veil" />
      <i class="hall-dawn-glow" />
    </div>

    <DocentGuide
      v-if="!gate && settings.guide && hall && guideSteps.length"
      :hall-id="hall.id"
      :steps="guideSteps"
      :active-hotspot="guideHotspot"
      @highlight="(id) => (guideHotspot = id)"
      @navigate="onGuideNavigate"
    />

    <HallTopBar
      :brand="base.brand || '西兰卡普'"
      :current="hall"
      :index="index + 1"
      @home="go(halls[0])"
      @map="mapOpen = true"
      @coupons="couponsOpen = true"
    />

    <aside v-if="hall" class="hall-plaque">
      <span>{{ hall.numeral }}</span>
      <div>
        <p>第 {{ index + 1 }} 厅</p>
        <h2>{{ hall.plaque || hall.title }}</h2>
        <button type="button" @click="replay">再启门</button>
      </div>
    </aside>

    <HallDock
      :halls="halls"
      :current-id="hall?.id || ''"
      :prev="prevHall"
      :next="nextHall"
      @go="go"
      @exhibits="drawer = !drawer"
    />

    <div v-if="drawer" class="hall-drawer">
      <p>{{ hall?.plaque || '本厅展项' }}</p>
      <button v-for="spot in hall?.hotspots || []" :key="spot.id" type="button" @click="openSpot(spot)">
        {{ spot.label }}
      </button>
      <p v-if="!(hall?.hotspots || []).length">这一厅还没有可点的展项。</p>
    </div>

    <HallArchiveModal
      v-if="archive"
      :eyebrow="hall?.plaque || ''"
      :title="archive.label"
      @close="archive = null"
    >
      <div v-if="spotContent" class="spot-detail" :class="{ 'has-figure': spotContent.image }">
        <figure v-if="spotContent.image" class="spot-figure">
          <AssetImage :src="spotContent.image" :alt="archive.label" />
        </figure>
        <div class="spot-text">
          <p v-for="(line, index) in spotContent.paragraphs" :key="index" class="lead">{{ line }}</p>
        </div>
      </div>
      <component :is="panel" v-else-if="panel" v-bind="panelProps" />
      <p v-else class="lead">{{ hall?.intro }}</p>
    </HallArchiveModal>

    <HallMapModal
      v-if="mapOpen"
      :map="view.map"
      :halls="halls"
      :current-id="hall?.id || ''"
      @close="mapOpen = false"
      @go="go"
    />

    <MyCouponsModal v-if="couponsOpen" @close="couponsOpen = false" @open-interactive="openInteractive" />

    <WelcomeGate
      v-if="gate"
      :brand="base.brand || '西兰卡普'"
      :welcome="base.welcome || {}"
      @opening="opening"
      @enter="enter"
    />
  </div>
</template>
