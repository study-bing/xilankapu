<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AssetImage from '../../components/AssetImage.vue'
import SpliceCanvas from '../../components/SpliceCanvas.vue'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { yuan } from '../../utils/format.js'
import { useToast } from '../../utils/toast.js'

const router = useRouter()
const session = useWorkSessionStore()
const toast = useToast()
const canvasRef = ref(null)
const order = ref(null)
const design = computed(() => session.session.design)
const linkOk = computed(() => /^https?:\/\//.test(design.value?.purchaseUrl || ''))

async function download() {
  const url = design.value?.finalImage
    ? await resolveAssetUrl(design.value.finalImage)
    : await canvasRef.value?.exportPng()
  if (!url) return
  const link = document.createElement('a')
  link.href = url
  link.download = `${design.value.skuName}.png`
  link.click()
}

function reserve() {
  order.value = session.placeOrder({
    skuName: design.value.skuName,
    grade: design.value.grade,
    lines: design.value.lines,
    price: design.value.price
  })
  toast.success('定制确认单已生成')
}
</script>

<template>
  <article v-if="!design" class="exhibit">
    <h1 class="exhibit-title">还没有正在编辑的作品</h1>
    <button class="p-btn p-btn-primary" type="button" @click="router.push('/portal/diy')">去选一件</button>
  </article>
  <article v-else class="exhibit">
    <h1 class="exhibit-title">{{ design.skuName }}</h1>
    <p class="lead">左边是待缝的底板，右边是这次拼上去的样子。</p>
    <div class="preview-pair">
      <figure class="preview-card">
        <div class="preview-media canvas-frame">
          <SpliceCanvas
            :layers="[]"
            :base-src="design.baseSrc"
            :quad="design.quad"
            :region="design.region"
            :limits="design.limits"
            readonly
            :show-region="false"
          />
        </div>
        <figcaption>底板 · {{ design.productType || '素坯' }}</figcaption>
      </figure>
      <figure class="preview-card">
        <div class="preview-media canvas-frame">
          <AssetImage v-if="design.finalImage" class="final-photo" :src="design.finalImage" :alt="design.skuName" />
          <SpliceCanvas
            v-else
            ref="canvasRef"
            :layers="design.layers"
            :base-src="design.baseSrc"
            :quad="design.quad"
            :region="design.region"
            :limits="design.limits"
            readonly
            :show-region="false"
          />
        </div>
        <figcaption>本次作品 · 织片与配件已铺好</figcaption>
      </figure>
    </div>
    <div class="preview-summary">
      <ul class="preview-lines">
        <li v-for="item in design.lines" :key="item.name">
          <span>{{ item.name }}</span>
          <em>× {{ item.qty }}</em>
        </li>
      </ul>
      <div class="preview-price">
        <span>合计</span>
        <strong v-if="design.price != null">{{ yuan(design.price) }}</strong>
      </div>
      <div class="preview-actions">
        <button class="p-btn p-btn-ghost" type="button" @click="router.push(`/portal/diy/${design.skuId}?grade=${design.grade}`)">返回继续编辑</button>
        <button class="p-btn p-btn-primary" type="button" @click="download">下载图片</button>
        <button v-if="design.salesMode !== 'link'" class="p-btn p-btn-accent" type="button" @click="reserve">生成定制确认单</button>
        <a v-if="linkOk && design.salesMode !== 'reserve'" class="p-btn p-btn-ghost" :href="design.purchaseUrl" target="_blank" rel="noopener">前往购买</a>
      </div>
    </div>
    <section v-if="order" class="coupon" style="margin-top: 20px">
      <p>定制确认单</p>
      <strong>{{ order.no }}</strong>
      <p>{{ order.skuName }} · {{ order.grade }} 级</p>
      <p v-for="item in order.lines" :key="item.name">{{ item.name }} × {{ item.qty }}</p>
      <p class="price">{{ yuan(order.price) }}</p>
    </section>
  </article>
</template>
