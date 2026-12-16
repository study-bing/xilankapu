<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref } from 'vue'
import {
  ArrowUp,
  Check,
  Copy,
  Headphones,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp
} from 'lucide-vue-next'
import AgentAvatar from './AgentAvatar.vue'
import { matchAnswer, MATCH_TYPE_LABEL } from '../engine/qaMatcher.js'
import { renderMarkdown } from '../utils/markdown.js'
import { formatTime } from '../utils/format.js'
import { useToast } from '../utils/toast.js'

const props = defineProps({
  agent: { type: Object, default: () => ({ name: '智能体', avatar: {} }) },
  config: { type: Object, required: true },
  messages: { type: Array, default: () => [] },
  debug: { type: Boolean, default: false },
  variant: { type: String, default: 'studio' },
  placeholder: { type: String, default: '输入你的问题…' }
})

const emit = defineEmits(['update:messages', 'transfer'])

const toast = useToast()
const list = ref(props.messages.map((m) => ({ ...m })))
const input = ref('')
const state = reactive({ busy: false, thinking: false, streaming: false })
const scroller = ref(null)
const textarea = ref(null)

let streamTimer = null
let thinkTimer = null
let uid = 0

const isWidget = computed(() => props.variant === 'widget')
const isPortal = computed(() => props.variant === 'portal' || isWidget.value)
const suggestions = computed(() => (props.config?.suggestedQuestions || []).filter(Boolean))
const suggestLimit = computed(() => (isWidget.value ? 4 : 6))

function nextId() {
  uid += 1
  return `m_${Date.now()}_${uid}`
}

function emitUpdate() {
  emit(
    'update:messages',
    list.value.map((m) => ({ ...m, meta: m.meta ? { ...m.meta } : null }))
  )
}

function scrollToBottom(smooth = true) {
  nextTick(() => {
    const el = scroller.value
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  })
}

function autoGrow() {
  const el = textarea.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, 120)}px`
}

function onInput() {
  autoGrow()
}

function onKeydown(e) {
  if (e.key !== 'Enter' || e.shiftKey) return
  if (e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  send()
}

function stopAllTimers() {
  if (streamTimer) {
    clearInterval(streamTimer)
    streamTimer = null
  }
  if (thinkTimer) {
    clearTimeout(thinkTimer)
    thinkTimer = null
  }
}

function finish(botMsg) {
  stopAllTimers()
  botMsg.status = 'done'
  state.busy = false
  state.thinking = false
  state.streaming = false
  emitUpdate()
  scrollToBottom()
}

function streamText(botMsg, full) {
  let index = 0
  state.streaming = true
  state.thinking = false
  botMsg.status = 'streaming'
  scrollToBottom()

  streamTimer = setInterval(() => {
    const chunk = 1 + Math.floor(Math.random() * 2)
    index = Math.min(full.length, index + chunk)
    botMsg.text = full.slice(0, index)
    scrollToBottom(false)
    if (index >= full.length) finish(botMsg)
  }, 26)
}

function send(rawText) {
  const text = String(rawText == null ? input.value : rawText).trim()
  if (!text || state.busy) return

  input.value = ''
  nextTick(autoGrow)

  list.value.push({
    id: nextId(),
    role: 'user',
    text,
    at: new Date().toISOString(),
    status: 'done',
    feedback: 0
  })

  const botMsg = reactive({
    id: nextId(),
    role: 'bot',
    text: '',
    at: new Date().toISOString(),
    status: 'thinking',
    meta: null,
    feedback: 0,
    copied: false
  })
  list.value.push(botMsg)
  state.busy = true
  state.thinking = true
  emitUpdate()
  scrollToBottom()

  const baseDelay = typeof props.config?.simulatedDelayMs === 'number' ? props.config.simulatedDelayMs : 600
  const delay = baseDelay + Math.floor(Math.random() * 160)

  thinkTimer = setTimeout(() => {
    const result = matchAnswer(text, props.config)
    botMsg.meta = result
    if (props.config?.typingEffect === false) {
      botMsg.text = result.answer
      finish(botMsg)
    } else {
      streamText(botMsg, result.answer)
    }
  }, delay)
}

function stop() {
  stopAllTimers()
  const last = list.value[list.value.length - 1]
  if (last && last.role === 'bot' && (last.status === 'thinking' || last.status === 'streaming')) {
    if (!last.text) {
      last.status = 'stopped'
    } else {
      last.status = 'done'
    }
  }
  state.busy = false
  state.thinking = false
  state.streaming = false
  emitUpdate()
}

function retry() {
  if (state.busy) return
  const roles = list.value.map((m) => m.role)
  const index = roles.lastIndexOf('user')
  if (index < 0) return
  const lastUser = list.value[index]
  list.value = list.value.slice(0, index + 1)
  send(lastUser.text)
}

async function copyMessage(msg) {
  try {
    await navigator.clipboard.writeText(msg.text)
    msg.copied = true
    toast.success('已复制回复内容')
    setTimeout(() => {
      msg.copied = false
    }, 1600)
  } catch (e) {
    toast.error('复制失败，请手动选择文本')
  }
}

function vote(msg, value) {
  msg.feedback = msg.feedback === value ? 0 : value
  if (msg.feedback) toast.info(value === 1 ? '感谢反馈，已记为「有帮助」' : '已记录，我们会继续优化')
}

function qaLabel(qaId) {
  const idx = (props.config?.qaList || []).findIndex((q) => q.id === qaId)
  return idx > -1 ? `Q${String(idx + 1).padStart(2, '0')}` : '—'
}

function onTransfer() {
  emit('transfer')
}

onBeforeUnmount(stopAllTimers)

defineExpose({ send, stop, focus: () => textarea.value?.focus() })
</script>

<template>
  <div class="chat" :class="{ 'chat-portal': isPortal && !isWidget, 'chat-widget': isWidget }">
    <div ref="scroller" class="chat-scroll scroll-thin">
      <!-- 欢迎态 -->
      <div v-if="!list.length" class="welcome" :class="{ 'welcome-portal': isPortal && !isWidget }">
        <AgentAvatar :avatar="agent.avatar" :size="isWidget ? 46 : isPortal ? 64 : 48" />
        <h3 class="welcome-name">{{ agent.name }}</h3>
        <p class="welcome-desc">{{ agent.description || '随时为你解答问题' }}</p>
        <div class="opening" v-if="config.openingRemark">
          <span class="opening-tag"><Sparkles :size="12" />开场白</span>
          <p>{{ config.openingRemark }}</p>
        </div>
        <div v-if="suggestions.length" class="welcome-suggest">
          <div class="welcome-suggest-label">你可以这样问</div>
          <div class="suggest-grid">
            <button
              v-for="q in suggestions.slice(0, suggestLimit)"
              :key="q"
              class="suggest-item"
              @click="send(q)"
            >
              <span class="line-clamp-2">{{ q }}</span>
              <ArrowUp :size="13" class="suggest-arrow" />
            </button>
          </div>
        </div>
      </div>

      <!-- 消息流 -->
      <template v-else>
        <div v-for="msg in list" :key="msg.id" class="row" :class="msg.role">
          <AgentAvatar v-if="msg.role === 'bot'" :avatar="agent.avatar" :size="26" class="row-avatar" />
          <div class="row-main">
            <div class="bubble" :class="[msg.role, { 'bubble-error': msg.status === 'stopped' }]">
              <div v-if="msg.status === 'thinking'" class="typing-dots"><i /><i /><i /></div>
              <div v-else-if="msg.status === 'stopped'" class="stopped">已停止生成</div>
              <template v-else>
                <div
                  v-if="msg.role === 'bot'"
                  class="md"
                  :class="{ caret: msg.status === 'streaming' }"
                  v-html="renderMarkdown(msg.text)"
                />
                <span v-else class="user-text">{{ msg.text }}</span>
              </template>
            </div>

            <!-- 低置信度候选 -->
            <div v-if="msg.meta?.suggestions?.length" class="suggest-list">
              <button
                v-for="s in msg.meta.suggestions"
                :key="s.qaId"
                class="suggest-row"
                @click="send(s.question)"
              >
                <span class="suggest-row-text">{{ s.question }}</span>
                <span class="suggest-row-score">{{ Math.round(s.score * 100) }}%</span>
              </button>
            </div>

            <!-- 关联追问 -->
            <div v-if="msg.status === 'done' && msg.meta?.followUps?.length" class="followups">
              <div class="followups-label">猜你还想问</div>
              <div class="followups-wrap">
                <button
                  v-for="q in msg.meta.followUps"
                  :key="q"
                  class="followup-chip"
                  @click="send(q)"
                >
                  {{ q }}
                </button>
              </div>
            </div>

            <!-- 转人工卡片 -->
            <div v-if="msg.status === 'done' && msg.meta?.transferHuman" class="transfer-card">
              <div class="transfer-icon"><Headphones :size="15" /></div>
              <div class="flex-1 min-w-0">
                <div class="transfer-title">该问题建议人工核实</div>
                <div class="transfer-sub">已记录你的问题，客服会在工作时间内跟进核实。</div>
              </div>
              <button class="btn btn-sm btn-outline" @click="onTransfer">联系人工</button>
            </div>

            <!-- 命中详情（仅编排页调试态展示） -->
            <div v-if="debug && msg.role === 'bot' && msg.meta" class="debug-line">
              <span class="debug-key">命中</span>
              <span class="debug-val">
                {{ msg.meta.matchedQa ? qaLabel(msg.meta.matchedQa.id) : '—' }}
              </span>
              <span class="debug-sep">·</span>
              <span class="debug-type">{{ MATCH_TYPE_LABEL[msg.meta.matchType] || msg.meta.matchType }}</span>
              <span class="debug-sep">·</span>
              <span class="debug-key">得分</span>
              <span class="debug-val">{{ Number(msg.meta.score || 0).toFixed(2) }}</span>
              <template v-if="msg.meta.matchedKeywords?.length">
                <span class="debug-sep">·</span>
                <span class="debug-key">关键词</span>
                <span class="debug-kw">{{ msg.meta.matchedKeywords.join('、') }}</span>
              </template>
            </div>

            <!-- 操作 -->
            <div
              v-if="msg.role === 'bot' && msg.status === 'done' && isPortal"
              class="msg-actions"
            >
              <span class="msg-time">{{ formatTime(msg.at) }}</span>
              <button class="icon-btn" title="复制" @click="copyMessage(msg)">
                <Check v-if="msg.copied" :size="13" />
                <Copy v-else :size="13" />
              </button>
              <button
                class="icon-btn"
                :class="{ 'vote-on': msg.feedback === 1 }"
                title="有帮助"
                @click="vote(msg, 1)"
              >
                <ThumbsUp :size="13" />
              </button>
              <button
                class="icon-btn"
                :class="{ 'vote-off': msg.feedback === -1 }"
                title="没帮助"
                @click="vote(msg, -1)"
              >
                <ThumbsDown :size="13" />
              </button>
              <button
                v-if="msg === list[list.length - 1] && !state.busy"
                class="icon-btn"
                title="重新生成"
                @click="retry"
              >
                <Sparkles :size="13" />
              </button>
            </div>
            <div v-else-if="msg.role === 'bot' && msg.status === 'done' && !isPortal" class="msg-actions">
              <button class="icon-btn" title="复制" @click="copyMessage(msg)">
                <Check v-if="msg.copied" :size="12" />
                <Copy v-else :size="12" />
              </button>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- 输入区 -->
    <div class="composer">
      <div class="composer-box">
        <textarea
          ref="textarea"
          v-model="input"
          class="composer-input scroll-thin"
          rows="1"
          :placeholder="placeholder"
          @input="onInput"
          @keydown="onKeydown"
        />
        <button
          v-if="state.busy"
          class="send-btn send-stop"
          title="停止生成"
          @click="stop"
        >
          <Square :size="14" fill="currentColor" />
        </button>
        <button v-else class="send-btn" :disabled="!input.trim()" title="发送" @click="send()">
          <ArrowUp :size="17" />
        </button>
      </div>
      <div class="composer-hint">
        <span>Enter 发送 · Shift + Enter 换行</span>
        <span class="composer-brand">7×24 在线 · 人工客服 9:00–21:00</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chat {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--chat-canvas);
}
.chat-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 16px 8px;
}
/* 形态变体（展厅宽版 / 悬浮紧凑版）在 src/styles/portal/chat.css，
   那边用 .chat.chat-* 前缀压过这里的 scoped 基础规则。 */

/* 欢迎态 */
.welcome {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 12px 8px 20px;
}
.welcome-name {
  margin: 12px 0 2px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.welcome-desc {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-3);
  max-width: 320px;
}
.opening {
  margin-top: 14px;
  width: 100%;
  max-width: 420px;
  text-align: left;
  background: var(--ui-surface);
  border: 1px solid var(--chat-line);
  border-radius: 10px;
  padding: 10px 12px;
  box-shadow: var(--shadow-sm);
}
.opening-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  color: var(--ui-primary);
  background: var(--primary-soft);
  border-radius: 5px;
  padding: 2px 6px;
  margin-bottom: 6px;
}
.opening p {
  margin: 0;
  font-size: 13px;
  color: var(--text-2);
  line-height: 1.68;
}
.welcome-suggest {
  margin-top: 16px;
  width: 100%;
  max-width: 420px;
  text-align: left;
}
.welcome-suggest-label {
  font-size: 11.5px;
  color: var(--text-3);
  margin-bottom: 7px;
}
.suggest-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 6px;
}
.suggest-item {
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: left;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--ui-surface);
  font-size: 12.5px;
  color: var(--text-2);
  transition: all 0.16s ease;
}
.suggest-item:hover {
  border-color: var(--chat-line);
  background: var(--primary-soft-2);
  color: var(--ui-primary);
}
.suggest-arrow {
  margin-left: auto;
  flex: 0 0 auto;
  transform: rotate(45deg);
  opacity: 0.45;
}
.suggest-item:hover .suggest-arrow {
  opacity: 1;
}

/* 消息 */
.row {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  animation: bubbleIn 0.22s ease;
}
.row.user {
  justify-content: flex-end;
}
.row-avatar {
  margin-top: 2px;
}
.row-main {
  min-width: 0;
  max-width: 86%;
}
.row.user .row-main {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}
.bubble {
  padding: 9px 12px;
  border-radius: 12px;
  font-size: 13.5px;
  line-height: 1.68;
  word-break: break-word;
}
.bubble.bot {
  background: var(--ui-surface);
  border: 1px solid var(--border);
  border-top-left-radius: 4px;
  color: var(--text);
  box-shadow: 0 1px 2px rgba(20, 17, 14, 0.04);
}
.bubble.user {
  background: var(--ui-primary);
  color: var(--ui-on-primary);
  border-bottom-right-radius: 4px;
  box-shadow: 0 4px 12px -8px color-mix(in srgb, var(--ui-primary) 62%, transparent);
}
.bubble-error {
  border-style: dashed;
}
.user-text {
  white-space: pre-wrap;
}
.stopped {
  font-size: 12.5px;
  color: var(--text-3);
}
.msg-actions {
  display: flex;
  align-items: center;
  gap: 1px;
  margin-top: 4px;
  opacity: 0;
  transition: opacity 0.16s ease;
}
.row:hover .msg-actions {
  opacity: 1;
}
.msg-time {
  font-size: 10.5px;
  color: var(--text-3);
  margin-right: 4px;
}
.vote-on {
  color: var(--ui-primary);
  background: var(--primary-soft);
}
.vote-off {
  color: var(--danger);
  background: var(--danger-soft);
}

/* 候选 / 追问 */
.suggest-list {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.suggest-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--ui-surface);
  text-align: left;
  font-size: 12.5px;
  color: var(--text-2);
  transition: all 0.15s ease;
}
.suggest-row:hover {
  border-color: var(--chat-line);
  color: var(--ui-primary);
  background: var(--primary-soft-2);
}
.suggest-row-text {
  flex: 1;
}
.suggest-row-score {
  font-size: 10.5px;
  color: var(--text-3);
  font-variant-numeric: tabular-nums;
}
.followups {
  margin-top: 8px;
}
.followups-label {
  font-size: 10.5px;
  color: var(--text-3);
  margin-bottom: 5px;
}
.followups-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.followup-chip {
  font-size: 12px;
  color: var(--ui-primary);
  background: var(--primary-soft);
  border: 1px solid var(--chat-soft-border);
  border-radius: 99px;
  padding: 3px 10px;
  transition: all 0.15s ease;
}
.followup-chip:hover {
  background: var(--chat-soft-hover);
}

/* 转人工 */
.transfer-card {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--chat-warn-border);
  background: var(--chat-warn-bg);
}
.transfer-icon {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: var(--chat-warn-fill);
  color: var(--warn-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}
.transfer-title {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--chat-warn-deep);
}
.transfer-sub {
  font-size: 11px;
  color: var(--chat-gold);
  margin-top: 1px;
  line-height: 1.5;
}

/* 调试 */
.debug-line {
  margin-top: 5px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  font-family: var(--mono);
  color: var(--chat-meta);
  background: var(--chat-meta-bg);
  border: 1px dashed var(--chat-dash);
  border-radius: 6px;
  padding: 4px 7px;
}
.debug-key {
  color: var(--chat-faint);
}
.debug-val {
  color: var(--chat-ink);
  font-weight: 600;
}
.debug-type {
  color: var(--ui-primary);
}
.debug-kw {
  color: var(--chat-link);
}
.debug-sep {
  color: var(--chat-rule);
}

/* 输入区 */
.composer {
  padding: 10px 16px 12px;
  background: var(--chat-canvas);
  border-top: 1px solid var(--ui-line-soft);
}
.composer-box {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 7px 7px 7px 12px;
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  background: var(--ui-surface);
  box-shadow: var(--shadow-sm);
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.composer-box:focus-within {
  border-color: color-mix(in srgb, var(--ui-primary) 48%, var(--ui-border-strong));
  box-shadow:
    0 0 0 3px color-mix(in srgb, var(--ui-primary) 10%, transparent),
    var(--shadow-sm);
}
.composer-input {
  flex: 1;
  border: none;
  outline: none;
  resize: none;
  font-size: 13.5px;
  line-height: 1.6;
  max-height: 120px;
  padding: 3px 0;
  background: transparent;
}
.composer-input::placeholder {
  color: var(--chat-placeholder);
}
.send-btn {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: var(--ui-primary);
  color: var(--ui-on-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  transition: all 0.16s ease;
}
.send-btn:hover {
  background: var(--primary-hover);
}
.send-btn:disabled {
  background: var(--chat-stop);
  color: var(--chat-placeholder);
  cursor: not-allowed;
}
.send-stop {
  background: var(--chat-fab-open);
}
.send-stop:hover {
  background: var(--chat-fab-open-hover);
}
.composer-hint {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  font-size: 10.5px;
  color: var(--text-3);
}
.composer-brand {
  opacity: 0.85;
}
@media (max-width: 640px) {
  .composer-brand {
    display: none;
  }
  .row-main {
    max-width: 92%;
  }
}

/* 紧凑形态（.chat-widget）同样在 styles/portal/chat.css。 */
</style>
