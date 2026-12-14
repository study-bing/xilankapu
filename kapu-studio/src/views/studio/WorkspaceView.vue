<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowUpRight,
  BookOpen,
  Copy,
  Download,
  Eye,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Layers,
  PencilLine,
  Archive,
  Star
} from 'lucide-vue-next'
import AgentAvatar from '../../components/AgentAvatar.vue'
import CreateAgentModal from '../../components/CreateAgentModal.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiButton from '../../components/ui/UiButton.vue'
import UiCard from '../../components/ui/UiCard.vue'
import { useAgentStore } from '../../stores/agentStore.js'
import { useToast } from '../../utils/toast.js'
import { timeAgo } from '../../utils/format.js'

const store = useAgentStore()
const router = useRouter()
const toast = useToast()

const keyword = ref('')
const filter = ref('all')
const createOpen = ref(false)
const menuId = ref('')
const importInput = ref(null)

const confirmState = ref({ open: false, type: '', agentId: '' })

const filters = [
  { key: 'all', label: '全部' },
  { key: 'published', label: '已发布' },
  { key: 'draft', label: '草稿' }
]

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return store.agents.filter((a) => {
    if (filter.value === 'published' && a.status !== 'published') return false
    if (filter.value === 'draft' && a.status === 'published') return false
    if (!kw) return true
    return (
      a.name.toLowerCase().includes(kw) ||
      (a.description || '').toLowerCase().includes(kw) ||
      (a.category || '').toLowerCase().includes(kw)
    )
  })
})

function statusOf(agent) {
  if (agent.status !== 'published') return { tone: 'neutral', text: '草稿' }
  if (agent.hasUnpublishedChanges) return { tone: 'warn', text: '有未发布更新' }
  return { tone: 'success', text: '已发布' }
}

function qaCount(agent) {
  const list = agent.draftConfig?.qaList || []
  return { total: list.length, enabled: list.filter((q) => q.enabled !== false).length }
}

function openEditor(agent) {
  router.push({ name: 'agent-editor', params: { id: agent.id } })
}

function toggleMenu(id) {
  menuId.value = menuId.value === id ? '' : id
}

function closeMenu() {
  menuId.value = ''
}

function duplicate(agent) {
  const copy = store.duplicateAgent(agent.id)
  closeMenu()
  if (copy) toast.success(`已复制为「${copy.name}」`)
}

function viewPortal(agent) {
  closeMenu()
  const { href } = router.resolve({ name: 'portal', query: { agent: agent.id, open: '1' } })
  window.open(`${window.location.origin}${window.location.pathname}${href}`, '_blank')
}

function isPrimary(agent) {
  return agent.status === 'published' && store.primaryAgentId === agent.id
}

function setPrimary(agent) {
  closeMenu()
  if (store.setPrimaryAgent(agent.id)) {
    toast.success(`「${agent.name}」已设为前台客服`)
  }
}

function askConfirm(type, agentId) {
  confirmState.value = { open: true, type, agentId }
  closeMenu()
}

function onConfirm() {
  const { type, agentId } = confirmState.value
  if (type === 'delete') {
    store.deleteAgent(agentId)
    toast.success('智能体已删除')
  } else if (type === 'unpublish') {
    store.unpublishAgent(agentId)
    toast.success('已下架，前台不再展示')
  } else if (type === 'reset') {
    store.resetPresets()
    toast.success('工作区已重置')
  }
  confirmState.value = { open: false, type: '', agentId: '' }
}

function onCreated(agent) {
  router.push({ name: 'agent-editor', params: { id: agent.id } })
}

function exportWorkspace() {
  store.exportAll()
  toast.success('工作区数据已导出为 JSON')
}

function triggerImport() {
  importInput.value?.click()
}

function onImportFile(e) {
  const file = e.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const count = store.importAll(String(reader.result || ''), { mode: 'replace' })
      toast.success(`已导入 ${count} 个智能体`)
    } catch (err) {
      toast.error(err.message || '导入失败，请检查文件格式')
    }
  }
  reader.readAsText(file, 'utf-8')
  e.target.value = ''
}

onMounted(() => document.addEventListener('click', closeMenu))
onBeforeUnmount(() => document.removeEventListener('click', closeMenu))
</script>

<template>
  <div class="studio-root flex h-screen overflow-hidden bg-ui-bg" data-theme="studio">
    <aside class="flex w-[220px] shrink-0 flex-col gap-1 border-r border-ui-border bg-ui-surface px-3 pb-3 pt-4">
      <div class="flex items-center gap-[9px] px-1 pb-3.5 pt-0.5">
        <div class="weave grid h-[30px] w-[30px] shrink-0 grid-cols-2 gap-0.5 rounded-[9px] bg-ui-primary p-1.5 shadow-[0_4px_10px_-6px_rgba(78,70,229,0.9)]">
          <span class="rounded-[1.5px] bg-white/90" />
          <span class="rounded-[1.5px] bg-white/55" />
          <span class="rounded-[1.5px] bg-white/55" />
          <span class="rounded-[1.5px] bg-white/90" />
        </div>
        <div class="min-w-0">
          <div class="text-[13.5px] font-semibold leading-tight tracking-[-0.01em]">智能体工坊</div>
          <div class="text-[8.5px] font-medium tracking-[0.1em] text-ui-text-3">KAPU AGENT STUDIO</div>
        </div>
      </div>

      <UiButton class="w-full" variant="primary" @click="createOpen = true">
        <Plus :size="15" />
        创建智能体
      </UiButton>

      <nav class="mt-3.5 flex flex-col gap-px">
        <button class="flex h-[34px] w-full items-center gap-[9px] rounded-[7px] bg-ui-primary-soft px-[9px] text-left text-[12.5px] font-medium text-ui-primary" type="button">
          <Layers :size="15" />
          <span>工作空间</span>
          <span class="ml-auto inline-flex h-4 items-center rounded-full bg-ui-primary/10 px-1.5 text-[10.5px] text-ui-primary">{{ store.stats.total }}</span>
        </button>
        <a class="flex h-[34px] w-full items-center gap-[9px] rounded-[7px] px-[9px] text-left text-[12.5px] text-ui-text-2 transition hover:bg-[var(--ui-hover)] hover:text-ui-text" href="#/portal" target="_blank" rel="noopener">
          <BookOpen :size="15" />
          <span>前台展示</span>
          <ArrowUpRight :size="13" class="ml-auto opacity-60" />
        </a>
      </nav>

      <div
        class="my-0.5 flex w-full items-center gap-[7px] rounded-lg border border-ui-primary/15 bg-ui-primary-soft px-[9px] py-2 text-ui-primary"
        :class="{ 'cursor-pointer hover:brightness-95': !!store.primaryAgent }"
        :title="store.primaryAgent ? '编辑前台客服配置' : '尚未指定前台客服'"
        @click="store.primaryAgent && openEditor(store.primaryAgent)"
      >
        <Star :size="11" />
        <span class="flex min-w-0 flex-col leading-tight">
          <em class="text-[9px] not-italic tracking-[0.06em] text-ui-text-3">前台客服</em>
          <b class="truncate text-[11.5px] font-medium text-ui-text">{{ store.primaryAgent?.name || '未指定' }}</b>
        </span>
      </div>

      <div class="mb-1.5 mt-[18px] px-[9px] text-[10px] tracking-[0.08em] text-ui-text-3 uppercase">数据</div>
      <div class="flex flex-col gap-px">
        <button class="flex h-[30px] items-center gap-2 rounded-[7px] px-[9px] text-left text-[12px] text-ui-text-3 transition hover:bg-[var(--ui-hover)] hover:text-ui-text-2" type="button" @click="exportWorkspace">
          <Download :size="14" />导出工作区 JSON
        </button>
        <button class="flex h-[30px] items-center gap-2 rounded-[7px] px-[9px] text-left text-[12px] text-ui-text-3 transition hover:bg-[var(--ui-hover)] hover:text-ui-text-2" type="button" @click="triggerImport">
          <Upload :size="14" />导入数据
        </button>
        <button class="flex h-[30px] items-center gap-2 rounded-[7px] px-[9px] text-left text-[12px] text-ui-text-3 transition hover:bg-[var(--ui-hover)] hover:text-ui-text-2" type="button" @click="askConfirm('reset', '')">
          <RefreshCw :size="14" />重置工作区
        </button>
        <input ref="importInput" type="file" accept=".json" class="hidden" @change="onImportFile" />
      </div>

      <div class="mt-auto flex items-center gap-1.5 border-t border-ui-border px-[9px] pb-0.5 pt-2.5 text-[10px] text-ui-text-3">
        <span class="h-[5px] w-[5px] shrink-0 rounded-full bg-[var(--success)]" />
        <span>自动保存已开启</span>
      </div>
    </aside>

    <main class="flex min-w-0 flex-1 flex-col">
      <header class="flex flex-wrap items-end justify-between gap-4 bg-ui-bg px-7 pb-4 pt-5">
        <div class="shrink-0">
          <h1 class="m-0 text-[19px] font-semibold tracking-[-0.02em] whitespace-nowrap">工作空间</h1>
          <p class="mt-[3px] text-[12px] whitespace-nowrap text-ui-text-3">
            已发布 {{ store.stats.published }} 个
            <span class="mx-[5px] opacity-60">·</span>
            草稿 {{ store.stats.draft }} 个
            <span v-if="store.stats.pending" class="mx-[5px] opacity-60">·</span>
            <span v-if="store.stats.pending" class="text-[var(--warn-ink)]">{{ store.stats.pending }} 个有未发布更新</span>
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="relative w-[258px]">
            <Search :size="14" class="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ui-text-3" />
            <input v-model="keyword" class="h-[34px] w-full rounded-lg border border-ui-border-strong bg-ui-surface pr-2.5 pl-[30px] text-[12.5px] outline-none transition focus:border-ui-primary focus:shadow-[0_0_0_3px_rgba(78,70,229,0.1)] placeholder:text-[var(--chat-placeholder)]" placeholder="搜索智能体名称、简介或分类" />
          </div>
          <div class="segmented">
            <button
              v-for="f in filters"
              :key="f.key"
              :class="{ active: filter === f.key }"
              @click="filter = f.key"
            >
              {{ f.label }}
            </button>
          </div>
        </div>
      </header>

      <div class="scroll-thin min-h-0 flex-1 overflow-y-auto px-7 pt-1 pb-8">
        <div v-if="filtered.length" class="grid grid-cols-1 gap-3.5 lg:grid-cols-2 min-[1180px]:grid-cols-3">
          <UiCard
            v-for="agent in filtered"
            :key="agent.id"
            hoverable
            padding="none"
            class="group relative flex min-h-[166px] cursor-pointer flex-col px-[15px] pt-3.5 pb-2.5"
            @click="openEditor(agent)"
          >
            <div class="flex items-start gap-2.5">
              <AgentAvatar :avatar="agent.avatar" :size="42" />
              <div class="min-w-0 flex-1">
                <div class="truncate text-[13.5px] leading-snug font-semibold tracking-[-0.01em]">{{ agent.name }}</div>
                <div class="mt-px flex min-w-0 items-center gap-[5px] text-[11px] text-ui-text-3">
                  {{ agent.category }}
                  <span v-if="isPrimary(agent)" class="inline-flex h-[15px] shrink-0 items-center gap-0.5 rounded bg-ui-primary/10 px-[5px] text-[9.5px] font-medium text-ui-primary"><Star :size="9" />前台客服</span>
                </div>
              </div>
              <UiBadge :tone="statusOf(agent).tone" dot>{{ statusOf(agent).text }}</UiBadge>
            </div>

            <p class="mt-2.5 line-clamp-2 min-h-10 text-[12.5px] leading-[1.62] text-ui-text-2">
              {{ agent.description || '暂无简介，点击进入编排页补充人设与知识库。' }}
            </p>

            <div class="mt-2.5 flex items-center gap-[7px] text-[11px] text-ui-text-3">
              <span class="inline-flex items-center gap-1">
                <BookOpen :size="12" />
                {{ qaCount(agent).enabled }}<span class="opacity-75">/{{ qaCount(agent).total }} 条问答</span>
              </span>
              <span class="h-0.5 w-0.5 rounded-full bg-[#c7cbd4]" />
              <span>{{ timeAgo(agent.updatedAt) }}更新</span>
            </div>

            <div class="relative mt-auto flex items-center justify-between border-t border-[var(--ui-line-soft)] pt-2">
              <span class="inline-flex items-center gap-[3px] text-[11.5px] text-ui-text-3 transition group-hover:text-ui-primary">进入编排 <ArrowUpRight :size="12" /></span>
              <button class="icon-btn h-6 w-6" type="button" @click.stop="toggleMenu(agent.id)">
                <MoreHorizontal :size="16" />
              </button>

              <div v-if="menuId === agent.id" class="absolute -right-1 bottom-[34px] z-20 w-[158px] animate-[fadeIn_0.14s_ease] rounded-[9px] border border-ui-border bg-ui-surface p-1 shadow-[var(--shadow-pop)]" @click.stop>
                <button class="flex h-[30px] w-full items-center gap-2 rounded-md px-2 text-left text-[12.5px] text-ui-text-2 hover:bg-[var(--ui-hover)] hover:text-ui-text" type="button" @click="openEditor(agent)">
                  <PencilLine :size="13" />编辑配置
                </button>
                <button class="flex h-[30px] w-full items-center gap-2 rounded-md px-2 text-left text-[12.5px] text-ui-text-2 hover:bg-[var(--ui-hover)] hover:text-ui-text" type="button" @click="duplicate(agent)">
                  <Copy :size="13" />复制智能体
                </button>
                <button
                  v-if="agent.status === 'published'"
                  class="flex h-[30px] w-full items-center gap-2 rounded-md px-2 text-left text-[12.5px] text-ui-text-2 hover:bg-[var(--ui-hover)] hover:text-ui-text"
                  type="button"
                  @click="viewPortal(agent)"
                >
                  <Eye :size="13" />查看前台效果
                </button>
                <button
                  v-if="agent.status === 'published' && !isPrimary(agent)"
                  class="flex h-[30px] w-full items-center gap-2 rounded-md px-2 text-left text-[12.5px] text-ui-text-2 hover:bg-[var(--ui-hover)] hover:text-ui-text"
                  type="button"
                  @click="setPrimary(agent)"
                >
                  <Star :size="13" />设为前台客服
                </button>
                <div v-else-if="isPrimary(agent)" class="flex h-[30px] w-full cursor-default items-center gap-2 rounded-md bg-ui-primary-soft px-2 text-left text-[12.5px] text-ui-primary">
                  <Star :size="13" fill="currentColor" />当前前台客服
                </div>
                <div class="mx-0.5 my-1 h-px bg-[var(--ui-line-soft)]" />
                <button
                  v-if="agent.status === 'published'"
                  class="flex h-[30px] w-full items-center gap-2 rounded-md px-2 text-left text-[12.5px] text-ui-text-2 hover:bg-[var(--ui-hover)] hover:text-ui-text"
                  type="button"
                  @click="askConfirm('unpublish', agent.id)"
                >
                  <Archive :size="13" />下架
                </button>
                <button class="flex h-[30px] w-full items-center gap-2 rounded-md px-2 text-left text-[12.5px] text-[var(--danger)] hover:bg-[var(--danger-soft)]" type="button" @click="askConfirm('delete', agent.id)">
                  <Trash2 :size="13" />删除
                </button>
              </div>
            </div>
          </UiCard>

          <button class="flex min-h-[176px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-ui-border-strong bg-ui-surface/50 transition hover:border-ui-primary/40 hover:bg-[var(--primary-soft-2)]" type="button" @click="createOpen = true">
            <span class="mb-1 flex h-[34px] w-[34px] items-center justify-center rounded-[10px] border border-ui-border bg-ui-surface text-ui-primary"><Plus :size="18" /></span>
            <span class="text-[12.5px] font-medium text-ui-text">创建智能体</span>
            <span class="text-[11px] text-ui-text-3">从空白或模板开始</span>
          </button>
        </div>

        <div v-else class="flex flex-col items-center justify-center px-5 py-20 text-center">
          <div class="weave mb-3.5 flex h-[72px] w-[72px] items-center justify-center rounded-[18px] border border-ui-border bg-ui-surface text-ui-primary">
            <Search v-if="keyword" :size="26" />
            <Layers v-else :size="26" />
          </div>
          <h3 class="m-0 text-[14.5px] font-semibold">
            {{ keyword || filter !== 'all' ? '没有匹配的智能体' : '工作空间还是空的' }}
          </h3>
          <p class="mt-1 mb-4 max-w-[340px] text-[12.5px] leading-relaxed text-ui-text-3">
            {{
              keyword || filter !== 'all'
                ? '换个关键词，或切换筛选条件试试'
                : '创建第一个智能体，配置人设与 QA 知识库后即可发布到前台'
            }}
          </p>
          <UiButton variant="primary" @click="createOpen = true">
            <Plus :size="15" />创建智能体
          </UiButton>
        </div>
      </div>
    </main>

    <CreateAgentModal v-model="createOpen" @created="onCreated" />

    <ConfirmDialog
      v-model="confirmState.open"
      :title="
        confirmState.type === 'delete'
          ? '删除智能体'
          : confirmState.type === 'reset'
            ? '重置工作区'
            : '下架智能体'
      "
      :message="
        confirmState.type === 'delete'
          ? '删除后该智能体的配置与发布快照将一并移除，前台立即不可访问，且无法恢复。'
          : confirmState.type === 'reset'
            ? '将清空当前所有智能体，并恢复为初始的 3 个智能体。此操作不可撤销，建议先导出备份。'
            : '下架后前台不再展示该智能体，已发布快照会保留，可随时重新发布。'
      "
      :confirm-text="confirmState.type === 'delete' ? '确认删除' : confirmState.type === 'reset' ? '确认重置' : '确认下架'"
      :danger="confirmState.type !== 'unpublish'"
      @confirm="onConfirm"
    />
  </div>
</template>
