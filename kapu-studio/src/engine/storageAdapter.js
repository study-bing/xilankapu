/**
 * storageAdapter.js — 数据持久化与跨标签页同步（纯 ES Module，无框架依赖）
 *
 * 设计要点：所有读写收敛在此文件，未来接入真实后端时只需替换本文件的实现，
 * 上层 store / 组件无需改动。
 */

export const STORAGE_KEYS = {
  agents: 'coze_demo_agents',
  sessions: 'coze_demo_sessions',
  meta: 'coze_demo_meta'
}

const CHANNEL_NAME = 'coze_demo_sync'

function safeParse(raw, fallback) {
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw)
    return parsed == null ? fallback : parsed
  } catch (e) {
    console.warn('[storageAdapter] JSON 解析失败', e)
    return fallback
  }
}

export function deepClone(value) {
  if (value == null) return value
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value)
    } catch (e) {
      /* fall through */
    }
  }
  return JSON.parse(JSON.stringify(value))
}

export function genId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

function readKey(key, fallback) {
  try {
    return safeParse(window.localStorage.getItem(key), fallback)
  } catch (e) {
    console.warn('[storageAdapter] 读取失败', key, e)
    return fallback
  }
}

function writeKey(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    console.warn('[storageAdapter] 写入失败（可能超出容量）', key, e)
    return false
  }
}

/* ------------------------------ Agents ------------------------------ */

export function readAgents() {
  const list = readKey(STORAGE_KEYS.agents, [])
  return Array.isArray(list) ? list : []
}

export function writeAgents(agents) {
  return writeKey(STORAGE_KEYS.agents, Array.isArray(agents) ? agents : [])
}

/* ----------------------------- Sessions ----------------------------- */

export function readSessions() {
  const data = readKey(STORAGE_KEYS.sessions, {})
  return data && typeof data === 'object' ? data : {}
}

export function writeSessions(sessions) {
  return writeKey(STORAGE_KEYS.sessions, sessions || {})
}

/* ------------------------------- Meta ------------------------------- */

export function readMeta() {
  return readKey(STORAGE_KEYS.meta, {})
}

export function writeMeta(meta) {
  return writeKey(STORAGE_KEYS.meta, meta || {})
}

/* --------------------------- Cross tab sync -------------------------- */

let channel = null
function getChannel() {
  if (channel) return channel
  if (typeof window === 'undefined' || typeof window.BroadcastChannel !== 'function') return null
  try {
    channel = new window.BroadcastChannel(CHANNEL_NAME)
  } catch (e) {
    channel = null
  }
  return channel
}

/** 广播数据变更事件（发布 / 下架 / 删除 / 导入） */
export function broadcast(type, payload = {}) {
  const message = { type, timestamp: Date.now(), ...payload }
  const ch = getChannel()
  if (ch) {
    try {
      ch.postMessage(message)
    } catch (e) {
      /* ignore */
    }
  }
  // 兜底：写入一个哨兵键触发同源其他标签页的 storage 事件
  try {
    window.localStorage.setItem('coze_demo_ping', JSON.stringify(message))
  } catch (e) {
    /* ignore */
  }
}

/**
 * 订阅跨标签页数据变更
 * @param {(message:{type:string,agentId?:string,timestamp:number})=>void} handler
 * @returns {() => void} 取消订阅
 */
export function subscribe(handler) {
  const ch = getChannel()
  const onMessage = (evt) => {
    if (evt && evt.data) handler(evt.data)
  }
  const onStorage = (evt) => {
    if (!evt || evt.key !== 'coze_demo_ping' || !evt.newValue) return
    const msg = safeParse(evt.newValue, null)
    if (msg) handler(msg)
  }
  if (ch) ch.addEventListener('message', onMessage)
  window.addEventListener('storage', onStorage)
  return () => {
    if (ch) ch.removeEventListener('message', onMessage)
    window.removeEventListener('storage', onStorage)
  }
}

/* --------------------------- Workspace IO --------------------------- */

export function exportWorkspace(agents) {
  return {
    app: 'kapu-agent-studio',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    agents: deepClone(agents || [])
  }
}

export function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function parseWorkspaceJson(text) {
  const data = safeParse(text, null)
  if (!data) throw new Error('文件不是合法的 JSON')
  const agents = Array.isArray(data) ? data : data.agents
  if (!Array.isArray(agents)) throw new Error('未找到 agents 数据')
  return agents
}
