<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Star,
  BookOpen,
  Bug,
  ChevronDown,
  Eraser,
  ExternalLink,
  Info,
  Plus,
  Rocket,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  ArrowUp,
  ArrowDown,
  PencilLine,
  MessageSquareText
} from 'lucide-vue-next'
import AgentAvatar from '../../components/AgentAvatar.vue'
import ChatWindow from '../../components/ChatWindow.vue'
import QaEditDrawer from '../../components/QaEditDrawer.vue'
import QaImportModal from '../../components/QaImportModal.vue'
import PublishModal from '../../components/PublishModal.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import TagInput from '../../components/TagInput.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import { useAgentStore } from '../../stores/agentStore.js'
import { useToast } from '../../utils/toast.js'
import { timeAgo } from '../../utils/format.js'
import { MODEL_OPTIONS, PERSONA_TEMPLATES, REPLY_STYLES } from '../../data/presets.js'

const route = useRoute()
const router = useRouter()
const store = useAgentStore()
const toast = useToast()

const agentId = computed(() => String(route.params.id || ''))
const agent = computed(() => store.getById(agentId.value))
const draft = computed(() => agent.value?.draftConfig || {})

const nameDraft = ref('')
watch(
  () => agent.value?.name,
  (val) => {
    nameDraft.value = val || ''
  },
  { immediate: true }
)

function commitName() {
  const name = nameDraft.value.trim()
  if (!agent.value) return
  if (!name) {
    nameDraft.value = agent.value.name
    return
  }
  if (name !== agent.value.name) store.updateMeta(agentId.value, { name: name.slice(0, 30) })
}

/* ------------------------------- 配置绑定 ------------------------------- */

const persona = computed({
  get: () => draft.value.persona || '',
  set: (v) => store.updateDraftConfig(agentId.value, { persona: v })
})
const replyStyle = computed({
  get: () => draft.value.replyStyle || 'default',
  set: (v) => store.updateDraftConfig(agentId.value, { replyStyle: v })
})
const mockModelName = computed({
  get: () => {
    const v = draft.value.mockModelName
    return MODEL_OPTIONS.some((m) => m.value === v) ? v : MODEL_OPTIONS[0].value
  },
  set: (v) => store.updateDraftConfig(agentId.value, { mockModelName: v })
})
const matchThreshold = computed({
  get: () => (typeof draft.value.matchThreshold === 'number' ? draft.value.matchThreshold : 0.35),
  set: (v) => store.updateDraftConfig(agentId.value, { matchThreshold: Number(v) })
})
const simulatedDelayMs = computed({
  get: () => (typeof draft.value.simulatedDelayMs === 'number' ? draft.value.simulatedDelayMs : 600),
  set: (v) => store.updateDraftConfig(agentId.value, { simulatedDelayMs: Number(v) })
})
const typingEffect = computed({
  get: () => draft.value.typingEffect !== false,
  set: (v) => store.updateDraftConfig(agentId.value, { typingEffect: v })
})
const openingRemark = computed({
  get: () => draft.value.openingRemark || '',
  set: (v) => store.updateDraftConfig(agentId.value, { openingRemark: v })
})
const fallbackReply = computed({
  get: () => draft.value.fallbackReply || '',
  set: (v) => store.updateDraftConfig(agentId.value, { fallbackReply: v })
})
const redlineReply = computed({
  get: () => draft.value.redlineReply || '',
  set: (v) => store.updateDraftConfig(agentId.value, { redlineReply: v })
})
const redlineKeywords = computed({
  get: () => draft.value.redlineKeywords || [],
  set: (v) => store.updateDraftConfig(agentId.value, { redlineKeywords: v })
})
const redlineTransfer = computed({
  get: () => draft.value.redlineTransferHuman !== false,
  set: (v) => store.updateDraftConfig(agentId.value, { redlineTransferHuman: v })
})

const suggestedQuestions = computed(() => draft.value.suggestedQuestions || [])
const suggestedInput = ref('')

function addSuggested() {
  const text = suggestedInput.value.trim()
  if (!text) return
  if (suggestedQuestions.value.length >= 6) {
    toast.error('推荐问题最多 6 条')
    return
  }
  if (suggestedQuestions.value.includes(text)) {
    toast.info('该问题已存在')
    return
  }
  store.updateDraftConfig(agentId.value, {
    suggestedQuestions: [...suggestedQuestions.value, text]
  })
  suggestedInput.value = ''
}

function removeSuggested(index) {
  const next = [...suggestedQuestions.value]
  next.splice(index, 1)
  store.updateDraftConfig(agentId.value, { suggestedQuestions: next })
}

function moveSuggested(index, offset) {
  const next = [...suggestedQuestions.value]
  const target = index + offset
  if (target < 0 || target >= next.length) return
  ;[next[index], next[target]] = [next[target], next[index]]
  store.updateDraftConfig(agentId.value, { suggestedQuestions: next })
}

/* -------------------------------- QA 列表 -------------------------------- */

const qaKeyword = ref('')
const qaList = computed(() => draft.value.qaList || [])
const enabledQaCount = computed(() => qaList.value.filter((q) => q.enabled !== false).length)
const qaCategories = computed(() => Array.from(new Set(qaList.value.map((q) => q.category).filter(Boolean))))

const filteredQa = computed(() => {
  const kw = qaKeyword.value.trim().toLowerCase()
  if (!kw) return qaList.value
  return qaList.value.filter(
    (q) =>
      q.question.toLowerCase().includes(kw) ||
      (q.category || '').toLowerCase().includes(kw) ||
      (q.keywords || []).some((k) => k.toLowerCase().includes(kw)) ||
      (q.answer || '').toLowerCase().includes(kw)
  )
})

const qaDrawerOpen = ref(false)
const editingQa = ref(null)

function openNewQa() {
  editingQa.value = null
  qaDrawerOpen.value = true
}
function openEditQa(qa) {
  editingQa.value = qa
  qaDrawerOpen.value = true
}
function onQaSaved(item) {
  if (editingQa.value) {
    store.updateQa(agentId.value, item.id, item)
    toast.success('问答已更新')
  } else {
    store.addQa(agentId.value, item)
    toast.success('已添加到知识库')
  }
  editingQa.value = null
}
function toggleQa(qa) {
  store.updateQa(agentId.value, qa.id, { enabled: qa.enabled === false })
}

const deleteState = ref({ open: false, qaId: '' })
function askDeleteQa(qa) {
  deleteState.value = { open: true, qaId: qa.id }
}
function confirmDeleteQa() {
  store.removeQa(agentId.value, deleteState.value.qaId)
  deleteState.value = { open: false, qaId: '' }
  toast.success('已删除该条问答')
}

const importOpen = ref(false)
function onImport({ items, mode }) {
  store.importQa(agentId.value, items, mode)
}

/* ------------------------------- 折叠面板 ------------------------------- */

const sections = reactive({ qa: true, opening: true, rules: true })
function toggleSection(key) {
  sections[key] = !sections[key]
}

const personaMenu = ref(false)
function applyPersona(text) {
  persona.value = text
  personaMenu.value = false
  toast.success('人设模板已填入')
}

/* -------------------------------- 调试区 -------------------------------- */

const debug = ref(false)
const chatMessages = ref([])
const chatKey = ref(0)

function clearChat() {
  chatMessages.value = []
  chatKey.value += 1
}

function onTransfer() {
  toast.info('已标记转接人工，客服会在工作时间内跟进')
}

/* -------------------------------- 顶栏动作 ------------------------------- */

const publishOpen = ref(false)

function saveDraft() {
  store.saveNow()
  toast.success('草稿已保存')
}

function openPortalPreview() {
  if (!agent.value) return
  if (agent.value.status !== 'published') {
    toast.info('尚未发布，前台暂不可访问。可先点击「发布」')
    return
  }
  const { href } = router.resolve({ name: 'portal', query: { agent: agent.value.id, open: '1' } })
  window.open(`${window.location.origin}${window.location.pathname}${href}`, '_blank')
}

const isPrimary = computed(
  () => agent.value?.status === 'published' && store.primaryAgentId === agent.value.id
)

const statusBadge = computed(() => {
  if (!agent.value || agent.value.status !== 'published') return { tone: 'neutral', text: '草稿' }
  if (agent.value.hasUnpublishedChanges) return { tone: 'warn', text: '有未发布更新' }
  return { tone: 'success', text: '已发布' }
})

const savedHint = computed(() => (agent.value ? `已自动保存 · ${timeAgo(agent.value.updatedAt)}` : ''))

function backToList() {
  router.push({ name: 'studio' })
}
</script>

<template>
  <div v-if="!agent" class="studio-root flex h-screen flex-col items-center justify-center gap-1 text-center" data-theme="studio">
    <div class="mb-2.5 flex h-16 w-16 items-center justify-center rounded-2xl border border-ui-border bg-ui-surface text-ui-text-3"><Search :size="24" /></div>
    <h3 class="m-0 text-[15px] font-semibold">智能体不存在或已被删除</h3>
    <p class="mt-1 mb-3.5 text-[12.5px] text-ui-text-3">可能已被下架或删除，返回工作空间查看现有智能体。</p>
    <UiButton variant="primary" @click="backToList">返回工作空间</UiButton>
  </div>

  <div v-else class="studio-root flex h-screen flex-col overflow-hidden bg-ui-bg" data-theme="studio">
    <header class="editor-topbar z-10 flex h-[58px] shrink-0 items-center gap-[9px] px-3.5">
      <button class="topbar-back" title="返回工作空间" type="button" @click="backToList">
        <ArrowLeft :size="15" />
        <span>返回工作空间</span>
      </button>
      <span class="topbar-divider" aria-hidden="true" />
      <AgentAvatar :avatar="agent.avatar" :size="30" />
      <input
        v-model="nameDraft"
        class="topbar-name"
        maxlength="30"
        @blur="commitName"
        @keydown.enter="$event.target.blur()"
      />
      <UiBadge :tone="statusBadge.tone" dot>{{ statusBadge.text }}</UiBadge>
      <span v-if="isPrimary" class="topbar-primary"><Star :size="10" />前台客服</span>
      <span class="topbar-hint">{{ savedHint }}</span>

      <div class="ml-auto flex shrink-0 items-center gap-[7px]">
        <button type="button" class="topbar-action" @click="openPortalPreview">
          <ExternalLink :size="13" />展厅预览
        </button>
        <button type="button" class="topbar-action" @click="saveDraft">
          <Save :size="13" />保存
        </button>
        <button type="button" class="topbar-action is-primary" @click="publishOpen = true">
          <Rocket :size="13" />发布
        </button>
      </div>
    </header>

    <div class="flex min-h-0 flex-1 gap-2.5 overflow-x-auto overflow-y-hidden px-3 pt-2.5 pb-3">
      <section class="scroll-thin flex w-[29%] min-w-[300px] shrink-0 flex-col gap-2.5 overflow-y-auto pr-0.5 max-[1280px]:w-[27%] max-[1280px]:min-w-[280px]">
        <div class="editor-card">
          <div class="flex w-full items-center gap-2 border-b border-[var(--ui-line-soft)] px-[13px] py-[11px] text-left">
            <span class="inline-flex items-center gap-1.5 text-[12.5px] font-semibold whitespace-nowrap text-ui-text [&_svg]:text-[var(--a-gold-ink)]"><Sparkles :size="14" />人设与回复逻辑</span>
          </div>
          <div class="space-y-3 px-[13px] pt-3 pb-[13px]">
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="field-label !mb-0">人设提示词</label>
                <div class="relative">
                  <button class="inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5 text-[11.5px] text-ui-primary hover:bg-ui-primary-soft" @click="personaMenu = !personaMenu">
                    <Wand2 :size="12" />模板填入
                  </button>
                  <div v-if="personaMenu" class="absolute top-6 right-0 z-30 w-[268px] rounded-[9px] border border-ui-border bg-ui-surface p-1 shadow-[var(--shadow-pop)]" @mouseleave="personaMenu = false">
                    <button
                      v-for="t in PERSONA_TEMPLATES"
                      :key="t.name"
                      class="flex w-full flex-col gap-px rounded-md px-2 py-[7px] text-left hover:bg-[var(--primary-soft-2)]"
                      @click="applyPersona(t.text)"
                    >
                      <span class="text-[12px] font-medium">{{ t.name }}</span>
                      <span class="text-[10.5px] leading-normal text-ui-text-3">{{ t.text.slice(0, 34) }}…</span>
                    </button>
                  </div>
                </div>
              </div>
              <textarea
                v-model="persona"
                class="textarea scroll-thin min-h-[132px] text-[12.5px] leading-[1.72]"
                placeholder="描述这个智能体的身份、职责与回答边界"
              />
              <p class="field-hint mt-1">人设决定语气与回答边界，会随发布快照一同生效</p>
            </div>

            <div>
              <label class="field-label">回复风格</label>
              <div class="grid grid-cols-2 gap-[5px]">
                <button
                  v-for="s in REPLY_STYLES"
                  :key="s.value"
                  class="h-[30px] rounded-[7px] border border-ui-border bg-ui-surface text-[12px] text-ui-text-2 transition hover:border-[var(--chat-line)] hover:text-ui-primary"
                  :class="{ 'border-[var(--chat-line-strong)] bg-ui-primary-soft font-medium text-ui-primary': replyStyle === s.value }"
                  @click="replyStyle = s.value"
                >
                  {{ s.label }}
                </button>
              </div>
              <p class="field-hint mt-1">
                {{ REPLY_STYLES.find((s) => s.value === replyStyle)?.desc }}
              </p>
            </div>
          </div>
        </div>

        <div class="editor-card">
          <div class="flex w-full items-center gap-2 border-b border-[var(--ui-line-soft)] px-[13px] py-[11px] text-left">
            <span class="inline-flex items-center gap-1.5 text-[12.5px] font-semibold whitespace-nowrap text-ui-text [&_svg]:text-[var(--a-gold-ink)]"><Info :size="14" />回复引擎参数</span>
            <span class="ml-auto"><UiBadge tone="neutral">标准引擎</UiBadge></span>
          </div>
          <div class="space-y-3 px-[13px] pt-3 pb-[13px]">
            <div>
              <label class="field-label">匹配模型</label>
              <select v-model="mockModelName" class="select">
                <option v-for="m in MODEL_OPTIONS" :key="m.value" :value="m.value">{{ m.label }}</option>
              </select>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="field-label !mb-0">匹配阈值</label>
                <span class="rounded-[5px] bg-[var(--ui-line-soft)] px-1.5 py-px font-mono text-[11px] text-ui-text-2 tabular-nums">{{ matchThreshold.toFixed(2) }}</span>
              </div>
              <input v-model.number="matchThreshold" type="range" min="0.2" max="0.8" step="0.01" class="range" />
              <div class="mt-[3px] flex justify-between text-[10px] text-ui-text-3"><span>0.2 宽松</span><span>0.8 严格</span></div>
              <p class="field-hint mt-1">阈值越低越容易命中；低于阈值但高于 60% 时给出候选问题</p>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="field-label !mb-0">思考耗时</label>
                <span class="rounded-[5px] bg-[var(--ui-line-soft)] px-1.5 py-px font-mono text-[11px] text-ui-text-2 tabular-nums">{{ simulatedDelayMs }}ms</span>
              </div>
              <input v-model.number="simulatedDelayMs" type="range" min="0" max="1500" step="50" class="range" />
            </div>

            <div class="flex items-center justify-between gap-2.5 rounded-lg border border-ui-border bg-ui-surface-2 px-2.5 py-2">
              <div>
                <div class="text-[12px] font-medium">流式打字机</div>
                <div class="mt-px text-[10.5px] leading-normal text-ui-text-3">逐字输出回复，可点击停止生成</div>
              </div>
              <button class="switch" :class="{ on: typingEffect }" @click="typingEffect = !typingEffect" />
            </div>
          </div>
        </div>
      </section>

      <!-- 中栏：技能与知识配置 -->
      <section class="scroll-thin flex min-w-[340px] flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
        <div class="editor-card">
          <button class="flex w-full items-center gap-2 border-b border-[var(--ui-line-soft)] px-[13px] py-[11px] text-left hover:bg-ui-surface-2" @click="toggleSection('qa')">
            <span class="inline-flex items-center gap-1.5 text-[12.5px] font-semibold whitespace-nowrap text-ui-text [&_svg]:text-[var(--a-gold-ink)]"><BookOpen :size="14" />QA 知识库</span>
            <UiBadge tone="primary">{{ enabledQaCount }}/{{ qaList.length }} 启用</UiBadge>
            <ChevronDown :size="15" class="ml-auto text-ui-text-3 transition-transform" :class="{ '-rotate-90': !sections.qa }" />
          </button>

          <div v-show="sections.qa" class="px-[13px] pt-3 pb-[13px]">
            <div class="flex items-center gap-1.5">
              <UiButton class="flex-1" size="sm" variant="primary" @click="openNewQa">
                <Plus :size="13" />新增问答
              </UiButton>
              <UiButton class="flex-1" size="sm" @click="importOpen = true">
                <Upload :size="13" />批量导入
              </UiButton>
            </div>

            <div class="qa-search mt-2.5 flex h-8 items-center gap-1.5 rounded-lg border border-ui-border-strong bg-ui-surface px-[9px] text-ui-text-3">
              <Search :size="13" />
              <input v-model="qaKeyword" class="min-w-0 flex-1 border-0 bg-transparent text-[12px] outline-none" placeholder="搜索问题、关键词或分类" />
              <button v-if="qaKeyword" class="text-[10.5px] text-ui-text-3 hover:text-ui-primary" type="button" @click="qaKeyword = ''">清除</button>
            </div>

            <div class="qa-fade mt-2">
              <div class="scroll-thin max-h-[336px] overflow-y-auto pr-1 pb-1.5">
                <div
                  v-for="qa in filteredQa"
                  :key="qa.id"
                  class="qa-item group flex cursor-pointer items-start gap-[9px] rounded-lg px-2 py-2 transition"
                  :class="{ 'opacity-55': qa.enabled === false }"
                  @click="openEditQa(qa)"
                >
                  <button
                    class="switch mt-px origin-top-left shrink-0 scale-90"
                    :class="{ on: qa.enabled !== false }"
                    @click.stop="toggleQa(qa)"
                  />
                  <div class="flex-1 min-w-0">
                    <div class="line-clamp-2 text-[12.5px] leading-normal">{{ qa.question }}</div>
                    <div class="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-ui-text-3">
                      <span class="rounded bg-[var(--ui-line-soft)] px-1 text-ui-text-2">{{ qa.category }}</span>
                      <span v-if="qa.keywords?.length">{{ qa.keywords.length }} 关键词</span>
                      <span v-if="qa.transferHuman" class="text-[var(--warn-ink)]">转人工</span>
                    </div>
                  </div>
                  <div class="flex opacity-0 group-hover:opacity-100">
                    <button class="icon-btn" title="编辑" @click.stop="openEditQa(qa)">
                      <PencilLine :size="13" />
                    </button>
                    <button class="icon-btn hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]" title="删除" type="button" @click.stop="askDeleteQa(qa)">
                      <Trash2 :size="13" />
                    </button>
                  </div>
                </div>

                <div v-if="!filteredQa.length" class="flex flex-col items-center px-2.5 py-[22px] text-center text-[12px] text-ui-text-3 [&_svg]:mb-1.5 [&_svg]:opacity-60">
                  <MessageSquareText :size="20" />
                  <p v-if="qaKeyword">没有匹配「{{ qaKeyword }}」的问答</p>
                  <p v-else>还没有问答，先新增一条或批量导入</p>
                  <button v-if="!qaKeyword" class="mt-2 inline-flex h-[30px] items-center gap-1 rounded-[7px] bg-ui-primary-soft px-2.5 text-[12.5px] text-ui-primary" type="button" @click="openNewQa">
                    <Plus :size="12" />新增第一条
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="editor-card">
          <button class="flex w-full items-center gap-2 border-b border-[var(--ui-line-soft)] px-[13px] py-[11px] text-left hover:bg-ui-surface-2" @click="toggleSection('opening')">
            <span class="inline-flex items-center gap-1.5 text-[12.5px] font-semibold whitespace-nowrap text-ui-text [&_svg]:text-[var(--a-gold-ink)]"><MessageSquareText :size="14" />开场白与推荐问题</span>
            <UiBadge tone="neutral">{{ suggestedQuestions.length }}/6</UiBadge>
            <ChevronDown :size="15" class="ml-auto text-ui-text-3 transition-transform" :class="{ '-rotate-90': !sections.opening }" />
          </button>
          <div v-show="sections.opening" class="space-y-3 px-[13px] pt-3 pb-[13px]">
            <div>
              <label class="field-label">开场白文案</label>
              <textarea
                v-model="openingRemark"
                class="textarea"
                rows="3"
                placeholder="用户进入对话页时看到的第一句话"
                style="min-height: 72px"
              />
            </div>
            <div>
              <label class="field-label">预置推荐问题</label>
              <div class="flex flex-col gap-1">
                <div v-for="(q, i) in suggestedQuestions" :key="q + i" class="group flex items-center gap-[7px] rounded-[7px] border border-ui-border bg-ui-surface py-[5px] pr-1.5 pl-2">
                  <span class="inline-flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded bg-ui-primary-soft text-[9.5px] text-ui-primary">{{ i + 1 }}</span>
                  <span class="flex-1 min-w-0 truncate text-[12.5px]">{{ q }}</span>
                  <div class="flex opacity-0 transition group-hover:opacity-100">
                    <button class="icon-btn" :disabled="i === 0" @click="moveSuggested(i, -1)">
                      <ArrowUp :size="12" />
                    </button>
                    <button
                      class="icon-btn"
                      :disabled="i === suggestedQuestions.length - 1"
                      @click="moveSuggested(i, 1)"
                    >
                      <ArrowDown :size="12" />
                    </button>
                    <button class="icon-btn h-[22px] w-[22px] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]" type="button" @click="removeSuggested(i)">
                      <Trash2 :size="12" />
                    </button>
                  </div>
                </div>
              </div>
              <div class="mt-[7px] flex gap-1.5">
                <input
                  v-model="suggestedInput"
                  class="input h-8 text-[12px]"
                  placeholder="添加推荐问题，最多 6 条"
                  :disabled="suggestedQuestions.length >= 6"
                  @keydown.enter="addSuggested"
                />
                <UiButton size="sm" @click="addSuggested">添加</UiButton>
              </div>
            </div>
          </div>
        </div>

        <div class="editor-card">
          <button class="flex w-full items-center gap-2 border-b border-[var(--ui-line-soft)] px-[13px] py-[11px] text-left hover:bg-ui-surface-2" @click="toggleSection('rules')">
            <span class="inline-flex items-center gap-1.5 text-[12.5px] font-semibold whitespace-nowrap text-ui-text [&_svg]:text-[var(--a-gold-ink)]"><ShieldAlert :size="14" />兜底与红线规则</span>
            <UiBadge tone="warn">{{ redlineKeywords.length }} 红线</UiBadge>
            <ChevronDown :size="15" class="ml-auto text-ui-text-3 transition-transform" :class="{ '-rotate-90': !sections.rules }" />
          </button>
          <div v-show="sections.rules" class="space-y-3 px-[13px] pt-3 pb-[13px]">
            <div>
              <label class="field-label">未命中兜底回复</label>
              <textarea
                v-model="fallbackReply"
                class="textarea"
                rows="3"
                placeholder="所有问答都未命中时返回的话术"
                style="min-height: 68px"
              />
            </div>
            <div>
              <label class="field-label">红线关键词</label>
              <TagInput v-model="redlineKeywords" tone="danger" placeholder="如：投诉、退款、转人工" />
              <p class="field-hint mt-1">命中任一关键词将直接返回下方红线话术，优先级高于 QA 匹配</p>
            </div>
            <div>
              <label class="field-label">红线回复文案</label>
              <textarea
                v-model="redlineReply"
                class="textarea"
                rows="2"
                style="min-height: 58px"
              />
            </div>
            <div class="flex items-center justify-between gap-2.5 rounded-lg border border-ui-border bg-ui-surface-2 px-2.5 py-2">
              <div>
                <div class="text-[12px] font-medium">红线回复附带转人工卡片</div>
                <div class="mt-px text-[10.5px] leading-normal text-ui-text-3">建议开启，避免对售后问题做出承诺</div>
              </div>
              <button class="switch" :class="{ on: redlineTransfer }" @click="redlineTransfer = !redlineTransfer" />
            </div>
          </div>
        </div>
      </section>

      <!-- 右栏：预览与调试 -->
      <section class="flex w-[34%] min-w-[350px] shrink-0 flex-col max-[1280px]:w-[33%] max-[1280px]:min-w-[320px]">
        <div class="editor-card flex min-h-0 flex-1 flex-col overflow-hidden">
          <div class="preview-head flex shrink-0 items-center justify-between gap-2 border-b border-[var(--ui-line-soft)] py-2 pr-2.5 pl-[13px]">
            <div class="flex min-w-0 items-center gap-2">
              <span class="text-[12.5px] font-semibold whitespace-nowrap text-ui-text">预览与调试</span>
              <span class="rounded bg-[var(--success-soft)] px-[5px] py-px text-[10px] text-[var(--success-ink)]">读取草稿</span>
            </div>
            <div class="flex items-center gap-1">
              <button
                class="inline-flex h-6 items-center gap-1 rounded-md border border-ui-border bg-ui-surface px-[7px] text-[11px] text-ui-text-3 transition hover:text-ui-text-2"
                :class="{ 'border-[var(--chat-line-strong)] bg-ui-primary-soft text-ui-primary': debug }"
                title="显示命中详情"
                type="button"
                @click="debug = !debug"
              >
                <Bug :size="12" />命中详情
              </button>
              <button class="icon-btn" title="清空对话" @click="clearChat">
                <Eraser :size="14" />
              </button>
            </div>
          </div>
          <div class="flex min-h-0 flex-1 [&>*]:min-h-0 [&>*]:flex-1">
            <ChatWindow
              :key="chatKey"
              :agent="{ name: agent.name, avatar: agent.avatar, description: agent.description }"
              :config="draft"
              v-model:messages="chatMessages"
              :debug="debug"
              variant="studio"
              placeholder="输入问题，实时预览草稿效果"
              @transfer="onTransfer"
            />
          </div>
          <div class="shrink-0 border-t border-[var(--ui-line-soft)] bg-ui-surface-2 px-3 py-1.5 text-center text-[10.5px] text-ui-text-3">
            修改立即生效，无需发布 · 未发布内容不会影响前台
          </div>
        </div>
      </section>
    </div>

    <QaEditDrawer
      v-model="qaDrawerOpen"
      :qa="editingQa"
      :categories="qaCategories"
      :next-index="editingQa ? qaList.findIndex((q) => q.id === editingQa.id) + 1 : qaList.length + 1"
      @saved="onQaSaved"
    />
    <QaImportModal v-model="importOpen" @import="onImport" />
    <PublishModal v-model="publishOpen" :agent="agent" />
    <ConfirmDialog
      v-model="deleteState.open"
      title="删除问答"
      message="删除后该条问答将从草稿中移除，前台发布版不受影响，直到再次发布。"
      confirm-text="确认删除"
      danger
      @confirm="confirmDeleteQa"
    />
  </div>
</template>

<style scoped>
.editor-topbar {
  background:
    radial-gradient(
      120% 180% at 12% 0%,
      color-mix(in srgb, var(--studio-top-gold) 12%, transparent),
      transparent 56%
    ),
    var(--studio-top-bg);
  color: var(--studio-top-text);
  border-bottom: 1px solid var(--studio-top-line);
  box-shadow: 0 10px 28px -22px rgba(0, 0, 0, 0.7);
}
.topbar-back {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--studio-top-border);
  border-radius: 8px;
  background: var(--studio-top-surface);
  color: var(--studio-top-text);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}
.topbar-back:hover {
  background: var(--studio-top-surface-hover);
  border-color: color-mix(in srgb, var(--studio-top-gold) 48%, var(--studio-top-border));
  color: var(--studio-top-gold);
}
.topbar-divider {
  flex: 0 0 auto;
  width: 1px;
  height: 20px;
  background: var(--studio-top-border);
}
.topbar-name {
  width: 200px;
  height: 30px;
  padding: 0 8px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: var(--studio-top-text);
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  outline: none;
  transition: background 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.topbar-name:hover {
  background: var(--studio-top-surface);
  border-color: var(--studio-top-border);
}
.topbar-name:focus {
  background: var(--studio-top-surface);
  border-color: color-mix(in srgb, var(--studio-top-gold) 72%, transparent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--studio-top-gold) 18%, transparent);
}
.topbar-primary {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 21px;
  padding: 0 7px;
  border: 1px solid color-mix(in srgb, var(--studio-top-gold) 42%, transparent);
  border-radius: 6px;
  background: var(--studio-top-gold-soft);
  color: var(--studio-top-gold);
  font-size: 10.5px;
  font-weight: 600;
  white-space: nowrap;
}
.topbar-hint {
  margin-left: 2px;
  color: var(--studio-top-muted);
  font-size: 11px;
  white-space: nowrap;
}
.topbar-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border: 1px solid var(--studio-top-border);
  border-radius: 8px;
  background: var(--studio-top-surface);
  color: var(--studio-top-text);
  font-size: 12.5px;
  font-weight: 500;
  white-space: nowrap;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease,
    transform 0.16s ease;
}
.topbar-action:hover {
  background: var(--studio-top-surface-hover);
  border-color: color-mix(in srgb, var(--studio-top-gold) 48%, var(--studio-top-border));
  color: var(--studio-top-gold);
}
.topbar-action:active {
  transform: translateY(0.5px);
}
.topbar-action.is-primary {
  border-color: color-mix(in srgb, var(--studio-top-gold) 55%, transparent);
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--ui-primary) 82%, var(--studio-top-gold)) 0%,
    var(--ui-primary) 100%
  );
  color: var(--ui-on-primary);
  box-shadow:
    0 6px 16px -10px rgba(0, 0, 0, 0.7),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.topbar-action.is-primary:hover {
  border-color: var(--studio-top-gold);
  background: var(--ui-primary-hover);
  color: var(--ui-on-primary);
}
.editor-topbar :deep(.ui-badge) {
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
}
.topbar-back:focus-visible,
.topbar-name:focus-visible,
.topbar-action:focus-visible {
  outline: 2px solid var(--studio-top-gold);
  outline-offset: 2px;
}
.editor-card {
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: 11px;
  box-shadow: var(--shadow-sm);
}
.preview-head {
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--a-gold-soft) 68%, var(--ui-surface)) 0%,
    var(--ui-surface) 100%
  );
}
.qa-search {
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.qa-search input::placeholder {
  color: var(--ui-placeholder);
}
.qa-search:focus-within {
  border-color: var(--ui-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ui-primary) 12%, transparent);
}
.qa-item {
  border: 1px solid transparent;
}
.qa-item:hover {
  border-color: color-mix(in srgb, var(--a-gold) 38%, var(--ui-border));
  background: var(--ui-hover);
}
.range {
  width: 100%;
  height: 4px;
  border-radius: 99px;
  appearance: none;
  background: color-mix(in srgb, var(--ui-primary) 16%, var(--ui-line-soft));
  accent-color: var(--ui-primary);
  cursor: pointer;
}
.range::-webkit-slider-thumb {
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--ui-surface);
  border: 2px solid var(--ui-primary);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--ui-text) 22%, transparent);
}
.qa-fade { position: relative; }
.qa-fade::after {
  content: '';
  position: absolute;
  left: 0;
  right: 4px;
  bottom: 0;
  height: 18px;
  pointer-events: none;
  background: linear-gradient(to bottom, transparent, var(--ui-surface));
}
@media (max-width: 1080px) {
  .topbar-hint {
    display: none;
  }
}
</style>
