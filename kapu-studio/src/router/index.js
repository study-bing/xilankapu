import { createRouter, createWebHashHistory } from 'vue-router'

const routes = [
  { path: '/', redirect: '/portal' },
  {
    path: '/studio',
    name: 'studio',
    component: () => import('../views/studio/WorkspaceView.vue'),
    meta: { title: '工作空间 · 智能体工坊' }
  },
  {
    path: '/studio/agent/:id',
    name: 'agent-editor',
    component: () => import('../views/studio/AgentEditorView.vue'),
    meta: { title: '智能体编排 · 智能体工坊' }
  },
  {
    path: '/portal',
    name: 'portal',
    component: () => import('../views/portal/PortalHomeView.vue'),
    meta: { title: '西兰卡普 · 土家织锦' }
  },
  {
    // 旧的独立对话链接，统一收敛到产品页并唤起右下角客服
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
