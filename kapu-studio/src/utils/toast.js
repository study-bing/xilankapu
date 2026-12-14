import { reactive } from 'vue'

const state = reactive({ items: [] })
let seed = 0

function push(message, type = 'info', duration = 2600) {
  const id = ++seed
  state.items.push({ id, message, type })
  window.setTimeout(() => dismiss(id), duration)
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
