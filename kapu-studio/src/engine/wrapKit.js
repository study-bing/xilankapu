/**
 * 包裹式贴合渲染器（wrap kit）
 *
 * 离线烘焙好的套件放在 public/assets/products/wrap/<id>/：
 *   base.jpg       器物照片（保留原背景，不抠图）
 *   paint.png      可缝区域遮罩（灰度）
 *   shade.png      明暗乘层（存的是 明暗 / 1.25）
 *   uv-u/uv-v.png  256² 粗网格的弧长 UV，16 位拆成 R（高字节）/ G（低字节）
 *   overlay.png    永远盖在最上层的绣线（眼睛、嘴）
 *
 * 原理：把器物表面按弧长展开成一张「布面坐标」（UV 场）。表面越陡，屏幕上一像素
 * 对应的布越长，所以越靠轮廓纹样越密——这就是「一块布裹在圆物上再拍成正面」的样子。
 * 运行时把用户拼好的平面布料按 UV 场采样到表面，再乘回明暗、盖上叠层。
 *
 */
import { publicPath, resolveAssetUrl } from '../utils/assetUrl.js'

const cache = new Map()

export function wrapKitUrl(id, file) {
  return publicPath(`assets/products/wrap/${id}/${file}`)
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const timer = setTimeout(() => reject(new Error('贴合素材加载超时')), 10000)
    image.onload = () => {
      clearTimeout(timer)
      resolve(image)
    }
    image.onerror = () => {
      clearTimeout(timer)
      reject(new Error('贴合素材加载失败'))
    }
    image.src = src
  })
}

async function pixels(src) {
  const image = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth || image.width
  canvas.height = image.naturalHeight || image.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(image, 0, 0)
  return {
    image,
    width: canvas.width,
    height: canvas.height,
    data: ctx.getImageData(0, 0, canvas.width, canvas.height).data
  }
}

/** 灰度图取 R 通道。 */
function gray(png) {
  const out = new Uint8Array(png.width * png.height)
  for (let i = 0; i < out.length; i += 1) out[i] = png.data[i * 4]
  return out
}

/** 16 位拆成 R/G 的粗网格 UV → 工作尺寸下的双线性放大。 */
function decodeUv(png, meta, width, height) {
  const gs = png.width
  const span = meta.uvMax - meta.uvMin
  const grid = new Float32Array(gs * gs)
  for (let i = 0; i < grid.length; i += 1) {
    grid[i] = meta.uvMin + ((png.data[i * 4] * 256 + png.data[i * 4 + 1]) / 65535) * span
  }
  const out = new Float32Array(width * height)
  const sx = (gs - 1) / Math.max(1, width - 1)
  const sy = (gs - 1) / Math.max(1, height - 1)
  for (let y = 0; y < height; y += 1) {
    const fy = y * sy
    const y0 = Math.floor(fy)
    const y1 = Math.min(gs - 1, y0 + 1)
    const ty = fy - y0
    for (let x = 0; x < width; x += 1) {
      const fx = x * sx
      const x0 = Math.floor(fx)
      const x1 = Math.min(gs - 1, x0 + 1)
      const tx = fx - x0
      const a = grid[y0 * gs + x0]
      const b = grid[y0 * gs + x1]
      const c = grid[y1 * gs + x0]
      const d = grid[y1 * gs + x1]
      out[y * width + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty
    }
  }
  return out
}

/** 可缝区域的外接框：渲染时只遍历这一块。 */
function paintBox(paint, width, height) {
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (paint[y * width + x] < 4) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return { x0: 0, y0: 0, x1: -1, y1: -1 }
  return { x0, y0, x1, y1 }
}

export async function loadWrapKit(id) {
  if (!id) return null
  if (cache.has(id)) return cache.get(id)
  const task = (async () => {
    const response = await fetch(wrapKitUrl(id, 'meta.json'), { signal: AbortSignal.timeout?.(10000) })
    if (!response.ok) throw new Error(`贴合套件不存在：${id}`)
    const meta = await response.json()
    const [base, paint, shade, uvU, uvV, overlay, accessory, alpha] = await Promise.all([
      pixels(wrapKitUrl(id, 'base.jpg')),
      pixels(wrapKitUrl(id, 'paint.png')),
      pixels(wrapKitUrl(id, 'shade.png')),
      pixels(wrapKitUrl(id, 'uv-u.png')),
      pixels(wrapKitUrl(id, 'uv-v.png')),
      meta.overlay ? loadImage(wrapKitUrl(id, 'overlay.png')) : null,
      meta.accessory ? loadImage(wrapKitUrl(id, 'accessory.png')) : null,
      pixels(wrapKitUrl(id, 'alpha.png'))
    ])
    const width = meta.width
    const height = meta.height
    const mask = gray(paint)
    const box = paintBox(mask, width, height)
    return {
      id,
      meta,
      width,
      height,
      base: base.data,
      baseImage: base.image,
      alpha: gray(alpha),
      paint: mask,
      shade: gray(shade),
      uvU: decodeUv(uvU, meta, width, height),
      uvV: decodeUv(uvV, meta, width, height),
      box,
      overlay,
      accessory,
      alphaUrl: wrapKitUrl(id, 'alpha.png'),
      depthUrl: wrapKitUrl(id, 'depth.png'),
      /** 可缝区域中心（图百分比）：织片默认落点。 */
      center: (() => {
        const { x0, y0, x1, y1 } = box
        if (x1 < 0) return { x: 50, y: 50 }
        return { x: (((x0 + x1) / 2) / width) * 100, y: (((y0 + y1) / 2) / height) * 100 }
      })(),
      /** 可缝区域外接框（图百分比）：织片默认铺满它。 */
      extent: (() => {
        const { x0, y0, x1, y1 } = box
        if (x1 < 0) return { x: 0, y: 0, width: 100, height: 100 }
        return {
          x: (x0 / width) * 100,
          y: (y0 / height) * 100,
          width: ((x1 - x0 + 1) / width) * 100,
          height: ((y1 - y0 + 1) / height) * 100
        }
      })()
    }
  })()
  if (cache.size >= 4) cache.delete(cache.keys().next().value)
  cache.set(id, task)
  try {
    return await task
  } catch (error) {
    if (cache.get(id) === task) cache.delete(id)
    throw error
  }
}

export function selectedKit(id, layers) {
  return id === 'potato' && !layers.some(layer => layer.accessoryId === 'ACC-013') ? 'potato-bare' : id
}

export async function modelMaps(kit, layers) {
  const jewelry = kit.id === 'hairpin' || kit.id === 'necklace'
  let back = jewelry ? wrapKitUrl(kit.id, 'base.jpg') : ''
  if (kit.id === 'sheep' && layers.some(layer => layer.accessoryId === kit.meta.accessory)) {
    const reverse = await renderWrap(kit, layers.filter(layer => layer.kind === 'pattern'))
    back = reverse.toDataURL('image/png')
  }
  return {
    id: kit.id,
    back,
    reverse: kit.id.startsWith('potato') ? wrapKitUrl(kit.id, 'reverse.png') : '',
    alpha: kit.alphaUrl,
    depth: kit.depthUrl,
    thickness: kit.meta.thickness,
    finish: jewelry ? wrapKitUrl(kit.id, 'finish.png') : ''
  }
}

const scanInsets = new Map([
  [7, .05], [8, .19], [9, .2], [10, .14], [11, .13], [12, .17], [13, .23], [14, .255]
].map(([number, inset]) => [`/assets/splicing/${encodeURIComponent(`拼接图${number}.jpeg`)}`, inset]))

function fabricTile(kit, layer, image) {
  const inset = scanInsets.get(layer.src)
  const motif = layer.src.startsWith('/assets/patterns/')
  const sourceWidth = image.width * (1 - 2 * (inset || 0))
  const sourceHeight = inset ? sourceWidth : image.height * (motif ? .88 : 1)
  const width = Math.min(1600, Math.max(32, Math.round(kit.width * layer.width / 100)))
  const height = Math.max(16, Math.min(1600, Math.round(width * sourceHeight / sourceWidth)))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, (image.width - sourceWidth) / 2, (image.height - sourceHeight) / 2,
    sourceWidth, sourceHeight, 0, 0, width, height)
  if (motif) {
    ctx.globalCompositeOperation = 'multiply'
    ctx.fillStyle = '#f2e0c0'
    ctx.fillRect(0, 0, width, height)
  }
  const radians = (layer.rotation || 0) * Math.PI / 180
  return {
    width, height,
    pixels: ctx.getImageData(0, 0, width, height).data,
    centerX: layer.x * kit.width / 100,
    centerY: layer.y * kit.height / 100,
    cos: Math.cos(radians), sin: Math.sin(radians)
  }
}

function mirror(value, size) {
  const offset = Math.floor(Math.abs(value + size / 2)) % (size * 2)
  return offset < size ? offset : size * 2 - offset - 1
}

async function resolveImage(src) {
  return loadImage(await resolveAssetUrl(src))
}

export async function renderWrap(kit, layers, getImage = resolveImage) {
  const { width, height, base, paint, shade, uvU, uvV, box } = kit
  const out = new ImageData(width, height)
  const dst = out.data
  dst.set(base)
  for (let pixel = 0; pixel < kit.alpha.length; pixel++) dst[pixel * 4 + 3] = kit.alpha[pixel]
  for (const layer of layers) {
    if (layer.kind !== 'pattern') continue
    const image = await getImage(layer.src)
    if (!image) throw new Error('织片图片无法加载')
    const tile = fabricTile(kit, Number.isFinite(layer.width) ? layer : {
      ...kit.center,
      width: Math.max(kit.extent.width, kit.extent.height * height / width)
    }, image)
    const src = tile.pixels
    for (let y = box.y0; y <= box.y1; y += 1) {
      for (let x = box.x0; x <= box.x1; x += 1) {
        const i = y * width + x
        const a = paint[i]
        if (a < 4) continue
        const deltaX = uvU[i] - tile.centerX
        const deltaY = uvV[i] - tile.centerY
        const px = mirror(deltaX * tile.cos + deltaY * tile.sin, tile.width)
        const py = mirror(deltaY * tile.cos - deltaX * tile.sin, tile.height)
        const s = (py * tile.width + px) * 4
        const k = (shade[i] * 1.25) / 255
        const alpha = a * src[s + 3] / 65025
        const o = i * 4
        dst[o] = dst[o] * (1 - alpha) + Math.min(255, src[s] * k) * alpha
        dst[o + 1] = dst[o + 1] * (1 - alpha) + Math.min(255, src[s + 1] * k) * alpha
        dst[o + 2] = dst[o + 2] * (1 - alpha) + Math.min(255, src[s + 2] * k) * alpha
      }
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.putImageData(out, 0, 0)
  if (kit.overlay) ctx.drawImage(kit.overlay, 0, 0, width, height)
  if (kit.accessory && layers.some(layer => layer.accessoryId === kit.meta.accessory)) {
    ctx.drawImage(kit.accessory, 0, 0, width, height)
  }
  return canvas
}

/**
 * 可缝区域的外轮廓（图百分比），缝合动画与海报针脚沿着它走。
 * 从区域中心向四周打射线，取每条射线上最远的可缝像素——够用且稳定，
 * 不需要做完整的轮廓追踪。
 */
export function paintContour(kit, rays = 96) {
  if (!kit?.box || kit.box.x1 < kit.box.x0) return []
  const { width, height, paint } = kit
  if (kit.meta.contour?.length) return kit.meta.contour.map(([x, y]) => ({ x, y }))
  const cx = kit.center.x * width / 100
  const cy = kit.center.y * height / 100
  const reach = Math.max(width, height)
  const points = []
  for (let i = 0; i < rays; i += 1) {
    const angle = (i / rays) * Math.PI * 2
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    let far = 0
    for (let step = 0; step < reach; step += 2) {
      const x = Math.round(cx + dx * step)
      const y = Math.round(cy + dy * step)
      if (x < 0 || y < 0 || x >= width || y >= height) break
      if (paint[y * width + x] > 128) far = step
    }
    if (!far) continue
    points.push({ x: ((cx + dx * far) / width) * 100, y: ((cy + dy * far) / height) * 100 })
  }
  return points
}
