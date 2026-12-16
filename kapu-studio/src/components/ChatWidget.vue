<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import AgentAvatar from './AgentAvatar.vue'
import ChatWindow from './ChatWindow.vue'

const props = defineProps({
  agent: { type: Object, default: () => ({ name: '在线客服', avatar: {} }) },
  config: { type: Object, default: () => ({}) },
  messages: { type: Array, default: () => [] },
  autoOpen: { type: Boolean, default: false },
  greeting: { type: String, default: '有想了解的，随时问我' },
  label: { type: String, default: '' },
  guide: { type: Boolean, default: false }
})

const emit = defineEmits(['update:messages', 'transfer'])

const open = ref(false)
const tipVisible = ref(false)
const unread = ref(false)
const chatRef = ref(null)
const seenCount = ref(props.messages.length)

const panelTitle = computed(() => props.label || props.agent?.name || '织锦馆智能向导')
const botIcon = `${import.meta.env.BASE_URL}bot.png`
const mascotIcon = `${import.meta.env.BASE_URL}assets/guide/mascot.png`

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

function showTip() {
  if (!open.value) tipVisible.value = true
}

function hideTip() {
  tipVisible.value = false
}

defineExpose({ open: openPanel, close: closePanel, ask })
</script>

<template>
  <div class="cw-root" data-theme="studio" :class="{ 'is-open': open, 'is-guide': guide }">
    <!-- 悬浮面板 -->
    <transition name="cw-pop">
      <section v-if="open" class="cw-panel" role="dialog" :aria-label="panelTitle">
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

    <!-- 机器人按钮：向导态是「探头」造型，角色在上、绛红胶囊在下；其余场景沿用机器人头像 -->
    <button class="cw-fab" :class="{ 'is-open': open }" :title="open ? '收起' : greeting" :aria-label="panelTitle" @mouseenter="showTip" @mouseleave="hideTip" @focus="showTip" @blur="hideTip" @click="toggle">
      <template v-if="!open">
        <img v-if="guide" class="cw-mascot" :src="mascotIcon" alt="" />
        <img v-else class="cw-bot-img" :src="botIcon" alt="" />
      </template>
      <X v-else :size="20" />
      <span v-if="unread && !open" class="cw-unread" />
      <span v-else-if="!open && !guide" class="cw-live" />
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
  pointer-events: none;
}
.cw-root .cw-fab,
.cw-root .cw-tip,
.cw-root .cw-panel {
  pointer-events: auto;
}

/* 展厅向导态：把根节点上被 [data-theme='studio'] 覆盖的令牌重新指回展厅主题。
   必须在最前声明，后面的 .cw-* 规则才能读到映射后的值。
   带兜底写法，脱离展厅（无 --p-* 上下文）时退回原绛红配色。 */
.cw-root.is-guide {
  --ui-surface: var(--p-surface, #fbf9f5);
  --ui-surface-2: var(--p-surface-2, #fbf9f5);
  --ui-border: var(--p-border, #e6dec8);
  --ui-line-soft: var(--p-surface-2, #f5efe4);
  --ui-primary: var(--p-primary, #8f3049);
  --ui-primary-soft: var(--p-primary-soft, #f7ecef);
  --ui-accent: var(--p-accent, #b98746);
  --border: var(--p-border, #e6dec8);
  --primary: var(--p-primary, #8f3049);
  --chat-canvas: var(--p-surface-2, #fbf6ef);
  --chat-panel: var(--p-surface-2, #fbf6ef);
  --chat-line: var(--p-border, #e6dec8);
  --chat-soft-border: var(--p-accent-soft, #e2e6ff);
  --chat-soft-hover: var(--p-primary-soft, #f7ecef);
  --chat-meta-bg: var(--p-surface-2, #f6f7f9);
  --chat-placeholder: var(--p-text-3, #8e887d);
  --text: var(--p-text, #252523);
  --text-2: var(--p-text-2, #5a5852);
  --text-3: var(--p-text-3, #8e887d);
}

/* 机器人按钮 */
.cw-fab {
  position: relative;
  width: 60px;
  height: 60px;
  border-radius: 50%;
  padding: 0;
  border: none;
  background: var(--chat-fab);
  color: var(--p-accent-soft, #fbf5ea);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow:
    inset 0 1.5px 0 rgba(255, 255, 255, 0.28),
    0 14px 26px -12px rgba(31, 42, 92, 0.6),
    0 3px 8px -3px rgba(31, 42, 92, 0.28);
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.24s ease;
}
.cw-fab:hover {
  transform: translateY(-2px) scale(1.04);
  box-shadow:
    inset 0 1.5px 0 rgba(255, 255, 255, 0.28),
    0 20px 32px -14px rgba(31, 42, 92, 0.66),
    0 4px 10px -3px rgba(31, 42, 92, 0.3);
}
.cw-bot-img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  display: block;
}
/* 向导态只留角色：按钮本体透明，角色比点击区略大，悬停时整体上浮 */
.cw-root.is-guide .cw-fab:not(.is-open),
.cw-root.is-guide .cw-fab:not(.is-open):hover {
  background: none;
  box-shadow: none;
}
.cw-mascot {
  position: absolute;
  left: -12px;
  top: -12px;
  width: 84px;
  height: 84px;
  max-width: none; /* 全局 img { max-width: 100% } 会把角色压回 60px */
  object-fit: contain;
  pointer-events: none;
  filter: drop-shadow(0 8px 10px rgba(0, 0, 0, 0.3));
  transition: filter 0.24s ease;
}
.cw-fab:hover .cw-mascot {
  filter: drop-shadow(0 12px 14px rgba(0, 0, 0, 0.34));
}
.cw-root.is-guide .cw-head {
  background: linear-gradient(180deg, var(--p-surface-2, #fbf6ef) 0%, var(--p-surface, #ffffff) 100%);
}
.cw-root.is-guide .cw-tip {
  border-color: var(--p-border, #e6dec8);
}
.cw-fab:active {
  transform: scale(0.96);
}
/* 展开态：尺寸不变，只换底色和图标，避免按钮跳动 */
.cw-fab.is-open,
.cw-root.is-guide .cw-fab.is-open {
  background: var(--ui-surface);
  color: var(--text-2);
  border: 1px solid var(--border);
  box-shadow: 0 12px 24px -16px rgba(16, 24, 40, 0.5);
}
.cw-live,
.cw-unread {
  position: absolute;
  right: 3px;
  top: 3px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.95);
}
.cw-live {
  background: #34c98e; /* style-ok 在线绿，语义色不入主题 */
}
.cw-unread {
  background: #f97316; /* style-ok 未读橙，语义色不入主题 */
  animation: cwPulse 1.8s ease-in-out infinite;
}
/* 只有角色时，未读点挂在头部右上角 */
.cw-root.is-guide .cw-unread {
  right: 0;
  top: 2px;
  z-index: 3;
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
  background: var(--ui-surface);
  border: 1px solid var(--border);
  box-shadow: 0 14px 30px -20px rgba(16, 24, 40, 0.45);
  font-size: 12.5px;
  color: var(--text-2);
  text-align: left;
}
.cw-tip:hover {
  border-color: var(--chat-line);
  color: var(--text);
}
.cw-tip-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--ui-primary);
  flex: 0 0 auto;
}

/* 面板 */
.cw-panel {
  width: 380px;
  height: min(620px, calc(100vh - 130px));
  display: flex;
  flex-direction: column;
  background: var(--ui-surface);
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
  background: linear-gradient(180deg, var(--chat-canvas) 0%, var(--ui-surface) 100%);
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
  color: var(--success-ink);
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
  background: var(--ui-line-soft);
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
    width: 54px;
    height: 54px;
  }
  /* 探头造型按 60px 盒子定位，窄屏不再缩小，否则角色会错位 */
  .cw-root.is-guide .cw-fab {
    width: 60px;
    height: 60px;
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
