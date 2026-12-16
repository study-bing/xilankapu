/**
 * 金线缝合的几何与绘制。
 *
 * 缝合台上的实时特效（GoldThreadStitch.vue）和海报引擎（posterCanvas.js）共用这一套针脚，
 * 保证「缝在画布上」和「印在海报上」是同一种线迹，不会出现两套各画各的。
 *
 * 坐标单位由调用方决定（屏幕特效用 CSS 像素，海报用海报像素），这里只管几何。
 */

/** 四角顺序：左上 → 右上 → 右下 → 左下，闭合走一圈。 */
export function buildStitches(corners, pitch = 12) {
  const stitches = []
  if (!corners || corners.length < 4) return stitches
  for (let edge = 0; edge < corners.length; edge += 1) {
    const a = corners[edge]
    const b = corners[(edge + 1) % corners.length]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy)
    if (len < 1e-3) continue
    const ux = dx / len
    const uy = dy / len
    const nx = -uy
    const ny = ux
    // 每条边至少 3 针，避免短边只落一两个点看不出是锁边
    const count = Math.max(3, Math.round(len / pitch))
    const seg = len / count
    for (let i = 0; i < count; i += 1) {
      const from = i * seg + seg * 0.2
      const to = (i + 1) * seg - seg * 0.2
      // 针脚略微斜跨边线（锁边针的走针方式），而不是贴着边画一条虚线
      const lean = seg * 0.2
      stitches.push({
        x1: a.x + ux * from + nx * lean,
        y1: a.y + uy * from + ny * lean,
        x2: a.x + ux * to - nx * lean,
        y2: a.y + uy * to - ny * lean,
        edge
      })
    }
  }
  return stitches
}

/**
 * 画针脚。progress 0~1：缝完的整根画，正在缝的那一针按比例画。
 * 返回当前针尖位置（已缝完返回 null），特效层拿它撒金粉、播针脚声。
 */
export function drawStitches(ctx, stitches, { progress = 1, color = '#d9b26f', highlight = '', width = 2.2, glow = 6 } = {}) {
  if (!ctx || !stitches || !stitches.length) return null
  const total = stitches.length
  const head = Math.max(0, Math.min(1, progress)) * total
  const done = Math.floor(head)
  const rest = head - done
  const active = done < total ? stitches[done] : null
  const k = Math.max(0, Math.min(1, rest))

  const path = () => {
    ctx.beginPath()
    for (let i = 0; i < done; i += 1) {
      const s = stitches[i]
      ctx.moveTo(s.x1, s.y1)
      ctx.lineTo(s.x2, s.y2)
    }
    if (active && k > 0.02) {
      ctx.moveTo(active.x1, active.y1)
      ctx.lineTo(active.x1 + (active.x2 - active.x1) * k, active.y1 + (active.y2 - active.y1) * k)
    }
  }

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  // 第一遍：金线本体 + 外发光
  ctx.strokeStyle = color
  ctx.lineWidth = width
  if (glow > 0) {
    ctx.shadowColor = color
    ctx.shadowBlur = glow
  }
  path()
  ctx.stroke()
  // 第二遍：细一号的亮色高光，让线看起来有金属的「丝光」而不是一根平涂的线
  if (highlight) {
    ctx.shadowBlur = 0
    ctx.strokeStyle = highlight
    ctx.lineWidth = Math.max(0.6, width * 0.38)
    path()
    ctx.stroke()
  }
  ctx.restore()

  if (!active) return null
  return {
    x: active.x1 + (active.x2 - active.x1) * k,
    y: active.y1 + (active.y2 - active.y1) * k,
    index: done,
    total
  }
}

/** 四角向中心收缩 ratio（0~1），用来把图层外框收成织片可见边缘。 */
export function insetCorners(corners, ratio) {
  if (!corners || corners.length < 4) return null
  const cx = corners.reduce((sum, p) => sum + p.x, 0) / corners.length
  const cy = corners.reduce((sum, p) => sum + p.y, 0) / corners.length
  const keep = 1 - 2 * ratio
  return corners.map((p) => ({ x: cx + (p.x - cx) * keep, y: cy + (p.y - cy) * keep }))
}
