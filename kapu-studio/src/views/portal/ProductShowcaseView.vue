<script setup>
/**
 * 肆厅 · 产品展示：可定制成品柜 + 作品实拍墙，点开进珍品详情浮窗。
 * 数据只读 exhibitionStore.publicExhibition.productDisplay 与 productStore.publicProduct：
 *  - 价格：后台 showPrice 关闭或没有有效报价时不显示数字，只显示「询价」，绝不出现 ¥0；
 *  - 购买入口：salesMode 不是 reserve、且 purchaseUrl 是有效 https 链接时才出现；
 *  - DIY 入口：salesMode 不是 link 时才出现，并带正确的 skuId（与可选的第一个等级）。
 * 成本、毛利等内部字段在公开快照里已被剥离，这里也不从 db 取任何东西。
 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AssetImage from '../../components/AssetImage.vue'
import ProductDetailModal from '../../components/hall/ProductDetailModal.vue'
import { defaultQuantities, lookupQuote } from '../../engine/costEngine.js'
import { sound } from '../../engine/soundEngine.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useProductStore } from '../../stores/productStore.js'
import { toParagraphs } from '../../utils/paragraphs.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { yuan } from '../../utils/format.js'

defineProps({ focusSpot: { type: String, default: '' } })
const router = useRouter()
const exhibition = useExhibitionStore()
const products = useProductStore()

const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'products'))
const display = computed(() => exhibition.publicExhibition.productDisplay || {})
const notes = computed(() => exhibition.publicExhibition.mediaNotes || {})
const introParagraphs = computed(() => toParagraphs(section.value?.intro))
const skus = computed(() =>
  (display.value.skuIds || []).map((id) => (products.publicProduct.skus || []).find((item) => item.id === id)).filter(Boolean)
)
const works = computed(() =>
  (display.value.works || [])
    .filter((item) => item.enabled !== false)
    .slice()
    .sort((a, b) => a.sort - b.sort)
)

const active = ref(null)
const detailImages = ref([])

function noteOf(ref) {
  const note = notes.value[ref]
  return note?.license || note?.category || ''
}
function combosOf(sku) {
  const combos = products.publicProduct.combos || []
  return (sku.comboIds || []).map((id) => combos.find((item) => item.id === id)).filter(Boolean)
}
function gradesOf(sku) {
  return [...new Set(combosOf(sku).map((combo) => combo.grade).filter(Boolean))]
}
function priceOf(sku) {
  if (!sku?.showPrice) return ''
  const combo = combosOf(sku)[0]
  if (!combo) return ''
  const quote = lookupQuote(products.publicProduct.quotes || [], combo, defaultQuantities(combo.materials))
  return quote ? yuan(quote.price) : ''
}
function buyUrlOf(sku) {
  const url = String(sku?.purchaseUrl || '').trim()
  return /^https:\/\//i.test(url) ? url : ''
}
function salesOf(sku) {
  const canBuy = Boolean(buyUrlOf(sku))
  if (sku.salesMode === 'both') return canBuy ? '定制预约 · 外部购买' : '定制预约'
  if (sku.salesMode === 'link') return canBuy ? '外部购买' : ''
  if (sku.salesMode === 'reserve') return '定制预约'
  return ''
}
function skuOf(value) {
  if (!value) return null
  if (value.kind === 'sku') return value.item
  return (products.publicProduct.skus || []).find((item) => item.id === value.item.skuId) || null
}
function linkedName(work) {
  return skuOf({ kind: 'work', item: work })?.name || ''
}
function workPrice(work) {
  const sku = skuOf({ kind: 'work', item: work })
  return work.showPrice && sku ? priceOf(sku) : ''
}

const detail = computed(() => {
  const value = active.value
  if (!value) return null
  const { kind, item } = value
  const sku = skuOf(value)
  const price = kind === 'sku' ? priceOf(item) : workPrice(item)
  return {
    kicker: kind === 'sku' ? [item.productType, item.id].filter(Boolean).join(' · ') : `作品 · ${item.id}`,
    title: kind === 'sku' ? item.name : item.title,
    description: kind === 'sku' ? item.description : item.caption,
    price: price ? `${price} 起` : '',
    sales: sku ? salesOf(sku) : '',
    grades: sku ? gradesOf(sku) : [],
    diyLabel: sku && sku.salesMode !== 'link' ? (kind === 'sku' ? '进入 DIY 定制工坊' : '按这件去定制') : '',
    buyUrl: sku ? buyUrlOf(sku) : ''
  }
})

// 轮播图只用真实字段：成品封面 + 绑定模板的原图与成品图；解析不出地址的（未上传）直接不出现
watch(active, async (value) => {
  detailImages.value = []
  if (!value) return
  const { kind, item } = value
  const template = kind === 'sku' ? (products.publicProduct.templates || []).find((row) => row.id === item.templateId) : null
  const refs = kind === 'sku' ? [item.cover, template?.finalImage, template?.image] : [item.image]
  const unique = [...new Set(refs.filter(Boolean))]
  const urls = await Promise.all(unique.map((ref) => resolveAssetUrl(ref)))
  if (active.value !== value) return
  const alt = kind === 'sku' ? item.name : item.title
  detailImages.value = urls.filter(Boolean).map((url) => ({ url, alt }))
})

function open(kind, item) {
  sound.playHover()
  active.value = { kind, item }
}
function goDiy() {
  const sku = skuOf(active.value)
  if (!sku || !detail.value?.diyLabel) return
  const grade = combosOf(sku)[0]?.grade
  router.push({ path: `/portal/diy/${sku.id}`, query: grade ? { grade } : {} })
}
function buy() {
  const url = detail.value?.buyUrl
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <article class="ex">
    <header class="ex-head">
      <p class="ex-kicker">{{ section?.plaque || '产品' }}</p>
      <h1 class="ex-title">{{ section?.title || '产品与定制' }}</h1>
      <p v-for="(line, index) in introParagraphs" :key="index" class="ex-intro">{{ line }}</p>
    </header>
    <div class="ex-rule" />

    <section>
      <h2 class="ex-h">可定制成品<small>{{ skus.length }} 款 · 点开看细节与入口</small></h2>
      <div v-if="skus.length" class="ex-grid">
        <button
          v-for="item in skus"
          :key="item.id"
          type="button"
          class="ex-card"
          @click="open('sku', item)"
        >
          <span class="ex-card-media">
            <AssetImage :src="item.cover" :alt="item.name" />
            <span v-if="noteOf(item.cover)" class="ex-badge">{{ noteOf(item.cover) }}</span>
          </span>
          <span class="ex-card-body">
            <span class="ex-card-title">{{ item.name }}</span>
            <span class="ex-card-copy">{{ item.description }}</span>
            <span class="ex-card-foot">
              <span class="ex-card-grades">
                <i v-for="g in gradesOf(item)" :key="g" class="ex-grade">{{ g }}</i>
              </span>
              <span class="ex-price">{{ priceOf(item) ? `${priceOf(item)} 起` : '询价' }}</span>
            </span>
          </span>
        </button>
      </div>
      <p v-else class="ex-empty">这一柜暂时没有可定制的成品。</p>
    </section>

    <section v-if="works.length">
      <h2 class="ex-h">作品实拍<small>{{ works.length }} 件</small></h2>
      <div class="ex-grid">
        <button
          v-for="item in works"
          :key="item.id"
          type="button"
          class="ex-card"
          @click="open('work', item)"
        >
          <span class="ex-card-media">
            <AssetImage :src="item.image" :alt="item.title" />
            <span v-if="noteOf(item.image)" class="ex-badge">{{ noteOf(item.image) }}</span>
          </span>
          <span class="ex-card-body">
            <span class="ex-card-title">{{ item.title }}</span>
            <span class="ex-card-copy">{{ item.caption }}</span>
            <span class="ex-card-foot">
              <span class="ex-note">{{ linkedName(item) ? `关联 ${linkedName(item)}` : '' }}</span>
              <span v-if="workPrice(item)" class="ex-price">{{ workPrice(item) }} 起</span>
            </span>
          </span>
        </button>
      </div>
    </section>

    <ProductDetailModal
      v-if="active && detail"
      :key="active.item.id"
      :kicker="detail.kicker"
      :title="detail.title"
      :description="detail.description"
      :images="detailImages"
      :price="detail.price"
      :sales="detail.sales"
      :grades="detail.grades"
      :diy-label="detail.diyLabel"
      :buy-url="detail.buyUrl"
      @close="active = null"
      @diy="goDiy"
      @buy="buy"
    />
  </article>
</template>
