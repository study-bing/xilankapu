<script setup>
import { computed, ref, watch } from 'vue'
import { Check, CheckCircle2, Copy, ExternalLink, Globe2, ShieldCheck } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import BaseModal from './BaseModal.vue'
import UiButton from './ui/UiButton.vue'
import AgentAvatar from './AgentAvatar.vue'
import { useAgentStore } from '../stores/agentStore.js'
import { useToast } from '../utils/toast.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  agent: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue', 'published'])

const store = useAgentStore()
const router = useRouter()
const toast = useToast()

const note = ref('')
const channel = ref(true)
const step = ref('form')
const copied = ref(false)
const publishedAgent = ref(null)

const config = computed(() => props.agent?.draftConfig || {})
const enabledCount = computed(() => (config.value.qaList || []).filter((q) => q.enabled !== false).length)
const totalCount = computed(() => (config.value.qaList || []).length)
const hasOpening = computed(() => !!String(config.value.openingRemark || '').trim())
const suggestCount = computed(() => (config.value.suggestedQuestions || []).filter(Boolean).length)
const redlineCount = computed(() => (config.value.redlineKeywords || []).length)
const nextVersion = computed(() => (props.agent?.version || 0) + 1)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    step.value = 'form'
    note.value = ''
    channel.value = true
    copied.value = false
    publishedAgent.value = null
  }
)

const shareUrl = computed(() => {
  const id = publishedAgent.value?.id || props.agent?.id
  if (!id) return ''
  const { href } = router.resolve({ name: 'portal', query: { agent: id, open: '1' } })
  return `${window.location.origin}${window.location.pathname}${href}`
})

function confirm() {
  if (!props.agent) return
  const result = store.publishAgent(props.agent.id, {
    note: note.value.trim(),
    channels: channel.value ? ['portal'] : []
  })
  publishedAgent.value = result
  step.value = 'done'
  emit('published', result)
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    copied.value = true
    toast.success('独立访问链接已复制')
    setTimeout(() => {
      copied.value = false
    }, 1800)
  } catch (e) {
    toast.error('复制失败，请手动复制')
  }
}

function openPortal() {
  window.open(shareUrl.value, '_blank')
  emit('update:modelValue', false)
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :title="step === 'form' ? '发布智能体' : '发布成功'"
    :subtitle="step === 'form' ? '确认发布内容，发布后前台立即生效' : '前台客服已同步最新配置'"
    :width="520"
    :close-on-mask="step === 'form'"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template v-if="step === 'form'">
      <div v-if="agent" class="space-y-4">
        <div class="agent-card">
          <AgentAvatar :avatar="agent.avatar" :size="42" />
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="font-medium text-[13.5px] truncate">{{ agent.name }}</span>
              <span class="badge badge-neutral">{{ agent.category }}</span>
            </div>
            <p class="text-[11.5px] text-[var(--text-3)] mt-0.5 line-clamp-1">
              {{ agent.description || '暂无简介' }}
            </p>
          </div>
          <span class="badge badge-soft">V{{ nextVersion }}</span>
        </div>

        <div>
          <div class="field-label">待发布内容</div>
          <div class="summary-grid">
            <div class="summary-item">
              <span class="summary-num">{{ enabledCount }}<span class="summary-unit">/{{ totalCount }}</span></span>
              <span class="summary-label">启用问答</span>
            </div>
            <div class="summary-item">
              <span class="summary-num">{{ hasOpening ? '已配置' : '未配置' }}</span>
              <span class="summary-label">开场白</span>
            </div>
            <div class="summary-item">
              <span class="summary-num">{{ suggestCount }}</span>
              <span class="summary-label">推荐问题</span>
            </div>
            <div class="summary-item">
              <span class="summary-num">{{ redlineCount }}</span>
              <span class="summary-label">红线关键词</span>
            </div>
          </div>
        </div>

        <div>
          <div class="field-label">发布渠道</div>
          <label class="channel" :class="{ active: channel }">
            <input v-model="channel" type="checkbox" class="hidden" />
            <span class="channel-check" :class="{ on: channel }">
              <Check v-if="channel" :size="11" />
            </span>
            <Globe2 :size="15" class="text-[var(--ui-primary)]" />
            <span class="flex-1">
              <span class="block text-[12.5px] font-medium">发布到前台站点</span>
              <span class="block text-[11px] text-[var(--text-3)]">访客可从页面右下角唤起对话</span>
            </span>
          </label>
        </div>

        <div>
          <label class="field-label">版本备注</label>
          <input
            v-model="note"
            class="input"
            maxlength="60"
            placeholder="选填，例如：V1.2 新增配件补发问答"
          />
        </div>

        <div class="tip">
          <ShieldCheck :size="14" class="shrink-0 text-[var(--success-ink)]" />
          <span>发布将生成只读快照，后续修改需再次发布才会同步到前台。</span>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="done">
        <div class="done-icon"><CheckCircle2 :size="30" /></div>
        <h4 class="done-title">「{{ publishedAgent?.name }}」已发布</h4>
        <p class="done-sub">
          版本 V{{ publishedAgent?.version }} · 共 {{ (publishedAgent?.publishedConfig?.qaList || []).filter((q) => q.enabled !== false).length }} 条启用问答
        </p>

        <div class="link-box">
          <span class="link-text">{{ shareUrl }}</span>
          <button class="icon-btn" :title="copied ? '已复制' : '复制链接'" @click="copyLink">
            <Check v-if="copied" :size="14" class="text-[var(--success)]" />
            <Copy v-else :size="14" />
          </button>
        </div>

        <div class="flex items-center justify-center gap-2 w-full mt-1">
          <UiButton @click="emit('update:modelValue', false)">留在工作台</UiButton>
          <UiButton variant="primary" @click="openPortal">
            <ExternalLink :size="14" />立即前往前台体验
          </UiButton>
        </div>
      </div>
    </template>

    <template v-if="step === 'form'" #footer>
      <UiButton variant="ghost" @click="emit('update:modelValue', false)">取消</UiButton>
      <UiButton variant="primary" @click="confirm">确认发布</UiButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.agent-card {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface-2);
}
.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}
.summary-item {
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 9px 10px;
  background: var(--ui-surface);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.summary-num {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
}
.summary-unit {
  font-size: 12.5px;
  font-weight: 400;
  color: var(--text-3);
  margin-left: 1px;
}
.summary-label {
  font-size: 12.5px;
  color: var(--text-3);
}
.channel {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 11px;
  border: 1px solid var(--border);
  border-radius: 9px;
  cursor: pointer;
  transition: all 0.15s ease;
}
.channel.active {
  border-color: color-mix(in srgb, var(--ui-primary) 38%, var(--a-gold-line));
  background: var(--ui-primary-soft);
}
.channel-check {
  width: 16px;
  height: 16px;
  border-radius: 4px;
  border: 1.5px solid var(--border-strong);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ui-on-primary, #fff);
  flex: 0 0 auto;
}
.channel-check.on {
  background: var(--ui-primary);
  border-color: var(--ui-primary);
}
.tip {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 13px;
  color: var(--text-2);
  background: var(--success-soft);
  border-radius: 8px;
  padding: 8px 10px;
  line-height: 1.6;
}
.done {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 8px 0 4px;
}
.done-icon {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: var(--success-soft);
  color: var(--success-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 12px;
}
.done-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}
.done-sub {
  margin: 4px 0 16px;
  font-size: 13.5px;
  color: var(--text-3);
}
.link-box {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-2);
  margin-bottom: 14px;
}
.link-text {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--text-2);
  font-family: var(--mono);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
}
</style>
