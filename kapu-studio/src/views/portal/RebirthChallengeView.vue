<script setup>
/**
 * 重生挑战 · 四屏 3D 剧场
 * R-01 开场悬念 → R-02 鎏金锦匣盲盒 → R-03 旧物缝合台 → R-04 杂志级海报。
 *
 * 纪律：
 *  - 只读 exhibitionStore.publicExhibition.rebirth 与 workSessionStore.session.rebirth；
 *  - 残片只从后台已启用公开池抽取，抽中结果写回会话，刷新 / 返回都不换片；
 *  - 缝合后再拖动残片会重置为未缝合，必须重新确认缝合；
 *  - 海报右侧永远是本次画布真实合成（不用后台预制成品图），左侧是本次旧物原图；
 *  - 无有效外链时不渲染二维码与扫码承诺。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Download, ExternalLink, Link2, Redo2, RefreshCw, RotateCcw, Sparkles, Undo2, Upload } from 'lucide-vue-next'
import AssetImage from '../../components/AssetImage.vue'
import SpliceCanvas from '../../components/SpliceCanvas.vue'
import GoldThreadStitch from '../../components/rebirth/GoldThreadStitch.vue'
import RebirthCasket3D from '../../components/rebirth/RebirthCasket3D.vue'
import { SCRAP_INSET, createScrapImage, seedFromId } from '../../components/rebirth/scrapImage.js'
import { insetCorners } from '../../components/rebirth/stitchPath.js'
import { fitContour } from '../../data/fitContours.js'
import { saveMediaFile } from '../../engine/mediaStore.js'
import { renderPoster, validLink } from '../../engine/posterCanvas.js'
import { sound } from '../../engine/soundEngine.js'
import { canvasToPng, loadImage, renderComposite } from '../../engine/spliceCanvas.js'
import { loadWrapKit, paintContour, renderWrap } from '../../engine/wrapKit.js'
import { createFitContext } from '../../engine/fitPatch.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { useToast } from '../../utils/toast.js'

const exhibition = useExhibitionStore()
const session = useWorkSessionStore()
const toast = useToast()

const LIMITS = { rotMin: -35, rotMax: 35, scaleMin: 0.45, scaleMax: 1.6 }
/** R-01 暖金浮尘：位置 / 延迟 / 粒径 / 周期全部写死，渲染结果可复现。 */
const DUST = Array.from({ length: 16 }, (_, i) => ({
  x: `${6 + ((i * 37) % 88)}%`,
  d: `${-((i * 1.7) % 9)}s`,
  s: `${3 + (i % 4)}px`,
  t: `${9 + (i % 5) * 2}s`
}))

const canvasRef = ref(null)
const fileEl = ref(null)
const posterUrl = ref('')
const making = ref(false)
const uploading = ref(false)
const leaping = ref(false)
const casketState = ref('closed')
const pendingDraw = ref(false)
const revealed = ref(false)
const spoken = ref('')
const speaking = ref(false)
const stitching = ref(false)
const outline = ref(null)
const history = ref({ past: 0, future: 0 })
const scrapSrc = ref('')

let speakTimer = 0
let speakTick = 0
let leapTimer = 0
let openTimer = 0

const rebirth = computed(() => exhibition.publicExhibition.rebirth || {})
const state = computed(() => session.session.rebirth)
const step = computed(() => Number(state.value.step) || 1)
/** 后台已启用公开池：有图且未被后台停用。 */
const pool = computed(() =>
  (rebirth.value.draw?.fragments || []).filter((item) => item && item.enabled !== false && item.image)
)
const fragment = computed(() => pool.value.find((item) => item.id === state.value.fragmentId) || null)
const lostFragment = computed(() => !!state.value.fragmentId && !fragment.value)
const base = computed(() => {
  if (state.value.baseId === 'BASE-CUSTOM') return session.session.rebirth.customBase || null
  return (rebirth.value.bases || []).find((item) => item.id === state.value.baseId) || null
})
const layers = computed(() => state.value.layers || [])
const fragmentLayer = computed(() => layers.value.find((item) => item.kind === 'pattern') || layers.value[0] || null)
/** 这件旧物有包裹式贴合套件时，整块残片会按 UV 场裹到器物表面。 */
const wrapKit = computed(() => base.value?.wrapKit || '')
/** 旧式贴合素材（遮罩 + 轮廓）；有包裹套件时不用它。 */
const fitBase = computed(() => (wrapKit.value ? null : base.value?.fit || null))
/** 可缝区域外轮廓：海报上的针脚沿着它走。 */
const wrapContour = ref([])
/** 画布上实际渲染的图层：残片换成裁好毛边的织片，会话里仍存后台原图路径。 */
const canvasLayers = computed(() =>
  layers.value.map((item) => (item.id === 'fragment' && !wrapKit.value && scrapSrc.value ? { ...item, src: scrapSrc.value } : item))
)

// 文案默认值与需求原文对齐，后台未配置时兜底
const openingTitle = computed(() => rebirth.value.opening?.title || '一块残片，正在等待它的第二次生命。')
const openingBody = computed(() => rebirth.value.opening?.body || '')
const openingButton = computed(() => rebirth.value.opening?.button || '点击解救残片')
const drawTitle = computed(() => rebirth.value.draw?.title || '抽一块属于这次的残片')
const drawButton = computed(() => rebirth.value.draw?.button || '带它去重生')
const redrawButton = computed(() => rebirth.value.draw?.redraw || '再抽一块')
const stitchTitle = computed(() => rebirth.value.stitch?.title || '把它缝回去')
const posterButton = computed(() => rebirth.value.stitch?.button || '生成我的重生作品')
const slogan = computed(() => rebirth.value.poster?.slogan || '不完美，才够特别')
const link = computed(() => [rebirth.value.poster?.link, rebirth.value.poster?.buyLink].find(validLink) || '')

function still() {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function formatDate(value) {
  const d = new Date(value || Date.now())
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`
}

/* ---------------- R-01 开场 ---------------- */

function startRescue() {
  if (leaping.value) return
  sound.playUnbox()
  if (still()) {
    enterDraw()
    return
  }
  leaping.value = true
  leapTimer = window.setTimeout(finishLeap, 1500)
}

function finishLeap() {
  window.clearTimeout(leapTimer)
  leaping.value = false
  enterDraw()
}

function enterDraw() {
  session.patchRebirth({ step: 2 })
}

/* ---------------- R-02 盲盒抽取 ---------------- */

function stopSpeak() {
  window.clearTimeout(speakTimer)
  window.clearInterval(speakTick)
  speaking.value = false
}

/** 烫金签条上的打字机自白。 */
function revealLine(text) {
  stopSpeak()
  const line = text || ''
  if (still()) {
    spoken.value = line
    return
  }
  spoken.value = ''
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
  }, 520)
}

function drawOne() {
  if (!pool.value.length || pendingDraw.value) return
  const current = state.value.fragmentId
  const candidates = pool.value.filter((item) => item.id !== current)
  const source = candidates.length ? candidates : pool.value
  const pick = source[Math.floor(Math.random() * source.length)]
  const wasOpen = casketState.value !== 'closed'
  pendingDraw.value = true
  revealed.value = false
  stopSpeak()
  casketState.value = 'closed'
  sound.playUnbox()
  session.patchRebirth({
    fragmentId: pick.id,
    step: 2,
    baseId: '',
    layers: [],
    stitched: false,
    stitchedAt: 0
  })
  posterUrl.value = ''
  // 先合盖再开箱，让「合 → 开」的动画完整
  window.clearTimeout(openTimer)
  openTimer = window.setTimeout(() => {
    casketState.value = 'opening'
  }, wasOpen ? 700 : 120)
}

function onCasketOpened() {
  if (!pendingDraw.value) return
  pendingDraw.value = false
  casketState.value = 'open'
  revealed.value = true
  if (fragment.value) revealLine(fragment.value.line)
}

function goStitch() {
  session.patchRebirth({ step: 3 })
}

watch(
  () => [step.value, state.value.fragmentId],
  () => {
    if (step.value !== 2 || pendingDraw.value) return
    if (fragment.value) {
      revealed.value = true
      casketState.value = 'open'
      revealLine(fragment.value.line)
    } else {
      revealed.value = false
      casketState.value = 'closed'
      stopSpeak()
    }
  },
  { immediate: true }
)

/* ---------------- R-03 缝合台 ---------------- */

function fragmentLayerFor(region, width, fit, wrap) {
  // 包裹式贴合：残片默认铺满可缝区域（留一点余量，边缘靠遮罩裁齐）。
  // 宽度按像素铺满后，高度乘上图片宽高比，残片才不会被拉扁。
  const wrapW = wrap ? Math.max(wrap.extent.width, wrap.extent.height / (wrap.aspect || 1)) * 1.06 : 0
  const size = wrap ? wrapW : fit?.piece || width
  const sizeH = wrap ? wrapW * (wrap.aspect || 1) : size
  return {
    id: 'fragment',
    kind: 'pattern',
    src: fragment.value?.image || '',
    // 有贴合素材的旧物：残片默认落在可缝区域正中，大小按器物给
    x: wrap?.center?.x ?? fit?.center?.x ?? region.x + region.width / 2,
    y: wrap?.center?.y ?? fit?.center?.y ?? region.y + region.height / 2,
    width: size,
    height: sizeH,
    baseWidth: size,
    baseHeight: sizeH,
    rotation: 0
  }
}

function chooseBase(item) {
  if (stitching.value) return
  if (!fragment.value) {
    toast.info('先抽一块残片')
    return
  }
  const width = Math.min(30, item.region.width * 0.55)
  session.patchRebirth({
    baseId: item.id,
    step: 3,
    stitched: false,
    stitchedAt: 0,
    layers: [fragmentLayerFor(item.region, width, item.fit, item.wrap)]
  })
  posterUrl.value = ''
}

async function onUpload(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  if (!fragment.value) {
    toast.info('先抽一块残片')
    return
  }
  uploading.value = true
  try {
    const ref = await saveMediaFile(file)
    const customBase = {
      id: 'BASE-CUSTOM',
      name: '我的旧物',
      image: ref,
      region: { x: 8, y: 8, width: 84, height: 84 }
    }
    session.patchRebirth({
      baseId: 'BASE-CUSTOM',
      customBase,
      step: 3,
      stitched: false,
      stitchedAt: 0,
      layers: [fragmentLayerFor(customBase.region, 30)]
    })
    posterUrl.value = ''
    toast.info('已放入你的旧物，拖动残片调整位置和大小')
  } finally {
    uploading.value = false
  }
}

function onLayers(next) {
  // 画布里存的是裁好的织片，写回会话时换回后台原图路径
  const clean = next.map((item) =>
    item.id === 'fragment' ? { ...item, src: fragment.value?.image || item.src } : item
  )
  const patch = { layers: clean }
  // 缝合后再动残片：回到未缝合，必须重新缝
  if (state.value.stitched) {
    patch.stitched = false
    patch.stitchedAt = 0
  }
  session.patchRebirth(patch)
}

function onHistory(payload) {
  history.value = payload
}

function onReject() {
  toast.info('残片要落在鎏金框里')
}

function resetFragment() {
  if (!base.value) return
  chooseBase(base.value)
}

function refreshOutline() {
  // 有贴合素材：针脚沿着可缝区域的轮廓走，而不是沿着残片矩形的四条边
  const fitOutline = canvasRef.value?.fitOutline?.()
  if (fitOutline?.length) {
    outline.value = fitOutline
    return
  }
  const layer = fragmentLayer.value
  const corners = layer ? canvasRef.value?.layerCorners?.(layer) : null
  outline.value = corners ? insetCorners(corners, SCRAP_INSET) : null
}

function onCanvasReady() {
  nextTick(refreshOutline)
}

function startStitch() {
  if (stitching.value || state.value.stitched || !fragmentLayer.value) return
  refreshOutline()
  if (!outline.value) {
    toast.info('残片还没放稳，稍等一下再缝')
    return
  }
  stitching.value = true
}

function onStitchDone() {
  stitching.value = false
  session.patchRebirth({ stitched: true, stitchedAt: Date.now() })
  sound.playSuccess()
}

function onStitchTick() {
  sound.playStitch()
}

watch(
  () => [state.value.layers, state.value.baseId],
  () => nextTick(refreshOutline),
  { deep: true }
)

watch(
  () => wrapKit.value,
  async (id) => {
    wrapContour.value = []
    if (!id) return
    try {
      const kit = await loadWrapKit(id)
      if (wrapKit.value === id) wrapContour.value = paintContour(kit)
    } catch {
      wrapContour.value = []
    }
  },
  { immediate: true }
)

/* ---------------- R-04 海报 ---------------- */

/** 右侧对比图：优先用画布真实导出；海报页没有画布时按会话图层重新合成同一张。 */
async function composeAfter() {
  if (canvasRef.value?.exportPng) return canvasRef.value.exportPng()
  if (wrapKit.value) {
    const kit = await loadWrapKit(wrapKit.value)
    return canvasToPng(await renderWrap(kit, canvasLayers.value))
  }
  const resolved = {}
  for (const layer of canvasLayers.value) resolved[layer.src] = await resolveAssetUrl(layer.src)
  const baseSrc = await resolveAssetUrl(base.value.image)
  // 海报页没有画布：按同一套贴合素材重新合成，右侧对比图和缝合台上看到的一致
  let fitContext = null
  const fit = fitBase.value
  if (fit?.mask) {
    const [baseImage, maskImage, depthImage] = await Promise.all([
      loadImage(baseSrc),
      resolveAssetUrl(fit.mask).then(loadImage),
      fit.depth ? resolveAssetUrl(fit.depth).then(loadImage).catch(() => null) : Promise.resolve(null)
    ])
    fitContext = createFitContext({
      baseImage,
      maskImage,
      depthImage,
      contour: fit.contour ? fitContour(fit.contour) : null,
      bulge: fit.bulge,
      shade: fit.shade
    })
  }
  const canvas = await renderComposite({
    baseSrc,
    layers: canvasLayers.value,
    resolved,
    quad: null,
    width: 1600,
    fitContext
  })
  return canvasToPng(canvas)
}

function stitchSpec() {
  const layer = fragmentLayer.value
  if (!layer || !state.value.stitched) return null
  const spec = {
    x: layer.x,
    y: layer.y,
    width: layer.width,
    height: layer.height,
    rotation: layer.rotation || 0,
    inset: SCRAP_INSET
  }
  // 包裹式贴合：海报上的针脚沿着可缝区域轮廓走
  if (wrapContour.value.length) {
    spec.path = wrapContour.value
    return spec
  }
  // 有贴合素材：海报上的针脚同样沿着可缝区域轮廓走
  const contour = fitBase.value?.contour ? fitContour(fitBase.value.contour) : null
  const line = (contour?.lines || []).reduce((best, item) => (item.length > best.length ? item : best), [])
  if (line.length) spec.path = line.map(([x, y]) => ({ x, y }))
  return spec
}

/** 海报配色跟着后台主题走：用探针元素把令牌解析成浏览器真正算出来的颜色。 */
function readPalette() {
  const host = document.querySelector('[data-museum="1"]') || document.body
  const probe = document.createElement('span')
  probe.style.display = 'none'
  host.appendChild(probe)
  const read = (name, fallback) => {
    probe.style.color = `var(${name})`
    return window.getComputedStyle(probe).color || fallback
  }
  const palette = {
    bg: read('--m-bg', '#0b0a09'),
    gold: read('--m-gold', '#d9b26f'),
    goldHi: read('--m-gold-light', '#f6e4b6'),
    crimson: read('--m-crimson', '#a62c3b'),
    ink: read('--m-ink-1', '#f3ece0')
  }
  probe.remove()
  return palette
}

async function makePoster(silent = false) {
  if (!base.value || !fragment.value || making.value) return
  making.value = true
  try {
    await ensureScrap()
    const [before, after, frame, qr] = await Promise.all([
      resolveAssetUrl(base.value.image),
      composeAfter(),
      rebirth.value.poster?.frame ? resolveAssetUrl(rebirth.value.poster.frame) : '',
      rebirth.value.poster?.qrSrc ? resolveAssetUrl(rebirth.value.poster.qrSrc) : ''
    ])
    posterUrl.value = await renderPoster({
      beforeSrc: before,
      afterSrc: after,
      slogan: slogan.value,
      frameSrc: frame,
      link: rebirth.value.poster?.link || '',
      buyLink: rebirth.value.poster?.buyLink || '',
      guideCopy: rebirth.value.poster?.guideCopy || '',
      qrSrc: qr,
      workNo: fragment.value.id,
      date: formatDate(state.value.stitchedAt),
      confession: fragment.value.line || '',
      stitch: stitchSpec(),
      palette: readPalette()
    })
    session.patchRebirth({ step: 4 })
    if (!silent) sound.playSuccess()
  } catch {
    toast.error('海报合成失败，请重试')
  } finally {
    making.value = false
  }
}

function download() {
  if (!posterUrl.value) return
  const anchor = document.createElement('a')
  anchor.href = posterUrl.value
  anchor.download = `西兰卡普重生海报-${fragment.value?.id || 'rebirth'}.png`
  anchor.click()
}

function goLink() {
  if (link.value) window.open(link.value, '_blank', 'noopener')
}

async function copyLink() {
  if (!link.value) return
  try {
    await navigator.clipboard.writeText(link.value)
    toast.success('链接已复制')
  } catch {
    window.prompt('复制这段链接', link.value)
  }
}

function again() {
  session.patchRebirth({
    step: 2,
    fragmentId: '',
    baseId: '',
    layers: [],
    stitched: false,
    stitchedAt: 0,
    customBase: null
  })
  posterUrl.value = ''
  revealed.value = false
  casketState.value = 'closed'
  stopSpeak()
}

/* ---------------- 残片贴图与生命周期 ---------------- */

let scrapJob = null

/**
 * 织片要等图片解码。海报合成前必须先拿到它：
 * 否则刷新后停在海报页重画时，AFTER 会退回后台原图（带白底），和缝合台上看到的不是同一块布。
 */
function ensureScrap() {
  const current = fragment.value
  if (!current) return Promise.resolve('')
  if (scrapJob && scrapJob.id === current.id) return scrapJob.promise
  const promise = createScrapImage(current.image, seedFromId(current.id))
    .then((url) => {
      scrapSrc.value = url
      return url
    })
    .catch(() => {
      scrapSrc.value = ''
      return ''
    })
  scrapJob = { id: current.id, promise }
  return promise
}

watch(
  () => fragment.value?.id,
  () => {
    scrapSrc.value = ''
    ensureScrap()
  },
  { immediate: true }
)

onMounted(() => {
  // 刷新后停在海报页：按会话里的图层与缝合状态重画同一张海报
  if (step.value === 4 && !posterUrl.value && base.value && fragment.value && state.value.stitched) {
    makePoster(true)
  }
})

onBeforeUnmount(() => {
  stopSpeak()
  window.clearTimeout(leapTimer)
  window.clearTimeout(openTimer)
})
</script>

<template>
  <section class="rb-root" data-museum="1" :class="`is-step-${step}`">
    <!-- R-01 开场悬念 -->
    <div v-if="step === 1" class="rb-opening">
      <div class="rb-opening-bg">
        <AssetImage v-if="rebirth.opening?.background" :src="rebirth.opening.background" alt="" />
      </div>
      <div class="rb-opening-veil" aria-hidden="true" />
      <div class="rb-dust" aria-hidden="true">
        <i v-for="(item, index) in DUST" :key="index" :style="{ '--x': item.x, '--d': item.d, '--s': item.s, '--t': item.t }" />
      </div>
      <div class="rb-halo" aria-hidden="true" />
      <div class="rb-opening-copy">
        <p class="rb-kicker">REBIRTH · 西兰卡普重生计划</p>
        <h1 class="rb-title">{{ openingTitle }}</h1>
        <p v-if="openingBody" class="rb-body">{{ openingBody }}</p>
      </div>
      <button class="rb-cta" type="button" :disabled="leaping" @click="startRescue">
        <Sparkles :size="18" />{{ openingButton }}
      </button>
      <button v-if="leaping" class="rb-skip" type="button" @click="finishLeap">跳过动画 →</button>
      <div v-if="leaping" class="rb-leap" aria-hidden="true"><i /><i /><i /></div>
    </div>

    <!-- R-02 鎏金锦匣盲盒 -->
    <div v-else-if="step === 2" class="rb-draw">
      <header class="rb-head">
        <p class="rb-kicker">R-02 · 鎏金锦匣</p>
        <h1 class="rb-title">{{ drawTitle }}</h1>
      </header>
      <div class="rb-draw-stage">
        <RebirthCasket3D :state="casketState" @opened="onCasketOpened" />
        <div class="rb-frag" :class="{ 'is-in': revealed }">
          <div v-if="fragment && revealed" class="rb-frag-card">
            <AssetImage :src="scrapSrc || fragment.image" :alt="fragment.id" />
            <i class="rb-frag-sheen" aria-hidden="true" />
          </div>
          <div v-if="fragment && revealed" class="rb-tag">
            <p class="rb-tag-line">{{ spoken }}<i v-if="speaking" class="rb-caret" /></p>
            <p class="rb-tag-note">残片自白 · 创意拟人演绎</p>
          </div>
          <p v-else class="rb-frag-hint">锦匣里锁着这次属于你的残片。<br />点下方按钮开箱抽取。</p>
        </div>
      </div>
      <p v-if="lostFragment" class="rb-note">上一块残片已不在公开池里，重新抽一块吧。</p>
      <p v-if="!pool.length" class="rb-note">后台还没有启用任何残片，请先在「活动配置 · 残片池」里配置。</p>
      <div class="rb-actions">
        <button
          v-if="!fragment || !revealed"
          class="m-btn m-btn-gold gold-sheen"
          type="button"
          :disabled="!pool.length || pendingDraw"
          @click="drawOne"
        >
          <Sparkles :size="17" />抽取我的残片
        </button>
        <template v-else>
          <button class="m-btn m-btn-ghost" type="button" @click="drawOne">{{ redrawButton }}</button>
          <button class="m-btn m-btn-primary" type="button" @click="goStitch">{{ drawButton }} →</button>
        </template>
      </div>
    </div>

    <!-- R-03 旧物缝合台 -->
    <div v-else-if="step === 3" class="rb-sew">
      <header class="rb-head">
        <p class="rb-kicker">R-03 · 缝合台</p>
        <h1 class="rb-title">{{ stitchTitle }}</h1>
      </header>
      <div class="rb-stitch-grid">
        <aside class="rb-bases">
          <h2 class="rb-h">挑一件旧物</h2>
          <div class="rb-base-list">
            <button
              v-for="item in rebirth.bases || []"
              :key="item.id"
              class="rb-base"
              :class="{ 'is-on': state.baseId === item.id }"
              type="button"
              @click="chooseBase(item)"
            >
              <AssetImage :src="item.image" :alt="item.name" />
              <span>{{ item.name }}</span>
            </button>
            <button
              class="rb-base rb-base-upload"
              :class="{ 'is-on': state.baseId === 'BASE-CUSTOM' }"
              type="button"
              :disabled="uploading"
              @click="fileEl?.click()"
            >
              <Upload :size="18" />
              <span>{{ uploading ? '处理中…' : '上传我的旧物' }}</span>
            </button>
          </div>
          <input ref="fileEl" type="file" accept="image/*" hidden @change="onUpload" />
        </aside>

        <div class="rb-stage-wrap">
          <div v-if="base" class="rb-stage" :class="{ 'is-stitched': state.stitched }">
            <SpliceCanvas
              :key="base.id"
              :readonly="stitching"
              ref="canvasRef"
              dark
              :layers="canvasLayers"
              :base-src="base.image"
              :region="base.region"
              :fit="fitBase"
              :wrap-kit="wrapKit"
              :limits="LIMITS"
              @update:layers="onLayers"
              @history="onHistory"
              @reject="onReject"
              @ready="onCanvasReady"
            />
            <GoldThreadStitch
              v-if="outline && (stitching || state.stitched)"
              :corners="outline"
              :active="stitching"
              :done="state.stitched"
              @done="onStitchDone"
              @stitch="onStitchTick"
            />
          </div>
          <div v-else class="rb-stage rb-stage-empty">
            <p>先在左边挑一件旧物，再把残片缝上去。</p>
          </div>
          <div class="rb-tools">
            <button class="ex-icon-btn" type="button" :disabled="!history.past" aria-label="撤销" @click="canvasRef?.undo()">
              <Undo2 :size="17" />
            </button>
            <button class="ex-icon-btn" type="button" :disabled="!history.future" aria-label="重做" @click="canvasRef?.redo()">
              <Redo2 :size="17" />
            </button>
            <button
              class="ex-icon-btn"
              type="button"
              :disabled="!base || !fragmentLayer"
              aria-label="放回正中"
              @click="resetFragment"
            >
              <RotateCcw :size="17" />
            </button>
            <span class="rb-tools-note">
              {{ state.stitched ? '已缝合 · 再拖动残片会重新缝合' : '拖动调整位置，滚轮缩放，右上角手柄旋转' }}
            </span>
          </div>
        </div>

        <aside class="rb-side">
          <div class="rb-frag-strip">
            <AssetImage v-if="fragment" :src="scrapSrc || fragment.image" :alt="fragment.id" />
            <p>本次残片<small>{{ fragment?.id || '未抽取' }}</small></p>
          </div>
          <button
            class="m-btn m-btn-gold gold-sheen"
            type="button"
            :disabled="!fragmentLayer || stitching || state.stitched"
            @click="startStitch"
          >
            <Sparkles :size="17" />{{ stitching ? '金线缝合中…' : state.stitched ? '已缝合' : '开始缝合' }}
          </button>
          <button
            class="m-btn m-btn-primary"
            type="button"
            :disabled="!state.stitched || making"
            @click="makePoster()"
          >
            {{ making ? '海报合成中…' : posterButton }}
          </button>
          <p v-if="!state.stitched" class="rb-note">缝好之后才能生成海报。</p>
        </aside>
      </div>
    </div>

    <!-- R-04 杂志级海报 -->
    <div v-else class="rb-poster">
      <header class="rb-head">
        <p class="rb-kicker">R-04 · 重生海报</p>
        <h1 class="rb-title">{{ slogan }}</h1>
      </header>
      <div class="rb-poster-grid">
        <figure class="rb-poster-frame">
          <img v-if="posterUrl" class="rb-poster-img" :src="posterUrl" alt="本次重生海报" />
          <p v-else class="rb-note">海报合成中…</p>
        </figure>
        <div class="rb-poster-side">
          <p class="rb-poster-copy">左：本次旧物原图　右：本次画布真实合成</p>
          <button class="m-btn m-btn-primary" type="button" :disabled="!posterUrl" @click="download">
            <Download :size="17" />保存高清海报 PNG
          </button>
          <button class="m-btn m-btn-gold gold-sheen" type="button" @click="again">
            <RefreshCw :size="17" />再救一块残片
          </button>
          <button v-if="link" class="m-btn m-btn-ghost" type="button" @click="goLink">
            <ExternalLink :size="17" />前往活动页
          </button>
          <button v-if="link" class="m-btn m-btn-ghost" type="button" @click="copyLink">
            <Link2 :size="17" />复制链接
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
