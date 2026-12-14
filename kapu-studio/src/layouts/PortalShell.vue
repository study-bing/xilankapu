<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChatWidget from '../components/ChatWidget.vue'
import { useAgentStore } from '../stores/agentStore.js'
import { useChatStore } from '../stores/chatStore.js'
import { useExhibitionStore } from '../stores/exhibitionStore.js'
import { useToast } from '../utils/toast.js'

const route = useRoute()
const router = useRouter()
const agents = useAgentStore()
const chats = useChatStore()
const exhibition = useExhibitionStore()
const toast = useToast()
const scrolled = ref(false)
const menu = ref(false)
const messages = ref([])
const widgetRef = ref(null)
const popupOn = ref(false)
const interacting = ref(false)
let idleTimer = 0
let popupTimer = 0

const view = computed(() => exhibition.publicExhibition || {})
const base = computed(() => view.value.base || {})
const themeStyle = computed(() => {
  const theme = base.value.theme || {}
  return {
    '--p-bg': theme.background || '#F6F2EB',
    '--p-primary': theme.primary || '#8F3049',
    '--p-secondary': theme.secondary || '#285A58',
    '--p-accent': theme.accent || '#B98746'
  }
})

const agent = computed(() => {
  const wanted = String(route.query.agent || '')
  if (wanted) {
    const hit = agents.publishedAgents.find((item) => item.id === wanted)
    if (hit) return hit
  }
  if (agents.primaryAgent) return agents.primaryAgent
  return agents.publishedAgents.find((item) => item.category === '客服助手') || agents.publishedAgents[0] || null
})
const config = computed(() => agent.value?.publishedConfig || {})
const autoOpen = computed(() => String(route.query.open || '') === '1')
const isHall = computed(() => route.path === '/portal' || route.path.startsWith('/portal/hall'))
const showPopup = computed(() => {
  const popup = view.value.popup
  if (!popup?.enabled || route.path.startsWith('/portal/rebirth')) return false
  if (isHall.value && sessionStorage.getItem('xilan_gate_passed') !== '1') return false
  return popupOn.value
})

function onScroll() {
  scrolled.value = window.scrollY > 8
}

function onEntered() {
  armPopup()
}

function armPopup() {
  clearTimeout(popupTimer)
  const popup = view.value.popup
  if (!popup?.enabled) return
  if (isHall.value && sessionStorage.getItem('xilan_gate_passed') !== '1') return
  if (sessionStorage.getItem('xilan_popup_seen') === '1') return
  const wait = Math.max(1, Number(popup.delaySeconds) || 8) * 1000
  popupTimer = window.setTimeout(() => {
    if (interacting.value) {
      armPopup()
      return
    }
    popupOn.value = true
  }, wait)
}

function markInteract() {
  interacting.value = true
  clearTimeout(idleTimer)
  idleTimer = window.setTimeout(() => {
    interacting.value = false
  }, 900)
}

function closePopup() {
  popupOn.value = false
  sessionStorage.setItem('xilan_popup_seen', '1')
}

function goPopup() {
  const to = view.value.popup?.actionTo || '/portal/hall/interactive'
  closePopup()
  router.push(to)
}

function loadMessages() {
  messages.value = agent.value ? chats.getMessages(agent.value.id) : []
}

function onMessagesUpdate(next) {
  messages.value = next
  if (agent.value) chats.setMessages(agent.value.id, next)
}

watch(() => agent.value?.id, loadMessages)

watch(
  () => route.fullPath,
  () => {
    menu.value = false
    window.scrollTo(0, 0)
  }
)

onMounted(() => {
  agents.reloadFromStorage()
  chats.load()
  loadMessages()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('pointerdown', markInteract)
  window.addEventListener('xilan-entered', onEntered)
  armPopup()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('pointerdown', markInteract)
  window.removeEventListener('xilan-entered', onEntered)
  clearTimeout(popupTimer)
  clearTimeout(idleTimer)
})
</script>

<template>
  <div class="portal-root" data-theme="portal" :class="{ 'is-hall': isHall }" :style="themeStyle">
    <header v-if="!isHall" class="p-nav" :class="{ 'is-scrolled': scrolled }">
      <router-link class="p-brand" to="/portal">{{ base.brand || '西兰卡普' }}</router-link>
      <nav class="p-links">
        <router-link to="/portal">返回展厅</router-link>
        <router-link to="/portal/diy">定制工坊</router-link>
        <router-link to="/portal/rebirth">重生挑战</router-link>
      </nav>
      <button class="p-menu-btn" type="button" @click="menu = true">目录</button>
    </header>
    <div v-if="menu && !isHall" class="p-drawer-mask" @click.self="menu = false">
      <nav class="p-drawer">
        <button class="p-btn p-btn-ghost" type="button" @click="menu = false">关闭</button>
        <router-link to="/portal" @click="menu = false">返回展厅</router-link>
        <router-link to="/portal/diy" @click="menu = false">定制工坊</router-link>
        <router-link to="/portal/rebirth" @click="menu = false">重生挑战</router-link>
      </nav>
    </div>
    <main :class="isHall ? 'hall-main' : 'p-main'">
      <router-view />
    </main>
    <footer v-if="!isHall" class="p-footer">
      <div class="weave-rule" />
      {{ base.footer || '西兰卡普数字化平台' }}
    </footer>

    <div v-if="showPopup" class="detail-mask" @click.self="closePopup">
      <div class="soft-card" style="width: min(420px, 100%); padding: 22px">
        <h2 class="panel-title">{{ view.popup.title }}</h2>
        <p class="lead">{{ view.popup.body }}</p>
        <div class="hero-actions">
          <button class="p-btn p-btn-primary" type="button" @click="goPopup">{{ view.popup.actionLabel || '去看看' }}</button>
          <button class="p-btn p-btn-ghost" type="button" @click="closePopup">稍后再说</button>
        </div>
      </div>
    </div>

    <ChatWidget
      v-if="agent"
      ref="widgetRef"
      :agent="agent"
      :config="config"
      :messages="messages"
      :auto-open="autoOpen"
      guide
      label="织锦馆智能向导"
      :greeting="config.greeting || '关于历史、纹样、残片和定制，都可以问我'"
      @update:messages="onMessagesUpdate"
      @transfer="toast.info('已记录你的问题，客服会在工作时间内跟进')"
    />
  </div>
</template>
