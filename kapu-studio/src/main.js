import { createApp, watch } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router/index.js'
import './styles/index.css'
import { useAgentStore } from './stores/agentStore.js'
import { useChatStore } from './stores/chatStore.js'
import { useProductStore } from './stores/productStore.js'
import { useExhibitionStore } from './stores/exhibitionStore.js'
import { bindPlatformStorage } from './engine/platformRepository.js'
import { installAutoUnlock } from './engine/soundEngine.js'
import { settings } from './engine/settings.js'
import { installFileProtocolGuard } from './utils/fileProtocolGuard.js'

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
// 浏览器要求用户手势后才能出声：第一次点击/按键时解锁 BGM 与微交互音效
installAutoUnlock()

// 双击 html（file://）打开时先引导去启动脚本：file:// 下 WebGL 贴图会跨域失败，3D 会退回静态图
installFileProtocolGuard()

// 性能降级：样式（重毛玻璃、扫光）读 html[data-lite-fx]，3D 粒子循环读 settings.liteFx
function applyLiteFx(value) {
  document.documentElement.dataset.liteFx = value ? '1' : '0'
}
applyLiteFx(settings.liteFx)
watch(() => settings.liteFx, applyLiteFx)

app.mount('#app')
