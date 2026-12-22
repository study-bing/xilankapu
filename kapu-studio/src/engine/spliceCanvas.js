/** 拼接几何：百分比坐标系。
 *  两套模型并存：
 *  1) 平面模型：layer 用 x/y/width/height/rotation（相对整张底图 %），用于没有织物面的底板（重生挑战等）。
 *  2) 织物面模型：template.quad 给出织物面的四个角（%, [左上,右上,右下,左下]），layer 用 u/v/w/h
 *     落在织物面的仿射坐标里，渲染时按面透视/倾斜铺开，所以织片是「缝在面上」而不是浮在图上。
 */
import { drawFittedPatch, drawFittedFlatPatch, hasTransparency } from './fitPatch.js'


export function rectQuad(region) {
  const x = region?.x ?? 20
  const y = region?.y ?? 20
  const w = region?.width ?? 60
  const h = region?.height ?? 60
  return [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h }
  ]
}

export function quadBBox(quad) {
  const xs = quad.map((p) => p.x)
  const ys = quad.map((p) => p.y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

export function faceFrame(quad) {
  const [tl, tr, , bl] = quad
  return {
    o: { x: tl.x, y: tl.y },
    ex: { x: tr.x - tl.x, y: tr.y - tl.y },
    ey: { x: bl.x - tl.x, y: bl.y - tl.y },
    rotation: (Math.atan2(tr.y - tl.y, tr.x - tl.x) * 180) / Math.PI
  }
}

/** 仿射面坐标 → 图片百分比坐标 */
export function facePoint(frame, u, v) {
  return {
    x: frame.o.x + frame.ex.x * u + frame.ey.x * v,
    y: frame.o.y + frame.ex.y * u + frame.ey.y * v
  }
}

export function bilinearPoint(quad, u, v) {
  const [tl, tr, br, bl] = quad
  const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u }
  const bottom = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u }
  return { x: top.x + (bottom.x - top.x) * v, y: top.y + (bottom.y - top.y) * v }
}

/** 逆双线性：给定百分比点，求它落在面四角里的 (u,v)，用于判断是否在织物面内。 */
export function quadUv(quad, point) {
  const [tl, tr, br, bl] = quad
  const ex = { x: tr.x - tl.x, y: tr.y - tl.y }
  const ey = { x: bl.x - tl.x, y: bl.y - tl.y }
  const dx = { x: br.x - tl.x - ex.x - ey.x, y: br.y - tl.y - ex.y - ey.y }
  let u = 0.5
  let v = 0.5
  for (let i = 0; i < 8; i += 1) {
    const fx = tl.x + ex.x * u + ey.x * v + dx.x * u * v - point.x
    const fy = tl.y + ex.y * u + ey.y * v + dx.y * u * v - point.y
    const j11 = ex.x + dx.x * v
    const j12 = ey.x + dx.x * u
    const j21 = ex.y + dx.y * v
    const j22 = ey.y + dx.y * u
    const det = j11 * j22 - j12 * j21
    if (Math.abs(det) < 1e-9) break
    u -= (j22 * fx - j12 * fy) / det
    v -= (-j21 * fx + j11 * fy) / det
    u = Math.min(2, Math.max(-1, u))
    v = Math.min(2, Math.max(-1, v))
  }
  const px = tl.x + ex.x * u + ey.x * v + dx.x * u * v
  const py = tl.y + ex.y * u + ey.y * v + dx.y * u * v
  const inside =
    u >= -0.015 && u <= 1.015 && v >= -0.015 && v <= 1.015 &&
    Math.abs(px - point.x) < 0.8 && Math.abs(py - point.y) < 0.8
  return { u, v, inside }
}

/** 织片四角（面坐标）——带旋转的矩形，返回 [tl,tr,br,bl]（u,v） */
export function layerCorners(layer) {
  const rad = ((Number(layer.rotation) || 0) * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const hw = (Number(layer.w) || 0.4) / 2
  const hh = (Number(layer.h) || 0.4) / 2
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh]
  ].map(([x, y]) => ({
    u: layer.u + x * cos - y * sin,
    v: layer.v + x * sin + y * cos
  }))
}

export function layerInsideFace(layer, quad) {
  return layerCorners(layer).every((corner) => {
    const p = bilinearPoint(quad, corner.u, corner.v)
    return quadUv(quad, p).inside
  })
}

/** 把越界面约束回面内：先夹住中心，再等比缩小。 */
export function clampLayerToFace(layer, quad) {
  const next = { ...layer }
  next.u = Math.min(1, Math.max(0, next.u))
  next.v = Math.min(1, Math.max(0, next.v))
  if (layerInsideFace(next, quad)) return next
  const w0 = next.w
  const h0 = next.h
  for (let step = 0.96; step > 0.2; step -= 0.04) {
    next.w = w0 * step
    next.h = h0 * step
    if (layerInsideFace(next, quad)) return next
  }
  next.w = Math.min(w0, 0.24)
  next.h = Math.min(h0, 0.24)
  return next
}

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

/* ------------------------------------------------------------------ */
/* 织片贴图：网格透视 + 毛边遮罩 + 正片叠底，让织片像缝在布面上         */
/* ------------------------------------------------------------------ */

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

/** 在 uv 面上生成带毛边的多边形路径，再映射到屏幕像素。 */
function patchPath(ctx, project, { seed = 1, inset = 0.014, ragged = 0.012 } = {}) {
  const steps = 12
  const points = []
  const a = inset
  const b = 1 - inset
  const edges = [
    [
      [a, a],
      [b, a]
    ],
    [
      [b, a],
      [b, b]
    ],
    [
      [b, b],
      [a, b]
    ],
    [
      [a, b],
      [a, a]
    ]
  ]
  let n = 0
  for (const [from, to] of edges) {
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps
      const u = from[0] + (to[0] - from[0]) * t
      const v = from[1] + (to[1] - from[1]) * t
      const jitter = (hash(seed * 0.37 + n * 1.7) - 0.5) * ragged
      const du = to[0] === from[0] ? jitter : 0
      const dv = to[1] === from[1] ? jitter : 0
      points.push(project(u + du, v + dv))
      n += 1
    }
  }
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y)
  ctx.closePath()
  return points
}

/** 把图片按四角做透视网格贴图（Canvas2D 只有仿射，用细分网格逼近）。 */
export function drawTextureQuad(ctx, image, destQuad, { grid = 8, srcRect } = {}) {
  const src = srcRect || { x: 0, y: 0, width: image.width, height: image.height }
  const [tl, tr, br, bl] = destQuad
  const point = (u, v) => bilinearPoint([tl, tr, br, bl], u, v)
  for (let i = 0; i < grid; i += 1) {
    for (let j = 0; j < grid; j += 1) {
      const u0 = i / grid
      const u1 = (i + 1) / grid
      const v0 = j / grid
      const v1 = (j + 1) / grid
      const p00 = point(u0, v0)
      const p10 = point(u1, v0)
      const p01 = point(u0, v1)
      const p11 = point(u1, v1)
      const sx = src.x + src.width * u0
      const sy = src.y + src.height * v0
      const sw = src.width * (u1 - u0)
      const sh = src.height * (v1 - v0)
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(p00.x - 0.7, p00.y - 0.7)
      ctx.lineTo(p10.x + 0.7, p10.y - 0.7)
      ctx.lineTo(p11.x + 0.7, p11.y + 0.7)
      ctx.lineTo(p01.x - 0.7, p01.y + 0.7)
      ctx.closePath()
      ctx.clip()
      const a = (p10.x - p00.x) / sw
      const b = (p10.y - p00.y) / sw
      const c = (p01.x - p00.x) / sh
      const d = (p01.y - p00.y) / sh
      ctx.transform(a, b, c, d, p00.x - a * sx - c * sy, p00.y - b * sx - d * sy)
      ctx.drawImage(image, 0, 0)
      ctx.restore()
    }
  }
}

let scratch = null

/** 生成一块织片纹理（毛边 + 内阴影），返回 canvas。texW/texH 为纹理像素尺寸。 */
export function makePatchTexture(image, texW, texH, { seed = 1, inset = 0.012, ragged = 0.02 } = {}) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const W = Math.max(8, Math.ceil(texW))
  const H = Math.max(8, Math.ceil(texH))
  if (!scratch) scratch = document.createElement('canvas')
  scratch.width = Math.ceil(W * dpr)
  scratch.height = Math.ceil(H * dpr)
  const tctx = scratch.getContext('2d')
  tctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  tctx.clearRect(0, 0, W, H)
  // 取织片中间一块，避开扫描图边缘的灰边/水印
  const crop = {
    x: image.width * 0.26,
    y: image.height * 0.26,
    width: image.width * 0.48,
    height: image.height * 0.48
  }
  tctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, W, H)
  // 毛边：带模糊的路径做 destination-in
  tctx.save()
  tctx.globalCompositeOperation = 'destination-in'
  tctx.filter = 'blur(2px)'
  patchPath(tctx, (u, v) => ({ x: u * W, y: v * H }), { seed, inset, ragged })
  tctx.fillStyle = '#000'
  tctx.fill()
  tctx.restore()
  tctx.filter = 'none'
  // 布面内阴影：越靠边越暗，模拟压进布里的层次
  tctx.save()
  tctx.globalCompositeOperation = 'source-atop'
  const edge = tctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.16, W / 2, H / 2, Math.max(W, H) * 0.62)
  edge.addColorStop(0, 'rgba(0,0,0,0)')
  edge.addColorStop(0.78, 'rgba(40,24,18,0.16)')
  edge.addColorStop(1, 'rgba(30,18,12,0.34)')
  tctx.fillStyle = edge
  tctx.fillRect(0, 0, W, H)
  tctx.restore()
  return { canvas: scratch, W, H }
}

/** 兼容旧接口：以画布原点为中心画织片。 */
export function drawFabricPatch(ctx, image, { w, h, rotation = 0, seed = 1, alpha = 0.96, stitch = '#5b3a3f' }) {
  if (!(w > 4 && h > 4)) return
  const tex = makePatchTexture(image, w, h, { seed })
  ctx.save()
  ctx.rotate((rotation * Math.PI) / 180)
  ctx.globalAlpha = alpha
  ctx.drawImage(tex.canvas, -tex.W / 2, -tex.H / 2, tex.W, tex.H)
  ctx.restore()
}

function shadowQuad(ctx, quad, alpha = 0.2) {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(quad[0].x, quad[0].y)
  for (let i = 1; i < quad.length; i += 1) ctx.lineTo(quad[i].x, quad[i].y)
  ctx.closePath()
  ctx.fillStyle = `rgba(48, 34, 24, ${alpha})`
  ctx.strokeStyle = `rgba(48, 34, 24, ${alpha})`
  ctx.lineWidth = 6
  ctx.filter = 'blur(7px)'
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** 面坐标织片：按织物面四角做透视贴图，阴影 → 织片 → 沿边缝线。u/v 为织片中心。 */
export function drawSurfaceLayer(ctx, image, layer, quadPx, options = {}) {
  const uvCorners = layerCorners(layer)
  const dest = uvCorners.map((c) => bilinearPoint(quadPx, c.u, c.v))
  if (dest.some((p) => !Number.isFinite(p.x))) return
  const xs = dest.map((p) => p.x)
  const ys = dest.map((p) => p.y)
  const w = Math.max(...xs) - Math.min(...xs)
  const h = Math.max(...ys) - Math.min(...ys)
  shadowQuad(ctx, dest.map((p) => ({ x: p.x + 2, y: p.y + 3.5 })), options.readonly ? 0.16 : 0.24)

  const tex = makePatchTexture(image, Math.max(16, w), Math.max(16, h), {
    seed: options.seed ?? 1
  })
  // 织片本体
  ctx.save()
  ctx.globalAlpha = options.alpha ?? 0.97
  drawTextureQuad(ctx, tex.canvas, dest, { grid: 10 })
  ctx.restore()

  // 顺着布面的光：右上偏亮、左下压暗，让织片跟底布同一个光源
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(dest[0].x, dest[0].y)
  for (let i = 1; i < dest.length; i += 1) ctx.lineTo(dest[i].x, dest[i].y)
  ctx.closePath()
  ctx.clip()
  const light = ctx.createLinearGradient(dest[1].x, dest[1].y, dest[3].x, dest[3].y)
  light.addColorStop(0, 'rgba(255, 249, 236, 0.18)')
  light.addColorStop(0.5, 'rgba(255, 249, 236, 0.02)')
  light.addColorStop(1, 'rgba(44, 30, 20, 0.22)')
  ctx.fillStyle = light
  ctx.fillRect(Math.min(...xs) - 4, Math.min(...ys) - 4, w + 8, h + 8)
  ctx.restore()

  // 缝线：沿织片四边走虚线，跟着布面透视走
  ctx.save()
  const cx = (xs[0] + xs[2]) / 2
  const cy = (ys[0] + ys[2]) / 2
  const sc = dest.map((p) => ({ x: p.x + (cx - p.x) * 0.045, y: p.y + (cy - p.y) * 0.045 }))
  ctx.beginPath()
  ctx.moveTo(sc[0].x, sc[0].y)
  for (let i = 1; i < sc.length; i += 1) ctx.lineTo(sc[i].x, sc[i].y)
  ctx.closePath()
  ctx.strokeStyle = options.stitch || '#6b3a3f'
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 1.3
  ctx.setLineDash([5, 4])
  ctx.stroke()
  ctx.restore()
}

/** 配件：贴在织物面上时按面四角做轻微透视，阴影柔化、不吃白底。 */
export function drawAccessoryLayer(ctx, image, { x, y, w, h, rotation = 0 }, options = {}) {
  // 软阴影：偏移更小、更淡、更模糊，避免硬边贴片感
  if (!options.readonly) {
    ctx.save()
    ctx.globalAlpha = 0.22
    ctx.filter = 'blur(6px)'
    ctx.fillStyle = 'rgba(48, 34, 24, 0.5)'
    ctx.beginPath()
    ctx.ellipse(x + w * 0.03, y + h * 0.09, w * 0.42, h * 0.34, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((rotation * Math.PI) / 180)
  // 配件图若带白底，用 multiply 吃掉白底；抠成透明 PNG 的走正常叠合，否则颜色会被底下的布压暗
  ctx.globalCompositeOperation = hasTransparency(image) ? 'source-over' : 'multiply'
  ctx.drawImage(image, -w / 2, -h / 2, w, h)
  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* 导出与合成                                                          */
/* ------------------------------------------------------------------ */

export function hashSeed(layer) {
  const key = String(layer?.id || layer?.src || 'x')
  let sum = 0
  for (let i = 0; i < key.length; i += 1) sum = (sum * 31 + key.charCodeAt(i)) % 9973
  return sum
}

export async function renderComposite({
  baseSrc,
  layers,
  resolved,
  quad,
  width = 1400,
  background = '#F6F2EB',
  fitContext = null
}) {
  const base = await loadImage(baseSrc)
  const height = Math.round(width * (base.height / base.width))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(base, 0, 0, width, height)
  const toPx = (p) => ({ x: (p.x / 100) * width, y: (p.y / 100) * height })
  const quadPx = (quad || []).map(toPx)
  for (const layer of layers || []) {
    const src = resolved[layer.src] || layer.src
    if (!src) continue
    try {
      const image = await loadImage(src)
      if (layer.kind === 'pattern' && fitContext) {
        // 有贴合素材：导出和画布上看到的一致，织片跟着器物曲面走
        const toScreen = { s: width / fitContext.bw, tx: 0, ty: 0 }
        const options = { readonly: true, baseImage: base, seed: hashSeed(layer) }
        if (quadPx.length === 4 && layer.u != null) {
          drawFittedPatch(ctx, image, layer, quad, fitContext, toScreen, options)
        } else {
          drawFittedFlatPatch(ctx, image, layer, fitContext, toScreen, options)
        }
      } else if (layer.kind === 'pattern' && quadPx.length === 4) {
        drawSurfaceLayer(ctx, image, layer, quadPx, { readonly: true, alpha: 0.96, seed: hashSeed(layer) })
        // 把底布的光影再乘回织片上，褶皱与起伏才对得上
        const corners = layerCorners(layer).map((c) => bilinearPoint(quadPx, c.u, c.v))
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(corners[0].x, corners[0].y)
        for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y)
        ctx.closePath()
        ctx.clip()
        ctx.globalCompositeOperation = 'multiply'
        ctx.globalAlpha = 0.3
        ctx.drawImage(base, 0, 0, width, height)
        ctx.restore()
      } else if (layer.kind === 'accessory') {
        drawAccessoryLayer(ctx, image, {
          x: (layer.x / 100) * width,
          y: (layer.y / 100) * height,
          w: (layer.width / 100) * width,
          h: (layer.height / 100) * height,
          rotation: layer.rotation || 0
        }, { readonly: true })
      } else {
        drawLayer(ctx, image, layer, { x: 0, y: 0, w: width, h: height })
      }
    } catch {
      /* 单层失败不影响其余图层 */
    }
  }
  return canvas
}

export async function canvasToPng(canvas) {
  return canvas.toDataURL('image/png')
}
