<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AssetImage from '../../components/AssetImage.vue'
import { defaultQuantities, lookupQuote } from '../../engine/costEngine.js'
import { useProductStore } from '../../stores/productStore.js'
import { yuan } from '../../utils/format.js'

const route = useRoute()
const router = useRouter()
const products = useProductStore()
const skus = computed(() => (products.publicProduct.skus || []).slice().sort((a, b) => a.sort - b.sort))
const wanted = computed(() => String(route.query.sku || ''))

function gradesOf(sku) {
  return (sku.comboIds || [])
    .map((id) => (products.publicProduct.combos || []).find((item) => item.id === id))
    .filter(Boolean)
}

function priceOf(sku, combo) {
  if (!sku.showPrice || !combo) return ''
  const quote = lookupQuote(products.publicProduct.quotes || [], combo, defaultQuantities(combo.materials))
  return quote ? yuan(quote.price) : ''
}

function enter(sku, grade) {
  router.push({ path: `/portal/diy/${sku.id}`, query: { grade } })
}

const salesText = {
  reserve: '预约定制',
  link: '前往购买',
  both: '可预约，也可前往购买'
}
</script>

<template>
  <article class="exhibit diy-exhibit">
    <header class="diy-hero">
      <p class="diy-kicker">HANDCRAFT WORKSHOP</p>
      <h1 class="exhibit-title">定制工坊</h1>
      <p class="lead">先选一件底板，再选残片等级。等级不同，能用的纹样和售价也不一样。</p>
    </header>
    <p v-if="wanted && !skus.some((item) => item.id === wanted)" class="lead">刚才那件商品已经下架，请从下面重新选。</p>
    <div class="weave-rule" />
    <div class="card-grid is-tile">
      <article v-for="item in skus" :key="item.id" class="mat-card">
        <AssetImage :src="item.cover" :alt="item.name" />
        <div class="mat-body">
          <h3>{{ item.name }}</h3>
          <p>{{ item.description }}</p>
          <p>{{ salesText[item.salesMode] || '预约定制' }}</p>
          <div class="tool-row" style="margin-top: 10px">
            <button
              v-for="combo in gradesOf(item)"
              :key="combo.id"
              class="p-btn p-btn-primary"
              type="button"
              @click="enter(item, combo.grade)"
            >
              {{ combo.grade }} 级<span v-if="priceOf(item, combo)"> {{ priceOf(item, combo) }}</span>
            </button>
          </div>
        </div>
      </article>
    </div>
  </article>
</template>
