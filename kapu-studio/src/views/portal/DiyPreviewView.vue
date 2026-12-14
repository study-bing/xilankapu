<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import AssetImage from '../../components/AssetImage.vue'
import SpliceCanvas from '../../components/SpliceCanvas.vue'
import { useWorkSessionStore } from '../../stores/workSessionStore.js'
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
  const url = await canvasRef.value?.exportPng()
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
    <p class="lead">左边是底板，右边是这次拼上去的样子。</p>
    <div class="split">
      <figure class="mat-card">
        <AssetImage :src="design.baseSrc" alt="底板" />
        <figcaption class="mat-body">底板</figcaption>
      </figure>
      <figure class="mat-card">
        <div class="canvas-frame preview-canvas">
          <SpliceCanvas
            ref="canvasRef"
            :layers="design.layers"
            :base-src="design.baseSrc"
            :region="design.region"
            :limits="design.limits"
            readonly
            :show-region="false"
          />
        </div>
        <figcaption class="mat-body">本次作品</figcaption>
      </figure>
    </div>
    <ul>
      <li v-for="item in design.lines" :key="item.name">{{ item.name }} × {{ item.qty }}</li>
    </ul>
    <p v-if="design.price != null" class="price" style="font-size: 28px">{{ yuan(design.price) }}</p>
    <div class="hero-actions">
      <button class="p-btn p-btn-ghost" type="button" @click="router.push(`/portal/diy/${design.skuId}?grade=${design.grade}`)">返回继续编辑</button>
      <button class="p-btn p-btn-primary" type="button" @click="download">下载图片</button>
      <button v-if="design.salesMode !== 'link'" class="p-btn p-btn-accent" type="button" @click="reserve">生成定制确认单</button>
      <a v-if="linkOk && design.salesMode !== 'reserve'" class="p-btn p-btn-ghost" :href="design.purchaseUrl" target="_blank" rel="noopener">前往购买</a>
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
