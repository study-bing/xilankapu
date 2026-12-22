/**
 * 杂志级高清海报合成引擎（1080×1620，黑金艺术杂志排版）。
 *
 *  - 刊头：REBIRTH · 西兰卡普重生计划 + 作品编号（来自本会话，不伪造单号）
 *  - 中部：双联对比框。左 = 本次旧物原图（高级黑白灰度 + BEFORE）；右 = 本次画布真实合成（暖金边框 + AFTER），
 *          缝合针脚按同一套几何重画在合成图上
 *  - 主标：后台口号（大号衬线鎏金）+ 本次残片自白摘录
 *  - 底部：只有后台同时配置了有效外链与二维码图时才渲染二维码与扫码文案；否则落暗金馆藏印章，不做任何扫码承诺
 *
 * 全部离线绘制：系统衬线 / 黑体 / 等宽字体，无外链字体、无网络图片。
 */
import { buildStitches, drawStitches } from '../components/rebirth/stitchPath.js'
import { loadImage } from './spliceCanvas.js'

export const POSTER_SIZE = { width: 1080, height: 1620 }

const W = POSTER_SIZE.width
const H = POSTER_SIZE.height
const SERIF = '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", SimSun, serif'
const SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif'
const MONO = '"SF Mono", ui-monospace, Menlo, Consolas, monospace'

const DEFAULT_TONE = {
  bg: '#0b0a09',
  surface: '#191512',
  gold: '#d9b26f',
  goldHi: '#f6e4b6',
  crimson: '#a62c3b',
  ink: '#f3ece0'
}

/* ------------------------------------------------------------------ */
/* 颜色与文字工具                                                       */
/* ------------------------------------------------------------------ */

function hexToRgb(color) {
  const value = String(color || '').trim()
  const rgb = value.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])].map((n) => Math.max(0, Math.min(255, Math.round(n))))
  const hex = value.replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex
  if (full.length !== 6) return [217, 178, 111]
  const n = Number.parseInt(full, 16)
  return Number.isNaN(n) ? [217, 178, 111] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function withAlpha(hex, a) {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

function shade(hex, k) {
  const [r, g, b] = hexToRgb(hex)
  return `rgb(${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)})`
}

/** 鎏金渐变：上亮、下沉，模拟金属受光。 */
function goldGradient(ctx, top, bottom, tone) {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom)
  gradient.addColorStop(0, tone.goldHi)
  gradient.addColorStop(0.55, tone.gold)
  gradient.addColorStop(1, shade(tone.gold, 0.78))
  return gradient
}

/** 逐字加字距绘制，返回总宽度。 */
/** 与 spacedText 同一套字距算法，只量不画。 */
function measureSpaced(ctx, text, spacing) {
  const chars = Array.from(String(text || ''))
  const widths = chars.map((ch) => ctx.measureText(ch).width)
  return widths.reduce((sum, n) => sum + n, 0) + spacing * Math.max(0, chars.length - 1)
}

function spacedText(ctx, text, x, y, spacing, align = 'left') {
  const chars = Array.from(String(text || ''))
  const widths = chars.map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((sum, n) => sum + n, 0) + spacing * Math.max(0, chars.length - 1)
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  const prevAlign = ctx.textAlign
  ctx.textAlign = 'left'
  chars.forEach((ch, i) => {
    ctx.fillText(ch, cursor, y)
    cursor += widths[i] + spacing
  })
  ctx.textAlign = prevAlign
  return total
}

/** 按宽度折行；超出 maxLines 的部分收成省略号。 */
function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const chars = Array.from(String(text || '').trim())
  const lines = []
  let line = ''
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i]
    if (ch === '\n') {
      lines.push(line)
      line = ''
      continue
    }
    if (line && ctx.measureText(line + ch).width > maxWidth) {
      lines.push(line)
      line = ''
      if (lines.length >= maxLines) {
        const tail = '…'
        const last = lines[lines.length - 1]
        let cut = last
        while (cut.length > 1 && ctx.measureText(cut + tail).width > maxWidth) cut = cut.slice(0, -1)
        lines[lines.length - 1] = cut + tail
        return lines
      }
    }
    line += ch
  }
  if (line) lines.push(line)
  return lines
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/* ------------------------------------------------------------------ */
/* 图片工具                                                             */
/* ------------------------------------------------------------------ */

/** 铺满裁切（cover）。返回「图片百分比 → 面板像素」的换算，供针脚定位。 */
function drawCover(ctx, image, x, y, w, h) {
  ctx.fillStyle = '#0d0b09'
  ctx.fillRect(x, y, w, h)
  if (!image) return null
  const scale = Math.max(w / image.width, h / image.height)
  const dw = image.width * scale
  const dh = image.height * scale
  const ox = x + (w - dw) / 2
  const oy = y + (h - dh) / 2
  ctx.drawImage(image, ox, oy, dw, dh)
  return {
    toX: (pct) => ox + (pct / 100) * dw,
    toY: (pct) => oy + (pct / 100) * dh,
    sx: dw,
    sy: dh
  }
}

/** 逐像素黑白灰度 + 轻微 S 曲线；取不到像素（跨域等）时保留原图。 */
function toGrayscale(ctx, x, y, w, h) {
  try {
    const image = ctx.getImageData(x, y, w, h)
    const data = image.data
    for (let i = 0; i < data.length; i += 4) {
      const t = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255
      const s = t * t * (3 - 2 * t)
      const v = Math.round((t * 0.5 + s * 0.5) * 255)
      data[i] = v
      data[i + 1] = v
      data[i + 2] = Math.min(255, v + 5)
    }
    ctx.putImageData(image, x, y)
  } catch {
    /* 保留原图 */
  }
}

/* ------------------------------------------------------------------ */
/* 印章                                                                 */
/* ------------------------------------------------------------------ */

function drawSeal(ctx, x, y, size, tone, text = '重生') {
  ctx.save()
  ctx.shadowColor = withAlpha(tone.crimson, 0.6)
  ctx.shadowBlur = 26
  ctx.fillStyle = tone.crimson
  roundRect(ctx, x, y, size, size, size * 0.13)
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.strokeStyle = withAlpha(tone.goldHi, 0.85)
  ctx.lineWidth = 2
  roundRect(ctx, x + size * 0.075, y + size * 0.075, size * 0.85, size * 0.85, size * 0.08)
  ctx.stroke()
  const chars = Array.from(text)
  const font = Math.min(size * 0.36, (size * 0.72) / chars.length)
  ctx.fillStyle = '#fff4e2'
  ctx.font = `700 ${Math.round(font)}px ${SERIF}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const step = font * 1.06
  const top = y + size / 2 - ((chars.length - 1) * step) / 2
  chars.forEach((ch, i) => ctx.fillText(ch, x + size / 2, top + i * step + font * 0.04))
  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* 主流程                                                               */
/* ------------------------------------------------------------------ */

export function validLink(value) {
  return /^https?:\/\/[^\s]+$/i.test(String(value || '').trim())
}

export async function renderPoster({
  beforeSrc = '',
  afterSrc = '',
  slogan = '不完美，才够特别',
  frameSrc = '',
  link = '',
  buyLink = '',
  guideCopy = '',
  qrSrc = '',
  brand = '西兰卡普重生计划',
  workNo = '',
  date = '',
  confession = '',
  confessionNote = '创意拟人演绎',
  /** 缝合针脚位置（图片百分比）：{ x, y, width, height, rotation, inset } */
  stitch = null,
  palette = {}
} = {}) {
  const tone = { ...DEFAULT_TONE, ...palette }
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')

  /* ---------- 底：黑曜石 + 顶部暖金晕 + 细金点 ---------- */
  ctx.fillStyle = tone.bg
  ctx.fillRect(0, 0, W, H)
  const halo = ctx.createRadialGradient(W / 2, 250, 40, W / 2, 250, 880)
  halo.addColorStop(0, withAlpha(tone.gold, 0.17))
  halo.addColorStop(1, withAlpha(tone.gold, 0))
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = withAlpha(tone.gold, 0.05)
  for (let y = 20; y < H; y += 20) {
    for (let x = 20 + ((y / 20) % 2) * 10; x < W; x += 20) ctx.fillRect(x, y, 1.4, 1.4)
  }

  /* ---------- 外框 ---------- */
  ctx.strokeStyle = withAlpha(tone.gold, 0.55)
  ctx.lineWidth = 2
  ctx.strokeRect(36, 36, W - 72, H - 72)
  ctx.strokeStyle = withAlpha(tone.gold, 0.2)
  ctx.lineWidth = 1
  ctx.strokeRect(46, 46, W - 92, H - 92)

  /* ---------- 刊头 ---------- */
  ctx.textBaseline = 'alphabetic'
  // 先量右栏（品牌 + 作品编号），再让字标自动收窄：残片编号越长，字标越小，二者永不相撞
  const noText = [workNo ? `NO. ${workNo}` : '', date].filter(Boolean).join('  ·  ')
  ctx.font = `500 30px ${SANS}`
  const brandWidth = measureSpaced(ctx, brand, 4)
  ctx.font = `500 22px ${MONO}`
  const noWidth = noText ? measureSpaced(ctx, noText, 1) : 0
  const maxWordmark = W - 144 - Math.max(brandWidth, noWidth) - 48
  let wordSize = 96
  let wordSpacing = 16
  ctx.font = `700 ${wordSize}px ${SERIF}`
  const wordWidth = measureSpaced(ctx, 'REBIRTH', wordSpacing)
  if (wordWidth > maxWordmark) {
    const ratio = Math.max(0.62, maxWordmark / wordWidth)
    wordSize = Math.round(wordSize * ratio)
    wordSpacing = Math.round(wordSpacing * ratio)
    ctx.font = `700 ${wordSize}px ${SERIF}`
  }
  ctx.fillStyle = goldGradient(ctx, wordSize, 176, tone)
  spacedText(ctx, 'REBIRTH', 72, 172, wordSpacing)
  ctx.font = `500 30px ${SANS}`
  ctx.fillStyle = tone.ink
  spacedText(ctx, brand, W - 72, 128, 4, 'right')
  ctx.font = `500 22px ${MONO}`
  ctx.fillStyle = tone.gold
  if (noText) spacedText(ctx, noText, W - 72, 170, 1, 'right')
  ctx.fillStyle = withAlpha(tone.gold, 0.85)
  ctx.fillRect(72, 196, W - 144, 3)
  ctx.fillStyle = withAlpha(tone.gold, 0.3)
  ctx.fillRect(72, 204, W - 144, 1)

  /* ---------- 双联对比框 ---------- */
  const pw = 456
  const ph = 600
  const gap = 24
  const top = 250
  const leftX = 72
  const rightX = leftX + pw + gap
  const before = beforeSrc ? await loadImage(beforeSrc).catch(() => null) : null
  const after = afterSrc ? await loadImage(afterSrc).catch(() => null) : null

  // 左：旧物原图，高级黑白灰度
  drawCover(ctx, before, leftX, top, pw, ph)
  toGrayscale(ctx, leftX, top, pw, ph)
  const vignette = ctx.createRadialGradient(
    leftX + pw / 2,
    top + ph / 2,
    pw * 0.35,
    leftX + pw / 2,
    top + ph / 2,
    ph * 0.78
  )
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.34)')
  ctx.fillStyle = vignette
  ctx.fillRect(leftX, top, pw, ph)
  ctx.strokeStyle = withAlpha(tone.ink, 0.26)
  ctx.lineWidth = 1.5
  ctx.strokeRect(leftX + 0.75, top + 0.75, pw - 1.5, ph - 1.5)

  // 右：本次画布真实合成，暖金边框 + 针脚
  const map = drawCover(ctx, after, rightX, top, pw, ph)
  if (map && stitch) {
    const inset = stitch.inset || 0
    let corners
    if (stitch.path?.length) {
      // 贴合模式：针脚沿着可缝区域轮廓走
      corners = stitch.path.map((p) => ({ x: map.toX(p.x), y: map.toY(p.y) }))
    } else {
      const hw = ((stitch.width * (1 - 2 * inset)) / 100) * map.sx / 2
      const hh = ((stitch.height * (1 - 2 * inset)) / 100) * map.sy / 2
      const rad = ((stitch.rotation || 0) * Math.PI) / 180
      const cos = Math.cos(rad)
      const sin = Math.sin(rad)
      const cx = map.toX(stitch.x)
      const cy = map.toY(stitch.y)
      corners = [
        [-hw, -hh],
        [hw, -hh],
        [hw, hh],
        [-hw, hh]
      ].map(([x, y]) => ({ x: cx + x * cos - y * sin, y: cy + x * sin + y * cos }))
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(rightX, top, pw, ph)
    ctx.clip()
    drawStitches(ctx, buildStitches(corners, 11), {
      progress: 1,
      color: tone.gold,
      highlight: tone.goldHi,
      width: 3.2,
      glow: 10
    })
    ctx.restore()
  }
  ctx.save()
  ctx.shadowColor = withAlpha(tone.gold, 0.5)
  ctx.shadowBlur = 26
  ctx.strokeStyle = tone.gold
  ctx.lineWidth = 3
  ctx.strokeRect(rightX + 1.5, top + 1.5, pw - 3, ph - 3)
  ctx.restore()

  // 中缝箭头
  const midX = leftX + pw + gap / 2
  const midY = top + ph / 2
  ctx.strokeStyle = withAlpha(tone.gold, 0.8)
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(midX - 5, midY - 14)
  ctx.lineTo(midX + 4, midY)
  ctx.lineTo(midX - 5, midY + 14)
  ctx.stroke()

  // 标注
  ctx.font = `700 26px ${SERIF}`
  ctx.fillStyle = withAlpha(tone.ink, 0.6)
  spacedText(ctx, 'BEFORE', leftX, top + ph + 46, 6)
  ctx.font = `400 22px ${SANS}`
  ctx.fillStyle = withAlpha(tone.ink, 0.48)
  ctx.fillText('旧物原图', leftX + 168, top + ph + 45)
  ctx.font = `700 26px ${SERIF}`
  ctx.fillStyle = tone.gold
  spacedText(ctx, 'AFTER', rightX, top + ph + 46, 6)
  ctx.font = `400 22px ${SANS}`
  ctx.fillStyle = withAlpha(tone.ink, 0.72)
  ctx.fillText('缝合之后', rightX + 148, top + ph + 45)

  /* ---------- 主标：后台口号 ---------- */
  ctx.textAlign = 'center'
  ctx.font = `700 78px ${SERIF}`
  let sloganSize = 78
  while (sloganSize > 44 && ctx.measureText(slogan || '').width > W - 200) {
    sloganSize -= 4
    ctx.font = `700 ${sloganSize}px ${SERIF}`
  }
  const sloganLines = wrapLines(ctx, slogan, W - 160, 2)
  const sloganStep = sloganSize + 18
  let baseline = 1016
  ctx.fillStyle = withAlpha(tone.gold, 0.5)
  ctx.fillRect(W / 2 - 150, 930, 300, 1)
  ctx.beginPath()
  ctx.moveTo(W / 2, 922)
  ctx.lineTo(W / 2 + 8, 930)
  ctx.lineTo(W / 2, 938)
  ctx.lineTo(W / 2 - 8, 930)
  ctx.closePath()
  ctx.fillStyle = tone.gold
  ctx.fill()
  for (const line of sloganLines) {
    ctx.fillStyle = goldGradient(ctx, baseline - sloganSize, baseline + 10, tone)
    ctx.fillText(line, W / 2, baseline)
    baseline += sloganStep
  }

  /* ---------- 残片自白摘录 ---------- */
  let cursorY = baseline - sloganStep + 54
  ctx.font = `400 32px ${SERIF}`
  ctx.fillStyle = withAlpha(tone.ink, 0.9)
  for (const line of wrapLines(ctx, confession, 820, 3)) {
    ctx.fillText(line, W / 2, cursorY)
    cursorY += 46
  }
  if (confession) {
    ctx.font = `400 21px ${SANS}`
    ctx.fillStyle = withAlpha(tone.ink, 0.46)
    ctx.fillText(`—— 残片自白 · ${confessionNote}`, W / 2, cursorY + 2)
  }
  ctx.textAlign = 'left'

  /* ---------- 底部：二维码（有有效外链 + 二维码图）或馆藏印章 ---------- */
  const footTop = 1336
  ctx.fillStyle = withAlpha(tone.gold, 0.3)
  ctx.fillRect(72, footTop - 26, W - 144, 1)

  const frame = frameSrc ? await loadImage(frameSrc).catch(() => null) : null
  if (frame) {
    // 条框图只做一层极淡的暖底纹（滤色叠加），不抢黑金主调
    const bandW = 560
    const bandH = Math.min(180, Math.round((bandW * frame.height) / frame.width))
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = 0.2
    ctx.beginPath()
    ctx.rect((W - bandW) / 2, footTop - 6, bandW, bandH)
    ctx.clip()
    ctx.drawImage(frame, (W - bandW) / 2, footTop - 6, bandW, bandH)
    ctx.restore()
  }

  const target = [link, buyLink].find(validLink) || ''
  const qr = qrSrc && target ? await loadImage(qrSrc).catch(() => null) : null

  if (qr) {
    const size = 168
    const x = 72
    const y = footTop + 16
    ctx.fillStyle = '#f6f2eb'
    roundRect(ctx, x, y, size, size, 10)
    ctx.fill()
    const scale = Math.min((size - 16) / qr.width, (size - 16) / qr.height)
    const dw = qr.width * scale
    const dh = qr.height * scale
    ctx.drawImage(qr, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh)
    ctx.strokeStyle = withAlpha(tone.gold, 0.7)
    ctx.lineWidth = 1.5
    roundRect(ctx, x, y, size, size, 10)
    ctx.stroke()

    const textX = x + size + 32
    ctx.font = `400 26px ${SANS}`
    ctx.fillStyle = withAlpha(tone.ink, 0.9)
    let lineY = y + 38
    for (const line of wrapLines(ctx, guideCopy || '扫码了解重生计划', 520, 3)) {
      ctx.fillText(line, textX, lineY)
      lineY += 40
    }
    ctx.font = `400 20px ${MONO}`
    ctx.fillStyle = tone.gold
    const shown = target.length > 46 ? `${target.slice(0, 45)}…` : target
    ctx.fillText(shown, textX, y + size - 8)
    drawSeal(ctx, W - 72 - 120, y + 24, 120, tone)
  } else {
    // 无有效外链：只落暗金馆藏印章，不画二维码、不写扫码文案
    const size = 132
    drawSeal(ctx, W / 2 - size / 2, footTop + 6, size, tone)
    ctx.textAlign = 'center'
    ctx.font = `700 28px ${SERIF}`
    ctx.fillStyle = goldGradient(ctx, footTop + 156, footTop + 190, tone)
    spacedText(ctx, '西兰卡普 · 馆藏', W / 2, footTop + 186, 8, 'center')
    ctx.font = `400 21px ${MONO}`
    ctx.fillStyle = withAlpha(tone.ink, 0.46)
    ctx.fillText(date || '', W / 2, footTop + 220)
    ctx.textAlign = 'left'
  }

  return canvas.toDataURL('image/png')
}
