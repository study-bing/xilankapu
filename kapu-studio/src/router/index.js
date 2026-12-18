import { createRouter, createWebHashHistory } from 'vue-router'
import AdminShell from '../layouts/AdminShell.vue'
import PortalShell from '../layouts/PortalShell.vue'

const routes = [
  { path: '/', redirect: '/portal' },
  {
    path: '/restore',
    name: 'restore',
    component: () => import('../views/RestoreView.vue'),
    meta: { title: '一键复原 · 西兰卡普' }
  },
  {
    path: '/studio',
    component: AdminShell,
    children: [
      {
        path: '',
        name: 'studio',
        component: () => import('../views/studio/WorkspaceView.vue'),
        meta: { title: '工作空间 · 智能体工坊', crumb: '工作空间' }
      }
    ]
  },
  {
    path: '/studio/agent/:id',
    name: 'agent-editor',
    component: () => import('../views/studio/AgentEditorView.vue'),
    meta: { title: '智能体编排 · 智能体工坊' }
  },
  {
    path: '/admin',
    component: AdminShell,
    redirect: '/admin/patterns',
    children: [
      { path: 'patterns', component: () => import('../views/admin/product/PatternManageView.vue'), meta: { title: '纹样资产' } },
      { path: 'scraps', component: () => import('../views/admin/product/ScrapManageView.vue'), meta: { title: '残片样本' } },
      { path: 'accessories', component: () => import('../views/admin/product/AccessoryManageView.vue'), meta: { title: '配件资产' } },
      { path: 'templates', component: () => import('../views/admin/product/TemplateManageView.vue'), meta: { title: '底板与拼接规则' } },
      { path: 'combos', component: () => import('../views/admin/product/ComboManageView.vue'), meta: { title: '组合方案与成本' } },
      { path: 'skus', component: () => import('../views/admin/product/SkuManageView.vue'), meta: { title: '商品展示' } },
      { path: 'asset-map', component: () => import('../views/admin/product/AssetMapView.vue'), meta: { title: '数字资产图谱' } },
      { path: 'exhibition/base', component: () => import('../views/admin/exhibition/BaseSettingView.vue'), meta: { title: '展厅基础设置' } },
      { path: 'exhibition/sections', component: () => import('../views/admin/exhibition/SectionContentView.vue'), meta: { title: '展区内容' } },
      { path: 'exhibition/media', component: () => import('../views/admin/exhibition/MediaCenterView.vue'), meta: { title: '媒体素材中心' } },
      { path: 'exhibition/patterns', component: () => import('../views/admin/exhibition/PatternDisplayView.vue'), meta: { title: '纹样展陈' } },
      { path: 'exhibition/products', component: () => import('../views/admin/exhibition/ProductDisplayView.vue'), meta: { title: '展厅产品' } },
      { path: 'exhibition/games', component: () => import('../views/admin/exhibition/GameCouponView.vue'), meta: { title: '互动与礼遇券' } },
      { path: 'exhibition/campaign', component: () => import('../views/admin/exhibition/CampaignRebirthView.vue'), meta: { title: '弹窗与重生' } }
    ]
  },
  {
    path: '/portal',
    component: PortalShell,
    children: [
      { path: '', name: 'portal', component: () => import('../views/portal/HallView.vue'), meta: { title: '西兰卡普' } },
      { path: 'hall/:hallKey', name: 'hall', component: () => import('../views/portal/HallView.vue'), meta: { title: '西兰卡普' } },
      { path: 'history', redirect: '/portal/hall/history' },
      { path: 'craft', redirect: '/portal/hall/craft' },
      { path: 'patterns', redirect: '/portal/hall/patterns' },
      { path: 'products', redirect: '/portal/hall/products' },
      { path: 'interactive', redirect: '/portal/hall/interactive' },
      { path: 'diy', component: () => import('../views/portal/DiySelectView.vue'), meta: { title: '定制工坊 · 西兰卡普' } },
      { path: 'diy/preview', component: () => import('../views/portal/DiyPreviewView.vue'), meta: { title: '作品预览 · 西兰卡普' } },
      { path: 'diy/:skuId', component: () => import('../views/portal/DiyWorkbenchView.vue'), meta: { title: '设计工作台 · 西兰卡普' } },
      { path: 'rebirth', component: () => import('../views/portal/RebirthChallengeView.vue'), meta: { title: '重生挑战 · 西兰卡普' } }
    ]
  },
  {
    path: '/chat/:id',
    redirect: (to) => ({ name: 'portal', query: { agent: to.params.id, open: '1' } })
  },
  { path: '/:pathMatch(.*)*', redirect: '/portal' }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 }
  }
})

router.afterEach((to) => {
  if (to.meta?.title) document.title = to.meta.title
})

export default router
