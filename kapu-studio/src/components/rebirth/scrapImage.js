/**
 * 把后台配置的残片图裁成一块带毛边的织片（透明底 PNG），给缝合台和海报用。
 *
 * 后台残片池里的图是整张扫描图 / 照片（带白边、水印），直接贴到旧物上会像一张照片贴纸；
 * 这里做三件事：
 *  1. 取中间一块，避开扫描图边缘的灰边与水印；
 *  2. 抠掉与边缘相连的近白底（扫描图的「纸」不是布），纹样才是缝上去的，而不是一张白纸；
 *  3. 复用拼接引擎的 makePatchTexture 加毛边与内阴影，再垫一圈柔和投影，让织片浮在旧物表面。
 *
 * 裁切比例与毛边种子都是确定的：同一块残片每次裁出来一模一样，
 * 所以刷新后重新合成的海报，和缝合台上看到的是同一块布。
 */
import { loadImage, makePatchTexture } from '../../engine/spliceCanvas.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'

const SIZE = 520
const PAD = 24
/** 织片可见边缘相对图层外框的内缩比例（投影留白 + 毛边内缩），缝合针脚据此收边。 */
export const SCRAP_INSET = (PAD + SIZE * 0.012) / (SIZE + PAD * 2)

const cache = new Map()

/** 残片 id → 稳定的数字种子，保证毛边形状每次一致。 */
export function seedFromId(id) {
  let sum = 7
  for (const ch of String(id || '')) sum = (sum * 31 + ch.charCodeAt(0)) % 9973
  return sum
}

/**
 * 抠掉与四边相连的近白像素。只从边缘泛洪，纹样内部的白不会被误伤；
 * 如果一整块都是浅色布（会被抠掉六成以上），就原样保留，不乱动。
 */
function stripPaper(ctx, w, h, limit = 0.6) {
  const image = ctx.getImageData(0, 0, w, h)
  const data = image.data
  const isPaper = (index) => {
    const r = data[index]
    const g = data[index + 1]
    const b = data[index + 2]
    return Math.min(r, g, b) > 226 && Math.max(r, g, b) - Math.min(r, g, b) < 26
  }
  const visited = new Uint8Array(w * h)
  const removed = []
  const stack = []
  for (let x = 0; x < w; x += 1) stack.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y += 1) stack.push(y * w, y * w + w - 1)
  while (stack.length) {
    const p = stack.pop()
    if (p < 0 || p >= w * h || visited[p]) continue
    visited[p] = 1
    if (!isPaper(p * 4)) continue
    removed.push(p)
    const x = p % w
    const y = (p - x) / w
    if (x > 0) stack.push(p - 1)
    if (x < w - 1) stack.push(p + 1)
    if (y > 0) stack.push(p - w)
    if (y < h - 1) stack.push(p + w)
  }
  if (!removed.length || removed.length > w * h * limit) return false
  for (const p of removed) data[p * 4 + 3] = 0
  ctx.putImageData(image, 0, 0)
  return true
}

export async function createScrapImage(src, seed = 1) {
  if (!src) return ''
  const key = `${src}|${seed}`
  if (cache.has(key)) return cache.get(key)
  const url = await resolveAssetUrl(src)
  const image = await loadImage(url)

  // 1) 取中间 48%，与拼接引擎的裁切口径一致
  const crop = document.createElement('canvas')
  crop.width = SIZE
  crop.height = SIZE
  const cctx = crop.getContext('2d')
  cctx.drawImage(image, image.width * 0.26, image.height * 0.26, image.width * 0.48, image.height * 0.48, 0, 0, SIZE, SIZE)
  // 2) 抠掉扫描图白底
  stripPaper(cctx, SIZE, SIZE)

  // 3) 毛边 + 内阴影：引擎的 makePatchTexture 固定取输入图中间 48%，
  //    这里把处理好的织片垫在一张更大的画布正中，让它正好落在那 48% 里
  const side = Math.round(SIZE / 0.48)
  const padded = document.createElement('canvas')
  padded.width = side
  padded.height = side
  const pctx = padded.getContext('2d')
  pctx.drawImage(crop, Math.round((side - SIZE) / 2), Math.round((side - SIZE) / 2), SIZE, SIZE)
  const patch = makePatchTexture(padded, SIZE, SIZE, { seed })

  const canvas = document.createElement('canvas')
  canvas.width = SIZE + PAD * 2
  canvas.height = SIZE + PAD * 2
  const ctx = canvas.getContext('2d')
  // 投影只落在留白里，织片本体不受影响
  ctx.shadowColor = 'rgba(18, 10, 6, 0.5)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetX = 3
  ctx.shadowOffsetY = 6
  ctx.drawImage(patch.canvas, PAD, PAD, SIZE, SIZE)
  const dataUrl = canvas.toDataURL('image/png')
  cache.set(key, dataUrl)
  return dataUrl
}
