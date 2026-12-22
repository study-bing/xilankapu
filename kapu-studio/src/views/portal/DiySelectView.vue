<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { X } from 'lucide-vue-next'
import AssetImage from '../../components/AssetImage.vue'
import { defaultQuantities } from '../../engine/costEngine.js'
import { useProductStore } from '../../stores/productStore.js'
import { yuan } from '../../utils/format.js'

const route = useRoute()
const router = useRouter()
const products = useProductStore()

const skus = computed(() => (products.publicProduct.skus || []).slice().sort((a, b) => a.sort - b.sort))
const scraps = computed(() => products.publicProduct.scraps || [])
const wanted = computed(() => String(route.query.sku || ''))
const patternId = computed(() => String(route.query.pattern || route.query.patternId || ''))
const pattern = computed(() => (products.publicProduct.patterns || []).find((item) => item.id === patternId.value) || null)
const category = ref('全部')
const openId = ref('')
const target = typeof document !== 'undefined' ? document.querySelector('.portal-root') : null
/** 弹窗里展示的那件器物；网格本身不展开、不重排。 */
const active = computed(() => skus.value.find((item) => item.id === openId.value) || null)

const categories = computed(() => ['全部', ...new Set(skus.value.map((item) => item.productType).filter(Boolean))])
const visible = computed(() =>
  category.value === '全部' ? skus.value : skus.value.filter((item) => item.productType === category.value)
)

watch(
  [wanted, skus],
  ([id, list]) => {
    if (id && list.some((item) => item.id === id)) openId.value = id
  },
  { immediate: true }
)

const salesText = {
  reserve: '预约定制',
  link: '前往购买',
  both: '可预约，也可前往购买'
}

function gradesOf(sku) {
  return (sku.comboIds || [])
    .map((id) => (products.publicProduct.combos || []).find((item) => item.id === id))
    .filter(Boolean)
}

/** 公开报价只走 productStore.quoteFor，不读任何成本字段。 */
function quoteOf(combo) {
  return combo ? products.quoteFor(combo.id, defaultQuantities(combo.materials)) : null
}

function priceOf(sku, combo) {
  if (!sku.showPrice) return ''
  const quote = quoteOf(combo)
  return quote ? yuan(quote.price) : ''
}

function startOf(sku) {
  if (!sku.showPrice) return null
  const prices = gradesOf(sku)
    .map(quoteOf)
    .filter(Boolean)
    .map((quote) => quote.price)
  return prices.length ? Math.min(...prices) : null
}

function ruleOf(combo) {
  return (products.publicProduct.gradeRules?.levels || []).find((item) => item.grade === combo.grade) || null
}

function scrapFor(grade) {
  return scraps.value.find((item) => item.patternId === patternId.value && item.grade === grade) || null
}

/** 底板配了成品图的商品默认只展示真实样例；勾了「允许在线拼接」的（如香囊）照样能进画布对缝。 */
function canSplice(sku) {
  const tpl = (products.publicProduct.templates || []).find((item) => item.id === sku.templateId)
  return !!tpl && (!tpl.finalImage || !!tpl.allowSplice)
}

function open(id) {
  openId.value = id
}

function close() {
  openId.value = ''
}

function onKey(event) {
  if (event.key === 'Escape' && openId.value) close()
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

function enter(sku, combo) {
  const query = { grade: combo.grade }
  if (patternId.value) query.pattern = patternId.value
  router.push({ path: `/portal/diy/${sku.id}`, query })
}
</script>

<template>
  <div class="wk-select" data-museum="1">
    <header class="wk-guide">
      <button class="wk-back" type="button" @click="router.push('/portal')">← 退出工坊</button>
      <ol class="wk-steps">
        <li class="on" aria-current="step"><b>01</b>选器物与等级</li>
        <li><b>02</b>织片拼接高定</li>
        <li><b>03</b>作品封存预览</li>
      </ol>
    </header>

    <section class="wk-select-head">
      <h1 class="wk-title">定制工坊</h1>
      <p class="wk-lead">先选一件器物，再选残片等级。等级不同，能用的织片和公开起价也不一样。</p>
    </section>

    <p v-if="wanted && !skus.some((item) => item.id === wanted)" class="wk-alert">
      刚才那件商品已经下架，请从下面重新选一件。
    </p>
    <p v-if="patternId && !pattern" class="wk-alert">带来的纹样已不在展陈中，可以直接选一件器物开始。</p>
    <p v-else-if="pattern" class="wk-alert is-gold">
      已带入纹样「{{ pattern.name }}」。选一件能用它的器物与等级，进工作台后会自动放上画布。
    </p>

    <nav class="wk-cats">
      <button
        v-for="item in categories"
        :key="item"
        class="wk-chip"
        :class="{ on: category === item }"
        type="button"
        @click="category = item"
      >
        {{ item }}
      </button>
    </nav>

    <div class="wk-gallery">
      <article v-for="item in visible" :key="item.id" class="wk-card">
        <button class="wk-card-main" type="button" aria-haspopup="dialog" @click="open(item.id)">
          <span class="wk-card-media"><AssetImage :src="item.cover" :alt="item.name" /></span>
          <span class="wk-card-body">
            <em>{{ item.productType }}</em>
            <strong>{{ item.name }}</strong>
            <span class="wk-card-desc">{{ item.description?.split('\n')[0] }}</span>
            <span class="wk-card-foot">
              <span v-if="startOf(item) != null" class="wk-price">{{ yuan(startOf(item)) }}<small>起</small></span>
              <span v-else class="wk-price is-muted">体验款</span>
              <span class="wk-sales">{{ salesText[item.salesMode] || '预约定制' }}</span>
            </span>
          </span>
        </button>
      </article>
    </div>

    <Teleport to=".portal-root" :disabled="!target">
      <div v-if="active" class="wk-pick-mask" data-museum="1" @click.self="close">
        <section class="wk-pick" role="dialog" aria-modal="true" :aria-label="`${active.name} · 选一个等级`">
          <button class="wk-pick-close" type="button" aria-label="关闭" @click="close"><X :size="18" /></button>
          <div class="wk-pick-media"><AssetImage :src="active.cover" :alt="active.name" /></div>
          <div class="wk-pick-body">
            <p class="wk-pick-type">{{ active.productType }}</p>
            <h2 class="wk-pick-title">{{ active.name }}</h2>
            <p class="wk-pick-desc">{{ active.description }}</p>
            <p class="wk-pick-label">选一个等级</p>
            <div class="wk-grade-list">
              <button
                v-for="combo in gradesOf(active)"
                :key="combo.id"
                class="wk-grade-card"
                type="button"
                @click="enter(active, combo)"
              >
                <span class="wk-grade-mark">{{ combo.grade }}</span>
                <span class="wk-grade-copy">
                  <strong>{{ combo.name }}</strong>
                  <small v-if="ruleOf(combo)">{{ ruleOf(combo).rule }}</small>
                  <em v-if="patternId">
                    <template v-if="!canSplice(active)">仅展示成品，不支持对缝</template>
                    <template v-else-if="scrapFor(combo.grade)">可自动放上「{{ pattern?.name || patternId }}」</template>
                    <template v-else>这个等级没有「{{ pattern?.name || patternId }}」</template>
                  </em>
                </span>
                <span class="wk-grade-price">
                  <b>{{ priceOf(active, combo) || '体验款' }}</b>
                  <i>进入工作台 →</i>
                </span>
              </button>
            </div>
            <p v-if="!gradesOf(active).length" class="wk-empty">这件器物暂时没有可用的等级。</p>
          </div>
        </section>
      </div>
    </Teleport>
  </div>
</template>
