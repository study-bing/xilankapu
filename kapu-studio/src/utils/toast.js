import { reactive } from 'vue'

const state = reactive({ items: [] })
let seed = 0

function push(message, type = 'info', duration = 2600) {
  // 同文案同类型的提示不叠加：已存在就只把它的存活时间续上，
  // 否则连续触发的提示（比如拖拽越界）会把屏幕刷满。
  const same = state.items.find((t) => t.message === message && t.type === type)
  if (same) {
    clearTimeout(same.timer)
    same.timer = window.setTimeout(() => dismiss(same.id), duration)
    return same.id
  }
  const id = ++seed
  const item = { id, message, type, timer: 0 }
  item.timer = window.setTimeout(() => dismiss(id), duration)
  state.items.push(item)
  return id
}

function dismiss(id) {
  const index = state.items.findIndex((t) => t.id === id)
  if (index > -1) state.items.splice(index, 1)
}

export function useToast() {
  return {
    toasts: state.items,
    dismiss,
    toast: push,
    success: (msg, d) => push(msg, 'success', d),
    error: (msg, d) => push(msg, 'error', d),
    info: (msg, d) => push(msg, 'info', d)
  }
}
