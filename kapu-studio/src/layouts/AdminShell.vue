<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DataSyncModal from '../components/DataSyncModal.vue'
import UiButton from '../components/ui/UiButton.vue'

const route = useRoute()
const router = useRouter()
const syncOpen = ref(false)
const title = computed(() => route.meta?.title || '管理中心')

const productLinks = [
  ['/admin/patterns', '纹样资产'],
  ['/admin/scraps', '残片样本'],
  ['/admin/accessories', '配件资产'],
  ['/admin/templates', '底板与规则'],
  ['/admin/combos', '组合与成本'],
  ['/admin/skus', '商品展示'],
  ['/admin/asset-map', '数字资产图谱']
]
const exhibitLinks = [
  ['/admin/exhibition/base', '展厅基础'],
  ['/admin/exhibition/sections', '展区内容'],
  ['/admin/exhibition/media', '媒体素材'],
  ['/admin/exhibition/patterns', '纹样展陈'],
  ['/admin/exhibition/products', '展厅产品'],
  ['/admin/exhibition/games', '互动与礼遇券'],
  ['/admin/exhibition/campaign', '弹窗与重生']
]

function preview() {
  window.open(router.resolve({ path: '/portal' }).href, '_blank')
}
</script>

<template>
  <div class="admin-root" data-theme="admin">
    <aside class="admin-side">
      <div class="admin-brand">西兰卡普管理</div>
      <div class="nav-label">智能体工坊</div>
      <router-link to="/studio">工作空间</router-link>
      <div class="nav-label">产品与定制</div>
      <router-link v-for="[to, label] in productLinks" :key="to" :to="to">{{ label }}</router-link>
      <div class="nav-label">数字展厅</div>
      <router-link v-for="[to, label] in exhibitLinks" :key="to" :to="to">{{ label }}</router-link>
    </aside>
    <section class="admin-main">
      <header class="admin-top">
        <h1>{{ title }}</h1>
        <UiButton size="sm" @click="syncOpen = true">数据备份与迁移</UiButton>
        <UiButton size="sm" variant="primary" @click="preview">预览前台</UiButton>
      </header>
      <div class="admin-page">
        <router-view />
      </div>
    </section>
    <DataSyncModal :open="syncOpen" @close="syncOpen = false" />
  </div>
</template>
