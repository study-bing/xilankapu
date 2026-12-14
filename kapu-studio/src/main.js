import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router/index.js'
import './styles/main.css'
import { useAgentStore } from './stores/agentStore.js'
import { useChatStore } from './stores/chatStore.js'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

// 数据层初始化：首次打开写入预置示例
const agentStore = useAgentStore(pinia)
agentStore.init()
useChatStore(pinia).load()

app.mount('#app')
