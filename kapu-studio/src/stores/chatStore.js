import { defineStore } from 'pinia'
import { ref } from 'vue'
import { readSessions, writeSessions } from '../engine/storageAdapter.js'

/**
 * 前台会话管理：按 agentId 保存本地对话记录
 * 结构：{ [agentId]: { messages: Message[], updatedAt: string } }
 */
export const useChatStore = defineStore('chat', () => {
  const sessions = ref({})
  let timer = null

  function load() {
    sessions.value = readSessions()
  }

  function persist() {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      writeSessions(sessions.value)
      timer = null
    }, 200)
  }

  function getMessages(agentId) {
    const session = sessions.value[agentId]
    return session && Array.isArray(session.messages) ? session.messages : []
  }

  function setMessages(agentId, messages) {
    sessions.value = {
      ...sessions.value,
      [agentId]: { messages, updatedAt: new Date().toISOString() }
    }
    persist()
  }

  function clear(agentId) {
    const next = { ...sessions.value }
    delete next[agentId]
    sessions.value = next
    persist()
  }

  function hasHistory(agentId) {
    return getMessages(agentId).length > 0
  }

  return { sessions, load, getMessages, setMessages, clear, hasHistory }
})
