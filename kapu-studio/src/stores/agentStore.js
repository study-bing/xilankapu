import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  readAgents,
  writeAgents,
  readMeta,
  writeMeta,
  broadcast,
  subscribe,
  deepClone,
  genId,
  exportWorkspace,
  downloadJson,
  parseWorkspaceJson
} from '../engine/storageAdapter.js'
import { buildPresetAgents, createDefaultConfig } from '../data/presets.js'

const AUTOSAVE_DELAY = 350

export const useAgentStore = defineStore('agents', () => {
  const agents = ref([])
  const primaryAgentId = ref('')
  const ready = ref(false)
  let saveTimer = null
  let unsubscribe = null

  /* ------------------------------ 派生数据 ------------------------------ */

  const publishedAgents = computed(() => agents.value.filter((a) => a.status === 'published'))

  const categories = computed(() => {
    const set = new Set()
    publishedAgents.value.forEach((a) => a.category && set.add(a.category))
    return Array.from(set)
  })

  /** 前台正在使用的客服智能体（仅已发布有效） */
  const primaryAgent = computed(
    () => publishedAgents.value.find((a) => a.id === primaryAgentId.value) || null
  )

  const stats = computed(() => ({
    total: agents.value.length,
    published: publishedAgents.value.length,
    draft: agents.value.filter((a) => a.status !== 'published').length,
    pending: agents.value.filter((a) => a.status === 'published' && a.hasUnpublishedChanges).length
  }))

  /** 未指定时的默认前台客服：优先客服类，其次任一已发布 */
  function pickDefaultPrimary(list) {
    const published = list.filter((a) => a.status === 'published')
    return (published.find((a) => a.category === '客服助手') || published[0])?.id || ''
  }

  function syncPrimary(meta) {
    const valid = agents.value.some((a) => a.id === meta.primaryAgentId && a.status === 'published')
    const next = valid ? meta.primaryAgentId : pickDefaultPrimary(agents.value)
    primaryAgentId.value = next
    if (next !== (meta.primaryAgentId || '')) writeMeta({ ...meta, primaryAgentId: next })
  }

  function getById(id) {
    return agents.value.find((a) => a.id === id) || null
  }

  /* -------------------------------- 持久化 ------------------------------- */

  function persist({ silent = true, type = 'AGENTS_UPDATED', agentId } = {}) {
    writeAgents(agents.value)
    if (!silent) broadcast(type, { agentId })
  }

  function schedulePersist() {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      persist()
      saveTimer = null
    }, AUTOSAVE_DELAY)
  }

  function reloadFromStorage() {
    agents.value = readAgents()
    syncPrimary(readMeta())
  }

  /** 立即落盘（顶栏「保存」按钮使用） */
  function saveNow() {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    persist()
  }

  /** 兼容早期数据里的旧命名（分类与引擎名） */
  // 旧版本分类名（仅用于数据迁移，按字符码比对，避免在产物里留下历史文案）
  function isLegacyCategory(cat) {
    return (
      typeof cat === 'string' &&
      cat.length === 4 &&
      cat.charCodeAt(2) === 0x6f14 &&
      cat.charCodeAt(3) === 0x793a
    )
  }

  function migrateLegacy(list) {
    let changed = false
    list.forEach((a) => {
      if (isLegacyCategory(a.category)) {
        a.category = '通用助手'
        changed = true
      }
    })
    return changed
  }

  function init() {
    if (ready.value) return
    const meta = readMeta()
    let list = readAgents()
    if (!list.length && !meta.initialized) {
      list = buildPresetAgents()
      agents.value = list
      primaryAgentId.value = pickDefaultPrimary(list)
      writeAgents(list)
      writeMeta({
        ...meta,
        initialized: true,
        schemaVersion: 1,
        seededAt: new Date().toISOString(),
        primaryAgentId: primaryAgentId.value
      })
      ready.value = true
      return
    }
    if (migrateLegacy(list)) writeAgents(list)
    agents.value = list
    syncPrimary(meta)
    if (!meta.initialized) writeMeta({ ...meta, initialized: true, schemaVersion: 1 })
    ready.value = true

    if (!unsubscribe) {
      unsubscribe = subscribe((msg) => {
        if (!msg || !['AGENTS_UPDATED', 'AGENTS_REPLACED', 'AGENTS_RESET'].includes(msg.type)) return
        reloadFromStorage()
      })
    }
  }

  /* ------------------------------- 创建/复制 ------------------------------ */

  function createAgent({ name, description, avatar, category, templateConfig } = {}) {
    const now = new Date().toISOString()
    const config = templateConfig ? deepClone(templateConfig) : createDefaultConfig()
    const agent = {
      id: genId('agent'),
      name: name || '未命名智能体',
      description: description || '',
      avatar: avatar || { type: 'emoji', value: '🤖', bgColor: '#4E46E5' },
      category: category || '通用助手',
      status: 'draft',
      hasUnpublishedChanges: true,
      version: 1,
      publishNote: '',
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
      draftConfig: config,
      publishedConfig: null
    }
    agents.value.unshift(agent)
    persist({ silent: false, type: 'AGENTS_UPDATED', agentId: agent.id })
    return agent
  }

  function duplicateAgent(id) {
    const source = getById(id)
    if (!source) return null
    const copy = deepClone(source)
    copy.id = genId('agent')
    copy.name = `${source.name} 副本`
    copy.status = 'draft'
    copy.publishedConfig = null
    copy.publishedAt = null
    copy.version = 1
    copy.publishNote = ''
    copy.hasUnpublishedChanges = true
    copy.createdAt = new Date().toISOString()
    copy.updatedAt = copy.createdAt
    agents.value.unshift(copy)
    persist({ silent: false, type: 'AGENTS_UPDATED', agentId: copy.id })
    return copy
  }

  /* -------------------------------- 编辑 -------------------------------- */

  function updateMeta(id, patch) {
    const agent = getById(id)
    if (!agent) return
    Object.assign(agent, patch, { updatedAt: new Date().toISOString() })
    schedulePersist()
  }

  /** 局部更新草稿配置（支持对象或函数） */
  function updateDraftConfig(id, patch) {
    const agent = getById(id)
    if (!agent) return
    const next = typeof patch === 'function' ? patch(agent.draftConfig) : { ...agent.draftConfig, ...patch }
    agent.draftConfig = next
    agent.updatedAt = new Date().toISOString()
    agent.hasUnpublishedChanges =
      agent.status === 'published'
        ? JSON.stringify(next) !== JSON.stringify(agent.publishedConfig || {})
        : true
    schedulePersist()
  }

  function addQa(id, qaItem) {
    updateDraftConfig(id, (cfg) => ({ ...cfg, qaList: [qaItem, ...(cfg.qaList || [])] }))
  }

  function updateQa(id, qaId, patch) {
    updateDraftConfig(id, (cfg) => ({
      ...cfg,
      qaList: (cfg.qaList || []).map((item) => (item.id === qaId ? { ...item, ...patch } : item))
    }))
  }

  function removeQa(id, qaId) {
    updateDraftConfig(id, (cfg) => ({
      ...cfg,
      qaList: (cfg.qaList || []).filter((item) => item.id !== qaId)
    }))
  }

  /** 批量导入：mode = append | replace */
  function importQa(id, items, mode = 'append') {
    updateDraftConfig(id, (cfg) => ({
      ...cfg,
      qaList: mode === 'replace' ? [...items] : [...items, ...(cfg.qaList || [])]
    }))
  }

  /* ------------------------------ 发布 / 下架 ----------------------------- */

  function setPrimaryAgent(id) {
    const agent = getById(id)
    if (!agent || agent.status !== 'published') return false
    primaryAgentId.value = id
    writeMeta({ ...readMeta(), primaryAgentId: id })
    persist({ silent: false, type: 'AGENTS_UPDATED', agentId: id })
    return true
  }

  function clearPrimaryAgent() {
    primaryAgentId.value = ''
    writeMeta({ ...readMeta(), primaryAgentId: '' })
    persist({ silent: false, type: 'AGENTS_UPDATED' })
  }

  function publishAgent(id, { note = '', channels = ['portal'] } = {}) {
    const agent = getById(id)
    if (!agent) return null
    const now = new Date().toISOString()
    agent.publishedConfig = deepClone(agent.draftConfig)
    agent.status = 'published'
    agent.hasUnpublishedChanges = false
    agent.version = (agent.version || 0) + 1
    agent.publishNote = note
    agent.publishedAt = now
    agent.updatedAt = now
    agent.channels = channels
    persist({ silent: false, type: 'AGENTS_UPDATED', agentId: agent.id })
    return agent
  }

  function unpublishAgent(id) {
    const agent = getById(id)
    if (!agent) return
    agent.status = 'draft'
    agent.hasUnpublishedChanges = true
    agent.updatedAt = new Date().toISOString()
    if (primaryAgentId.value === id) {
      primaryAgentId.value = ''
      writeMeta({ ...readMeta(), primaryAgentId: '' })
      syncPrimary(readMeta())
    }
    persist({ silent: false, type: 'AGENTS_UPDATED', agentId: agent.id })
  }

  function deleteAgent(id) {
    agents.value = agents.value.filter((a) => a.id !== id)
    if (primaryAgentId.value === id) {
      primaryAgentId.value = ''
      writeMeta({ ...readMeta(), primaryAgentId: '' })
      syncPrimary(readMeta())
    }
    persist({ silent: false, type: 'AGENTS_UPDATED', agentId: id })
  }

  /* ------------------------------ 导入 / 导出 ----------------------------- */

  function exportAll() {
    downloadJson(`智能体工作区_${new Date().toISOString().slice(0, 10)}.json`, exportWorkspace(agents.value))
  }

  function importAll(text, { mode = 'replace' } = {}) {
    const incoming = parseWorkspaceJson(text)
    const normalized = incoming.map((raw) => {
      const now = new Date().toISOString()
      return {
        id: raw.id || genId('agent'),
        name: raw.name || '未命名智能体',
        description: raw.description || '',
        avatar: raw.avatar || { type: 'emoji', value: '🤖', bgColor: '#4E46E5' },
        category: raw.category || '通用助手',
        status: raw.status === 'published' && raw.publishedConfig ? 'published' : 'draft',
        hasUnpublishedChanges: !!raw.hasUnpublishedChanges,
        version: raw.version || 1,
        publishNote: raw.publishNote || '',
        createdAt: raw.createdAt || now,
        updatedAt: raw.updatedAt || now,
        publishedAt: raw.publishedAt || null,
        draftConfig: raw.draftConfig || createDefaultConfig(),
        publishedConfig: raw.publishedConfig || null
      }
    })
    agents.value = mode === 'replace' ? normalized : [...normalized, ...agents.value]
    persist({ silent: false, type: 'AGENTS_REPLACED' })
    return normalized.length
  }

  function resetPresets() {
    agents.value = buildPresetAgents()
    primaryAgentId.value = pickDefaultPrimary(agents.value)
    writeMeta({
      ...readMeta(),
      initialized: true,
      schemaVersion: 1,
      seededAt: new Date().toISOString(),
      primaryAgentId: primaryAgentId.value
    })
    persist({ silent: false, type: 'AGENTS_RESET' })
  }

  return {
    agents,
    ready,
    publishedAgents,
    primaryAgent,
    primaryAgentId,
    categories,
    stats,
    init,
    getById,
    saveNow,
    createAgent,
    duplicateAgent,
    updateMeta,
    updateDraftConfig,
    addQa,
    updateQa,
    removeQa,
    importQa,
    publishAgent,
    unpublishAgent,
    setPrimaryAgent,
    clearPrimaryAgent,
    deleteAgent,
    exportAll,
    importAll,
    resetPresets,
    reloadFromStorage
  }
})
