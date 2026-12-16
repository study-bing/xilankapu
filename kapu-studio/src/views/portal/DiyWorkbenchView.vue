<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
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
const selected = ref(null)
const aspect = ref(2048 / 1152)
const zoomHint = ref(false)

const sku = computed(() => (products.publicProduct.skus || []).find((item) => item.id === route.params.skuId))
const grades = computed(() =>
  (sku.value?.comboIds || [])
    .map((id) => (products.publicProduct.combos || []).find((item) => item.id === id))
    .filter(Boolean)
)
const combo = computed(() => grades.value.find((item) => item.grade === grade.value) || grades.value[0] || null)
const template = computed(() => (products.publicProduct.templates || []).find((item) => item.id === sku.value?.templateId))
const hasFinal = computed(() => !!template.value?.finalImage)
const quad = computed(() => (template.value?.quad?.length === 4 ? template.value.quad : null))
const accessories = computed(() => products.publicProduct.accessories || [])
const scraps = computed(() => (products.publicProduct.scraps || []).filter((item) => item.grade === combo.value?.grade))
const limits = computed(() => ({
  rotMin: template.value?.rotation?.min ?? -28,
  rotMax: template.value?.rotation?.max ?? 28,
  scaleMin: template.value?.scale?.min ?? 0.4,
  scaleMax: template.value?.scale?.max ?? 1.4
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
const pattern = computed(() => layers.value.find((item) => item.kind === 'pattern'))
const patternScrap = computed(() =>
  pattern.value ? (products.publicProduct.scraps || []).find((item) => item.id === pattern.value.scrapId) : null
)
const accessoryCount = computed(() => layers.value.filter((item) => item.kind === 'accessory').length)
const step = computed(() => {
  if (!pattern.value) return 1
  if (accessoryCount.value > 0) return 3
  return 2
})
const gradeRules = computed(() => (products.publicProduct.gradeRules?.levels || []).find((item) => item.grade === combo.value?.grade))

function surfaceSize() {
  const preset = template.value?.surfaceSize
  const w = preset?.w ?? 0.56
  const h = preset?.h ?? w
  return { w, h }
}

function makePatternLayer(scrap) {
  const { w, h } = surfaceSize()
  let layer
  if (quad.value) {
    layer = {
      id: 'pattern',
      kind: 'pattern',
      scrapId: scrap.id,
      src: scrap.image,
      u: 0.5,
      v: 0.5,
      w,
      h,
      baseW: w,
      baseH: h,
      rotation: 0
    }
  } else {
    const width = template.value?.defaultLayerWidthPct || 32
    layer = {
      id: 'pattern',
      kind: 'pattern',
      scrapId: scrap.id,
      src: scrap.image,
      x: (template.value?.anchor?.x ?? 50),
      y: (template.value?.anchor?.y ?? 50),
      width,
      height: width * aspect.value,
      baseWidth: width,
      baseHeight: width * aspect.value,
      rotation: 0
    }
  }
  return layer
}

function accessoryGeometry(anchor, index) {
  const point = index > 0 && anchor?.second ? anchor.second : { x: anchor?.x ?? 50, y: anchor?.y ?? 22 }
  const width = anchor?.widthPct || 8
  return { x: point.x, y: point.y, width, height: width * aspect.value }
}

function syncAccessories() {
  const keep = layers.value.filter((item) => item.kind === 'pattern')
  const previous = new Map(layers.value.map((item) => [item.id, item]))
  const extra = []
  for (const item of combo.value?.materials || []) {
    const acc = accessories.value.find((row) => row.id === item.accessoryId)
    const qty = Number(quantities.value[item.accessoryId] || 0)
    if (!acc?.visibleLayer || !acc.image || qty <= 0) continue
    const anchor = (template.value?.accessoryAnchors || []).find((row) => row.accessoryId === acc.id)
    for (let index = 0; index < qty; index += 1) {
      const id = `acc-${acc.id}-${index}`
      const old = previous.get(id)
      if (old) {
        extra.push(old)
        continue
      }
      const geo = accessoryGeometry(anchor, index)
      extra.push({
        id,
        kind: 'accessory',
        accessoryId: acc.id,
        src: acc.image,
        x: geo.x,
        y: geo.y,
        width: geo.width,
        height: geo.height,
        baseWidth: geo.width,
        baseHeight: geo.height,
        rotation: 0
      })
    }
  }
  layers.value = [...keep, ...extra]
}

function selectScrap(scrap) {
  layers.value = [makePatternLayer(scrap), ...layers.value.filter((item) => item.kind !== 'pattern')]
  selected.value = 'pattern'
  nextTick(() => canvasRef.value?.redraw?.())
}

function clearPattern() {
  layers.value = layers.value.filter((item) => item.kind !== 'pattern')
  if (selected.value === 'pattern') selected.value = ''
}

function setQty(row, delta) {
  const next = Math.min(row.max, Math.max(row.min, row.qty + delta))
  quantities.value = { ...quantities.value, [row.id]: next }
  syncAccessories()
}

function changeGrade(next) {
  const current = pattern.value
  if (current) {
    const scrap = (products.publicProduct.scraps || []).find((item) => item.id === current.scrapId)
    if (scrap && scrap.grade !== next) {
      clearPattern()
      toast.info('这个等级用另一批残片，已取下刚才那块')
    }
  }
  grade.value = next
}

function centerPattern() {
  const layer = pattern.value
  if (!layer) return
  if (layer.u != null) {
    layer.u = 0.5
    layer.v = 0.5
    layer.rotation = 0
  } else {
    layer.x = template.value?.anchor?.x ?? 50
    layer.y = template.value?.anchor?.y ?? 50
    layer.rotation = 0
  }
  nextTick(() => canvasRef.value?.redraw?.())
}

function nudgeZoom(delta) {
  const layer = pattern.value
  if (!layer) return
  if (layer.u != null) {
    layer.w = Math.min(0.98, Math.max(0.12, layer.w * (1 + delta)))
    layer.h = Math.min(0.98, Math.max(0.12, layer.h * (1 + delta)))
  } else {
    layer.width = Math.min(100, Math.max(6, layer.width * (1 + delta)))
    layer.height = Math.min(100, Math.max(6, layer.height * (1 + delta)))
  }
  nextTick(() => canvasRef.value?.redraw?.())
}

function remember() {
  if (!sku.value || !combo.value || !template.value) return
  session.setDesign({
    skuId: sku.value.id,
    skuName: sku.value.name,
    productType: sku.value.productType,
    grade: combo.value.grade,
    comboId: combo.value.id,
    baseSrc: template.value.image,
    finalImage: template.value.finalImage || '',
    region: template.value.region,
    quad: quad.value,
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

function onReady(size) {
  if (size?.width && size?.height) aspect.value = size.width / size.height
}

watch(grade, (value, previous) => {
  if (!hydrated.value || value === previous) return
  applyQuantities(true)
})

watch(
  [layers, quantities],
  () => {
    if (hydrated.value) remember()
  },
  { deep: true }
)

onMounted(() => {
  const saved = session.session.design
  if (saved?.skuId === route.params.skuId && saved.layers?.length) {
    grade.value = saved.grade || combo.value?.grade || 'A'
    quantities.value = saved.quantities || defaultQuantities(combo.value?.materials || [])
    layers.value = (saved.layers || []).map((item) => {
      if (item.kind === 'pattern' && item.u == null && quad.value) {
        // 旧版设计稿（图片百分比）迁移到织物面坐标
        const bbox = quad.value
        const xs = bbox.map((p) => p.x)
        const ys = bbox.map((p) => p.y)
        const x0 = Math.min(...xs)
        const y0 = Math.min(...ys)
        const bw = Math.max(...xs) - x0
        const bh = Math.max(...ys) - y0
        const w = Math.min(0.9, (item.width || 28) / bw)
        const h = Math.min(0.9, (item.height || 28) / bh)
        return { ...item, u: (item.x - x0) / bw, v: (item.y - y0) / bh, w, h, baseW: w, baseH: h, rotation: 0 }
      }
      return item
    })
  } else if (combo.value) {
    if (!grades.value.some((item) => item.grade === grade.value)) grade.value = combo.value.grade
    applyQuantities(false)
  }
  hydrated.value = true
})

function preview() {
  if (scanning.value) return
  if (!pattern.value && accessoryCount.value === 0) {
    toast.error('先挑一块织片，或确认衣帽配件已选中')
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
  <div v-else class="bench-root">
    <header class="bench-bar">
      <button class="bench-back" type="button" @click="router.push('/portal/diy')">← 选品</button>
      <div class="bench-title">
        <p>定制工作台</p>
        <h1>{{ sku.name }}</h1>
      </div>
      <ol class="bench-steps">
        <li :class="{ on: step === 1, done: step > 1 }"><b>壹</b>挑织片</li>
        <li :class="{ on: step === 2, done: step > 2 }"><b>贰</b>定位置</li>
        <li :class="{ on: step === 3 }"><b>叁</b>配附件</li>
      </ol>
      <div class="bench-price">
        <span>合计</span>
        <strong>{{ quote ? yuan(quote.price) : '—' }}</strong>
      </div>
      <button class="bench-cta" type="button" :disabled="!quote" @click="preview">预览作品</button>
    </header>

    <div class="bench-body">
      <aside class="shelf">
        <header class="shelf-head">
          <h2>{{ combo?.grade }} 级残片</h2>
          <p>{{ gradeRules?.title || '按等级取材' }}</p>
        </header>
        <div class="shelf-list">
          <button
            v-for="item in scraps"
            :key="item.id"
            class="scrap-card"
            :class="{ on: pattern?.scrapId === item.id }"
            type="button"
            @click="selectScrap(item)"
          >
            <span class="scrap-thumb"><AssetImage :src="item.image" :alt="item.name" /></span>
            <span class="scrap-copy">
              <b>{{ item.name }}</b>
              <small>{{ item.publicDefectNote }}</small>
              <em>{{ item.widthMm }} × {{ item.heightMm }} mm</em>
            </span>
            <i class="scrap-pick">放上去</i>
          </button>
          <p v-if="!scraps.length" class="shelf-empty">这个等级还没有可拼的残片，换一个等级看看。</p>
        </div>
        <footer class="shelf-foot">
          <p>织片都是从整匹织锦上裁下的残料，纹样未必闭合，边缘留着缝份。</p>
        </footer>
      </aside>

      <section class="bench">
        <div class="bench-stage" :class="{ scanning }">
          <div v-if="hasFinal" class="final-stage">
            <AssetImage class="final-photo" :src="template.finalImage" :alt="sku.name" />
            <div class="final-badge">原件 + 配件 · 真实成品样例</div>
          </div>
          <SpliceCanvas
            v-else-if="template"
            ref="canvasRef"
            v-model:layers="layers"
            :base-src="template.image"
            :quad="quad"
            :region="template.region"
            :limits="limits"
            guides
            @ready="onReady"
            @select="selected = $event?.id || ''"
          />
          <i v-if="scanning" class="weave-scan" />
          <div v-if="!hasFinal && !pattern && accessoryCount === 0" class="bench-empty">
            <p>挑一块织片，放到玩偶或面料面上</p>
            <small>拖动可以挪位置，滚轮或者拉角可以改大小</small>
          </div>
          <div v-if="!hasFinal" class="bench-zoom">
            <button type="button" title="缩小" @click="nudgeZoom(-0.06)">−</button>
            <button type="button" title="放大" @click="nudgeZoom(0.06)">＋</button>
          </div>
        </div>
        <div v-if="!hasFinal" class="bench-tools">
          <div class="tool-group">
            <button type="button" @click="canvasRef?.undo()">撤销</button>
            <button type="button" @click="canvasRef?.redo()">重做</button>
          </div>
          <div class="tool-group">
            <button type="button" :disabled="!pattern" @click="centerPattern">居中</button>
            <button type="button" :disabled="!pattern" @click="clearPattern">取下织片</button>
          </div>
          <p class="bench-hint">
            <template v-if="pattern">拖织片挪位置 · 拉四角改大小 · 顶上圆点转角度</template>
            <template v-else-if="accessoryCount">衣帽配件已铺好，也可以再从左侧加一块织片</template>
            <template v-else>从左侧残片架点一块织片开始</template>
          </p>
        </div>
      </section>

      <aside class="ticket">
        <div class="ticket-head">
          <p>定制工单</p>
          <h2>{{ sku.productType }}</h2>
        </div>
        <div class="ticket-grade">
          <span>残片等级</span>
          <div class="grade-tabs">
            <button
              v-for="item in grades"
              :key="item.id"
              type="button"
              :class="{ on: item.grade === combo?.grade }"
              @click="changeGrade(item.grade)"
            >
              {{ item.grade }}
            </button>
          </div>
        </div>
        <p v-if="gradeRules" class="ticket-rule">{{ gradeRules.rule }}</p>

        <div class="ticket-rows">
          <div v-for="row in lines" :key="row.id" class="ticket-row">
            <span>{{ row.name }}</span>
            <span class="stepper">
              <button type="button" :disabled="row.qty <= row.min" @click="setQty(row, -1)">−</button>
              <b>{{ row.qty }}</b>
              <button type="button" :disabled="row.qty >= row.max" @click="setQty(row, 1)">+</button>
            </span>
          </div>
        </div>

        <div class="ticket-sum">
          <div>
            <span>本次选配</span>
            <small>{{ patternScrap?.name || '未选织片' }}<template v-if="accessoryCount"> · 附件 {{ accessoryCount }} 件</template></small>
          </div>
          <strong>{{ quote ? yuan(quote.price) : '待定' }}</strong>
        </div>
        <p class="ticket-note">价格含残片、配件与包装。提交后由工坊复核缝制方案。</p>
        <button class="ticket-cta" type="button" :disabled="!quote" @click="preview">预览作品</button>
        <p class="ticket-tip" :class="{ show: zoomHint }">滚轮缩放选中织片</p>
      </aside>
    </div>
  </div>
</template>
