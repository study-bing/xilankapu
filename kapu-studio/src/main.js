import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router/index.js'
import './styles/index.css'
import { useAgentStore } from './stores/agentStore.js'
import { useChatStore } from './stores/chatStore.js'
import { useProductStore } from './stores/productStore.js'
import { useExhibitionStore } from './stores/exhibitionStore.js'
import { bindPlatformStorage } from './engine/platformRepository.js'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

// 数据层初始化：首次打开写入预置示例
const agentStore = useAgentStore(pinia)
agentStore.init()
useChatStore(pinia).load()
useProductStore(pinia).init()
useExhibitionStore(pinia).init()
bindPlatformStorage()

app.mount('#app')
