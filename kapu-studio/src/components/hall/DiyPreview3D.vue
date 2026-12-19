<script setup>
/**
 * 3D 成品实时预览：把当前画布的合成图贴到一件微立体的展品模型上。
 *  - 几何按商品类型适配：挂饰 → 圆牌、杯垫 → 方片、卡套 → 卡套、拼贴画 → 画框、玩偶 → 布牌；
 *  - 正反两面都是同一块织锦（背面看到的是和正面一样的图案），只有侧边是深色包边，转到背面不会变成一块黑板；
 *  - 材质：合成图做 map，Phase 1 的 weaveTexture 提供法线与粗糙度，再加 sheen 模拟丝线掠射光；
 *  - 灯光：暖金三点打光（主光 / 补光 / 轮廓光）+ 低强度环境光；
 *  - 交互：拖拽 360° 旋转、滚轮缩放、双击复位、可选自动旋转；
 *  - 卸载：renderer / geometry / material / texture 全部 dispose，并主动丢失 WebGL 上下文，
 *    切回 2D 或离页都不会堆积上下文。
 * WebGL 不可用或图片加载失败时退回静态图。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { Orbit, RotateCcw } from 'lucide-vue-next'
import { createWeaveTextures, disposeWeaveTextures } from '../../engine/weaveTexture.js'
import { settings } from '../../engine/settings.js'

const props = defineProps({
  /** 合成图地址或 DataURL（调用方已解析好） */
  image: { type: String, default: '' },
  productType: { type: String, default: '' },
  /** 'none' | 'auto'（按主体自动裁切）| {x, y, w, h}（占图片的比例，0~1） */
  crop: { type: [String, Object], default: 'none' },
  /** 打开时是否自动旋转（性能降级模式下始终不自动转） */
  auto: { type: Boolean, default: false },
  hint: { type: String, default: '拖拽 360° 旋转 · 滚轮缩放 · 双击复位' }
})

const KINDS = {
  挂饰: 'disc',
  杯垫: 'slab',
  卡套: 'sleeve',
  拼贴画材料: 'frame',
  玩偶挂饰: 'pillow'
}
const SHAPE_NAMES = { disc: '圆牌', slab: '方片', sleeve: '卡套', frame: '画框', pillow: '布牌' }
/** 正面宽高比（宽 / 高），用来把裁切区域按 cover 方式铺满正面 */
const FACE_ASPECT = { disc: 1, slab: 1, sleeve: 0.67, frame: 1, pillow: 0.79 }
const POSE = {
  disc: { x: -0.12, y: 0.42 },
  slab: { x: -0.5, y: 0.55 },
  sleeve: { x: -0.12, y: 0.38 },
  frame: { x: -0.08, y: 0.35 },
  pillow: { x: -0.1, y: 0.4 }
}

const kind = computed(() => KINDS[props.productType] || 'slab')
const faceAspect = computed(() => FACE_ASPECT[kind.value] || 1)
const shapeName = computed(() => SHAPE_NAMES[kind.value] || '方片')

const stage = ref(null)
const dragging = ref(false)
const autoOn = ref(props.auto && !settings.liteFx)
const failed = ref(false)
const loading = ref(false)
const fallbackUrl = ref('')

const MIN_DISTANCE = 3.2
const MAX_DISTANCE = 8
const MAX_TILT = 1.2
const HOME_DISTANCE = 5.2

let renderer = null
let scene = null
let camera = null
let model = null
let fabric = null
let mapTexture = null
let weave = null
let modelDisposables = []
let observer = null
let raf = 0
let last = 0
let alive = false
let disposed = false
let pointer = null
let distance = HOME_DISTANCE
let distanceGoal = HOME_DISTANCE
let tourTime = 0
let dirty = true
const rotation = { x: POSE.slab.x, y: POSE.slab.y }
const goal = { x: POSE.slab.x, y: POSE.slab.y }

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function track(item) {
  modelDisposables.push(item)
  return item
}

/* ---------------- 几何 ---------------- */

function roundedRect(w, h, r) {
  const shape = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  shape.moveTo(x + r, y)
  shape.lineTo(x + w - r, y)
  shape.quadraticCurveTo(x + w, y, x + w, y + r)
  shape.lineTo(x + w, y + h - r)
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  shape.lineTo(x + r, y + h)
  shape.quadraticCurveTo(x, y + h, x, y + h - r)
  shape.lineTo(x, y + r)
  shape.quadraticCurveTo(x, y, x + r, y)
  return shape
}

/** ShapeGeometry 的 uv 是形状坐标，这里归一化成 0~1，贴图才会铺满正面。 */
function normalizeUv(geometry, w, h) {
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) / w + 0.5, uv.getY(i) / h + 0.5)
  uv.needsUpdate = true
  return geometry
}

function makeFabric(faceW, faceH) {
  // 丝线密度跟着尺寸走：每 0.1 个单位一格平纹（16 根线）
  weave = createWeaveTextures({
    repeat: [Math.max(2, Math.round(faceW / 0.1)), Math.max(2, Math.round(faceH / 0.1))],
    threads: 16,
    strength: 2.2,
    size: 256
  })
  fabric = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: mapTexture,
      normalMap: weave.normalMap,
      roughnessMap: weave.roughnessMap,
      roughness: 1,
      metalness: 0,
      normalScale: new THREE.Vector2(0.6, 0.6),
      sheen: 0.5,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(0xffe2b0)
    })
  )
  return fabric
}

/** 正反两面共用同一块布：背面绕 Y 轴转 180° 贴到另一侧，转到背面看到的是和正面一样、不镜像的图案。 */
function addFaces(geometry, z, material) {
  const front = new THREE.Mesh(geometry, material)
  front.position.z = z
  const back = new THREE.Mesh(geometry, material)
  back.position.z = -z
  back.rotation.y = Math.PI
  model.add(front, back)
}

function buildModel() {
  model = new THREE.Group()
  const edge = track(new THREE.MeshStandardMaterial({ color: 0x241b15, roughness: 0.86, metalness: 0.04 }))
  const gold = track(new THREE.MeshStandardMaterial({ color: 0xd9b26f, roughness: 0.34, metalness: 0.85 }))
  const current = kind.value

  if (current === 'disc') {
    const r = 1.05
    const depth = 0.1
    const body = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, depth, 72)), edge)
    body.rotation.x = Math.PI / 2
    model.add(body)
    addFaces(track(new THREE.CircleGeometry(r * 0.985, 72)), depth / 2 + 0.003, makeFabric(r * 2, r * 2))
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(r * 0.17, 0.022, 12, 40)), gold)
    ring.position.set(0, r + r * 0.15, 0)
    model.add(ring)
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(r, 0.014, 10, 96)), gold)
    model.add(rim)
  } else if (current === 'sleeve' || current === 'slab') {
    const sleeve = current === 'sleeve'
    const w = sleeve ? 1.34 : 2
    const h = 2
    const depth = sleeve ? 0.09 : 0.12
    const shape = roundedRect(w, h, sleeve ? 0.14 : 0.16)
    const body = new THREE.Mesh(
      track(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 })),
      edge
    )
    body.position.z = -depth / 2
    model.add(body)
    addFaces(normalizeUv(track(new THREE.ShapeGeometry(shape, 16)), w, h), depth / 2 + 0.003, makeFabric(w, h))
    if (sleeve) {
      const slot = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.6, 0.045, 0.02)), edge)
      slot.position.set(0, h / 2 - 0.17, depth / 2 + 0.012)
      model.add(slot)
    }
  } else if (current === 'frame') {
    const w = 1.9
    const h = 1.9
    const depth = 0.07
    const bar = 0.15
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, depth)), edge)
    model.add(body)
    addFaces(track(new THREE.PlaneGeometry(w, h)), depth / 2 + 0.003, makeFabric(w, h))
    // 画框条前后对称（居中、厚度 0.2），正反两面看都是装裱好的画
    const barGeometry = track(new THREE.BoxGeometry(1, 1, 0.2))
    const bars = [
      [w + bar * 2, bar, 0, h / 2 + bar / 2],
      [w + bar * 2, bar, 0, -h / 2 - bar / 2],
      [bar, h, -w / 2 - bar / 2, 0],
      [bar, h, w / 2 + bar / 2, 0]
    ]
    for (const [bw, bh, bx, by] of bars) {
      const piece = new THREE.Mesh(barGeometry, edge)
      piece.scale.set(bw, bh, 1)
      piece.position.set(bx, by, 0)
      model.add(piece)
    }
    const line = track(new THREE.LineBasicMaterial({ color: 0xd9b26f, transparent: true, opacity: 0.7 }))
    const outline = track(new THREE.EdgesGeometry(new THREE.PlaneGeometry(w + 0.03, h + 0.03)))
    for (const side of [1, -1]) {
      const inner = new THREE.LineSegments(outline, line)
      inner.position.z = side * (depth / 2 + 0.02)
      model.add(inner)
    }
  } else {
    const sx = 0.84
    const sy = 1.06
    const sz = 0.44
    const fabric = makeFabric(sx * 2, sy * 2)
    const front = new THREE.Mesh(track(new THREE.SphereGeometry(1, 56, 36, 0, Math.PI)), fabric)
    front.scale.set(sx, sy, sz)
    model.add(front)
    const back = new THREE.Mesh(track(new THREE.SphereGeometry(1, 56, 36, Math.PI, Math.PI)), fabric)
    back.scale.set(sx, sy, sz)
    model.add(back)
    const loop = new THREE.Mesh(track(new THREE.TorusGeometry(0.13, 0.02, 12, 36)), gold)
    loop.position.set(0, sy + 0.12, 0)
    model.add(loop)
  }

  scene.add(model)
  dirty = true
}

function disposeModel() {
  if (model && scene) scene.remove(model)
  modelDisposables.forEach((item) => item.dispose?.())
  modelDisposables = []
  disposeWeaveTextures(weave || {})
  weave = null
  fabric = null
  model = null
}

/* ---------------- 贴图与裁切 ---------------- */

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image'))
    image.src = url
  })
}

function quantile(sorted, q) {
  if (!sorted.length) return 0
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)))]
}

/** 按主体自动裁切：以四角平均色当背景，找出色差明显的像素范围。 */
function autoCrop(image) {
  try {
    const scale = Math.min(1, 320 / Math.max(image.width, image.height))
    const w = Math.max(1, Math.round(image.width * scale))
    const h = Math.max(1, Math.round(image.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(image, 0, 0, w, h)
    const data = ctx.getImageData(0, 0, w, h).data
    let br = 0
    let bg = 0
    let bb = 0
    for (const [cx, cy] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) {
      const i = (cy * w + cx) * 4
      br += data[i]
      bg += data[i + 1]
      bb += data[i + 2]
    }
    br /= 4
    bg /= 4
    bb /= 4
    const xs = []
    const ys = []
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4
        if (Math.hypot(data[i] - br, data[i + 1] - bg, data[i + 2] - bb) > 46) {
          xs.push(x)
          ys.push(y)
        }
      }
    }
    if (xs.length < w * h * 0.01) return { x: 0, y: 0, w: 1, h: 1 }
    xs.sort((a, b) => a - b)
    ys.sort((a, b) => a - b)
    const x0 = quantile(xs, 0.02) / w
    const x1 = (quantile(xs, 0.98) + 1) / w
    const y0 = quantile(ys, 0.02) / h
    const y1 = (quantile(ys, 0.98) + 1) / h
    const padX = (x1 - x0) * 0.08
    const padY = (y1 - y0) * 0.08
    const x = clamp(x0 - padX, 0, 1)
    const y = clamp(y0 - padY, 0, 1)
    return { x, y, w: clamp(x1 + padX, 0.05, 1) - x, h: clamp(y1 + padY, 0.05, 1) - y }
  } catch {
    return { x: 0, y: 0, w: 1, h: 1 }
  }
}

function resolveCrop(image) {
  if (props.crop && typeof props.crop === 'object') {
    const x = clamp(Number(props.crop.x) || 0, 0, 1)
    const y = clamp(Number(props.crop.y) || 0, 0, 1)
    return {
      x,
      y,
      w: clamp(Number(props.crop.w) || 1, 0.05, 1 - x),
      h: clamp(Number(props.crop.h) || 1, 0.05, 1 - y)
    }
  }
  if (props.crop === 'auto') return autoCrop(image)
  return { x: 0, y: 0, w: 1, h: 1 }
}

/** 把裁切区域按正面宽高比做 cover：多出来的部分从中间裁掉，不拉伸。 */
function coverFit(rect, image, aspect) {
  const rectAspect = (rect.w * image.width) / (rect.h * image.height)
  if (Math.abs(rectAspect - aspect) < 1e-3) return rect
  if (rectAspect > aspect) {
    const w = (rect.h * image.height * aspect) / image.width
    return { x: rect.x + (rect.w - w) / 2, y: rect.y, w, h: rect.h }
  }
  const h = (rect.w * image.width) / aspect / image.height
  return { x: rect.x, y: rect.y + (rect.h - h) / 2, w: rect.w, h }
}

function setMap(image, rect) {
  const next = new THREE.Texture(image)
  next.colorSpace = THREE.SRGBColorSpace
  next.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 1
  next.repeat.set(rect.w, rect.h)
  // flipY 之后 v 轴朝上，裁切区域的顶边要换算成 1 - y - h
  next.offset.set(rect.x, 1 - rect.y - rect.h)
  next.needsUpdate = true
  const previous = mapTexture
  mapTexture = next
  if (fabric) {
    fabric.map = next
    fabric.needsUpdate = true
  }
  previous?.dispose()
  dirty = true
}

async function applyImage(url) {
  if (!url) {
    failed.value = true
    return
  }
  fallbackUrl.value = url
  if (!renderer) return
  loading.value = true
  try {
    const image = await loadImage(url)
    if (disposed) return
    setMap(image, coverFit(resolveCrop(image), image, faceAspect.value))
    failed.value = false
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

/* ---------------- 场景与循环 ---------------- */

function initScene() {
  const host = stage.value
  const width = host.clientWidth || 800
  const height = host.clientHeight || 600

  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(width, height, false)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  host.appendChild(renderer.domElement)

  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 50)
  camera.position.set(0, 0, distance)

  scene.add(new THREE.AmbientLight(0xfff1dc, 0.32))
  const key = new THREE.SpotLight(0xffe3b3, 46, 0, Math.PI / 6, 0.6, 2)
  key.position.set(2.8, 3.2, 4.4)
  const fill = new THREE.SpotLight(0xffd9a0, 16, 0, Math.PI / 5, 0.8, 2)
  fill.position.set(-3.4, 1.2, 3.4)
  const rim = new THREE.SpotLight(0xfff6dc, 24, 0, Math.PI / 5, 0.7, 2)
  rim.position.set(0, 2.4, -4.2)
  scene.add(key, fill, rim)

  observer = new ResizeObserver(() => resize())
  observer.observe(host)
}

function resize() {
  if (!renderer || !stage.value) return
  const width = stage.value.clientWidth || 1
  const height = stage.value.clientHeight || 1
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  dirty = true
}

function frame(now) {
  if (!alive) return
  raf = window.requestAnimationFrame(frame)
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
  last = now

  if (autoOn.value && !pointer) {
    tourTime += dt
    goal.y += dt * 0.45
    goal.x = POSE[kind.value].x + Math.sin(tourTime * 0.6) * 0.16
    dirty = true
  }
  const dx = goal.x - rotation.x
  const dy = goal.y - rotation.y
  const dz = distanceGoal - distance
  if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 0.0004) {
    rotation.x += dx * 0.12
    rotation.y += dy * 0.12
    distance += dz * 0.14
    dirty = true
  }
  if (!dirty || !renderer || !scene || !camera) return
  dirty = false
  if (model) model.rotation.set(rotation.x, rotation.y, 0)
  camera.position.z = distance
  camera.lookAt(0, 0, 0)
  renderer.render(scene, camera)
}

function onDown(event) {
  if (event.button) return
  pointer = { x: event.clientX, y: event.clientY }
  dragging.value = true
  try {
    stage.value?.setPointerCapture?.(event.pointerId)
  } catch {
    // 合成事件没有可捕获的指针，忽略即可
  }
}
function onMove(event) {
  if (!pointer) return
  goal.y += (event.clientX - pointer.x) * 0.0085
  goal.x = clamp(goal.x + (event.clientY - pointer.y) * 0.0085, -MAX_TILT, MAX_TILT)
  pointer = { x: event.clientX, y: event.clientY }
  dirty = true
}
function onUp() {
  pointer = null
  dragging.value = false
}
function onWheel(event) {
  distanceGoal = clamp(distanceGoal * (event.deltaY < 0 ? 0.92 : 1.08), MIN_DISTANCE, MAX_DISTANCE)
  dirty = true
}
function reset() {
  const pose = POSE[kind.value] || POSE.slab
  goal.x = pose.x
  goal.y = pose.y
  distanceGoal = HOME_DISTANCE
  tourTime = 0
  dirty = true
}
function toggleAuto() {
  autoOn.value = !autoOn.value
}

function disposeAll() {
  disposed = true
  alive = false
  window.cancelAnimationFrame(raf)
  if (observer) observer.disconnect()
  disposeModel()
  mapTexture?.dispose()
  mapTexture = null
  if (renderer) {
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement?.remove()
  }
  renderer = null
  scene = null
  camera = null
}

watch(
  () => props.image,
  (url) => applyImage(url)
)

watch(
  () => props.productType,
  () => {
    if (!renderer || !scene) return
    disposeModel()
    buildModel()
    reset()
  }
)

onMounted(() => {
  try {
    initScene()
  } catch {
    failed.value = true
    renderer = null
  }
  if (!renderer) {
    applyImage(props.image)
    return
  }
  reset()
  rotation.x = goal.x
  rotation.y = goal.y
  buildModel()
  alive = true
  raf = window.requestAnimationFrame(frame)
  applyImage(props.image)
})

onBeforeUnmount(() => {
  disposeAll()
})
</script>

<template>
  <div class="wk-3d" data-museum="1">
    <div
      ref="stage"
      class="wk-3d-stage"
      :class="{ 'is-dragging': dragging }"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @wheel.prevent="onWheel"
      @dblclick="reset"
    >
      <div v-if="failed" class="wk-3d-fallback">
        <img v-if="fallbackUrl" :src="fallbackUrl" alt="成品预览" draggable="false" />
        <p v-else>这台设备暂时无法显示 3D 预览</p>
      </div>
      <p v-if="loading" class="wk-3d-loading">正在把合成图贴上{{ shapeName }}模型…</p>
      <p v-if="hint" class="wk-3d-hint">{{ hint }}</p>
      <div class="wk-3d-tools" @pointerdown.stop @dblclick.stop>
        <button class="m-btn m-btn-ghost" :class="{ 'is-on': autoOn }" type="button" @click="toggleAuto">
          <Orbit :size="15" />
          自动旋转
        </button>
        <button class="ex-icon-btn" type="button" aria-label="复位视角" @click="reset">
          <RotateCcw :size="17" />
        </button>
      </div>
    </div>
    <p class="wk-3d-note">3D 为虚拟预览，实际缝制以工坊复核为准</p>
  </div>
</template>
