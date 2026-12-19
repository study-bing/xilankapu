<script setup>
/**
 * 叁厅 · 纹样寓意：
 *  1. 寓意长卷：后台配置的寓意图（meaningIds），立体画屏翻页，点开全屏精读；
 *  2. 原始纹样：精选（featuredIds）置顶放大，其余按等级/关键词筛选，点开进 3D 检视；
 *  3. 拼接灵感墙：splicingIds 全部纹样，精选排前面，标注「拼接参考，非实物库存」。
 * 只读 exhibitionStore.publicExhibition.patternDisplay 与 productStore.publicProduct.patterns，
 * 只展示 enabled !== false 的条目；寓意取后台「展出短文案」shortCopy，回退纹样自带 meaning。
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import AssetImage from '../../components/AssetImage.vue'
import PatternViewer3D from '../../components/hall/PatternViewer3D.vue'
import ZoomLightbox from '../../components/hall/ZoomLightbox.vue'
import { useTiltTrack } from '../../components/hall/useTiltTrack.js'
import { findAsset } from '../../data/assetCatalog.js'
import { sound } from '../../engine/soundEngine.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useProductStore } from '../../stores/productStore.js'
import { toParagraphs } from '../../utils/paragraphs.js'

/** 展厅热区点进来时带上的热区 id：HZ-P1 寓意长卷、HZ-P2 原纹样、HZ-P3 拼接纹样 */
const props = defineProps({ focusSpot: { type: String, default: '' } })

const router = useRouter()
const exhibition = useExhibitionStore()
const products = useProductStore()

const display = computed(() => exhibition.publicExhibition.patternDisplay || {})
const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'patterns'))
const notes = computed(() => exhibition.publicExhibition.mediaNotes || {})
const introParagraphs = computed(() => toParagraphs(section.value?.intro))

const q = ref('')
const grade = ref('')
const viewer = ref(null)
const lightbox = ref(null)

function noteOf(ref) {
  const note = notes.value[ref]
  return note?.license || note?.category || ''
}

const meanings = computed(() => (display.value.meaningIds || []).map((id) => findAsset(id)).filter(Boolean))
const { track, tilt, go } = useTiltTrack(meanings)

const all = computed(() => {
  const meta = Object.fromEntries(
    (display.value.items || []).filter((item) => item.enabled !== false).map((item) => [item.patternId, item])
  )
  return (products.publicProduct.patterns || [])
    .filter((item) => meta[item.id])
    .map((item) => ({ ...item, exhibit: meta[item.id] }))
})
const grades = computed(() => [...new Set(all.value.flatMap((item) => item.allowedGrades || []))].sort())
const featured = computed(() =>
  (display.value.featuredIds || []).map((id) => all.value.find((item) => item.id === id)).filter(Boolean)
)
const featuredIds = computed(() => new Set(featured.value.map((item) => item.id)))
const patterns = computed(() => {
  const keyword = q.value.trim()
  const hit = (item) =>
    (!keyword || item.name.includes(keyword)) && (!grade.value || (item.allowedGrades || []).includes(grade.value))
  const picked = featured.value.filter(hit)
  const rest = all.value.filter((item) => !picked.includes(item) && hit(item))
  return [...picked, ...rest]
})

const splicing = computed(() => {
  const allIds = display.value.splicingIds || []
  const top = (display.value.splicingFeaturedIds || []).filter((id) => allIds.includes(id))
  const ids = allIds.length ? [...top, ...allIds.filter((id) => !top.includes(id))] : display.value.splicingFeaturedIds || []
  return ids.map((id) => findAsset(id)).filter(Boolean)
})

// 「以此纹样去定制」：定制选品页只认 ?sku=，这里按纹样适配等级找到能用的成品再跳过去；
// 同时带上 ?pattern=，选品页 → 工作台会按默认锚点把这块纹样直接放上画布
function skuForPattern(pattern) {
  const combos = products.publicProduct.combos || []
  const allowed = new Set(pattern.allowedGrades || [])
  return (
    (products.publicProduct.skus || []).find((sku) =>
      (sku.comboIds || []).some((id) => {
        const combo = combos.find((item) => item.id === id)
        return combo && allowed.has(combo.grade)
      })
    ) || null
  )
}
function customize() {
  const current = viewer.value
  const sku = current ? skuForPattern(current) : null
  const query = {}
  if (sku) query.sku = sku.id
  if (current?.id) query.pattern = current.id
  router.push(Object.keys(query).length ? { path: '/portal/diy', query } : '/portal/diy')
}
function openViewer(item) {
  sound.playHover()
  viewer.value = item
}
function openLightbox(asset) {
  sound.playHover()
  lightbox.value = asset
}

/** 从不同热区进来时直接停在对应展段：寓意长卷 / 原始纹样 / 拼接灵感墙 */
const meaningSection = ref(null)
const patternSection = ref(null)
const spliceSection = ref(null)

function scrollToBlock(el) {
  if (!el) return
  const box = el.closest('.hall-archive-body')
  if (!box) return
  const delta = el.getBoundingClientRect().top - box.getBoundingClientRect().top
  box.scrollTo({ top: box.scrollTop + delta - 18, behavior: 'smooth' })
}

async function applyFocus() {
  const target = { 'HZ-P1': meaningSection, 'HZ-P2': patternSection, 'HZ-P3': spliceSection }[props.focusSpot]
  if (!target) return
  await nextTick()
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => scrollToBlock(target.value))
  })
}
onMounted(applyFocus)
watch(() => props.focusSpot, applyFocus)
</script>

<template>
  <article class="ex">
    <header class="ex-head">
      <p class="ex-kicker">{{ section?.plaque || '纹样' }}</p>
      <h1 class="ex-title">{{ section?.title || '纹样寓意' }}</h1>
      <p v-for="(line, index) in introParagraphs" :key="index" class="ex-intro">{{ line }}</p>
    </header>
    <div class="ex-rule" />

    <!-- 一、寓意长卷 -->
    <section v-if="meanings.length" ref="meaningSection">
      <h2 class="ex-h">寓意长卷<small>共 {{ meanings.length }} 幅 · 点开全屏精读</small></h2>
      <div class="ex-gallery">
        <div ref="track" class="ex-gallery-track">
          <button
            v-for="(item, index) in meanings"
            :key="item.id"
            type="button"
            class="ex-gallery-item"
            :style="{ '--d': tilt[index] ?? 2 }"
            :aria-label="`查看 ${item.name}`"
            @click="openLightbox(item)"
          >
            <span class="ex-gallery-frame">
              <AssetImage :src="item.path" :alt="item.name" />
              <span v-if="noteOf(item.path)" class="ex-badge">{{ noteOf(item.path) }}</span>
            </span>
          </button>
        </div>
      </div>
      <div class="ex-gallery-nav">
        <button class="ex-icon-btn" type="button" aria-label="上一幅" @click="go(-1)">
          <ChevronLeft :size="18" />
        </button>
        <button class="ex-icon-btn" type="button" aria-label="下一幅" @click="go(1)">
          <ChevronRight :size="18" />
        </button>
      </div>
    </section>

    <!-- 二、原始纹样 -->
    <section ref="patternSection">
      <h2 class="ex-h">原始纹样<small>{{ patterns.length }} 款 · 点开进入 3D 检视</small></h2>
      <div class="ex-toolbar">
        <input v-model="q" class="ex-search" type="search" placeholder="搜纹样名" aria-label="搜索纹样" />
        <div class="ex-chips">
          <button class="ex-chip" :class="{ 'is-on': grade === '' }" type="button" @click="grade = ''">全部</button>
          <button
            v-for="item in grades"
            :key="item"
            class="ex-chip"
            :class="{ 'is-on': grade === item }"
            type="button"
            @click="grade = item"
          >
            {{ item }} 级
          </button>
        </div>
      </div>
      <div v-if="patterns.length" class="ex-grid">
        <button
          v-for="item in patterns"
          :key="item.id"
          type="button"
          class="ex-card"
          :class="{ 'is-featured': featuredIds.has(item.id) }"
          @click="openViewer(item)"
        >
          <span class="ex-card-media">
            <AssetImage :src="item.image" :alt="item.name" />
            <span v-if="noteOf(item.image)" class="ex-badge">{{ noteOf(item.image) }}</span>
          </span>
          <span class="ex-card-body">
            <span class="ex-card-title">{{ item.name }}</span>
            <span class="ex-card-copy">{{ item.exhibit.shortCopy || item.meaning }}</span>
            <span class="ex-card-foot">
              <span class="ex-card-grades">
                <i v-for="g in item.allowedGrades || []" :key="g" class="ex-grade">{{ g }}</i>
              </span>
              <span class="ex-note">3D 检视 →</span>
            </span>
          </span>
        </button>
      </div>
      <p v-else class="ex-empty">没有符合条件的纹样。</p>
    </section>

    <!-- 三、拼接灵感墙 -->
    <section v-if="splicing.length" ref="spliceSection">
      <h2 class="ex-h">拼接灵感墙<small>{{ splicing.length }} 款 · 拼接参考，非实物库存</small></h2>
      <div class="ex-grid">
        <button
          v-for="item in splicing"
          :key="item.id"
          type="button"
          class="ex-card"
          @click="openLightbox(item)"
        >
          <span class="ex-card-media">
            <AssetImage :src="item.path" :alt="item.name" />
            <span v-if="noteOf(item.path)" class="ex-badge">{{ noteOf(item.path) }}</span>
          </span>
          <span class="ex-card-body">
            <span class="ex-card-title">{{ item.name }}</span>
            <span class="ex-card-foot">
              <span class="ex-note">拼接参考，非实物库存</span>
            </span>
          </span>
        </button>
      </div>
    </section>

    <PatternViewer3D
      v-if="viewer"
      :key="viewer.id"
      :pattern="viewer"
      :exhibit="viewer.exhibit"
      @close="viewer = null"
      @customize="customize"
    />

    <!-- 寓意长卷的图自带标题与解读，点开只做纯图鉴赏，不带右侧铭牌 -->
    <ZoomLightbox
      v-if="lightbox"
      :src="lightbox.path"
      :alt="lightbox.name"
      :side="lightbox.group !== 'meanings'"
      @close="lightbox = null"
    >
      <p class="ex-kicker">{{ lightbox.group === 'meanings' ? '纹样寓意' : '拼接纹样' }}</p>
      <h2>{{ lightbox.name }}</h2>
      <dl class="ex-plaque">
        <div v-if="noteOf(lightbox.path)">
          <dt>素材</dt>
          <dd><span class="ex-badge">{{ noteOf(lightbox.path) }}</span></dd>
        </div>
        <div v-if="lightbox.group !== 'meanings'">
          <dt>说明</dt>
          <dd>拼接参考，非实物库存。</dd>
        </div>
      </dl>
    </ZoomLightbox>
  </article>
</template>
