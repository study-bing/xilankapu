<script setup>
/**
 * 3D 鎏金锦匣：R-02 盲盒抽取的舞台道具。
 *
 * 器型：黑漆匣身 + 织锦嵌板 + 鎏金包角 / 口沿 / 底座 + 如意锁与流苏 + 侧环 + 宝顶匣盖，
 * 坐在一方黑石展台上缓慢自转；开箱时匣盖掀起、匣内金光 / 光柱 / 金尘涌出，镜头同步抬升。
 * 全部程序化建模（几何 + Canvas 画出来的织锦纹样），不依赖任何外部模型、贴图或字体。
 * 组件卸载时彻底 dispose geometry / material / texture / renderer 并强制释放 WebGL 上下文；
 * WebGL 不可用时退回纯 CSS 的鎏金匣子，抽取流程不中断。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const props = defineProps({
  /** closed | opening | open */
  state: { type: String, default: 'closed' },
  /** 待机自转 */
  auto: { type: Boolean, default: true }
})
const emit = defineEmits(['opened'])

const hostRef = ref(null)
const failed = ref(false)
const cssOpen = ref(false)

const W = 1.5
const H = 0.7
const D = 1.0
const T = 0.07
const FOOT = 0.12
const RIM = 0.03
const OPEN_ANGLE = 0.95
const OPEN_MS = 1050
/** 匣口上沿：盖子铰在这里。 */
const TOP = FOOT + H + RIM

let renderer = null
let scene = null
let camera = null
let root = null
let lidPivot = null
let glowMat = null
let beamMat = null
let rimMat = null
let spillMat = null
let innerLight = null
let dust = null
let dustMat = null
let envTarget = null
let dustBase = []
let raf = 0
let observer = null
let fallbackTimer = 0
let last = 0
let clock = 0
let openAt = 0
let openFrom = 0
let openTarget = 0
let openValue = 0
let openedSent = false
const disposables = []

function track(item) {
  disposables.push(item)
  return item
}

/** 鎏金跟着后台主题走：读最近的 data-museum 容器上的 --m-gold。 */
function goldColor() {
  const host = hostRef.value?.closest?.('[data-museum="1"]') || document.querySelector('.portal-root')
  const style = host ? window.getComputedStyle(host) : null
  const value = (style?.getPropertyValue('--m-gold') || '').trim()
  try {
    return new THREE.Color(value || '#d9b26f')
  } catch {
    return new THREE.Color('#d9b26f')
  }
}

function canvasTexture(canvas, colorSpace = THREE.SRGBColorSpace) {
  const texture = track(new THREE.CanvasTexture(canvas))
  texture.colorSpace = colorSpace
  return texture
}

function radialTexture(stops, size = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const half = size / 2
  const gradient = ctx.createRadialGradient(half, half, size * 0.03, half, half, half)
  for (const [offset, color] of stops) gradient.addColorStop(offset, color)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  return canvasTexture(canvas)
}

/**
 * 冲天光柱贴图：横向在圆筒轮廓处（u=0.25 / 0.75）收到零，光柱两侧才是软边而不是硬边；
 * 纵向自下而上淡出。
 */
function beamTexture() {
  const width = 128
  const height = 256
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const across = ctx.createLinearGradient(0, 0, width, 0)
  across.addColorStop(0, 'rgba(255, 240, 205, 1)')
  across.addColorStop(0.25, 'rgba(255, 240, 205, 0)')
  across.addColorStop(0.5, 'rgba(255, 240, 205, 1)')
  across.addColorStop(0.75, 'rgba(255, 240, 205, 0)')
  across.addColorStop(1, 'rgba(255, 240, 205, 1)')
  ctx.fillStyle = across
  ctx.fillRect(0, 0, width, height)
  ctx.globalCompositeOperation = 'destination-in'
  const upward = ctx.createLinearGradient(0, height, 0, 0)
  upward.addColorStop(0, 'rgba(0, 0, 0, 1)')
  upward.addColorStop(0.35, 'rgba(0, 0, 0, 0.55)')
  upward.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = upward
  ctx.fillRect(0, 0, width, height)
  return canvasTexture(canvas)
}

/* ---------------- 织锦纹样（Canvas 现画，可无缝平铺） ---------------- */

/**
 * 菱形骨架 + 八角花 + 花心点缀：西兰卡普最典型的骨架式纹样。
 * mode='color' 画真彩色；mode='mask' 画黑白蒙版（金线处为白），
 * 蒙版同时当金属度贴图与凹凸贴图用，让金线真的反光、真的凸起。
 */
function drawBrocade(ctx, size, mode) {
  const step = size / 4
  const half = size / 2
  const isMask = mode === 'mask'
  ctx.clearRect(0, 0, size, size)
  if (isMask) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, size, size)
  } else {
    const bg = ctx.createLinearGradient(0, 0, size, size)
    bg.addColorStop(0, '#3b0d15')
    bg.addColorStop(0.5, '#22070c')
    bg.addColorStop(1, '#3b0d15')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, size, size)
  }
  const gold = isMask ? '#ffffff' : '#e9c887'
  const soft = isMask ? 'rgba(255,255,255,0.6)' : 'rgba(233,200,135,0.5)'
  ctx.lineCap = 'square'
  ctx.lineJoin = 'miter'

  // 菱形骨架：两族斜线，间距半张图 → 可无缝平铺
  ctx.strokeStyle = soft
  ctx.lineWidth = size * 0.011
  for (let k = -3; k <= 5; k += 1) {
    const x = k * half
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + size, size)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x - size, size)
    ctx.stroke()
  }

  // 骨架交点上的小菱点
  for (let m = -2; m <= 6; m += 1) {
    for (let n = -2; n <= 6; n += 1) {
      if ((m + n) % 2 !== 0) continue
      const cx = m * step
      const cy = n * step
      const r = step * 0.13
      ctx.fillStyle = isMask ? 'rgba(255,255,255,0.45)' : '#c7374d'
      ctx.beginPath()
      ctx.moveTo(cx, cy - r)
      ctx.lineTo(cx + r, cy)
      ctx.lineTo(cx, cy + r)
      ctx.lineTo(cx - r, cy)
      ctx.closePath()
      ctx.fill()
    }
  }

  // 菱格中心的八角花
  for (let m = -2; m <= 6; m += 1) {
    for (let n = -2; n <= 6; n += 1) {
      if ((m + n) % 2 === 0) continue
      const cx = m * step
      const cy = n * step
      const r = step * 0.62
      ctx.strokeStyle = gold
      ctx.lineWidth = r * 0.12
      ctx.beginPath()
      ctx.moveTo(cx, cy - r)
      ctx.lineTo(cx + r, cy)
      ctx.lineTo(cx, cy + r)
      ctx.lineTo(cx - r, cy)
      ctx.closePath()
      ctx.stroke()
      const s = r * 0.5
      for (const rot of [0, Math.PI / 4]) {
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate(rot)
        ctx.strokeRect(-s, -s, s * 2, s * 2)
        ctx.restore()
      }
      ctx.fillStyle = gold
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.17, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function brocadeTextures() {
  const size = 512
  const make = (mode, colorSpace) => {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    drawBrocade(canvas.getContext('2d'), size, mode)
    const texture = canvasTexture(canvas, colorSpace)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 1
    return texture
  }
  return { color: make('color', THREE.SRGBColorSpace), mask: make('mask', THREE.NoColorSpace) }
}

/* ---------------- 建模 ---------------- */

function build() {
  const gold = goldColor()
  const { color: brocadeColor, mask: brocadeMask } = brocadeTextures()

  const lacquer = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1b0a0c,
      roughness: 0.3,
      metalness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.14
    })
  )
  const goldMat = track(new THREE.MeshStandardMaterial({ color: gold, roughness: 0.22, metalness: 1, envMapIntensity: 1.35 }))
  const goldDeep = track(
    new THREE.MeshStandardMaterial({ color: gold.clone().multiplyScalar(0.6), roughness: 0.42, metalness: 1 })
  )
  /** 口沿单独一份材质：合盖时做「呼吸」微光，邀请用户开箱。 */
  rimMat = track(
    new THREE.MeshStandardMaterial({
      color: gold,
      roughness: 0.25,
      metalness: 1,
      emissive: gold.clone(),
      emissiveIntensity: 0
    })
  )
  const brocade = track(
    new THREE.MeshStandardMaterial({
      map: brocadeColor,
      metalnessMap: brocadeMask,
      bumpMap: brocadeMask,
      bumpScale: 1.4,
      metalness: 1,
      roughness: 0.4,
      envMapIntensity: 1.25
    })
  )
  const velvet = track(new THREE.MeshStandardMaterial({ color: 0x4a0f17, roughness: 0.92, metalness: 0.02 }))
  const gem = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xb01530,
      roughness: 0.08,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      emissive: 0x3b0410,
      emissiveIntensity: 0.7
    })
  )
  const stone = track(new THREE.MeshStandardMaterial({ color: 0x15110f, roughness: 0.42, metalness: 0.35 }))

  const rbox = (w, h, d, r = 0.02, seg = 3) => track(new RoundedBoxGeometry(w, h, d, seg, r))
  const cyl = (rt, rb, h, seg = 24) => track(new THREE.CylinderGeometry(rt, rb, h, seg))
  const mesh = (geometry, material, x = 0, y = 0, z = 0) => {
    const item = new THREE.Mesh(geometry, material)
    item.position.set(x, y, z)
    return item
  }
  /** 织锦嵌板：UV 按整朵花缩放，避免纹样被拉伸或在边缘被切一半。 */
  const brocadePlane = (w, h) => {
    const geometry = track(new THREE.PlaneGeometry(w, h))
    const uv = geometry.attributes.uv
    const rx = Math.max(1, Math.round(w / 0.5))
    const ry = Math.max(1, Math.round(h / 0.5))
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry)
    return geometry
  }
  /** 一块嵌板 = 织锦面 + 四条鎏金压条。 */
  const panel = (w, h) => {
    const group = new THREE.Group()
    group.add(mesh(brocadePlane(w, h), brocade))
    const bar = 0.022
    group.add(mesh(rbox(w + bar * 2, bar, 0.02, 0.008, 2), goldMat, 0, h / 2 + bar / 2, 0.006))
    group.add(mesh(rbox(w + bar * 2, bar, 0.02, 0.008, 2), goldMat, 0, -h / 2 - bar / 2, 0.006))
    group.add(mesh(rbox(bar, h, 0.02, 0.008, 2), goldMat, w / 2 + bar / 2, 0, 0.006))
    group.add(mesh(rbox(bar, h, 0.02, 0.008, 2), goldMat, -w / 2 - bar / 2, 0, 0.006))
    return group
  }

  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30)

  // 环境贴图：金属材质没有环境反射就会发黑，这里用程序化「房间」离线烘一张，不碰任何外部资源
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  envTarget = pmrem.fromScene(room, 0.04)
  scene.environment = envTarget.texture
  scene.environmentIntensity = 1.05
  room.dispose?.()
  pmrem.dispose()

  /* ---- 展台：黑石圆台 + 两圈金线，静态不转 ---- */
  const pedestal = new THREE.Group()
  pedestal.add(mesh(cyl(1.18, 1.26, 0.12, 72), stone, 0, -0.06, 0))
  const ring = (radius, tube) => {
    const item = mesh(track(new THREE.TorusGeometry(radius, tube, 10, 96)), goldMat, 0, 0.002, 0)
    item.rotation.x = Math.PI / 2
    return item
  }
  pedestal.add(ring(1.08, 0.014))
  pedestal.add(ring(0.92, 0.007))
  // 台面接触阴影：把展台「压」在页面上，而不是悬空
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: radialTexture([
        [0, 'rgba(0,0,0,0.85)'],
        [0.55, 'rgba(0,0,0,0.45)'],
        [1, 'rgba(0,0,0,0)']
      ]),
      transparent: true,
      depthWrite: false
    })
  )
  const contact = mesh(track(new THREE.PlaneGeometry(4.2, 4.2)), shadowMat, 0, -0.122, 0)
  contact.rotation.x = -Math.PI / 2
  pedestal.add(contact)
  // 开箱后洒在台面上的金光
  spillMat = track(
    new THREE.MeshBasicMaterial({
      map: radialTexture([
        [0, 'rgba(255, 236, 190, 1)'],
        [0.5, 'rgba(240, 196, 120, 0.45)'],
        [1, 'rgba(240, 196, 120, 0)']
      ]),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  )
  const spill = mesh(track(new THREE.PlaneGeometry(2.4, 2.4)), spillMat, 0, 0.004, 0)
  spill.rotation.x = -Math.PI / 2
  pedestal.add(spill)
  scene.add(pedestal)

  /* ---- 匣身 ---- */
  root = new THREE.Group()
  scene.add(root)

  const body = new THREE.Group()
  body.position.y = FOOT
  root.add(body)

  // 四面墙 + 底板，敞口，开盖才看得见里面
  const walls = [
    [W, H, T, 0, H / 2, D / 2 - T / 2],
    [W, H, T, 0, H / 2, -D / 2 + T / 2],
    [T, H, D - T * 2, W / 2 - T / 2, H / 2, 0],
    [T, H, D - T * 2, -W / 2 + T / 2, H / 2, 0],
    [W - T * 2, T, D - T * 2, 0, T / 2, 0]
  ]
  for (const [w, h, d, x, y, z] of walls) {
    body.add(mesh(rbox(w, h, d, 0.018), lacquer, x, y, z))
  }
  // 匣内朱砂绒衬
  body.add(mesh(rbox(W - T * 2 - 0.01, 0.02, D - T * 2 - 0.01, 0.006, 2), velvet, 0, T + 0.012, 0))

  // 鎏金口沿：一圈，略微外挑
  const lip = T + 0.06
  const rims = [
    [W + 0.06, RIM, lip, 0, H + RIM / 2, D / 2 - T / 2],
    [W + 0.06, RIM, lip, 0, H + RIM / 2, -D / 2 + T / 2],
    [lip, RIM, D - T * 2, W / 2 - T / 2, H + RIM / 2, 0],
    [lip, RIM, D - T * 2, -W / 2 + T / 2, H + RIM / 2, 0]
  ]
  for (const [w, h, d, x, y, z] of rims) {
    body.add(mesh(rbox(w, h, d, 0.01, 2), rimMat, x, y, z))
  }

  // 底座腰线 + 四只云足
  root.add(mesh(rbox(W + 0.08, 0.07, D + 0.08, 0.02), goldDeep, 0, FOOT - 0.035, 0))
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      root.add(mesh(rbox(0.24, 0.07, 0.24, 0.028), goldMat, sx * (W / 2 - 0.1), 0.035, sz * (D / 2 - 0.1)))
    }
  }

  // 四角包角：上下各一段 + 一颗铆钉
  const stud = track(new THREE.SphereGeometry(0.02, 12, 8))
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (W / 2 - T / 2)
      const cz = sz * (D / 2 - T / 2)
      for (const y of [0.11, H - 0.11]) {
        body.add(mesh(rbox(T + 0.05, 0.22, T + 0.05, 0.02), goldMat, cx, y, cz))
        body.add(mesh(stud, goldDeep, sx * (W / 2 + 0.022), y, sz * (D / 2 + 0.022)))
      }
    }
  }

  // 四面织锦嵌板
  const frontPanel = panel(W - 0.32, H - 0.28)
  frontPanel.position.set(0, H / 2, D / 2 + 0.002)
  body.add(frontPanel)
  const backPanel = panel(W - 0.32, H - 0.28)
  backPanel.position.set(0, H / 2, -D / 2 - 0.002)
  backPanel.rotation.y = Math.PI
  body.add(backPanel)
  const rightPanel = panel(D - 0.3, H - 0.28)
  rightPanel.position.set(W / 2 + 0.002, H / 2, 0)
  rightPanel.rotation.y = Math.PI / 2
  body.add(rightPanel)
  const leftPanel = panel(D - 0.3, H - 0.28)
  leftPanel.position.set(-W / 2 - 0.002, H / 2, 0)
  leftPanel.rotation.y = -Math.PI / 2
  body.add(leftPanel)

  // 正面如意锁：锁片 + 锁环 + 朱砂宝石 + 流苏
  const lock = new THREE.Group()
  lock.position.set(0, H * 0.6, D / 2 + 0.016)
  lock.add(mesh(rbox(0.34, 0.2, 0.03, 0.012, 2), goldMat))
  lock.add(mesh(track(new THREE.TorusGeometry(0.062, 0.014, 10, 28)), goldDeep, 0, 0, 0.02))
  const lockGem = mesh(track(new THREE.OctahedronGeometry(0.05, 0)), gem, 0, 0, 0.026)
  lockGem.scale.set(1, 1.25, 0.4)
  lock.add(lockGem)
  lock.add(mesh(cyl(0.007, 0.007, 0.12, 8), goldMat, 0, -0.16, 0.012))
  lock.add(mesh(cyl(0.03, 0.036, 0.03, 16), goldMat, 0, -0.235, 0.012))
  lock.add(mesh(cyl(0.03, 0.052, 0.17, 16), velvet, 0, -0.335, 0.012))
  body.add(lock)

  // 两侧提环
  for (const sx of [-1, 1]) {
    body.add(mesh(rbox(0.03, 0.09, 0.11, 0.01, 2), goldMat, sx * (W / 2 + 0.014), H * 0.58, 0))
    const handle = mesh(track(new THREE.TorusGeometry(0.085, 0.015, 10, 28)), goldMat, sx * (W / 2 + 0.03), H * 0.58 - 0.085, 0)
    handle.rotation.y = Math.PI / 2
    body.add(handle)
  }

  /* ---- 匣盖：铰在后上沿，绕 X 轴掀起 ---- */
  lidPivot = new THREE.Group()
  lidPivot.position.set(0, TOP + 0.008, -D / 2)
  root.add(lidPivot)
  const lidW = W + 0.1
  const lidD = D + 0.1
  lidPivot.add(mesh(rbox(lidW, 0.11, lidD, 0.035), lacquer, 0, 0.055, D / 2))
  lidPivot.add(mesh(rbox(lidW + 0.04, 0.03, lidD + 0.04, 0.012, 2), goldMat, 0, 0.02, D / 2))
  lidPivot.add(mesh(rbox(lidW + 0.04, 0.03, lidD + 0.04, 0.012, 2), goldMat, 0, 0.096, D / 2))
  const topPanel = panel(W - 0.14, D - 0.14)
  topPanel.rotation.x = -Math.PI / 2
  topPanel.position.set(0, 0.112, D / 2)
  lidPivot.add(topPanel)
  // 盖面四角包角
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      lidPivot.add(mesh(rbox(0.2, 0.02, 0.2, 0.008, 2), goldMat, sx * (lidW / 2 - 0.08), 0.116, D / 2 + sz * (lidD / 2 - 0.08)))
    }
  }
  // 宝顶
  lidPivot.add(mesh(cyl(0.15, 0.2, 0.05, 28), goldMat, 0, 0.137, D / 2))
  lidPivot.add(mesh(cyl(0.05, 0.09, 0.06, 20), goldDeep, 0, 0.19, D / 2))
  lidPivot.add(mesh(track(new THREE.SphereGeometry(0.085, 28, 18)), goldMat, 0, 0.275, D / 2))
  const topGem = mesh(track(new THREE.OctahedronGeometry(0.06, 0)), gem, 0, 0.39, D / 2)
  topGem.scale.set(1, 1.35, 1)
  lidPivot.add(topGem)

  /* ---- 匣内金光与冲天光柱 ---- */
  glowMat = track(
    new THREE.MeshBasicMaterial({
      map: radialTexture([
        [0, 'rgba(255, 240, 200, 1)'],
        [0.45, 'rgba(240, 196, 120, 0.55)'],
        [1, 'rgba(240, 196, 120, 0)']
      ]),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  )
  const glow = mesh(track(new THREE.PlaneGeometry(W - T * 2, D - T * 2)), glowMat, 0, TOP - 0.05, 0)
  glow.rotation.x = -Math.PI / 2
  root.add(glow)

  beamMat = track(
    new THREE.MeshBasicMaterial({
      map: beamTexture(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    })
  )
  root.add(mesh(track(new THREE.CylinderGeometry(0.22, 0.66, 2.4, 40, 1, true)), beamMat, 0, TOP + 1.2, 0))

  /* ---- 开箱金尘 ---- */
  const count = 170
  const positions = new Float32Array(count * 3)
  dustBase = []
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2
    const radius = 0.1 + Math.random() * 0.55
    dustBase.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius * 0.7,
      speed: 0.25 + Math.random() * 0.5,
      phase: Math.random() * 4,
      sway: 0.05 + Math.random() * 0.12
    })
    positions[i * 3] = dustBase[i].x
    positions[i * 3 + 1] = TOP * 0.5
    positions[i * 3 + 2] = dustBase[i].z
  }
  const dustGeo = track(new THREE.BufferGeometry())
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  dustMat = track(
    new THREE.PointsMaterial({
      map: radialTexture(
        [
          [0, 'rgba(255, 244, 214, 1)'],
          [0.5, 'rgba(226, 184, 110, 0.6)'],
          [1, 'rgba(226, 184, 110, 0)']
        ],
        64
      ),
      size: 0.09,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: gold
    })
  )
  dust = new THREE.Points(dustGeo, dustMat)
  root.add(dust)

  /* ---- 灯光：暖主光（投影）+ 冷轮廓光 + 匣内点光 ---- */
  scene.add(new THREE.AmbientLight(0xfff0dc, 0.35))
  const keyLight = new THREE.DirectionalLight(0xffe6c0, 2.4)
  keyLight.position.set(2.6, 3.6, 3.2)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(1024, 1024)
  keyLight.shadow.camera.left = -2.4
  keyLight.shadow.camera.right = 2.4
  keyLight.shadow.camera.top = 2.4
  keyLight.shadow.camera.bottom = -2.4
  keyLight.shadow.camera.near = 0.5
  keyLight.shadow.camera.far = 12
  keyLight.shadow.bias = -0.0006
  keyLight.shadow.normalBias = 0.02
  keyLight.shadow.radius = 4
  scene.add(keyLight)
  const rimLight = new THREE.DirectionalLight(0xbfd4ff, 0.9)
  rimLight.position.set(-3, 2, -2.5)
  scene.add(rimLight)
  innerLight = new THREE.PointLight(0xffcf8a, 0, 5, 1.6)
  innerLight.position.set(0, FOOT + H * 0.7, 0)
  root.add(innerLight)

  // 阴影：匣子投影，展台接影
  root.traverse((item) => {
    if (!item.isMesh) return
    item.castShadow = true
    item.receiveShadow = true
  })
  pedestal.traverse((item) => {
    if (item.isMesh && item.material === stone) item.receiveShadow = true
  })
}

function createRenderer() {
  const host = hostRef.value
  if (!host) return false
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
  } catch {
    return false
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.setClearColor(0x000000, 0)
  host.appendChild(renderer.domElement)
  return true
}

function resize() {
  const host = hostRef.value
  if (!host || !renderer || !camera) return
  const width = host.clientWidth || 320
  const height = host.clientHeight || 320
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  // 竖长容器把镜头拉远一点，保证整只匣子入画
  camera.fov = width / height < 1 ? 36 : 28
  camera.updateProjectionMatrix()
}

/** 0 = 合盖，1 = 完全打开。 */
function setOpen(value) {
  openValue = value
  if (!lidPivot) return
  lidPivot.rotation.x = -OPEN_ANGLE * value
  glowMat.opacity = 0.85 * value
  beamMat.opacity = 0.5 * value
  spillMat.opacity = 0.32 * value
  innerLight.intensity = 5.5 * value
  dustMat.opacity = 0.9 * value
  // 开箱后镜头略微抬高拉远，掀起的盖子与光柱才不会被裁掉
  camera.position.set(0, 2.0 + 0.15 * value, 5.1 + 1.2 * value)
  camera.lookAt(0, 0.38 + 0.52 * value, 0)
}

function frame(now) {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0)
  last = now
  clock += dt
  if (openValue !== openTarget) {
    const t = Math.min(1, (now - openAt) / OPEN_MS)
    setOpen(openFrom + (openTarget - openFrom) * (1 - Math.pow(1 - t, 3)))
    if (t >= 1 && openTarget > 0.5 && !openedSent) {
      openedSent = true
      emit('opened')
    }
  }
  if (props.auto) root.rotation.y += dt * 0.24
  // 合盖时口沿做呼吸微光，开箱后保持常亮
  rimMat.emissiveIntensity = 0.2 + 0.16 * Math.sin(clock * 2.2) + 0.9 * openValue
  if (openValue > 0.01) {
    const attr = dust.geometry.attributes.position
    for (let i = 0; i < dustBase.length; i += 1) {
      const base = dustBase[i]
      const rise = ((clock * base.speed + base.phase) % 1.6) / 1.6
      attr.array[i * 3] = base.x + Math.sin(clock * 1.4 + base.phase) * base.sway
      attr.array[i * 3 + 1] = TOP * 0.6 + rise * 1.9
      attr.array[i * 3 + 2] = base.z + Math.cos(clock * 1.1 + base.phase) * base.sway
    }
    attr.needsUpdate = true
  }
  renderer.render(scene, camera)
  raf = window.requestAnimationFrame(frame)
}

function applyState(state, immediate = false) {
  if (!renderer) {
    // CSS 兜底：没有 WebGL 也要能开箱、也能继续抽
    window.clearTimeout(fallbackTimer)
    if (state === 'opening') {
      fallbackTimer = window.setTimeout(() => {
        cssOpen.value = true
        emit('opened')
      }, 700)
    } else {
      cssOpen.value = state === 'open'
    }
    return
  }
  const target = state === 'closed' ? 0 : 1
  if (state === 'closed') openedSent = false
  if (immediate) {
    openTarget = target
    setOpen(target)
    return
  }
  if (target === openTarget) return
  openFrom = openValue
  openTarget = target
  openAt = performance.now()
}

function dispose() {
  window.cancelAnimationFrame(raf)
  window.clearTimeout(fallbackTimer)
  observer?.disconnect()
  observer = null
  for (const item of disposables) item?.dispose?.()
  disposables.length = 0
  envTarget?.dispose()
  envTarget = null
  if (renderer) {
    renderer.dispose()
    renderer.forceContextLoss?.()
    renderer.domElement?.remove()
  }
  renderer = null
  scene = null
  camera = null
  root = null
  lidPivot = null
  glowMat = null
  beamMat = null
  rimMat = null
  spillMat = null
  innerLight = null
  dust = null
  dustMat = null
  dustBase = []
}

watch(
  () => props.state,
  (state) => applyState(state)
)

onMounted(() => {
  if (!createRenderer()) {
    failed.value = true
    applyState(props.state)
    return
  }
  try {
    build()
  } catch {
    dispose()
    failed.value = true
    applyState(props.state)
    return
  }
  resize()
  if (typeof ResizeObserver !== 'undefined' && hostRef.value) {
    observer = new ResizeObserver(() => resize())
    observer.observe(hostRef.value)
  }
  applyState(props.state, true)
  raf = window.requestAnimationFrame(frame)
})

onBeforeUnmount(dispose)
</script>

<template>
  <div ref="hostRef" class="rb-casket" :class="[`is-${state}`, { 'is-fallback': failed, 'is-css-open': cssOpen }]">
    <div v-if="failed" class="rb-casket-css" aria-hidden="true">
      <i class="rb-casket-glow" />
      <i class="rb-casket-lid" />
      <i class="rb-casket-body" />
    </div>
  </div>
</template>
