/**
 * qaImporter.js — QA 批量导入解析器（JSON / CSV / 快捷文本），纯 JS 零依赖
 */

import { genId } from './storageAdapter.js'

/* ------------------------------- 通用工具 ------------------------------- */

function normalizeKeywords(raw) {
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean)
  return String(raw || '')
    .split(/[|、,，;；/]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function normalizeFollowUps(raw) {
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean).slice(0, 3)
  return String(raw || '')
    .split(/[|、;；]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3)
}

function truthy(value) {
  const v = String(value == null ? '' : value).trim().toLowerCase()
  return ['1', 'true', 'yes', 'y', '是', '转人工', '需要'].includes(v)
}

/** 统一构建 QA 条目 */
export function buildQaItem(source = {}) {
  const question = String(source.question || '').trim()
  const answer = String(source.answer || '').trim()
  return {
    id: source.id || genId('qa'),
    category: String(source.category || '未分类').trim() || '未分类',
    question,
    keywords: normalizeKeywords(source.keywords),
    synonyms: normalizeKeywords(source.synonyms),
    answer,
    followUpQuestions: normalizeFollowUps(source.followUpQuestions),
    transferHuman: truthy(source.transferHuman),
    enabled: source.enabled === undefined ? true : !!source.enabled
  }
}

/** 校验：返回 { valid, invalid } */
export function validateQaItems(items) {
  const valid = []
  const invalid = []
  items.forEach((item, index) => {
    if (!item.question) invalid.push({ index, reason: '缺少标准问题', item })
    else if (!item.answer) invalid.push({ index, reason: '缺少标准答案', item })
    else valid.push(item)
  })
  return { valid, invalid }
}

/* --------------------------------- JSON --------------------------------- */

export function parseJsonQa(text) {
  const data = JSON.parse(text)
  const list = Array.isArray(data) ? data : data.qaList || data.items
  if (!Array.isArray(list)) throw new Error('JSON 结构不正确，应为 QAItem 数组')
  return list.map((raw) =>
    buildQaItem({
      id: raw.id,
      category: raw.category,
      question: raw.question || raw.q || raw.title,
      keywords: raw.keywords || raw.k,
      synonyms: raw.synonyms || raw.similar,
      answer: raw.answer || raw.a || raw.reply,
      followUpQuestions: raw.followUpQuestions || raw.followUps,
      transferHuman: raw.transferHuman,
      enabled: raw.enabled
    })
  )
}

/* ---------------------------------- CSV --------------------------------- */

/** 轻量 CSV 解析：支持双引号包裹、引号转义、字段内换行 */
export function parseCsvRows(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  const src = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field.length || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((cell) => String(cell).trim() !== ''))
}

const HEADER_ALIASES = {
  category: ['分类', '类别', 'category', '分类标签'],
  question: ['标准问题', '问题', 'question', '问', 'q'],
  keywords: ['关键词', '关键字', 'keywords', 'keyword', 'k'],
  synonyms: ['同义问法', '同义', '相似问法', 'synonyms'],
  answer: ['标准答案', '答案', 'answer', '回复', 'a'],
  transferHuman: ['是否转人工', '转人工', 'transferhuman', 'transfer'],
  followUpQuestions: ['关联追问', '追问', 'followup', 'followups']
}

function resolveHeaderIndex(headerRow) {
  const map = {}
  headerRow.forEach((cell, index) => {
    const key = String(cell || '')
      .trim()
      .toLowerCase()
      .replace(/\s/g, '')
      // 去掉表头里的括号说明，如「关键词(用|或、分隔)」
      .replace(/[（(][^）)]*[）)]/g, '')
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.some((a) => a.toLowerCase() === key)) {
        if (map[field] === undefined) map[field] = index
      }
    }
  })
  return map
}

export function parseCsvQa(text) {
  const rows = parseCsvRows(text)
  if (!rows.length) throw new Error('CSV 内容为空')

  const headerMap = resolveHeaderIndex(rows[0])
  const hasHeader = Object.keys(headerMap).length >= 2
  const map = hasHeader
    ? headerMap
    : { category: 0, question: 1, keywords: 2, answer: 3, transferHuman: 4 }
  const body = hasHeader ? rows.slice(1) : rows

  return body.map((cells) =>
    buildQaItem({
      category: cells[map.category],
      question: cells[map.question],
      keywords: cells[map.keywords],
      synonyms: cells[map.synonyms],
      answer: cells[map.answer],
      followUpQuestions: cells[map.followUpQuestions],
      transferHuman: cells[map.transferHuman]
    })
  )
}

/* ------------------------------- 快捷文本 ------------------------------- */

/**
 * 解析形如：
 * Q: 问题
 * K: 关键词1, 关键词2
 * A: 答案（可多行）
 * （空行分隔多条）
 */
export function parseTextQa(text) {
  const blocks = String(text || '')
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)

  const items = []
  for (const block of blocks) {
    const lines = block.split('\n')
    let current = null
    const draft = { answerLines: [] }
    for (const line of lines) {
      const m = line.match(/^\s*(Q|K|A|问|答|关键词|分类|C)\s*[:：]\s*(.*)$/i)
      if (m) {
        const tag = m[1].toUpperCase()
        const rest = m[2]
        if (tag === 'Q' || tag === '问') {
          current = 'question'
          draft.question = rest
        } else if (tag === 'K' || tag === '关键词') {
          current = 'keywords'
          draft.keywords = rest
        } else if (tag === 'A' || tag === '答') {
          current = 'answer'
          draft.answerLines = [rest]
        } else if (tag === 'C' || tag === '分类') {
          current = 'category'
          draft.category = rest
        }
        continue
      }
      // 续行：接到当前字段
      if (current === 'answer') draft.answerLines.push(line)
      else if (current === 'question') draft.question = `${draft.question || ''}${line.trim()}`
    }
    const item = buildQaItem({
      category: draft.category,
      question: draft.question,
      keywords: draft.keywords,
      answer: (draft.answerLines || []).join('\n').trim()
    })
    if (item.question || item.answer) items.push(item)
  }
  return items
}

/* -------------------------------- 统一入口 ------------------------------- */

export function parseQaPayload(text, format) {
  const raw = String(text || '').trim()
  if (!raw) throw new Error('内容为空')

  let fmt = format
  if (!fmt || fmt === 'auto') {
    if (raw.startsWith('[') || raw.startsWith('{')) fmt = 'json'
    else if (/^\s*(Q|问)\s*[:：]/im.test(raw)) fmt = 'text'
    else fmt = 'csv'
  }

  if (fmt === 'json') return parseJsonQa(raw)
  if (fmt === 'text') return parseTextQa(raw)
  return parseCsvQa(raw)
}

/* ------------------------------- 模板导出 ------------------------------- */

export const JSON_TEMPLATE = JSON.stringify(
  [
    {
      category: '产品介绍',
      question: '这个产品有什么特点？',
      keywords: ['特点', '优势', '卖点'],
      synonyms: ['有什么优势', '好在哪里'],
      answer: '这里填写标准答案，支持 **Markdown** 语法。',
      followUpQuestions: ['价格是多少？'],
      transferHuman: false,
      enabled: true
    }
  ],
  null,
  2
)

export const CSV_TEMPLATE = `分类,标准问题,关键词(用|或、分隔),标准答案,是否转人工(0/1)
产品介绍,这个产品有什么特点？,特点|优势|卖点,这里填写标准答案。,0
售后服务,可以退换吗？,退换|退货|七天无理由,退换条件以商品页公示的售后政策为准。,1`

export const TEXT_TEMPLATE = `Q: 下单后多久发货？
K: 发货, 物流, 快递
A: 现货商品一般在下单后 48 小时内发出。

Q: 可以退换吗？
K: 退货, 换货, 七天无理由
A: 支持七天无理由退换，请联系客服办理。`
