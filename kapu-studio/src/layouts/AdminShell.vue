<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ExternalLink, LayoutDashboard, Menu, X } from 'lucide-vue-next'
import DataSyncModal from '../components/DataSyncModal.vue'
import UiButton from '../components/ui/UiButton.vue'

const route = useRoute()
const router = useRouter()
const syncOpen = ref(false)
const menuOpen = ref(false)
const title = computed(() => route.meta?.crumb || route.meta?.title || '管理中心')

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
const groups = [
  { key: 'product', label: '产品与定制', links: productLinks },
  { key: 'exhibit', label: '数字展厅', links: exhibitLinks }
]

const activeGroup = computed(() => {
  const hit = groups.find((group) =>
    group.links.some(([to]) => route.path === to || route.path.startsWith(`${to}/`))
  )
  if (hit) return hit.label
  if (route.path.startsWith('/studio')) return '智能体工坊'
  return '策展后台'
})

function preview() {
  window.open(router.resolve({ path: '/portal' }).href, '_blank')
}

function closeMenu() {
  menuOpen.value = false
}

function onResize() {
  if (window.innerWidth > 860) closeMenu()
}

watch(
  () => route.fullPath,
  () => closeMenu()
)
watch(menuOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})
onMounted(() => window.addEventListener('resize', onResize))
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  document.body.style.overflow = ''
})
</script>

<template>
  <div class="admin-root" :class="{ 'is-menu-open': menuOpen }" data-theme="admin">
    <aside id="admin-side" class="admin-side" aria-label="后台导航">
      <div class="admin-brand">
        <span class="brand-seal" aria-hidden="true">策</span>
        <div class="brand-txt">
          <strong class="brand-name">西兰卡普</strong>
          <span class="brand-sub">策展后台</span>
        </div>
        <button
          type="button"
          class="a-icon-btn admin-side-close"
          aria-label="关闭导航菜单"
          @click="closeMenu"
        >
          <X :size="17" aria-hidden="true" />
        </button>
      </div>
      <div class="admin-side-rule" aria-hidden="true" />

      <nav class="admin-nav scroll-thin" aria-label="后台主菜单">
        <div class="nav-group">
          <div class="nav-label">智能体工坊</div>
          <router-link to="/studio" class="nav-item">
            <LayoutDashboard :size="15" aria-hidden="true" />
            <span>工作空间</span>
          </router-link>
        </div>
        <div v-for="group in groups" :key="group.key" class="nav-group">
          <div class="nav-label">{{ group.label }}</div>
          <router-link v-for="[to, label] in group.links" :key="to" :to="to" class="nav-item">
            <span class="nav-dot" aria-hidden="true" />
            <span>{{ label }}</span>
          </router-link>
        </div>
      </nav>

      <div class="admin-side-foot">
        <button type="button" class="side-link" @click="preview">
          <ExternalLink :size="14" aria-hidden="true" />
          <span>返回展厅</span>
        </button>
        <router-link v-if="!route.path.startsWith('/studio')" to="/studio" class="side-link">
          <LayoutDashboard :size="14" aria-hidden="true" />
          <span>工作台</span>
        </router-link>
      </div>
    </aside>

    <div v-if="menuOpen" class="admin-side-mask" aria-hidden="true" @click="closeMenu" />

    <section class="admin-main">
      <header class="admin-top">
        <button
          type="button"
          class="a-icon-btn admin-menu-btn"
          :aria-label="menuOpen ? '关闭导航菜单' : '打开导航菜单'"
          :aria-expanded="menuOpen"
          aria-controls="admin-side"
          @click="menuOpen = !menuOpen"
        >
          <component :is="menuOpen ? X : Menu" :size="18" aria-hidden="true" />
        </button>
        <div class="admin-crumb">
          <span class="crumb-group">{{ activeGroup }}</span>
          <span class="crumb-sep" aria-hidden="true">/</span>
          <h1>{{ title }}</h1>
        </div>
        <div class="admin-top-ops">
          <UiButton size="sm" @click="syncOpen = true">数据备份与迁移</UiButton>
          <UiButton size="sm" variant="primary" @click="preview">预览前台</UiButton>
        </div>
      </header>
      <div class="admin-page">
        <router-view />
      </div>
    </section>
    <DataSyncModal :open="syncOpen" @close="syncOpen = false" />
  </div>
</template>
