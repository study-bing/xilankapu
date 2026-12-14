<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AssetImage from '../../components/AssetImage.vue'
import { defaultQuantities, lookupQuote } from '../../engine/costEngine.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useProductStore } from '../../stores/productStore.js'
import { yuan } from '../../utils/format.js'

const router = useRouter()
const exhibition = useExhibitionStore()
const products = useProductStore()
const view = computed(() => exhibition.publicExhibition || {})
const base = computed(() => view.value.base || {})
const sections = computed(() => (view.value.sections || []).filter((item) => item.enabled !== false).slice().sort((a, b) => a.sort - b.sort))
const numerals = ['壹', '贰', '叁', '肆', '伍']

const featuredPatterns = computed(() =>
  (base.value.featuredPatternIds || [])
    .map((id) => (products.publicProduct.patterns || []).find((item) => item.id === id))
    .filter(Boolean)
)
const featuredSkus = computed(() =>
  (base.value.featuredSkuIds || [])
    .map((id) => (products.publicProduct.skus || []).find((item) => item.id === id))
    .filter(Boolean)
)

function priceOf(sku) {
  if (!sku.showPrice) return ''
  const combo = (products.publicProduct.combos || []).find((item) => (sku.comboIds || []).includes(item.id))
  if (!combo) return ''
  const quote = lookupQuote(products.publicProduct.quotes || [], combo, defaultQuantities(combo.materials))
  return quote ? yuan(quote.price) : ''
}
</script>

<template>
  <div>
    <section class="hero">
      <div class="hero-copy">
        <h1>{{ base.brand || '西兰卡普' }}</h1>
        <p class="hero-sub">{{ base.subtitle }}</p>
        <div class="hero-actions">
          <button v-if="base.primaryAction" class="p-btn p-btn-primary" type="button" @click="router.push(base.primaryAction.to)">
            {{ base.primaryAction.label }}
          </button>
          <button v-if="base.secondaryAction" class="p-btn p-btn-ghost" type="button" @click="router.push(base.secondaryAction.to)">
            {{ base.secondaryAction.label }}
          </button>
        </div>
      </div>
      <figure class="hero-frame">
        <AssetImage :src="base.hero" :alt="base.heroCaption || ''" />
        <figcaption class="hero-cap">{{ base.heroCaption }}</figcaption>
      </figure>
    </section>

    <section class="zone-wrap">
      <div class="weave-rule" />
      <div class="zone-grid">
        <router-link v-for="(item, index) in sections" :key="item.id" class="zone-card" :to="item.path">
          <span class="zone-index">{{ numerals[index] || index + 1 }}</span>
          <strong>{{ item.title }}</strong>
          <span>{{ item.intro }}</span>
        </router-link>
      </div>
    </section>

    <section class="band">
      <h2>此刻在展的纹样</h2>
      <div class="weave-rule" />
      <div class="card-grid">
        <router-link v-for="item in featuredPatterns" :key="item.id" class="mat-card" to="/portal/patterns">
          <AssetImage :src="item.image" :alt="item.name" />
          <div class="mat-body">
            <h3>{{ item.name }}</h3>
            <p>{{ item.meaning }}</p>
          </div>
        </router-link>
      </div>
    </section>

    <section class="band" style="padding-bottom: 36px">
      <h2>可以带走的小件</h2>
      <div class="weave-rule" />
      <div class="card-grid">
        <article v-for="item in featuredSkus" :key="item.id" class="mat-card">
          <AssetImage :src="item.cover" :alt="item.name" />
          <div class="mat-body">
            <h3>{{ item.name }}</h3>
            <p>{{ item.description }}</p>
            <p v-if="priceOf(item)" class="price">{{ priceOf(item) }}</p>
            <button class="p-btn p-btn-primary" type="button" style="margin-top: 12px" @click="router.push(`/portal/diy/${item.id}`)">开始定制</button>
          </div>
        </article>
      </div>
    </section>
  </div>
</template>
