/**
 * qaMatcher.js — 模拟智能体 QA 匹配与回复引擎（纯 JS，零依赖，不绑定任何框架）
 *
 * 5 级漏斗：
 *   1. 红线关键词检测
 *   2. 精确匹配（标准问题 / 同义问法）
 *   3. 关键词加权 + Bi-gram（Dice）相似度打分
 *   4. 低置信度区间 → 「您是不是想问」
 *   5. 兜底话术
 */

const PUNCT_RE = /[\s\u3000，。！？、；：""''「」『』（）《》〈〉【】〔〕…—·~～,.!?;:"'()\[\]{}<>`@#$%^&*_+=|\\/]/g

/** 文本标准化：转小写、去标点、去空白 */
export function normalizeText(input) {
  return String(input == null ? '' : input)
    .toLowerCase()
    .replace(PUNCT_RE, '')
}

/** 拆分为字符二元组集合 */
export function bigrams(str) {
  const s = String(str || '')
  const set = new Set()
  if (s.length <= 1) {
    if (s) set.add(s)
    return set
  }
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2))
  return set
}

/** Dice 系数：2|A∩B| / (|A|+|B|) */
export function diceCoefficient(a, b) {
  const A = bigrams(a)
  const B = bigrams(b)
  if (!A.size || !B.size) return 0
  let inter = 0
  for (const g of A) if (B.has(g)) inter++
  return (2 * inter) / (A.size + B.size)
}

/** 关键词权重：2 字词 +1，3~4 字 +1.6，5 字以上 +2.2 */
function keywordWeight(word) {
  const len = normalizeText(word).length
  if (len <= 2) return 1
  if (len <= 4) return 1.6
  return 2.2
}

/** 关键词归一化得分：饱和曲线，避免长尾关键词堆叠失真 */
function keywordScore(weightSum) {
  if (weightSum <= 0) return 0
  return Math.min(1, 1 - Math.pow(0.42, weightSum))
}

function similarityScore(input, qa) {
  let best = 0
  const targets = [qa.question, ...(qa.synonyms || [])].filter(Boolean)
  for (const raw of targets) {
    const t = normalizeText(raw)
    if (!t) continue
    // 包含关系直接给高相似度，处理「加长问句 / 只说关键词」场景
    if (input.length >= 2 && (input.includes(t) || t.includes(input))) {
      best = Math.max(best, 0.94)
      continue
    }
    best = Math.max(best, diceCoefficient(input, t))
  }
  return best
}

/**
 * 对单条 QA 打分
 * @returns {{ score:number, kwScore:number, simScore:number, hits:string[] }}
 */
export function scoreQa(input, qa) {
  const norm = normalizeText(input)
  const hits = []
  let weightSum = 0

  for (const kw of qa.keywords || []) {
    const k = normalizeText(kw)
    if (!k) continue
    if (norm.includes(k)) {
      hits.push(kw)
      weightSum += keywordWeight(kw)
    }
  }

  const kwScore = keywordScore(weightSum)
  const simScore = similarityScore(norm, qa)
  let score = Math.min(1, kwScore * 0.65 + simScore * 0.35)

  // 强命中：2 个以上长关键词，直接抬升至可信区间
  const longHits = hits.filter((h) => normalizeText(h).length >= 4).length
  if (longHits >= 2) score = Math.max(score, 0.85)

  return { score, kwScore, simScore, hits }
}

function fallbackResult(config, extra = {}) {
  return {
    answer: config.fallbackReply || '抱歉，这个问题我暂时还在学习中，您可以换一种说法提问。',
    matchType: 'fallback',
    score: 0,
    matchedQa: null,
    matchedKeywords: [],
    suggestions: [],
    followUps: [],
    transferHuman: false,
    ...extra
  }
}

/**
 * 主入口：根据草稿/发布配置匹配用户输入
 * @param {string} rawInput 用户输入
 * @param {object} config AgentConfig
 * @returns {{answer:string, matchType:string, score:number, matchedQa:object|null,
 *            matchedKeywords:string[], suggestions:Array, followUps:string[], transferHuman:boolean}}
 */
export function matchAnswer(rawInput, config) {
  const cfg = config || {}
  const input = normalizeText(rawInput)

  if (!input) return fallbackResult(cfg)

  // —— L1 红线关键词 ——
  const redlineHit = (cfg.redlineKeywords || []).find((kw) => {
    const k = normalizeText(kw)
    return k && input.includes(k)
  })
  if (redlineHit) {
    return {
      answer: cfg.redlineReply || '该问题涉及人工核实，已为您转接人工客服。',
      matchType: 'redline',
      score: 1,
      matchedQa: null,
      matchedKeywords: [redlineHit],
      suggestions: [],
      followUps: [],
      transferHuman: cfg.redlineTransferHuman !== false
    }
  }

  const enabledQa = (cfg.qaList || []).filter((qa) => qa.enabled !== false && qa.question)

  // —— L2 精确匹配 ——
  for (const qa of enabledQa) {
    const variants = [qa.question, ...(qa.synonyms || [])]
    if (variants.some((v) => normalizeText(v) === input)) {
      return {
        answer: qa.answer || '',
        matchType: 'exact',
        score: 1,
        matchedQa: qa,
        matchedKeywords: [],
        suggestions: [],
        followUps: qa.followUpQuestions || [],
        transferHuman: !!qa.transferHuman
      }
    }
  }

  // —— L3 关键词 + 相似度打分 ——
  const ranked = enabledQa
    .map((qa) => ({ qa, ...scoreQa(rawInput, qa) }))
    .sort((a, b) => b.score - a.score)

  const threshold = typeof cfg.matchThreshold === 'number' ? cfg.matchThreshold : 0.35
  const best = ranked[0]

  if (best && best.score >= threshold) {
    return {
      answer: best.qa.answer || '',
      matchType: best.hits.length ? 'keyword' : 'fuzzy',
      score: Number(best.score.toFixed(2)),
      matchedQa: best.qa,
      matchedKeywords: best.hits,
      suggestions: [],
      followUps: best.qa.followUpQuestions || [],
      transferHuman: !!best.qa.transferHuman
    }
  }

  // —— L4 低置信度：给出候选问题 ——
  if (best && best.score >= threshold * 0.6) {
    return {
      answer: '您是不是想问以下问题？点击即可查看答案。',
      matchType: 'suggest',
      score: Number(best.score.toFixed(2)),
      matchedQa: null,
      matchedKeywords: best.hits || [],
      suggestions: ranked
        .slice(0, 3)
        .filter((c) => c.score > 0)
        .map((c) => ({ qaId: c.qa.id, question: c.qa.question, score: Number(c.score.toFixed(2)) })),
      followUps: [],
      transferHuman: false
    }
  }

  // —— L5 兜底 ——
  return fallbackResult(cfg, { score: best ? Number(best.score.toFixed(2)) : 0 })
}

export const MATCH_TYPE_LABEL = {
  redline: '红线拦截',
  exact: '精确匹配',
  keyword: '关键词命中',
  fuzzy: '相似度匹配',
  suggest: '低置信度引导',
  fallback: '兜底回复'
}
