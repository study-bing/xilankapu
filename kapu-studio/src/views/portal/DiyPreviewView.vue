<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowLeft, Box, Columns2, Download } from 'lucide-vue-next'
import DiyPreview3D from '../../components/hall/DiyPreview3D.vue'
import { canvasToPng, quadBBox, renderComposite } from '../../engine/spliceCanvas.js'
import { useProductStore } from '../../stores/productStore.js'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { yuan } from '../../utils/format.js'
import { useToast } from '../../utils/toast.js'

const router = useRouter()
const products = useProductStore()
const session = useWorkSessionStore()
const toast = useToast()

const design = computed(() => session.session.design)
const hasFinal = computed(() => !!design.value?.finalImage)
const linkOk = computed(() => /^https:\/\//i.test(design.value?.purchaseUrl || ''))
const priceText = computed(() => (design.value?.price != null ? yuan(design.value.price) : '待定'))
const mode = ref('compare')
const pos = ref(50)
const ratio = ref(1)
const busy = ref(true)
const baseUrl = ref('')
const artUrl = ref('')
const order = ref(null)

/** 卷帘框按底板图的真实宽高比收紧，保证两片图与滑杆在同一坐标系里对齐。 */
function onBaseLoad(event) {
  const image = event.target
  if (image?.naturalWidth && image?.naturalHeight) ratio.value = image.naturalWidth / image.naturalHeight
}

const scrap = computed(() => {
  const layer = (design.value?.layers || []).find((item) => item.kind === 'pattern')
  return layer ? (products.publicProduct.scraps || []).find((item) => item.id === layer.scrapId) || null : null
})
const gradeTitle = computed(
  () => (products.publicProduct.gradeRules?.levels || []).find((item) => item.grade === design.value?.grade)?.title || ''
)
const crop = computed(() => {
  if (hasFinal.value) return 'auto'
  const quad = design.value?.quad
  if (!quad || quad.length !== 4) return 'none'
  const box = quadBBox(quad)
  return { x: box.x / 100, y: box.y / 100, w: box.width / 100, h: box.height / 100 }
})

/** 两张图走同一个合成引擎、同一宽度：卷帘两侧才能像素级对齐。 */
async function render() {
  const current = design.value
  if (!current) return
  busy.value = true
  try {
    const baseSrc = await resolveAssetUrl(current.baseSrc)
    if (hasFinal.value) {
      baseUrl.value = baseSrc
      artUrl.value = await resolveAssetUrl(current.finalImage)
      return
    }
    const resolved = {}
    for (const layer of current.layers || []) resolved[layer.src] = await resolveAssetUrl(layer.src)
    const base = await renderComposite({ baseSrc, layers: [], resolved: {}, quad: current.quad, width: 1600 })
    baseUrl.value = await canvasToPng(base)
    const art = await renderComposite({
      baseSrc,
      layers: current.layers || [],
      resolved,
      quad: current.quad,
      width: 1600
    })
    artUrl.value = await canvasToPng(art)
  } catch {
    toast.error('合成图生成失败，请返回工作台重试')
  } finally {
    busy.value = false
  }
}

function back() {
  router.push(`/portal/diy/${design.value.skuId}?grade=${design.value.grade}`)
}

function download() {
  const url = artUrl.value
  if (!url) return
  const link = document.createElement('a')
  link.href = url
  link.download = `${design.value.skuName}.png`
  link.click()
}

function reserve() {
  if (order.value || design.value?.price == null) return
  order.value = session.placeOrder({
    skuName: design.value.skuName,
    grade: design.value.grade,
    lines: design.value.lines,
    price: design.value.price
  })
  toast.success('演示订单已生成：未支付、未发货')
}

onMounted(render)
</script>

<template>
  <div v-if="!design" class="wk-missing" data-museum="1">
    <h1>还没有正在编辑的作品</h1>
    <p>先选一件器物，放上织片，再生成作品。</p>
    <button class="m-btn m-btn-gold" type="button" @click="router.push('/portal/diy')">去选一件</button>
  </div>

  <div v-else class="wk-preview" data-museum="1">
    <header class="wk-bar">
      <button class="wk-back" type="button" @click="back">← 工作台微调</button>
      <div class="wk-bar-title">
        <p>作品封存预览 · {{ design.productType }}</p>
        <h1>{{ design.skuName }}</h1>
      </div>
      <ol class="wk-steps">
        <li class="done"><b>01</b>选器物与等级</li>
        <li class="done"><b>02</b>织片拼接高定</li>
        <li class="on" aria-current="step"><b>03</b>作品封存预览</li>
      </ol>
      <div class="wk-bar-price">
        <span>合计</span>
        <strong>{{ priceText }}</strong>
      </div>
    </header>

    <div class="wk-preview-body">
      <section class="wk-stage">
        <div class="wk-stage-head">
          <div class="wk-mode">
            <button class="wk-mode-btn" :class="{ on: mode === 'compare' }" type="button" @click="mode = 'compare'">
              <Columns2 :size="15" />
              原底板 vs 实拼作品
            </button>
            <button class="wk-mode-btn" :class="{ on: mode === '3d' }" type="button" @click="mode = '3d'">
              <Box :size="15" />
              3D 旋转成品质检台
            </button>
          </div>
          <span class="wk-stage-tag">{{ hasFinal ? '真实成品样例' : '虚拟定制效果 · 非实物照片' }}</span>
        </div>

        <div class="wk-preview-media">
          <p v-if="busy" class="wk-3d-wait">正在合成高清作品图…</p>
          <template v-else-if="mode === 'compare'">
            <div
              v-if="!hasFinal"
              class="wk-compare"
              :style="{ '--pos': `${pos}%`, '--ratio': ratio }"
            >
              <img :src="baseUrl" alt="原底板" draggable="false" @load="onBaseLoad" />
              <img class="is-after" :src="artUrl" alt="实拼作品" draggable="false" />
              <span class="wk-compare-axis" />
              <span class="wk-compare-knob" />
              <span class="wk-compare-tag is-left">原底板</span>
              <span class="wk-compare-tag is-right">实拼作品</span>
              <input
                v-model.number="pos"
                class="wk-compare-range"
                type="range"
                min="0"
                max="100"
                aria-label="对比卷帘位置"
              />
            </div>
            <div v-else class="wk-pair">
              <figure>
                <img :src="baseUrl" alt="原底板" draggable="false" />
                <figcaption>原底板 · {{ design.productType || '素坯' }}</figcaption>
              </figure>
              <figure>
                <img :src="artUrl" alt="成品样例" draggable="false" />
                <figcaption>成品样例 · 真实照片</figcaption>
              </figure>
            </div>
          </template>
          <DiyPreview3D v-else-if="artUrl" :image="artUrl" :product-type="design.productType" :crop="crop" auto />
          <p v-else class="wk-3d-wait">合成图还没准备好</p>
        </div>
      </section>

      <aside class="wk-cert">
        <header class="wk-cert-head">
          <p class="wk-kicker">高定证书</p>
          <h2>{{ design.skuName }}</h2>
          <span class="wk-seal">{{ hasFinal ? '样例' : '虚拟定制' }}</span>
        </header>

        <dl class="wk-plaque">
          <div>
            <dt>器物</dt>
            <dd>{{ design.productType || '素坯' }}</dd>
          </div>
          <div>
            <dt>残片等级</dt>
            <dd>{{ design.grade }} 级<template v-if="gradeTitle"> · {{ gradeTitle }}</template></dd>
          </div>
          <div v-if="scrap">
            <dt>织片</dt>
            <dd>
              {{ scrap.name }}
              <small>{{ scrap.widthMm }} × {{ scrap.heightMm }} mm · {{ scrap.publicDefectNote }}</small>
            </dd>
          </div>
          <div>
            <dt>公开物料</dt>
            <dd>
              <ul class="wk-cert-lines">
                <li v-for="item in design.lines" :key="item.name">
                  <span>{{ item.name }}</span>
                  <em>× {{ item.qty }}</em>
                </li>
              </ul>
            </dd>
          </div>
          <div>
            <dt>公开报价</dt>
            <dd class="wk-cert-price">{{ priceText }}</dd>
          </div>
        </dl>
        <p class="wk-note">报价含织片、配件与包装；位置、旋转、缩放不影响价格。</p>

        <div class="wk-cert-actions">
          <button class="m-btn m-btn-ghost" type="button" @click="back">
            <ArrowLeft :size="15" />
            返回工作台微调
          </button>
          <button class="m-btn m-btn-ghost" type="button" :disabled="!artUrl || busy" @click="download">
            <Download :size="15" />
            下载高清作品 PNG
          </button>
          <button
            v-if="design.salesMode !== 'link'"
            class="m-btn m-btn-gold gold-sheen"
            type="button"
            :disabled="design.price == null || !!order"
            @click="reserve"
          >
            {{ order ? '演示订单已生成' : '生成演示订单' }}
          </button>
          <a
            v-if="linkOk && design.salesMode !== 'reserve'"
            class="m-btn m-btn-ghost"
            :href="design.purchaseUrl"
            target="_blank"
            rel="noopener"
          >
            前往购买
          </a>
        </div>
        <p class="wk-note">演示订单只用于确认选配：未支付、未发货。</p>

        <section v-if="order" class="wk-order">
          <p class="wk-kicker">演示订单 · 未支付、未发货</p>
          <strong>{{ order.no }}</strong>
          <p>{{ order.skuName }} · {{ order.grade }} 级</p>
          <p v-for="item in order.lines" :key="item.name">{{ item.name }} × {{ item.qty }}</p>
          <p class="wk-order-price">{{ yuan(order.price) }}</p>
        </section>
      </aside>
    </div>
  </div>
</template>
