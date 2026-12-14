function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inline(str) {
  return str
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
}

/**
 * 极简 Markdown 渲染：段落 / 加粗 / 行内代码 / 有序与无序列表
 * 先转义再解析，避免 XSS。
 */
export function renderMarkdown(text) {
  const src = escapeHtml(text).replace(/\r\n/g, '\n')
  if (!src.trim()) return ''

  const lines = src.split('\n')
  const out = []
  let para = []
  let list = null // { type: 'ul' | 'ol', items: [] }

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${para.map(inline).join('<br/>')}</p>`)
      para = []
    }
  }
  const flushList = () => {
    if (list) {
      out.push(`<${list.type}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.type}>`)
      list = null
    }
  }

  for (const raw of lines) {
    const line = raw.trimEnd()
    const ulMatch = line.match(/^\s*[-*·]\s+(.*)$/)
    const olMatch = line.match(/^\s*\d+[.)、]\s*(.*)$/)

    if (!line.trim()) {
      flushPara()
      flushList()
      continue
    }
    if (ulMatch) {
      flushPara()
      if (!list || list.type !== 'ul') {
        flushList()
        list = { type: 'ul', items: [] }
      }
      list.items.push(ulMatch[1])
      continue
    }
    if (olMatch) {
      flushPara()
      if (!list || list.type !== 'ol') {
        flushList()
        list = { type: 'ol', items: [] }
      }
      list.items.push(olMatch[1])
      continue
    }
    flushList()
    para.push(line.trim())
  }
  flushPara()
  flushList()
  return out.join('')
}
