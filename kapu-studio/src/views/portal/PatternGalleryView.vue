<script setup>
import { computed, ref } from 'vue'
import AssetImage from '../../components/AssetImage.vue'
import { findAsset } from '../../data/assetCatalog.js'
import { useExhibitionStore } from '../../stores/exhibitionStore.js'
import { useProductStore } from '../../stores/productStore.js'

const exhibition = useExhibitionStore()
const products = useProductStore()
const q = ref('')
const active = ref(null)
const display = computed(() => exhibition.publicExhibition.patternDisplay || {})
const section = computed(() => (exhibition.publicExhibition.sections || []).find((item) => item.id === 'patterns'))

const meanings = computed(() => (display.value.meaningIds || []).map((id) => findAsset(id)).filter(Boolean))
const featured = computed(() =>
  (display.value.featuredIds || [])
    .map((id) => (products.publicProduct.patterns || []).find((item) => item.id === id))
    .filter(Boolean)
)
const patterns = computed(() => {
  const meta = Object.fromEntries((display.value.items || []).filter((item) => item.enabled !== false).map((item) => [item.patternId, item]))
  return (products.publicProduct.patterns || [])
    .filter((item) => meta[item.id])
    .filter((item) => !q.value.trim() || item.name.includes(q.value.trim()))
    .map((item) => ({ ...item, exhibit: meta[item.id] }))
})
const splicing = computed(() => (display.value.splicingIds || []).map((id) => findAsset(id)).filter(Boolean))
</script>

<template>
  <article class="exhibit" style="max-width: 1180px">
    <h1 class="exhibit-title">{{ section?.title || '纹样寓意' }}</h1>
    <p class="lead">{{ section?.intro }}</p>
    <div class="weave-rule" />
    <div class="meaning-grid">
      <figure v-for="item in meanings" :key="item.id" class="mat-card">
        <AssetImage :src="item.path" :alt="item.name" />
      </figure>
    </div>

    <h2 class="panel-title" style="margin-top: 36px">精选</h2>
    <div class="weave-rule" />
    <div class="card-grid">
      <article v-for="item in featured" :key="item.id" class="mat-card">
        <AssetImage :src="item.image" :alt="item.name" />
        <div class="mat-body">
          <h3>{{ item.name }}</h3>
          <p>{{ item.meaning }}</p>
        </div>
      </article>
    </div>

    <h2 class="panel-title" style="margin-top: 36px">十五种原纹样</h2>
    <div class="search-row">
      <input v-model="q" placeholder="按名称查找" />
    </div>
    <div class="card-grid">
      <button v-for="item in patterns" :key="item.id" class="mat-card" type="button" style="text-align: left; padding: 0" @click="active = item">
        <AssetImage :src="item.image" :alt="item.name" />
        <div class="mat-body">
          <h3>{{ item.name }}</h3>
          <p>{{ item.exhibit.touch }}</p>
        </div>
      </button>
    </div>

    <h2 class="panel-title" style="margin-top: 36px">拼接之后</h2>
    <div class="weave-rule" />
    <div class="card-grid">
      <figure v-for="item in splicing" :key="item.id" class="mat-card">
        <AssetImage :src="item.path" :alt="item.name" />
      </figure>
    </div>

    <div v-if="active" class="detail-mask" @click.self="active = null">
      <div class="detail-card">
        <AssetImage :src="active.image" :alt="active.name" />
        <div class="detail-copy">
          <h3 class="panel-title">{{ active.name }}</h3>
          <p>{{ active.exhibit.shortCopy }}</p>
          <p>约 {{ active.widthMm }} × {{ active.heightMm }} mm</p>
          <p>适合 {{ (active.allowedGrades || []).join('、') }} 级</p>
          <button class="p-btn p-btn-ghost" type="button" @click="active = null">关闭</button>
        </div>
      </div>
    </div>
  </article>
</template>
