/**
 * 贴合渲染：让织片跟着器物的曲面走，而不是浮在图上。
 *
 * 流程（全部在底图坐标系里做，最后一次性贴到画布）：
 *  1. 曲面映射：把织片当成一张平布，按器物表面的弧长重新铺开——越靠近轮廓越被压缩，
 *     这就是一块布裹在圆物上被拍成正面的样子；
 *  2. 可缝区域裁切：用遮罩把织片裁成器物上真正能缝的形状，边缘自然跟着器物轮廓；
 *  3. 光影融合：把底图自带的褶皱和曲面明暗乘回织片上，织片才像是长在器物上；
 *  4. 沿轮廓压一圈内阴影、走一圈缝线，布看起来是缝上去的。
 */
import { bilinearPoint, layerCorners, rotatedCorners } from './spliceCanvas.js'

const WORK_MAX = 1280
const GRID = 160

let patchCanvas = null
let tempCanvas = null
const cropCache = new WeakMap()

function canvasOf(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w))
  canvas.height = Math.max(1, Math.round(h))
  return canvas
}

/** 把一张图采样成小网格。遮罩是灰度图（白=可缝），带透明通道的图取「亮度与透明度都满足」的部分。 */
function sampleGrid(image, gw, gh) {
  const canvas = canvasOf(gw, gh)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0, gw, gh)
  const data = ctx.getImageData(0, 0, gw, gh).data
  const out = new Uint8Array(gw * gh)
  for (let i = 0; i < out.length; i += 1) out[i] = Math.min(data[i * 4], data[i * 4 + 3])
  return { data: out, gw, gh }
}

/** 遮罩 → 透明度图，裁切织片时用。 */
function maskToAlphaCanvas(image, w, h) {
  const canvas = canvasOf(w, h)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0, w, h)
  const img = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i + 3] = Math.min(img.data[i], img.data[i + 3])
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

/**
 * 深度图 → 曲面明暗图。
 * 高度差换算成坡度，再和「左上前方打光」做点积：朝向光的鼓面亮，背光的边缘暗。
 * 平坦处归一为 1，只做压暗不做过曝，这样和底图相乘时不会把颜色冲淡。
 */
function buildShadeCanvas(depthImage, w, h) {
  const gw = 240
  const gh = Math.max(2, Math.round((240 * h) / w))
  const grid = sampleGrid(depthImage, gw, gh)
  const canvas = canvasOf(gw, gh)
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(gw, gh)
  const len = Math.hypot(0.45, 0.62, 0.64)
  const lx = -0.45 / len
  const ly = -0.62 / len
  const lz = 0.64 / len
  const slope = (gw / 2) * 0.35
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      const hx1 = grid.data[y * gw + Math.min(gw - 1, x + 1)]
      const hx0 = grid.data[y * gw + Math.max(0, x - 1)]
      const hy1 = grid.data[Math.min(gh - 1, y + 1) * gw + x]
      const hy0 = grid.data[Math.max(0, y - 1) * gw + x]
      const gx = ((hx1 - hx0) / 255) * slope
      const gy = ((hy1 - hy0) / 255) * slope
      const norm = Math.hypot(gx, gy, 1)
      const dot = (-gx * lx - gy * ly + lz) / norm
      const value = Math.min(1, Math.max(0.3, dot / lz))
      const i = (y * gw + x) * 4
      const v = Math.round(value * 255)
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

/** 织片取样范围：素材带白边/水印时只取中间一块，满铺的拼接图几乎整张用。 */
function fabricCrop(image) {
  if (cropCache.has(image)) return cropCache.get(image)
  const size = 16
  const canvas = canvasOf(size, size)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0, size, size)
  const data = ctx.getImageData(0, 0, size, size).data
  let border = 0
  let white = 0
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (x !== 0 && y !== 0 && x !== size - 1 && y !== size - 1) continue
      border += 1
      const i = (y * size + x) * 4
      if (Math.min(data[i], data[i + 1], data[i + 2]) > 232) white += 1
    }
  }
  const inset = white / border > 0.55 ? 0.26 : 0.04
  const crop = {
    x: image.width * inset,
    y: image.height * inset,
    width: image.width * (1 - inset * 2),
    height: image.height * (1 - inset * 2)
  }
  cropCache.set(image, crop)
  return crop
}

/**
 * 织片材质上是否带透明通道。带透明的配件按正常叠合画，带白底的才用正片叠底吃掉白底。
 */
export function hasTransparency(image) {
  if (!image || !image.width) return false
  const canvas = canvasOf(8, 8)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0, 8, 8)
  const data = ctx.getImageData(0, 0, 8, 8).data
  let clear = 0
  for (let i = 3; i < data.length; i += 4) if (data[i] < 200) clear += 1
  return clear > 8
}

/**
 * 贴合上下文：遮罩、深度、轮廓都预处理成画布/网格，绘制时直接查。
 * bulge 是曲面鼓起程度（0=平面，1=几乎鼓成球），shade 是底图光影乘回强度。
 */
export function createFitContext({ baseImage, maskImage, depthImage, contour = null, bulge = 0.4, shade = 0.6 }) {
  if (!baseImage || !maskImage) return null
  const bw = baseImage.width
  const bh = baseImage.height
  const scale = Math.min(1, WORK_MAX / Math.max(bw, bh))
  const w = Math.max(2, Math.round(bw * scale))
  const h = Math.max(2, Math.round(bh * scale))
  const gw = GRID
  const gh = Math.max(2, Math.round((GRID * bh) / bw))
  const grid = sampleGrid(maskImage, gw, gh)

  let sumX = 0
  let sumY = 0
  let count = 0
  let minX = gw
  let maxX = 0
  let minY = gh
  let maxY = 0
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      if (grid.data[y * gw + x] <= 127) continue
      sumX += x
      sumY += y
      count += 1
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  const cx = count ? (sumX / count / gw) * bw : bw / 2
  const cy = count ? (sumY / count / gh) * bh : bh / 2
  let radius = 0
  for (let y = 0; y < gh; y += 1) {
    for (let x = 0; x < gw; x += 1) {
      if (grid.data[y * gw + x] <= 127) continue
      const d = Math.hypot(((x + 0.5) / gw) * bw - cx, ((y + 0.5) / gh) * bh - cy)
      if (d > radius) radius = d
    }
  }

  const lines = (contour?.lines || []).map((line) =>
    line.map(([x, y]) => ({ x: (x / 100) * bw, y: (y / 100) * bh }))
  )

  return {
    bw,
    bh,
    w,
    h,
    scale,
    gw,
    gh,
    grid,
    center: { x: cx, y: cy },
    radius: radius || Math.min(bw, bh) / 4,
    box: count
      ? {
          x: (minX / gw) * 100,
          y: (minY / gh) * 100,
          width: ((maxX - minX + 1) / gw) * 100,
          height: ((maxY - minY + 1) / gh) * 100
        }
      : { x: 0, y: 0, width: 100, height: 100 },
    maskCanvas: maskToAlphaCanvas(maskImage, w, h),
    shadeCanvas: depthImage ? buildShadeCanvas(depthImage, w, h) : null,
    lines,
    bulge,
    shade
  }
}

/** 落点是否落在可缝区域里（底图百分比）。 */
export function fitContains(fit, pctX, pctY) {
  if (!fit) return true
  const gx = Math.min(fit.gw - 1, Math.max(0, Math.floor((pctX / 100) * fit.gw)))
  const gy = Math.min(fit.gh - 1, Math.max(0, Math.floor((pctY / 100) * fit.gh)))
  return fit.grid.data[gy * fit.gw + gx] > 127
}

/**
 * 曲面映射：布面坐标 → 画面坐标。
 * 器物表面当成半径 R 的球冠，轮廓处法线倾角 thetaMax。
 * 布面上离中心弧长 s 的点，拍成正面的位置是 R·sin(s/R)——越靠边越被压扁。
 */
function warpPoint(point, center, R, thetaMax, rMax) {
  const dx = point.x - center.x
  const dy = point.y - center.y
  const s = Math.hypot(dx, dy)
  if (s < 1e-4 || !Number.isFinite(R) || thetaMax < 0.01) return { x: point.x, y: point.y }
  const sMax = R * thetaMax
  const d = s <= sMax ? R * Math.sin(s / R) : rMax + (s - sMax)
  const k = d / s
  return { x: center.x + dx * k, y: center.y + dy * k }
}

/** 单个网格：源图矩形 → 目标四边形（仿射 + 裁剪），和现有透视贴图同一套做法。 */
function drawCell(ctx, image, src, dest) {
  const [p00, p10, p11, p01] = dest
  if (![p00, p10, p11, p01].every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) return
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(p00.x - 0.6, p00.y - 0.6)
  ctx.lineTo(p10.x + 0.6, p10.y - 0.6)
  ctx.lineTo(p11.x + 0.6, p11.y + 0.6)
  ctx.lineTo(p01.x - 0.6, p01.y + 0.6)
  ctx.closePath()
  ctx.clip()
  const a = (p10.x - p00.x) / src.width
  const b = (p10.y - p00.y) / src.width
  const c = (p01.x - p00.x) / src.height
  const d = (p01.y - p00.y) / src.height
  ctx.transform(a, b, c, d, p00.x - a * src.x - c * src.y, p00.y - b * src.x - d * src.y)
  ctx.drawImage(image, 0, 0)
  ctx.restore()
}

function strokeLines(ctx, lines, width, style, dash = []) {
  ctx.save()
  ctx.lineWidth = width
  ctx.strokeStyle = style
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.setLineDash(dash)
  for (const line of lines) {
    if (line.length < 2) continue
    ctx.beginPath()
    ctx.moveTo(line[0].x, line[0].y)
    for (let i = 1; i < line.length; i += 1) ctx.lineTo(line[i].x, line[i].y)
    ctx.closePath()
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * 把织片渲染成「已经缝在器物上」的样子，返回一张与底图等比例的透明画布。
 * layer 用织物面坐标（u/v/w/h/rotation），quadPct 是织物面四角（底图百分比）。
 */
export function renderFittedPatch(image, layer, quadPct, fit, options = {}) {
  if (!fit || !image) return null
  const { bw, bh, w, h, scale } = fit
  const quadPx = (quadPct || []).map((p) => ({ x: (p.x / 100) * bw, y: (p.y / 100) * bh }))
  if (quadPx.length !== 4) return null
  const corners = layerCorners(layer).map((c) => bilinearPoint(quadPx, c.u, c.v))
  if (corners.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return null
  const flat = corners.map((p) => ({ x: p.x * scale, y: p.y * scale }))

  if (!patchCanvas) patchCanvas = canvasOf(1, 1)
  if (patchCanvas.width !== w || patchCanvas.height !== h) {
    patchCanvas.width = w
    patchCanvas.height = h
  }
  const ctx = patchCanvas.getContext('2d')
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, w, h)

  // 1) 曲面映射 + 网格贴图
  const center = { x: fit.center.x * scale, y: fit.center.y * scale }
  const rMax = fit.radius * scale
  const thetaMax = Math.max(0, Math.min(1, fit.bulge ?? 0.4)) * 1.45
  const R = thetaMax > 0.01 ? rMax / Math.sin(thetaMax) : Number.POSITIVE_INFINITY
  const crop = fabricCrop(image)
  const grid = options.grid || 14
  for (let i = 0; i < grid; i += 1) {
    for (let j = 0; j < grid; j += 1) {
      const u0 = i / grid
      const u1 = (i + 1) / grid
      const v0 = j / grid
      const v1 = (j + 1) / grid
      const dest = [
        warpPoint(bilinearPoint(flat, u0, v0), center, R, thetaMax, rMax),
        warpPoint(bilinearPoint(flat, u1, v0), center, R, thetaMax, rMax),
        warpPoint(bilinearPoint(flat, u1, v1), center, R, thetaMax, rMax),
        warpPoint(bilinearPoint(flat, u0, v1), center, R, thetaMax, rMax)
      ]
      const src = {
        x: crop.x + crop.width * u0,
        y: crop.y + crop.height * v0,
        width: crop.width * (u1 - u0),
        height: crop.height * (v1 - v0)
      }
      drawCell(ctx, image, src, dest)
    }
  }

  // 2) 可缝区域裁切：织片只留在器物真正能缝的地方
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(fit.maskCanvas, 0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  if (!tempCanvas) tempCanvas = canvasOf(1, 1)
  if (tempCanvas.width !== w || tempCanvas.height !== h) {
    tempCanvas.width = w
    tempCanvas.height = h
  }
  const tctx = tempCanvas.getContext('2d')

  // 3) 光影融合：底图褶皱 + 曲面明暗，都只作用在织片上
  const shadeLayer = (source, alpha) => {
    tctx.setTransform(1, 0, 0, 1, 0, 0)
    tctx.globalCompositeOperation = 'source-over'
    tctx.clearRect(0, 0, w, h)
    tctx.drawImage(source, 0, 0, w, h)
    tctx.globalCompositeOperation = 'destination-in'
    tctx.drawImage(patchCanvas, 0, 0)
    ctx.globalCompositeOperation = 'multiply'
    ctx.globalAlpha = alpha
    ctx.drawImage(tempCanvas, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }
  if (options.baseImage) shadeLayer(options.baseImage, fit.shade ?? 0.6)
  if (fit.shadeCanvas) shadeLayer(fit.shadeCanvas, 0.9)

  // 4) 边缘：内阴影压出布的厚度，再沿轮廓走一圈缝线
  if (fit.lines.length) {
    const lines = fit.lines.map((line) => line.map((p) => ({ x: p.x * scale, y: p.y * scale })))
    ctx.globalCompositeOperation = 'source-atop'
    ctx.filter = `blur(${Math.max(2, w * 0.006)}px)`
    strokeLines(ctx, lines, Math.max(3, w * 0.014), 'rgba(34, 20, 14, 0.5)')
    ctx.filter = 'none'
    ctx.globalCompositeOperation = 'source-over'
    strokeLines(ctx, lines, Math.max(1.4, w * 0.0052), 'rgba(40, 24, 16, 0.28)')
    strokeLines(ctx, lines, Math.max(1, w * 0.0028), options.stitch || 'rgba(247, 238, 216, 0.92)', [
      Math.max(3, w * 0.0085),
      Math.max(2, w * 0.0062)
    ])
  }
  return patchCanvas
}

/**
 * 把贴合好的织片贴到画布上。
 * toScreen = { s, tx, ty }：底图像素 → 画布像素（screen = base * s + t）。
 */
export function drawFittedPatch(ctx, image, layer, quadPct, fit, toScreen, options = {}) {
  const canvas = renderFittedPatch(image, layer, quadPct, fit, options)
  if (!canvas) return
  const { bw, bh } = fit
  ctx.save()
  ctx.translate(toScreen.tx, toScreen.ty)
  ctx.scale(toScreen.s, toScreen.s)
  if (!options.readonly && fit.lines.length) {
    // 布边在器物上压出的一圈软阴影
    ctx.save()
    ctx.filter = `blur(${Math.max(2, bw * 0.004)}px)`
    ctx.translate(bw * 0.002, bh * 0.003)
    strokeLines(ctx, fit.lines, Math.max(2, bw * 0.006), 'rgba(30, 18, 12, 0.28)')
    ctx.restore()
  }
  ctx.drawImage(canvas, 0, 0, bw, bh)
  ctx.restore()
}

/**
 * 平面模型（x/y/width/height/rotation，没有织物面四角）也能贴合：
 * 把图层自己的矩形当成织物面，织片照样跟着器物曲面走、照样被可缝区域裁切。
 * 重生挑战的缝合台用的就是这一套。
 */
export function drawFittedFlatPatch(ctx, image, layer, fit, toScreen, options = {}) {
  if (!layer || layer.u != null) return
  const quad = rotatedCorners(layer)
  drawFittedPatch(ctx, image, { u: 0.5, v: 0.5, w: 1, h: 1, rotation: 0 }, quad, fit, toScreen, options)
}

/**
 * 把「灰度轮廓图」或「带透明通道的抠图」统一成带透明通道的画布。
 * 素材目录里的主体轮廓是灰度图（亮度 = 透明度），直接当透明通道用会整片不透明。
 */
export function toAlphaCanvas(image) {
  if (!image) return null
  const canvas = canvasOf(image.width, image.height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0)
  if (hasTransparency(image)) return canvas
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < data.data.length; i += 4) {
    data.data[i + 3] = data.data[i]
    data.data[i] = 255
    data.data[i + 1] = 255
    data.data[i + 2] = 255
  }
  ctx.putImageData(data, 0, 0)
  return canvas
}

/**
 * 3D 浮雕用的透明度图：主体抠图 + 露在主体之外的配件（草帽、铃铛围兜）。
 * 输出是「绿通道 = 透明度」的不透明灰度图——three.js 的 alphaMap 只读绿通道，
 * 直接拿带透明通道的 PNG 当 alphaMap 会整片变透明。
 */
export function buildReliefAlpha({ alphaImage, extras = [], bw, bh, max = 1024 }) {
  if (!alphaImage || !bw || !bh) return null
  const scale = Math.min(1, max / Math.max(bw, bh))
  const w = Math.max(2, Math.round(bw * scale))
  const h = Math.max(2, Math.round(bh * scale))
  const canvas = canvasOf(w, h)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(toAlphaCanvas(alphaImage), 0, 0, w, h)
  for (const item of extras) {
    if (!item?.image) continue
    ctx.save()
    ctx.translate((item.x / 100) * w, (item.y / 100) * h)
    ctx.rotate(((item.rotation || 0) * Math.PI) / 180)
    ctx.drawImage(
      item.image,
      (-item.width / 100) * w * 0.5,
      (-item.height / 100) * h * 0.5,
      (item.width / 100) * w,
      (item.height / 100) * h
    )
    ctx.restore()
  }
  const img = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const a = img.data[i + 3]
    img.data[i] = a
    img.data[i + 1] = a
    img.data[i + 2] = a
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}
