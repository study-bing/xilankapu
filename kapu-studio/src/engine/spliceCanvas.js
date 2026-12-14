/** 拼接几何：百分比坐标系，旋转后四角必须落在允许区内。 */

export function rotatedCorners(layer) {
  const rad = ((Number(layer.rotation) || 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const hw = Number(layer.width) / 2
  const hh = Number(layer.height) / 2
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh]
  ].map(([x, y]) => ({
    x: layer.x + x * cos - y * sin,
    y: layer.y + x * sin + y * cos
  }))
}

export function insideRect(point, rect) {
  return (
    point.x >= rect.x - 0.02 &&
    point.y >= rect.y - 0.02 &&
    point.x <= rect.x + rect.width + 0.02 &&
    point.y <= rect.y + rect.height + 0.02
  )
}

export function layerInside(layer, region) {
  if (!region) return true
  return rotatedCorners(layer).every((point) => insideRect(point, region))
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function mixLayer(from, to, t) {
  return {
    ...to,
    x: lerp(from.x, to.x, t),
    y: lerp(from.y, to.y, t),
    width: lerp(from.width, to.width, t),
    height: lerp(from.height, to.height, t),
    rotation: lerp(from.rotation || 0, to.rotation || 0, t)
  }
}

function shrinkInto(layer, region) {
  const center = {
    ...layer,
    x: region.x + region.width / 2,
    y: region.y + region.height / 2
  }
  if (layerInside(center, region)) return center
  for (let step = 0.92; step >= 0.08; step -= 0.08) {
    const next = { ...center, width: layer.width * step, height: layer.height * step }
    if (layerInside(next, region)) return next
  }
  return {
    ...center,
    width: Math.min(layer.width, region.width * 0.4),
    height: Math.min(layer.height, region.height * 0.4)
  }
}

/** 越界时沿「上一合法位置 → 当前」回退到最近合法姿态。 */
export function reboundLayer(previous, next, region) {
  if (!region || layerInside(next, region)) return { layer: next, rejected: false }
  const origin = previous && layerInside(previous, region) ? previous : shrinkInto(next, region)
  if (!layerInside(origin, region)) return { layer: shrinkInto(next, region), rejected: true }
  let low = 0
  let high = 1
  let best = origin
  for (let i = 0; i < 14; i += 1) {
    const mid = (low + high) / 2
    const sample = mixLayer(origin, next, mid)
    if (layerInside(sample, region)) {
      best = sample
      low = mid
    } else {
      high = mid
    }
  }
  return { layer: best, rejected: true }
}

export function hitLayer(layer, x, y) {
  const rad = (-(Number(layer.rotation) || 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const dx = x - layer.x
  const dy = y - layer.y
  const lx = dx * cos - dy * sin
  const ly = dx * sin + dy * cos
  return Math.abs(lx) <= layer.width / 2 && Math.abs(ly) <= layer.height / 2
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image'))
    image.src = src
  })
}

export function drawContain(ctx, image, width, height) {
  const scale = Math.min(width / image.width, height / image.height)
  const w = image.width * scale
  const h = image.height * scale
  const x = (width - w) / 2
  const y = (height - h) / 2
  ctx.drawImage(image, x, y, w, h)
  return { x, y, w, h }
}

export function drawLayer(ctx, image, layer, frame) {
  const cx = frame.x + (layer.x / 100) * frame.w
  const cy = frame.y + (layer.y / 100) * frame.h
  const w = (layer.width / 100) * frame.w
  const h = (layer.height / 100) * frame.h
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(((layer.rotation || 0) * Math.PI) / 180)
  ctx.drawImage(image, -w / 2, -h / 2, w, h)
  ctx.restore()
}

export async function renderComposite({ baseSrc, layers, resolved, width = 1400, background = '#F6F2EB' }) {
  const base = await loadImage(baseSrc)
  const height = Math.round(width * (base.height / base.width))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)
  const frame = drawContain(ctx, base, width, height)
  for (const layer of layers || []) {
    const src = resolved[layer.src] || layer.src
    if (!src) continue
    try {
      const image = await loadImage(src)
      drawLayer(ctx, image, layer, frame)
    } catch {
      /* 单层失败不影响其余图层 */
    }
  }
  return canvas
}

export async function canvasToPng(canvas) {
  return canvas.toDataURL('image/png')
}
