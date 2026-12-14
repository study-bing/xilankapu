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
  if (!agent.value) return { cls: 'badge-draft', text: '草稿' }
  if (agent.value.status !== 'published') return { cls: 'badge-draft', text: '草稿' }
  if (agent.value.hasUnpublishedChanges) return { cls: 'badge-pending', text: '有未发布更新' }
  return { cls: 'badge-published', text: '已发布' }
})

const savedHint = computed(() => (agent.value ? `已自动保存 · ${timeAgo(agent.value.updatedAt)}` : ''))

function backToList() {
  router.push({ name: 'studio' })
}
</script>

<template>
  <div v-if="!agent" class="missing">
    <div class="missing-art"><Search :size="24" /></div>
    <h3>智能体不存在或已被删除</h3>
    <p>可能已被下架或删除，返回工作空间查看现有智能体。</p>
    <button class="btn btn-primary" @click="backToList">返回工作空间</button>
  </div>

  <div v-else class="editor-shell">
    <!-- 顶栏 -->
    <header class="editor-top">
      <button class="icon-btn back-btn" title="返回工作空间" @click="backToList">
        <ArrowLeft :size="17" />
      </button>
      <AgentAvatar :avatar="agent.avatar" :size="30" />
      <input
        v-model="nameDraft"
        class="name-input"
        maxlength="30"
        @blur="commitName"
        @keydown.enter="$event.target.blur()"
      />
      <span class="badge" :class="statusBadge.cls">
        <span class="badge-dot" />{{ statusBadge.text }}
      </span>
      <span v-if="isPrimary" class="primary-chip"><Star :size="10" />前台客服</span>
      <span class="saved-hint">{{ savedHint }}</span>

      <div class="top-actions">
        <button class="btn btn-sm btn-outline" @click="openPortalPreview">
          <ExternalLink :size="13" />预览前台
        </button>
        <button class="btn btn-sm btn-outline" @click="saveDraft">
          <Save :size="13" />保存
        </button>
        <button class="btn btn-sm btn-primary" @click="publishOpen = true">
          <Rocket :size="13" />发布
        </button>
      </div>
    </header>

    <div class="editor-body">
      <!-- 左栏：人设与回复逻辑 -->
      <section class="col col-left scroll-thin">
        <div class="panel">
          <div class="panel-head">
            <span class="panel-title"><Sparkles :size="14" />人设与回复逻辑</span>
          </div>
          <div class="panel-body space-y-3">
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="field-label !mb-0">人设提示词</label>
                <div class="relative">
                  <button class="mini-link" @click="personaMenu = !personaMenu">
                    <Wand2 :size="12" />模板填入
                  </button>
                  <div v-if="personaMenu" class="persona-menu" @mouseleave="personaMenu = false">
                    <button
                      v-for="t in PERSONA_TEMPLATES"
                      :key="t.name"
                      class="persona-item"
                      @click="applyPersona(t.text)"
                    >
                      <span class="persona-name">{{ t.name }}</span>
                      <span class="persona-desc">{{ t.text.slice(0, 34) }}…</span>
                    </button>
                  </div>
                </div>
              </div>
              <textarea
                v-model="persona"
                class="textarea persona-area scroll-thin"
                placeholder="描述这个智能体的身份、职责与回答边界"
              />
              <p class="field-hint mt-1">人设决定语气与回答边界，会随发布快照一同生效</p>
            </div>

            <div>
              <label class="field-label">回复风格</label>
              <div class="style-grid">
                <button
                  v-for="s in REPLY_STYLES"
                  :key="s.value"
                  class="style-chip"
                  :class="{ active: replyStyle === s.value }"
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

        <div class="panel">
          <div class="panel-head">
            <span class="panel-title"><Info :size="14" />回复引擎参数</span>
            <span class="badge badge-neutral">标准引擎</span>
          </div>
          <div class="panel-body space-y-3">
            <div>
              <label class="field-label">匹配模型</label>
              <select v-model="mockModelName" class="select">
                <option v-for="m in MODEL_OPTIONS" :key="m.value" :value="m.value">{{ m.label }}</option>
              </select>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="field-label !mb-0">匹配阈值</label>
                <span class="value-pill">{{ matchThreshold.toFixed(2) }}</span>
              </div>
              <input v-model.number="matchThreshold" type="range" min="0.2" max="0.8" step="0.01" class="range" />
              <div class="range-scale"><span>0.2 宽松</span><span>0.8 严格</span></div>
              <p class="field-hint mt-1">阈值越低越容易命中；低于阈值但高于 60% 时给出候选问题</p>
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="field-label !mb-0">思考耗时</label>
                <span class="value-pill">{{ simulatedDelayMs }}ms</span>
              </div>
              <input v-model.number="simulatedDelayMs" type="range" min="0" max="1500" step="50" class="range" />
            </div>

            <div class="switch-row">
              <div>
                <div class="switch-title">流式打字机</div>
                <div class="switch-desc">逐字输出回复，可点击停止生成</div>
              </div>
              <button class="switch" :class="{ on: typingEffect }" @click="typingEffect = !typingEffect" />
            </div>
          </div>
        </div>
      </section>

      <!-- 中栏：技能与知识配置 -->
      <section class="col col-mid scroll-thin">
        <div class="panel">
          <button class="panel-head clickable" @click="toggleSection('qa')">
            <span class="panel-title"><BookOpen :size="14" />QA 知识库</span>
            <span class="badge badge-soft">{{ enabledQaCount }}/{{ qaList.length }} 启用</span>
            <ChevronDown :size="15" class="chev" :class="{ folded: !sections.qa }" />
          </button>

          <div v-show="sections.qa" class="panel-body">
            <div class="flex items-center gap-1.5">
              <button class="btn btn-sm btn-primary flex-1" @click="openNewQa">
                <Plus :size="13" />新增问答
              </button>
              <button class="btn btn-sm btn-outline flex-1" @click="importOpen = true">
                <Upload :size="13" />批量导入
              </button>
            </div>

            <div class="qa-search">
              <Search :size="13" />
              <input v-model="qaKeyword" placeholder="搜索问题、关键词或分类" />
              <button v-if="qaKeyword" class="clear-btn" @click="qaKeyword = ''">清除</button>
            </div>

            <div class="qa-list-wrap">
              <div class="qa-list scroll-thin">
                <div
                  v-for="qa in filteredQa"
                  :key="qa.id"
                  class="qa-row"
                  :class="{ disabled: qa.enabled === false }"
                  @click="openEditQa(qa)"
                >
                  <button
                    class="switch shrink-0"
                    :class="{ on: qa.enabled !== false }"
                    @click.stop="toggleQa(qa)"
                  />
                  <div class="flex-1 min-w-0">
                    <div class="qa-q line-clamp-2">{{ qa.question }}</div>
                    <div class="qa-meta">
                      <span class="qa-cat">{{ qa.category }}</span>
                      <span v-if="qa.keywords?.length">{{ qa.keywords.length }} 关键词</span>
                      <span v-if="qa.transferHuman" class="qa-transfer">转人工</span>
                    </div>
                  </div>
                  <div class="qa-actions">
                    <button class="icon-btn" title="编辑" @click.stop="openEditQa(qa)">
                      <PencilLine :size="13" />
                    </button>
                    <button class="icon-btn danger" title="删除" @click.stop="askDeleteQa(qa)">
                      <Trash2 :size="13" />
                    </button>
                  </div>
                </div>

                <div v-if="!filteredQa.length" class="qa-empty">
                  <MessageSquareText :size="20" />
                  <p v-if="qaKeyword">没有匹配「{{ qaKeyword }}」的问答</p>
                  <p v-else>还没有问答，先新增一条或批量导入</p>
                  <button v-if="!qaKeyword" class="btn btn-sm btn-soft mt-2" @click="openNewQa">
                    <Plus :size="12" />新增第一条
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="panel">
          <button class="panel-head clickable" @click="toggleSection('opening')">
            <span class="panel-title"><MessageSquareText :size="14" />开场白与推荐问题</span>
            <span class="badge badge-neutral">{{ suggestedQuestions.length }}/6</span>
            <ChevronDown :size="15" class="chev" :class="{ folded: !sections.opening }" />
          </button>
          <div v-show="sections.opening" class="panel-body space-y-3">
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
              <div class="suggest-list">
                <div v-for="(q, i) in suggestedQuestions" :key="q + i" class="suggest-row">
                  <span class="suggest-index">{{ i + 1 }}</span>
                  <span class="flex-1 min-w-0 truncate text-[12.5px]">{{ q }}</span>
                  <div class="row-actions">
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
                    <button class="icon-btn danger" @click="removeSuggested(i)">
                      <Trash2 :size="12" />
                    </button>
                  </div>
                </div>
              </div>
              <div class="add-row">
                <input
                  v-model="suggestedInput"
                  class="input"
                  placeholder="添加推荐问题，最多 6 条"
                  :disabled="suggestedQuestions.length >= 6"
                  @keydown.enter="addSuggested"
                />
                <button class="btn btn-sm btn-outline" @click="addSuggested">添加</button>
              </div>
            </div>
          </div>
        </div>

        <div class="panel">
          <button class="panel-head clickable" @click="toggleSection('rules')">
            <span class="panel-title"><ShieldAlert :size="14" />兜底与红线规则</span>
            <span class="badge badge-pending">{{ redlineKeywords.length }} 红线</span>
            <ChevronDown :size="15" class="chev" :class="{ folded: !sections.rules }" />
          </button>
          <div v-show="sections.rules" class="panel-body space-y-3">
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
            <div class="switch-row">
              <div>
                <div class="switch-title">红线回复附带转人工卡片</div>
                <div class="switch-desc">建议开启，避免对售后问题做出承诺</div>
              </div>
              <button class="switch" :class="{ on: redlineTransfer }" @click="redlineTransfer = !redlineTransfer" />
            </div>
          </div>
        </div>
      </section>

      <!-- 右栏：预览与调试 -->
      <section class="col col-right">
        <div class="preview-panel">
          <div class="preview-head">
            <div class="flex items-center gap-2 min-w-0">
              <span class="panel-title">预览与调试</span>
              <span class="draft-pill">读取草稿</span>
            </div>
            <div class="flex items-center gap-1">
              <button
                class="debug-toggle"
                :class="{ active: debug }"
                title="显示命中详情"
                @click="debug = !debug"
              >
                <Bug :size="12" />命中详情
              </button>
              <button class="icon-btn" title="清空对话" @click="clearChat">
                <Eraser :size="14" />
              </button>
            </div>
          </div>
          <div class="preview-body">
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
          <div class="preview-foot">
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
.missing {
  height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 4px;
}
.missing-art {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  background: #fff;
  border: 1px solid var(--border);
  color: var(--text-3);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 10px;
}
.missing h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.missing p {
  margin: 4px 0 14px;
  font-size: 12.5px;
  color: var(--text-3);
}

.editor-shell {
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg);
}

/* 顶栏 */
.primary-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 19px;
  padding: 0 7px;
  border-radius: 5px;
  background: rgba(78, 70, 229, 0.1);
  color: var(--primary);
  font-size: 10.5px;
  font-weight: 500;
  flex: 0 0 auto;
}
.editor-top {
  height: 54px;
  flex: 0 0 54px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 14px;
  background: #fff;
  border-bottom: 1px solid var(--border);
  z-index: 10;
}
.back-btn {
  width: 30px;
  height: 30px;
}
.name-input {
  border: 1px solid transparent;
  background: transparent;
  border-radius: 7px;
  height: 30px;
  padding: 0 7px;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  width: 200px;
  outline: none;
  transition: all 0.15s ease;
}
.name-input:hover {
  background: #f5f6f9;
}
.name-input:focus {
  background: #fff;
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(78, 70, 229, 0.1);
}
.saved-hint {
  font-size: 11px;
  color: var(--text-3);
  margin-left: 2px;
}
.top-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 7px;
}

/* 主体三栏 */
.editor-body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 10px;
  padding: 10px 12px 12px;
  overflow-x: auto;
  overflow-y: hidden;
}
.col {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.col-left {
  flex: 0 0 29%;
  min-width: 300px;
  overflow-y: auto;
  padding-right: 2px;
}
.col-mid {
  flex: 1 1 37%;
  min-width: 340px;
  overflow-y: auto;
  padding-right: 2px;
}
.col-right {
  flex: 0 0 34%;
  min-width: 350px;
}

/* 面板 */
.panel {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 11px;
  box-shadow: var(--shadow-sm);
  flex: 0 0 auto;
}
.panel-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 13px;
  border-bottom: 1px solid #f2f4f7;
  width: 100%;
  text-align: left;
}
.panel-head.clickable:hover {
  background: #fafbfc;
}
.panel-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
}
.panel-title svg {
  color: var(--text-3);
}
.chev {
  margin-left: auto;
  color: var(--text-3);
  transition: transform 0.18s ease;
}
.chev.folded {
  transform: rotate(-90deg);
}
.panel-body {
  padding: 12px 13px 13px;
}
.mini-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  color: var(--primary);
  padding: 2px 6px;
  border-radius: 5px;
}
.mini-link:hover {
  background: var(--primary-soft);
}
.persona-menu {
  position: absolute;
  right: 0;
  top: 24px;
  width: 268px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 9px;
  box-shadow: var(--shadow-pop);
  padding: 4px;
  z-index: 30;
}
.persona-item {
  display: flex;
  flex-direction: column;
  gap: 1px;
  width: 100%;
  padding: 7px 8px;
  border-radius: 6px;
  text-align: left;
}
.persona-item:hover {
  background: var(--primary-soft-2);
}
.persona-name {
  font-size: 12px;
  font-weight: 500;
}
.persona-desc {
  font-size: 10.5px;
  color: var(--text-3);
  line-height: 1.5;
}

.persona-area {
  min-height: 132px;
  font-size: 12.5px;
  line-height: 1.72;
}
.style-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 5px;
}
.style-chip {
  height: 30px;
  border-radius: 7px;
  border: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-2);
  background: #fff;
  transition: all 0.15s ease;
}
.style-chip:hover {
  border-color: #c9cdf8;
  color: var(--primary);
}
.style-chip.active {
  background: var(--primary-soft);
  border-color: #c7cdfb;
  color: var(--primary);
  font-weight: 500;
}
.value-pill {
  font-size: 11px;
  font-family: var(--mono);
  color: var(--text-2);
  background: #f4f5f8;
  border-radius: 5px;
  padding: 1px 6px;
  font-variant-numeric: tabular-nums;
}
.range {
  width: 100%;
  height: 4px;
  border-radius: 99px;
  appearance: none;
  background: #e8eaf0;
  accent-color: var(--primary);
  cursor: pointer;
}
.range::-webkit-slider-thumb {
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  border: 2px solid var(--primary);
  box-shadow: 0 1px 3px rgba(16, 24, 40, 0.2);
}
.range-scale {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: var(--text-3);
  margin-top: 3px;
}
.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-2);
}
.switch-title {
  font-size: 12px;
  font-weight: 500;
}
.switch-desc {
  font-size: 10.5px;
  color: var(--text-3);
  margin-top: 1px;
  line-height: 1.5;
}

/* QA 列表 */
.qa-search {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  margin-top: 10px;
  padding: 0 9px;
  border: 1px solid var(--border-strong);
  border-radius: 8px;
  color: var(--text-3);
  background: #fff;
}
.qa-search:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(78, 70, 229, 0.1);
}
.qa-search input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  font-size: 12px;
  background: transparent;
}
.clear-btn {
  font-size: 10.5px;
  color: var(--text-3);
}
.clear-btn:hover {
  color: var(--primary);
}
.qa-list-wrap {
  position: relative;
  margin-top: 8px;
}
.qa-list-wrap::after {
  content: '';
  position: absolute;
  left: 0;
  right: 4px;
  bottom: 0;
  height: 18px;
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0), #fff);
  pointer-events: none;
  border-radius: 0 0 8px 8px;
}
.qa-list {
  max-height: 336px;
  overflow-y: auto;
  margin-right: -4px;
  padding-right: 4px;
  padding-bottom: 6px;
}
.qa-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 8px 8px;
  border-radius: 8px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.14s ease;
}
.qa-row:hover {
  background: #f8f9fb;
  border-color: #eef0f4;
}
.qa-row.disabled {
  opacity: 0.55;
}
.qa-row .switch {
  margin-top: 1px;
  transform: scale(0.9);
  transform-origin: left top;
}
.qa-q {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text);
}
.qa-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 3px;
  font-size: 10.5px;
  color: var(--text-3);
}
.qa-cat {
  background: #f2f4f7;
  border-radius: 4px;
  padding: 0 5px;
  height: 16px;
  display: inline-flex;
  align-items: center;
}
.qa-transfer {
  color: #b45309;
  background: var(--warn-soft);
  border-radius: 4px;
  padding: 0 5px;
  height: 16px;
  display: inline-flex;
  align-items: center;
}
.qa-actions {
  display: flex;
  gap: 1px;
  opacity: 0;
  transition: opacity 0.14s ease;
}
.qa-row:hover .qa-actions {
  opacity: 1;
}
.icon-btn.danger:hover {
  background: var(--danger-soft);
  color: var(--danger);
}
.qa-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 22px 10px;
  color: var(--text-3);
  font-size: 12px;
}
.qa-empty svg {
  margin-bottom: 6px;
  opacity: 0.6;
}

/* 推荐问题 */
.suggest-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.suggest-row {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 6px 5px 8px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: #fff;
}
.suggest-index {
  width: 15px;
  height: 15px;
  border-radius: 4px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 9.5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}
.row-actions {
  display: flex;
  gap: 0;
  opacity: 0;
  transition: opacity 0.14s ease;
}
.suggest-row:hover .row-actions {
  opacity: 1;
}
.row-actions .icon-btn {
  width: 22px;
  height: 22px;
}
.add-row {
  display: flex;
  gap: 6px;
  margin-top: 7px;
}
.add-row .input {
  height: 32px;
  font-size: 12px;
}

/* 预览面板 */
.preview-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 11px;
  overflow: hidden;
  box-shadow: var(--shadow-sm);
}
.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px 8px 13px;
  border-bottom: 1px solid #f2f4f7;
  flex: 0 0 auto;
}
.draft-pill {
  font-size: 10px;
  color: #0b8f6a;
  background: var(--success-soft);
  border-radius: 4px;
  padding: 1px 5px;
}
.debug-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 7px;
  border-radius: 6px;
  border: 1px solid var(--border);
  font-size: 11px;
  color: var(--text-3);
  background: #fff;
  transition: all 0.15s ease;
}
.debug-toggle:hover {
  color: var(--text-2);
}
.debug-toggle.active {
  background: var(--primary-soft);
  border-color: #c7cdfb;
  color: var(--primary);
}
.preview-body {
  flex: 1;
  min-height: 0;
  display: flex;
}
.preview-body > * {
  flex: 1;
  min-height: 0;
}
.preview-foot {
  flex: 0 0 auto;
  padding: 6px 12px;
  font-size: 10.5px;
  color: var(--text-3);
  background: #fafbfc;
  border-top: 1px solid #f2f4f7;
  text-align: center;
}

@media (max-width: 1280px) {
  .col-left {
    flex-basis: 27%;
    min-width: 280px;
  }
  .col-right {
    flex-basis: 33%;
    min-width: 320px;
  }
  .editor-body {
    padding: 8px;
    gap: 8px;
  }
}
</style>
