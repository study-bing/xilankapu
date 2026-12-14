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
  if (agent.status !== 'published') return { cls: 'badge-draft', text: '草稿' }
  if (agent.hasUnpublishedChanges) return { cls: 'badge-pending', text: '有未发布更新' }
  return { cls: 'badge-published', text: '已发布' }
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
  <div class="studio-shell">
    <!-- 侧边导航 -->
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark weave">
          <span />
          <span />
          <span />
          <span />
        </div>
        <div class="min-w-0">
          <div class="brand-name">智能体工坊</div>
          <div class="brand-sub">KAPU AGENT STUDIO</div>
        </div>
      </div>

      <button class="btn btn-primary w-full" @click="createOpen = true">
        <Plus :size="15" />
        创建智能体
      </button>

      <nav class="nav">
        <button class="nav-item active">
          <Layers :size="15" />
          <span>工作空间</span>
          <span class="nav-count">{{ store.stats.total }}</span>
        </button>
        <a class="nav-item" href="#/portal" target="_blank" rel="noopener">
          <BookOpen :size="15" />
          <span>前台展示</span>
          <ArrowUpRight :size="13" class="ml-auto opacity-60" />
        </a>
      </nav>

      <div
        class="nav-primary"
        :class="{ clickable: !!store.primaryAgent }"
        :title="store.primaryAgent ? '编辑前台客服配置' : '尚未指定前台客服'"
        @click="store.primaryAgent && openEditor(store.primaryAgent)"
      >
        <Star :size="11" />
        <span class="min-w-0">
          <em>前台客服</em>
          <b>{{ store.primaryAgent?.name || '未指定' }}</b>
        </span>
      </div>

      <div class="nav-group-label">数据</div>
      <div class="nav-tools">
        <button class="nav-tool" @click="exportWorkspace">
          <Download :size="14" />导出工作区 JSON
        </button>
        <button class="nav-tool" @click="triggerImport">
          <Upload :size="14" />导入数据
        </button>
        <button class="nav-tool" @click="askConfirm('reset', '')">
          <RefreshCw :size="14" />重置工作区
        </button>
        <input ref="importInput" type="file" accept=".json" class="hidden" @change="onImportFile" />
      </div>

      <div class="sidebar-foot">
        <span class="dot" />
        <span>自动保存已开启</span>
      </div>
    </aside>

    <!-- 主内容 -->
    <main class="main">
      <header class="topbar">
        <div class="min-w-0">
          <h1 class="page-title">工作空间</h1>
          <p class="page-sub">
            已发布 {{ store.stats.published }} 个
            <span class="sep">·</span>
            草稿 {{ store.stats.draft }} 个
            <span v-if="store.stats.pending" class="sep">·</span>
            <span v-if="store.stats.pending" class="pending">{{ store.stats.pending }} 个有未发布更新</span>
          </p>
        </div>
        <div class="topbar-actions">
          <div class="search">
            <Search :size="14" class="search-icon" />
            <input v-model="keyword" class="search-input" placeholder="搜索智能体名称、简介或分类" />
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

      <div class="content scroll-thin">
        <div v-if="filtered.length" class="grid">
          <article
            v-for="agent in filtered"
            :key="agent.id"
            class="agent-card hover-lift"
            @click="openEditor(agent)"
          >
            <div class="card-top">
              <AgentAvatar :avatar="agent.avatar" :size="42" />
              <div class="min-w-0 flex-1">
                <div class="card-name">{{ agent.name }}</div>
                <div class="card-cat">
                  {{ agent.category }}
                  <span v-if="isPrimary(agent)" class="primary-tag"><Star :size="9" />前台客服</span>
                </div>
              </div>
              <span class="badge" :class="statusOf(agent).cls">
                <span class="badge-dot" />
                {{ statusOf(agent).text }}
              </span>
            </div>

            <p class="card-desc line-clamp-2">
              {{ agent.description || '暂无简介，点击进入编排页补充人设与知识库。' }}
            </p>

            <div class="card-meta">
              <span class="meta-item">
                <BookOpen :size="12" />
                {{ qaCount(agent).enabled }}<span class="meta-dim">/{{ qaCount(agent).total }} 条问答</span>
              </span>
              <span class="meta-dot" />
              <span class="meta-item">{{ timeAgo(agent.updatedAt) }}更新</span>
            </div>

            <div class="card-foot">
              <span class="card-open">进入编排 <ArrowUpRight :size="12" /></span>
              <button class="icon-btn more-btn" @click.stop="toggleMenu(agent.id)">
                <MoreHorizontal :size="16" />
              </button>

              <div v-if="menuId === agent.id" class="menu" @click.stop>
                <button class="menu-item" @click="openEditor(agent)">
                  <PencilLine :size="13" />编辑配置
                </button>
                <button class="menu-item" @click="duplicate(agent)">
                  <Copy :size="13" />复制智能体
                </button>
                <button
                  v-if="agent.status === 'published'"
                  class="menu-item"
                  @click="viewPortal(agent)"
                >
                  <Eye :size="13" />查看前台效果
                </button>
                <button
                  v-if="agent.status === 'published' && !isPrimary(agent)"
                  class="menu-item"
                  @click="setPrimary(agent)"
                >
                  <Star :size="13" />设为前台客服
                </button>
                <div v-else-if="isPrimary(agent)" class="menu-item is-current">
                  <Star :size="13" fill="currentColor" />当前前台客服
                </div>
                <div class="menu-divider" />
                <button
                  v-if="agent.status === 'published'"
                  class="menu-item"
                  @click="askConfirm('unpublish', agent.id)"
                >
                  <Archive :size="13" />下架
                </button>
                <button class="menu-item danger" @click="askConfirm('delete', agent.id)">
                  <Trash2 :size="13" />删除
                </button>
              </div>
            </div>
          </article>

          <button class="new-card" @click="createOpen = true">
            <span class="new-card-icon"><Plus :size="18" /></span>
            <span class="new-card-title">创建智能体</span>
            <span class="new-card-sub">从空白或模板开始</span>
          </button>
        </div>

        <div v-else class="empty">
          <div class="empty-art weave">
            <Search v-if="keyword" :size="26" />
            <Layers v-else :size="26" />
          </div>
          <h3 class="empty-title">
            {{ keyword || filter !== 'all' ? '没有匹配的智能体' : '工作空间还是空的' }}
          </h3>
          <p class="empty-sub">
            {{
              keyword || filter !== 'all'
                ? '换个关键词，或切换筛选条件试试'
                : '创建第一个智能体，配置人设与 QA 知识库后即可发布到前台'
            }}
          </p>
          <button class="btn btn-primary" @click="createOpen = true">
            <Plus :size="15" />创建智能体
          </button>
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

<style scoped>
.studio-shell {
  display: flex;
  height: 100vh;
  overflow: hidden;
  background: var(--bg);
}

/* 侧栏 */
.sidebar {
  width: 220px;
  flex: 0 0 220px;
  background: #fff;
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  padding: 16px 12px 12px;
  gap: 4px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 2px 4px 14px;
}
.brand-mark {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: var(--primary);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 6px;
  flex: 0 0 auto;
  box-shadow: 0 4px 10px -6px rgba(78, 70, 229, 0.9);
}
.brand-mark span {
  background: rgba(255, 255, 255, 0.92);
  border-radius: 1.5px;
}
.brand-mark span:nth-child(2),
.brand-mark span:nth-child(3) {
  opacity: 0.55;
}
.brand-name {
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.3;
}
.brand-sub {
  font-size: 8.5px;
  color: var(--text-3);
  letter-spacing: 0.1em;
  font-weight: 500;
}
.nav {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 34px;
  padding: 0 9px;
  border-radius: 7px;
  font-size: 12.5px;
  color: var(--text-2);
  transition: all 0.14s ease;
  text-align: left;
  width: 100%;
}
.nav-item:hover {
  background: #f5f6f9;
  color: var(--text);
}
.nav-item.active {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 500;
}
.nav-count {
  margin-left: auto;
  font-size: 10.5px;
  background: rgba(78, 70, 229, 0.1);
  color: var(--primary);
  border-radius: 99px;
  padding: 0 6px;
  height: 16px;
  display: inline-flex;
  align-items: center;
}
.nav-group-label {
  margin: 18px 0 6px;
  padding: 0 9px;
  font-size: 10px;
  letter-spacing: 0.08em;
  color: var(--text-3);
  text-transform: uppercase;
}
.nav-tools {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.nav-tool {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding: 0 9px;
  border-radius: 7px;
  font-size: 12px;
  color: var(--text-3);
  transition: all 0.14s ease;
  text-align: left;
}
.nav-tool:hover {
  background: #f5f6f9;
  color: var(--text-2);
}
.nav-primary {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  margin: 4px 0 2px;
  padding: 8px 9px;
  border-radius: 8px;
  background: #f6f5ff;
  border: 1px solid #eae7fb;
  color: var(--primary);
}
.nav-primary.clickable {
  cursor: pointer;
}
.nav-primary.clickable:hover {
  border-color: #d9d4fb;
  background: #f1efff;
}
.nav-primary span {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
  min-width: 0;
}
.nav-primary em {
  font-style: normal;
  font-size: 9px;
  letter-spacing: 0.06em;
  color: var(--text-3);
}
.nav-primary b {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sidebar-foot {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 9px 2px;
  font-size: 10px;
  color: var(--text-3);
  border-top: 1px solid #f1f3f6;
}
.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--success);
  flex: 0 0 auto;
}

/* 主区 */
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.topbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 28px 16px;
  background: var(--bg);
}
.page-title {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.page-sub {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--text-3);
}
.sep {
  margin: 0 5px;
  opacity: 0.6;
}
.pending {
  color: #b45309;
}
.topbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.search {
  position: relative;
  width: 258px;
}
.search-icon {
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-3);
}
.search-input {
  width: 100%;
  height: 34px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: #fff;
  padding: 0 10px 0 30px;
  font-size: 12.5px;
  outline: none;
  transition: all 0.15s ease;
}
.search-input:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(78, 70, 229, 0.1);
}
.search-input::placeholder {
  color: #a8adb9;
}

.content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 28px 32px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
@media (max-width: 1180px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.agent-card {
  position: relative;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px 15px 10px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow-sm);
  min-height: 166px;
}
.card-top {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.card-name {
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.card-cat {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--text-3);
  margin-top: 1px;
  min-width: 0;
}
.primary-tag {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: 0 0 auto;
  height: 15px;
  padding: 0 5px;
  border-radius: 4px;
  background: rgba(78, 70, 229, 0.1);
  color: var(--primary);
  font-size: 9.5px;
  font-weight: 500;
}
.card-desc {
  margin: 10px 0 0;
  font-size: 12.5px;
  line-height: 1.62;
  color: var(--text-2);
  min-height: 40px;
}
.card-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 10px;
  font-size: 11px;
  color: var(--text-3);
}
.meta-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.meta-dim {
  opacity: 0.75;
}
.meta-dot {
  width: 2px;
  height: 2px;
  border-radius: 50%;
  background: #c7cbd4;
}
.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid #f2f4f7;
  position: relative;
}
.card-open {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11.5px;
  color: var(--text-3);
  transition: color 0.15s ease;
}
.agent-card:hover .card-open {
  color: var(--primary);
}
.more-btn {
  width: 24px;
  height: 24px;
}
.menu {
  position: absolute;
  right: -4px;
  bottom: 34px;
  width: 158px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 9px;
  box-shadow: var(--shadow-pop);
  padding: 4px;
  z-index: 20;
  animation: fadeIn 0.14s ease;
}
.menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 30px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12.5px;
  color: var(--text-2);
  text-align: left;
}
.menu-item:hover {
  background: #f5f6f9;
  color: var(--text);
}
.menu-item.is-current {
  color: var(--primary);
  background: var(--primary-soft);
  cursor: default;
}
.menu-item.is-current:hover {
  background: var(--primary-soft);
  color: var(--primary);
}
.menu-item.danger {
  color: var(--danger);
}
.menu-item.danger:hover {
  background: var(--danger-soft);
}
.menu-divider {
  height: 1px;
  background: #f1f3f6;
  margin: 4px 2px;
}

.new-card {
  border: 1px dashed #d3d8e2;
  border-radius: 12px;
  min-height: 176px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  background: rgba(255, 255, 255, 0.5);
  transition: all 0.18s ease;
}
.new-card:hover {
  border-color: #b9bff5;
  background: var(--primary-soft-2);
}
.new-card-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #fff;
  border: 1px solid var(--border);
  color: var(--primary);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 4px;
}
.new-card-title {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text);
}
.new-card-sub {
  font-size: 11px;
  color: var(--text-3);
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 80px 20px;
}
.empty-art {
  width: 72px;
  height: 72px;
  border-radius: 18px;
  background: #fff;
  border: 1px solid var(--border);
  color: var(--primary);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 14px;
}
.empty-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
}
.empty-sub {
  margin: 4px 0 16px;
  font-size: 12.5px;
  color: var(--text-3);
  max-width: 340px;
  line-height: 1.65;
}
</style>
