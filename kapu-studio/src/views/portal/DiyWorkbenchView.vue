<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AssetImage from '../../components/AssetImage.vue'
import SpliceCanvas from '../../components/SpliceCanvas.vue'
import { defaultQuantities, lookupQuote } from '../../engine/costEngine.js'
import { useProductStore } from '../../stores/productStore.js'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { yuan } from '../../utils/format.js'
import { useToast } from '../../utils/toast.js'

const route = useRoute()
const router = useRouter()
const products = useProductStore()
const session = useWorkSessionStore()
const toast = useToast()
const canvasRef = ref(null)
const grade = ref(String(route.query.grade || ''))
const quantities = ref({})
const layers = ref([])
const hydrated = ref(false)
const scanning = ref(false)

const sku = computed(() => (products.publicProduct.skus || []).find((item) => item.id === route.params.skuId))
const grades = computed(() =>
  (sku.value?.comboIds || [])
    .map((id) => (products.publicProduct.combos || []).find((item) => item.id === id))
    .filter(Boolean)
)
const combo = computed(() => grades.value.find((item) => item.grade === grade.value) || grades.value[0] || null)
const template = computed(() => (products.publicProduct.templates || []).find((item) => item.id === sku.value?.templateId))
const accessories = computed(() => products.publicProduct.accessories || [])
const scraps = computed(() => (products.publicProduct.scraps || []).filter((item) => item.grade === combo.value?.grade))
const limits = computed(() => ({
  rotMin: template.value?.rotation?.min ?? -30,
  rotMax: template.value?.rotation?.max ?? 30,
  scaleMin: template.value?.scale?.min ?? 0.5,
  scaleMax: template.value?.scale?.max ?? 1.5
}))
const quote = computed(() =>
  combo.value ? lookupQuote(products.publicProduct.quotes || [], combo.value, quantities.value) : null
)
const lines = computed(() =>
  (combo.value?.materials || [])
    .map((item) => ({
      name: accessories.value.find((acc) => acc.id === item.accessoryId)?.name || item.accessoryId,
      qty: Number(quantities.value[item.accessoryId] || 0),
      min: item.minQty,
      max: item.maxQty,
      id: item.accessoryId
    }))
    .filter((item) => item.max > 0)
)

function syncAccessories() {
  const keep = layers.value.filter((item) => item.kind === 'pattern')
  const extra = []
  for (const item of combo.value?.materials || []) {
    const acc = accessories.value.find((row) => row.id === item.accessoryId)
    const qty = Number(quantities.value[item.accessoryId] || 0)
    if (!acc?.visibleLayer || !acc.image || qty <= 0) continue
    const anchor = (template.value?.accessoryAnchors || []).find((row) => row.accessoryId === acc.id)
    for (let index = 0; index < qty; index += 1) {
      const id = `acc-${acc.id}-${index}`
      const existing = layers.value.find((row) => row.id === id)
      const point = index > 0 && anchor?.second ? anchor.second : { x: anchor?.x ?? 50, y: anchor?.y ?? 22 }
      const width = anchor?.widthPct || 12
      extra.push(
        existing || {
          id,
          kind: 'accessory',
          src: acc.image,
          x: point.x,
          y: point.y,
          width,
          height: width,
          baseWidth: width,
          baseHeight: width,
          rotation: 0
        }
      )
    }
  }
  layers.value = [...keep, ...extra]
}

function selectScrap(scrap) {
  const width = template.value?.defaultLayerWidthPct || 32
  const pattern = {
    id: 'pattern',
    kind: 'pattern',
    scrapId: scrap.id,
    src: scrap.image,
    x: template.value?.anchor?.x || 50,
    y: template.value?.anchor?.y || 50,
    width,
    height: width,
    baseWidth: width,
    baseHeight: width,
    rotation: template.value?.rotation?.default || 0
  }
  layers.value = [pattern, ...layers.value.filter((item) => item.kind !== 'pattern')]
}

function setQty(row, delta) {
  const next = Math.min(row.max, Math.max(row.min, row.qty + delta))
  quantities.value = { ...quantities.value, [row.id]: next }
  syncAccessories()
}

function changeGrade(next) {
  const pattern = layers.value.find((item) => item.kind === 'pattern')
  if (pattern) {
    const scrap = (products.publicProduct.scraps || []).find((item) => item.id === pattern.scrapId)
    if (scrap && scrap.grade !== next) {
      layers.value = layers.value.filter((item) => item.kind !== 'pattern')
      toast.info('这个等级用另一批残片，已取下刚才的纹样')
    }
  }
  grade.value = next
}

function remember() {
  if (!sku.value || !combo.value || !template.value) return
  session.setDesign({
    skuId: sku.value.id,
    skuName: sku.value.name,
    grade: combo.value.grade,
    comboId: combo.value.id,
    baseSrc: template.value.image,
    region: template.value.region,
    limits: limits.value,
    layers: layers.value,
    quantities: quantities.value,
    price: quote.value?.price ?? null,
    lines: lines.value.filter((item) => item.qty > 0).map((item) => ({ name: item.name, qty: item.qty })),
    salesMode: sku.value.salesMode,
    purchaseUrl: sku.value.purchaseUrl
  })
}

function applyQuantities(keep) {
  if (!combo.value) return
  const next = defaultQuantities(combo.value.materials)
  if (keep) {
    for (const key of Object.keys(next)) {
      if (quantities.value[key] != null) next[key] = quantities.value[key]
    }
  }
  quantities.value = next
  syncAccessories()
}

watch(grade, (value, previous) => {
  if (!hydrated.value || value === previous) return
  applyQuantities(true)
})

watch([layers, quantities], () => {
  if (hydrated.value) remember()
}, { deep: true })

onMounted(() => {
  const saved = session.session.design
  if (saved?.skuId === route.params.skuId) {
    grade.value = saved.grade || combo.value?.grade || 'A'
    quantities.value = saved.quantities || defaultQuantities(combo.value?.materials || [])
    layers.value = saved.layers || []
  } else if (combo.value) {
    if (!grades.value.some((item) => item.grade === grade.value)) grade.value = combo.value.grade
    applyQuantities(false)
  }
  hydrated.value = true
})

function preview() {
  if (scanning.value) return
  if (!layers.value.some((item) => item.kind === 'pattern')) {
    toast.error('请先放上一块残片')
    return
  }
  remember()
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still) {
    router.push('/portal/diy/preview')
    return
  }
  scanning.value = true
  window.setTimeout(() => router.push('/portal/diy/preview'), 760)
}
</script>

<template>
  <div v-if="!sku" class="exhibit">
    <h1 class="exhibit-title">这件商品暂时不能定制</h1>
    <button class="p-btn p-btn-primary" type="button" @click="router.push('/portal/diy')">返回选品</button>
  </div>
  <div v-else class="workbench">
    <aside class="rail">
      <h2 class="panel-title">{{ sku.name }}</h2>
      <p>{{ combo?.grade }} 级可用残片</p>
      <button
        v-for="item in scraps"
        :key="item.id"
        class="swatch"
        :class="{ on: layers.some((layer) => layer.scrapId === item.id) }"
        type="button"
        @click="selectScrap(item)"
      >
        <AssetImage :src="item.image" :alt="item.name" />
        <span>
          <b>{{ item.name }}</b>
          <small style="display: block; color: var(--p-text-2)">{{ item.publicDefectNote }}</small>
        </span>
      </button>
      <p v-if="!scraps.length">这个等级还没有可拼的残片。</p>
    </aside>
    <section class="canvas-stage">
      <div class="tool-row">
        <button class="p-btn p-btn-ghost" type="button" @click="canvasRef?.undo()">撤销</button>
        <button class="p-btn p-btn-ghost" type="button" @click="canvasRef?.redo()">重做</button>
        <button class="p-btn p-btn-ghost" type="button" @click="layers = layers.filter((item) => item.kind !== 'pattern')">清空纹样</button>
      </div>
      <div class="canvas-frame" :class="{ scanning }">
        <i v-if="scanning" class="weave-scan" />
        <SpliceCanvas
          v-if="template"
          ref="canvasRef"
          v-model:layers="layers"
          :base-src="template.image"
          :region="template.region"
          :limits="limits"
        />
      </div>
    </section>
    <aside class="quote-rail">
      <h2 class="panel-title">选配</h2>
      <div class="tool-row">
        <button
          v-for="item in grades"
          :key="item.id"
          class="p-btn"
          :class="item.grade === combo?.grade ? 'p-btn-primary' : 'p-btn-ghost'"
          type="button"
          @click="changeGrade(item.grade)"
        >
          {{ item.grade }} 级
        </button>
      </div>
      <div v-for="row in lines" :key="row.id" class="qty">
        <span>{{ row.name }}</span>
        <span>
          <button type="button" @click="setQty(row, -1)">−</button>
          {{ row.qty }}
          <button type="button" @click="setQty(row, 1)">+</button>
        </span>
      </div>
      <p v-if="quote" class="price" style="font-size: 28px; margin-top: 18px">{{ yuan(quote.price) }}</p>
      <p v-else>当前选配暂不可预约。</p>
      <button class="p-btn p-btn-primary" type="button" style="margin-top: 16px" :disabled="!quote" @click="preview">预览作品</button>
    </aside>
  </div>
</template>
