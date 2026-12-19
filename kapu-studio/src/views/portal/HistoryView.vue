<script setup>
/**
 * 壹厅 · 历史文化：横向鎏金时间长卷 + 3D 倾斜历史图廊。
 * 节点与图片全部来自 exhibitionStore.publicExhibition.historyItems（仅 enabled !== false），
 * 不在这里补任何文案；素材类型角标取 mediaNotes（后台媒体素材中心配置）。
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import AssetImage from '../../components/AssetImage.vue'
import ZoomLightbox from '../../components/hall/ZoomLightbox.vue'
import { useTiltTrack } from '../../components/hall/useTiltTrack.js'
import { sound } from '../../engine/soundEngine.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { toParagraphs } from '../../utils/paragraphs.js'

/** 展厅热区点进来时带上的热区 id：织史卷轴→时间卷、非遗光柱→二〇〇六里程碑、壁上织锦→历史图廊 */
const props = defineProps({ focusSpot: { type: String, default: '' } })

const exhibition = useExhibitionStore()
const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'history'))
const items = computed(() =>
  (exhibition.publicExhibition.historyItems || [])
    .filter((item) => item.enabled !== false)
    .slice()
    .sort((a, b) => a.sort - b.sort)
)
const notes = computed(() => exhibition.publicExhibition.mediaNotes || {})
const introParagraphs = computed(() => toParagraphs(section.value?.intro))
const activeParagraphs = computed(() => toParagraphs(active.value?.body))
const lightboxParagraphs = computed(() => toParagraphs(lightbox.value?.body))

function noteOf(ref) {
  const note = notes.value[ref]
  return note?.license || note?.category || ''
}
function pad(value) {
  return String(value).padStart(2, '0')
}

const rail = ref(null)
const railDragging = ref(false)
const lightbox = ref(null)
const { track, tilt, activeIndex, scrollTo, go } = useTiltTrack(items)
const active = computed(() => items.value[activeIndex.value] || null)
// 按 id 找序号：后台数据同步后数组里的对象引用会换新，不能用 indexOf
const lightboxIndex = computed(() =>
  lightbox.value ? items.value.findIndex((row) => row.id === lightbox.value.id) : -1
)

/** 时间卷只在滚轮 / 拖拽下才动，图廊换图时它不跟：这里让被点亮的节点自己回到视野中央。 */
let centerTimer = 0
function centerNode(index) {
  const el = rail.value
  const node = el?.querySelectorAll('.ex-node')[index]
  if (!el || !node) return
  const elRect = el.getBoundingClientRect()
  const nodeRect = node.getBoundingClientRect()
  const delta = nodeRect.left + nodeRect.width / 2 - (elRect.left + elRect.width / 2)
  el.scrollTo({ left: el.scrollLeft + delta, behavior: 'smooth' })
}
watch(activeIndex, (index) => {
  // 图廊平滑滚动途中 activeIndex 会连跳几次，等它停稳再对齐，避免时间卷来回抖
  window.clearTimeout(centerTimer)
  centerTimer = window.setTimeout(() => centerNode(index), 140)
})

/** 滚轮：触控板横向滑动和鼠标纵向滚轮都算横向滚动。 */
function onRailWheel(event) {
  const el = rail.value
  if (!el) return
  el.scrollLeft += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
}

/**
 * 鼠标按住拖动时间卷。超过 4px 才算拖动并接管指针：
 * 没接管时 click 仍落在节点上（点节点照常跳图），接管后 click 落在卷上（拖完不会误跳）。
 * 触摸板 / 触屏走浏览器原生的横向滚动，不进这里。
 */
let drag = null
let swallowClick = false
function onRailDown(event) {
  const el = rail.value
  if (!el || event.pointerType !== 'mouse' || event.button !== 0) return
  drag = { id: event.pointerId, startX: event.clientX, startLeft: el.scrollLeft, moved: false }
}
function onRailMove(event) {
  const el = rail.value
  if (!drag || !el || event.pointerId !== drag.id) return
  const dx = event.clientX - drag.startX
  if (!drag.moved) {
    if (Math.abs(dx) < 4) return
    drag.moved = true
    railDragging.value = true
    el.setPointerCapture?.(event.pointerId)
  }
  el.scrollLeft = drag.startLeft - dx
}
function onRailUp(event) {
  const el = rail.value
  if (!drag || event.pointerId !== drag.id) return
  if (drag.moved) {
    el?.releasePointerCapture?.(event.pointerId)
    // 拖完松手的那一下 click 不该触发节点跳转
    swallowClick = true
    window.setTimeout(() => (swallowClick = false), 0)
  }
  drag = null
  railDragging.value = false
}
function onNodeClick(index) {
  if (swallowClick) return
  scrollTo(index)
}
function open(item) {
  sound.playHover()
  lightbox.value = item
}

const galleryEl = ref(null)

function scrollToBlock(el) {
  if (!el) return
  const box = el.closest('.hall-archive-body')
  if (!box) return
  const delta = el.getBoundingClientRect().top - box.getBoundingClientRect().top
  box.scrollTo({ top: box.scrollTop + delta - 18, behavior: 'smooth' })
}

/** 从热区进来时定位到对应部分：非遗光柱落在里程碑节点，壁上织锦聚焦织片特写 */
async function applyFocus() {
  if (props.focusSpot !== 'HZ-H2' && props.focusSpot !== 'HZ-H3') return
  lightbox.value = null
  await nextTick()
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      if (props.focusSpot === 'HZ-H2') {
        // 非遗光柱：只把时间卷定位并点亮到 2006 里程碑，不弹暗室详情
        const hit = items.value.findIndex((item) => item.milestone)
        const target = hit >= 0 ? hit : 0
        scrollTo(target)
        centerNode(target)
      } else {
        // 壁上织锦：收起时间卷，图廊定位到本厅墙上那幅织片（热区配图 HIS-006）。
        // 居中画面与图注都换掉，和「织史卷轴」停在第一张的首屏明显区分开。
        const hit = items.value.findIndex((item) => item.id === 'HIS-006')
        scrollTo(hit >= 0 ? hit : 0)
        scrollToBlock(galleryEl.value)
      }
    })
  })
}
onMounted(applyFocus)
watch(() => props.focusSpot, applyFocus)

/** 壁上织锦：只看图廊，时间卷收起——三个热区各自的第一屏就不一样了 */
const galleryOnly = computed(() => props.focusSpot === 'HZ-H3')
</script>

<template>
  <article class="ex">
    <header class="ex-head">
      <p class="ex-kicker">{{ section?.plaque || '历史' }}</p>
      <h1 class="ex-title">{{ section?.title || '历史文化' }}</h1>
      <p v-for="(line, index) in introParagraphs" :key="index" class="ex-intro">{{ line }}</p>
    </header>
    <div class="ex-rule" />

    <template v-if="items.length">
      <section
        v-if="!galleryOnly"
        ref="rail"
        class="ex-timeline"
        :class="{ 'is-dragging': railDragging }"
        @wheel.prevent="onRailWheel"
        @pointerdown="onRailDown"
        @pointermove="onRailMove"
        @pointerup="onRailUp"
        @pointercancel="onRailUp"
      >
        <div class="ex-timeline-rail">
          <button
            v-for="(item, index) in items"
            :key="item.id"
            type="button"
            class="ex-node"
            :class="{ 'is-on': index === activeIndex, 'is-milestone': item.milestone }"
            @click="onNodeClick(index)"
          >
            <i aria-hidden="true" />
            <b>{{ pad(index + 1) }}</b>
            <span>{{ item.title }}</span>
          </button>
        </div>
      </section>

      <section ref="galleryEl" class="ex-gallery">
        <div ref="track" class="ex-gallery-track">
          <button
            v-for="(item, index) in items"
            :key="item.id"
            type="button"
            class="ex-gallery-item"
            :style="{ '--d': tilt[index] ?? 2 }"
            :aria-label="`查看 ${item.title}`"
            @click="open(item)"
          >
            <span class="ex-gallery-frame">
              <AssetImage :src="item.image" :alt="item.title" />
              <span v-if="noteOf(item.image)" class="ex-badge">{{ noteOf(item.image) }}</span>
            </span>
          </button>
        </div>
      </section>

      <div class="ex-gallery-nav">
        <button class="ex-icon-btn" type="button" aria-label="上一张" @click="go(-1)">
          <ChevronLeft :size="18" />
        </button>
        <button class="ex-icon-btn" type="button" aria-label="下一张" @click="go(1)">
          <ChevronRight :size="18" />
        </button>
      </div>

      <div v-if="active" class="ex-gallery-cap">
        <h3>{{ active.title }}</h3>
        <p v-for="(line, index) in activeParagraphs" :key="index">{{ line }}</p>
      </div>
      <p class="ex-note">点任一画面进入暗室鉴赏，可滚轮放大细看经纬。</p>
    </template>
    <p v-else class="ex-empty">这一卷还没有可展出的内容。</p>

    <ZoomLightbox v-if="lightbox" :src="lightbox.image" :alt="lightbox.title" @close="lightbox = null">
      <p class="ex-kicker">{{ pad(lightboxIndex + 1) }} / {{ pad(items.length) }}</p>
      <h2>{{ lightbox.title }}</h2>
      <dl class="ex-plaque">
        <div v-if="lightbox.year">
          <dt>时期</dt>
          <dd>{{ lightbox.year }}</dd>
        </div>
        <div v-if="lightbox.milestone">
          <dt>节点</dt>
          <dd><span class="ex-badge">里程碑</span></dd>
        </div>
        <div>
          <dt>说明</dt>
          <dd class="is-lead">
            <p v-for="(line, index) in lightboxParagraphs" :key="index">{{ line }}</p>
          </dd>
        </div>
        <div v-if="lightbox.source">
          <dt>出处</dt>
          <dd>{{ lightbox.source }}</dd>
        </div>
        <div v-if="noteOf(lightbox.image)">
          <dt>素材</dt>
          <dd><span class="ex-badge">{{ noteOf(lightbox.image) }}</span></dd>
        </div>
      </dl>
    </ZoomLightbox>
  </article>
</template>
