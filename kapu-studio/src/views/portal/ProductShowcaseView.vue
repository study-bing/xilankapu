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
const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'products'))
const display = computed(() => exhibition.publicExhibition.productDisplay || {})
const skus = computed(() =>
  (display.value.skuIds || [])
    .map((id) => (products.publicProduct.skus || []).find((item) => item.id === id))
    .filter(Boolean)
)
const works = computed(() => (display.value.works || []).filter((item) => item.enabled !== false))

function priceOf(sku) {
  if (!sku?.showPrice) return ''
  const combo = (products.publicProduct.combos || []).find((item) => (sku.comboIds || []).includes(item.id))
  if (!combo) return ''
  const quote = lookupQuote(products.publicProduct.quotes || [], combo, defaultQuantities(combo.materials))
  return quote ? yuan(quote.price) : ''
}

function openSku(id) {
  if (!id) return
  router.push(`/portal/diy/${id}`)
}
</script>

<template>
  <article class="exhibit" style="max-width: 1180px">
    <h1 class="exhibit-title">{{ section?.title || '产品与定制' }}</h1>
    <p class="lead">{{ section?.intro }}</p>
    <div class="weave-rule" />
    <div class="card-grid">
      <article v-for="item in skus" :key="item.id" class="mat-card">
        <AssetImage :src="item.cover" :alt="item.name" />
        <div class="mat-body">
          <h3>{{ item.name }}</h3>
          <p>{{ item.description }}</p>
          <p v-if="priceOf(item)" class="price">{{ priceOf(item) }} 起</p>
          <button class="p-btn p-btn-primary" type="button" style="margin-top: 10px" @click="openSku(item.id)">开始定制</button>
        </div>
      </article>
    </div>
    <h2 class="panel-title" style="margin-top: 36px">成品</h2>
    <div class="weave-rule" />
    <div class="card-grid">
      <article v-for="item in works" :key="item.id" class="mat-card">
        <AssetImage :src="item.image" :alt="item.title" />
        <div class="mat-body">
          <h3>{{ item.title }}</h3>
          <p>{{ item.caption }}</p>
          <button v-if="item.skuId" class="p-btn p-btn-ghost" type="button" style="margin-top: 10px" @click="openSku(item.skuId)">按这件去定制</button>
        </div>
      </article>
    </div>
  </article>
</template>
