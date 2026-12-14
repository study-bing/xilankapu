<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import AgentAvatar from './AgentAvatar.vue'
import ChatWindow from './ChatWindow.vue'

const props = defineProps({
  agent: { type: Object, default: () => ({ name: '在线客服', avatar: {} }) },
  config: { type: Object, default: () => ({}) },
  messages: { type: Array, default: () => [] },
  autoOpen: { type: Boolean, default: false },
  greeting: { type: String, default: '有想了解的，随时问我' }
})

const emit = defineEmits(['update:messages', 'transfer'])

const open = ref(false)
const tipVisible = ref(false)
const unread = ref(false)
const chatRef = ref(null)
const seenCount = ref(props.messages.length)

let tipTimer = null

const panelTitle = computed(() => props.agent?.name || '在线客服')
const botIcon = `${import.meta.env.BASE_URL}bot.png`

function openPanel() {
  open.value = true
  tipVisible.value = false
  unread.value = false
  nextTick(() => chatRef.value?.focus?.())
}

function closePanel() {
  open.value = false
}

function toggle() {
  open.value ? closePanel() : openPanel()
}

async function ask(text) {
  openPanel()
  await nextTick()
  if (text) chatRef.value?.send(text)
}

function onMessagesUpdate(next) {
  emit('update:messages', next)
}

watch(
  () => props.messages.length,
  (n) => {
    if (!open.value && n > seenCount.value) unread.value = true
    seenCount.value = n
  }
)

watch(
  () => props.autoOpen,
  (v) => {
    if (v) openPanel()
  },
  { immediate: true }
)

onMounted(() => {
  if (!open.value) {
    tipTimer = setTimeout(() => {
      tipVisible.value = true
    }, 2200)
  }
})

onBeforeUnmount(() => clearTimeout(tipTimer))

defineExpose({ open: openPanel, close: closePanel, ask })
</script>

<template>
  <div class="cw-root" :class="{ 'is-open': open }">
    <!-- 悬浮面板 -->
    <transition name="cw-pop">
      <section v-if="open" class="cw-panel" role="dialog" aria-label="在线客服">
        <header class="cw-head">
          <AgentAvatar :avatar="agent.avatar" :size="34" />
          <div class="min-w-0 flex-1">
            <div class="cw-name">{{ panelTitle }}</div>
            <div class="cw-state"><i />在线 · 通常几秒内回复</div>
          </div>
          <button class="cw-close" title="收起" @click="closePanel"><X :size="16" /></button>
        </header>

        <div class="cw-body">
          <ChatWindow
            ref="chatRef"
            :key="agent.id"
            :agent="{ name: agent.name, avatar: agent.avatar, description: agent.description }"
            :config="config"
            :messages="messages"
            variant="widget"
            placeholder="说说你想了解的…"
            @update:messages="onMessagesUpdate"
            @transfer="emit('transfer')"
          />
        </div>
      </section>
    </transition>

    <!-- 招呼气泡 -->
    <transition name="cw-fade">
      <button v-if="tipVisible && !open" class="cw-tip" @click="openPanel">
        <span>{{ greeting }}</span>
        <span class="cw-tip-dot" />
      </button>
    </transition>

    <!-- 机器人按钮 -->
    <button class="cw-fab" :class="{ 'is-open': open }" :title="open ? '收起客服' : '在线客服'" @click="toggle">
      <img v-if="!open" class="cw-bot-img" :src="botIcon" alt="" />
      <X v-else :size="20" />
      <span v-if="unread && !open" class="cw-unread" />
      <span v-else-if="!open" class="cw-live" />
    </button>
  </div>
</template>

<style scoped>
.cw-root {
  position: fixed;
  right: 26px;
  bottom: 26px;
  z-index: 90;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
}

/* 机器人按钮 */
.cw-fab {
  position: relative;
  width: 62px;
  height: 62px;
  border-radius: 20px;
  overflow: hidden;
  background: #1f2a5c;
  border: none;
  color: var(--text-2);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow:
    0 18px 32px -16px rgba(31, 42, 92, 0.7),
    0 3px 8px -3px rgba(31, 42, 92, 0.28);
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.24s ease;
}
.cw-fab:hover {
  transform: translateY(-3px);
  box-shadow:
    0 24px 40px -16px rgba(31, 42, 92, 0.78),
    0 4px 10px -3px rgba(31, 42, 92, 0.3);
}
.cw-bot-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.cw-fab:active {
  transform: scale(0.96);
}
.cw-fab.is-open {
  width: 54px;
  height: 54px;
  border-radius: 18px;
  background: #fff;
  overflow: visible;
  color: var(--text-2);
  border: 1px solid var(--border);
  box-shadow: 0 12px 26px -18px rgba(16, 24, 40, 0.5);
}
.cw-live,
.cw-unread {
  position: absolute;
  right: 5px;
  top: 5px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: 0 0 0 2.5px rgba(255, 255, 255, 0.95);
}
.cw-live {
  background: #34c98e;
}
.cw-unread {
  background: #f97316;
  animation: cwPulse 1.8s ease-in-out infinite;
}
@keyframes cwPulse {
  0%,
  100% {
    transform: scale(1);
    opacity: 1;
  }
  50% {
    transform: scale(1.18);
    opacity: 0.82;
  }
}

/* 招呼气泡 */
.cw-tip {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  max-width: 260px;
  padding: 9px 13px;
  border-radius: 14px 14px 4px 14px;
  background: #fff;
  border: 1px solid var(--border);
  box-shadow: 0 14px 30px -20px rgba(16, 24, 40, 0.45);
  font-size: 12.5px;
  color: var(--text-2);
  text-align: left;
}
.cw-tip:hover {
  border-color: #cfd3fb;
  color: var(--text);
}
.cw-tip-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--primary);
  flex: 0 0 auto;
}

/* 面板 */
.cw-panel {
  width: 380px;
  height: min(620px, calc(100vh - 130px));
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 18px;
  overflow: hidden;
  box-shadow:
    0 34px 70px -30px rgba(20, 26, 60, 0.42),
    0 6px 16px -10px rgba(20, 26, 60, 0.16);
}
.cw-head {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 12px 12px 14px;
  border-bottom: 1px solid var(--border);
  background: linear-gradient(180deg, #fbfbff 0%, #ffffff 100%);
}
.cw-name {
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cw-state {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 1px;
  font-size: 10.5px;
  color: #0b8f6a;
}
.cw-state i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--success);
}
.cw-close {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-3);
  flex: 0 0 auto;
}
.cw-close:hover {
  background: #f3f4f8;
  color: var(--text);
}
.cw-body {
  flex: 1;
  min-height: 0;
  display: flex;
}
.cw-body > * {
  flex: 1;
  min-height: 0;
}

/* 动效 */
.cw-pop-enter-active,
.cw-pop-leave-active {
  transition: opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  transform-origin: bottom right;
}
.cw-pop-enter-from,
.cw-pop-leave-to {
  opacity: 0;
  transform: translateY(14px) scale(0.96);
}
.cw-fade-enter-active,
.cw-fade-leave-active {
  transition: opacity 0.24s ease, transform 0.24s ease;
}
.cw-fade-enter-from,
.cw-fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

@media (max-width: 640px) {
  .cw-root {
    right: 16px;
    bottom: 16px;
    gap: 10px;
  }
  .cw-fab {
    width: 58px;
    height: 58px;
    border-radius: 19px;
  }
  .cw-tip {
    max-width: 210px;
    font-size: 12px;
  }
  .cw-root.is-open .cw-fab {
    display: none;
  }
  .cw-panel {
    position: fixed;
    right: 0;
    bottom: 0;
    left: 0;
    width: auto;
    height: 84vh;
    border-radius: 18px 18px 0 0;
    border-bottom: none;
  }
  .cw-pop-enter-from,
  .cw-pop-leave-to {
    transform: translateY(28px);
  }
}
</style>
