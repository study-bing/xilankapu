import { ref } from 'vue'
import { defineStore } from 'pinia'
import { updateDb } from '../engine/platformRepository.js'

const KEY = 'xilan_work_session'

function emptySession() {
  return {
    design: null,
    rebirth: {
      step: 1,
      fragmentId: '',
      baseId: '',
      layers: [],
      stitched: false,
      customBase: null
    },
    puzzle: { won: false, grid: 3 },
    quiz: { correct: 0, finished: false },
    claimed: [],
    orders: []
  }
}

function read() {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return emptySession()
    return { ...emptySession(), ...JSON.parse(raw) }
  } catch {
    return emptySession()
  }
}

export const useWorkSessionStore = defineStore('workSession', () => {
  const session = ref(read())

  function persist() {
    sessionStorage.setItem(KEY, JSON.stringify(session.value))
  }

  function setDesign(design) {
    session.value.design = design
    persist()
  }

  function patchRebirth(partial) {
    session.value.rebirth = { ...session.value.rebirth, ...partial }
    persist()
  }

  function markPuzzleWon() {
    session.value.puzzle = { ...session.value.puzzle, won: true }
    persist()
  }

  function markQuiz(correct, finished) {
    session.value.quiz = { correct, finished }
    persist()
  }

  function claimCoupon(id) {
    if (session.value.claimed.includes(id)) return false
    session.value.claimed = [...session.value.claimed, id]
    persist()
    return true
  }

  function placeOrder(order) {
    let no = ''
    updateDb((draft) => {
      const now = new Date()
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
      draft.meta.orderSeq = Number(draft.meta.orderSeq || 0) + 1
      no = `XK-${stamp}-${String(draft.meta.orderSeq).padStart(3, '0')}`
    })
    const record = { ...order, no, createdAt: new Date().toISOString() }
    session.value.orders = [record, ...session.value.orders]
    persist()
    return record
  }

  return {
    session,
    setDesign,
    patchRebirth,
    markPuzzleWon,
    markQuiz,
    claimCoupon,
    placeOrder
  }
})
