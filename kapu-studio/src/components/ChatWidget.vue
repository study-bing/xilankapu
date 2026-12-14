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

    <!-- 机器人按钮 -->
    <button class="cw-fab" :class="{ 'is-open': open }" :title="open ? '收起' : greeting" :aria-label="panelTitle" @mouseenter="showTip" @mouseleave="hideTip" @focus="showTip" @blur="hideTip" @click="toggle">
      <img v-if="!open && !guide" class="cw-bot-img" :src="botIcon" alt="" />
      <span v-else-if="!open" class="cw-mark" />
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
  width: 62px;
  height: 62px;
  border-radius: 20px;
  overflow: hidden;
  background: var(--chat-fab);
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
.cw-root.is-guide .cw-fab {
  background: var(--p-primary, #8f3049);
  box-shadow:
    0 18px 32px -16px color-mix(in srgb, var(--p-primary, #8f3049) 72%, transparent),
    0 3px 8px -3px color-mix(in srgb, var(--p-primary, #8f3049) 35%, transparent);
}
.cw-root.is-guide .cw-fab:hover {
  box-shadow:
    0 24px 40px -16px color-mix(in srgb, var(--p-primary, #8f3049) 78%, transparent),
    0 4px 10px -3px color-mix(in srgb, var(--p-primary, #8f3049) 36%, transparent);
}
.cw-mark {
  width: 18px;
  height: 18px;
  border: 1.5px solid var(--p-accent-soft, #f6e7c8);
  transform: rotate(45deg);
  box-shadow:
    inset 0 0 0 4px var(--p-primary, #8f3049),
    inset 0 0 0 5.5px var(--p-accent, #e6c27a);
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
.cw-fab.is-open {
  width: 54px;
  height: 54px;
  border-radius: 18px;
  background: var(--ui-surface);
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
  background: #34c98e; /* style-ok 在线绿，语义色不入主题 */
}
.cw-unread {
  background: #f97316; /* style-ok 未读橙，语义色不入主题 */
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
