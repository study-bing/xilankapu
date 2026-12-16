<script setup>
/**
 * 3D 鎏金锦匣：R-02 盲盒抽取的舞台道具。
 *
 * 漆面匣身 + 鎏金包边 + 可开合匣盖 + 匣内金光 + 开箱金尘，全部程序化建模，不依赖任何外部模型或贴图。
 * 组件卸载时彻底 dispose geometry / material / texture / renderer 并强制释放 WebGL 上下文；
 * WebGL 不可用时退回纯 CSS 的鎏金匣子，抽取流程不中断。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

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
const H = 0.74
const D = 1.0
const T = 0.07
const OPEN_ANGLE = 1.2
const OPEN_MS = 950

let renderer = null
let scene = null
let camera = null
let root = null
let lidPivot = null
let glowMat = null
let beamMat = null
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
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return track(texture)
}

function build() {
  const gold = goldColor()
  const lacquer = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x2a2019,
      roughness: 0.36,
      metalness: 0.15,
      clearcoat: 1,
      clearcoatRoughness: 0.2
    })
  )
  const goldMat = track(new THREE.MeshStandardMaterial({ color: gold, roughness: 0.3, metalness: 1 }))
  const goldDeep = track(
    new THREE.MeshStandardMaterial({ color: gold.clone().multiplyScalar(0.62), roughness: 0.44, metalness: 1 })
  )
  const liner = track(new THREE.MeshStandardMaterial({ color: 0x3a1418, roughness: 0.86, metalness: 0.04 }))
  const box = (w, h, d) => track(new THREE.BoxGeometry(w, h, d))

  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(28, 1, 0.1, 30)
  camera.position.set(0, 1.75, 4.1)
  camera.lookAt(0, 0.48, 0)

  // 环境贴图：金属材质没有环境反射就会发黑，这里用程序化「房间」离线烘一张，不碰任何外部资源
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  envTarget = pmrem.fromScene(room, 0.04)
  scene.environment = envTarget.texture
  scene.environmentIntensity = 0.9
  room.dispose?.()
  pmrem.dispose()

  root = new THREE.Group()
  scene.add(root)

  // 匣身：四面墙 + 底板，敞口，开盖才看得见里面
  const walls = [
    [W, H, T, 0, H / 2, D / 2 - T / 2],
    [W, H, T, 0, H / 2, -D / 2 + T / 2],
    [T, H, D - T * 2, W / 2 - T / 2, H / 2, 0],
    [T, H, D - T * 2, -W / 2 + T / 2, H / 2, 0],
    [W - T * 2, T, D - T * 2, 0, T / 2, 0]
  ]
  for (const [w, h, d, x, y, z] of walls) {
    const mesh = new THREE.Mesh(box(w, h, d), lacquer)
    mesh.position.set(x, y, z)
    root.add(mesh)
  }
  // 匣内朱砂绒衬
  const linerMesh = new THREE.Mesh(box(W - T * 2, 0.02, D - T * 2), liner)
  linerMesh.position.set(0, T + 0.02, 0)
  root.add(linerMesh)

  // 鎏金包边：上下各一圈
  const rim = 0.06
  const rims = [
    [W + rim, rim, rim, 0, H, D / 2],
    [W + rim, rim, rim, 0, H, -D / 2],
    [rim, rim, D + rim, W / 2, H, 0],
    [rim, rim, D + rim, -W / 2, H, 0],
    [W + rim, rim, rim, 0, 0.03, D / 2],
    [W + rim, rim, rim, 0, 0.03, -D / 2],
    [rim, rim, D + rim, W / 2, 0.03, 0],
    [rim, rim, D + rim, -W / 2, 0.03, 0]
  ]
  for (const [w, h, d, x, y, z] of rims) {
    const mesh = new THREE.Mesh(box(w, h, d), goldMat)
    mesh.position.set(x, y, z)
    root.add(mesh)
  }
  // 四根立柱
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(box(0.09, H, 0.09), goldDeep)
      post.position.set(sx * (W / 2), H / 2, sz * (D / 2))
      root.add(post)
    }
  }
  // 正面如意菱形锁片
  const lock = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.16, 0)), goldMat)
  lock.scale.set(1, 1.25, 0.28)
  lock.position.set(0, H * 0.58, D / 2 + 0.03)
  root.add(lock)
  const plate = new THREE.Mesh(box(0.42, 0.2, 0.03), goldDeep)
  plate.position.set(0, H * 0.3, D / 2 + 0.015)
  root.add(plate)

  // 匣盖：铰在后上沿，绕 X 轴掀起
  lidPivot = new THREE.Group()
  lidPivot.position.set(0, H, -D / 2)
  root.add(lidPivot)
  const lid = new THREE.Mesh(box(W + 0.08, 0.16, D + 0.08), lacquer)
  lid.position.set(0, 0.08, D / 2)
  lidPivot.add(lid)
  const lidRim = new THREE.Mesh(box(W + 0.14, 0.05, D + 0.14), goldMat)
  lidRim.position.set(0, 0.02, D / 2)
  lidPivot.add(lidRim)
  const lidRimTop = new THREE.Mesh(box(W + 0.14, 0.05, D + 0.14), goldMat)
  lidRimTop.position.set(0, 0.15, D / 2)
  lidPivot.add(lidRimTop)
  const knob = new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.19, 0.09, 8)), goldMat)
  knob.position.set(0, 0.21, D / 2)
  lidPivot.add(knob)
  const gem = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.1, 0)), goldDeep)
  gem.position.set(0, 0.3, D / 2)
  lidPivot.add(gem)

  // 匣内金光与冲天光柱
  const glowMap = radialTexture([
    [0, 'rgba(255, 240, 200, 1)'],
    [0.45, 'rgba(240, 196, 120, 0.55)'],
    [1, 'rgba(240, 196, 120, 0)']
  ])
  glowMat = track(
    new THREE.MeshBasicMaterial({
      map: glowMap,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  )
  const glow = new THREE.Mesh(track(new THREE.PlaneGeometry(W - T * 2, D - T * 2)), glowMat)
  glow.rotation.x = -Math.PI / 2
  glow.position.set(0, H - 0.05, 0)
  root.add(glow)

  beamMat = track(
    new THREE.MeshBasicMaterial({
      map: glowMap,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    })
  )
  const beam = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.62, 2.4, 28, 1, true)), beamMat)
  beam.position.set(0, H + 1.2, 0)
  root.add(beam)

  // 开箱金尘
  const count = 150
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
    positions[i * 3 + 1] = H * 0.5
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

  // 灯光：暖主光 + 冷轮廓光 + 匣内点光
  scene.add(new THREE.AmbientLight(0xfff0dc, 0.55))
  const keyLight = new THREE.DirectionalLight(0xffe6c0, 2.2)
  keyLight.position.set(2.6, 3.4, 3.2)
  scene.add(keyLight)
  const rimLight = new THREE.DirectionalLight(0xbfd4ff, 0.7)
  rimLight.position.set(-3, 2, -2.5)
  scene.add(rimLight)
  innerLight = new THREE.PointLight(0xffcf8a, 0, 5, 1.6)
  innerLight.position.set(0, H * 0.7, 0)
  root.add(innerLight)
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
  glowMat.opacity = 0.95 * value
  beamMat.opacity = 0.3 * value
  innerLight.intensity = 5.5 * value
  dustMat.opacity = 0.9 * value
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
  if (props.auto) root.rotation.y += dt * 0.32
  root.position.y = Math.sin(clock * 1.3) * 0.035
  if (openValue > 0.01) {
    const attr = dust.geometry.attributes.position
    for (let i = 0; i < dustBase.length; i += 1) {
      const base = dustBase[i]
      const rise = ((clock * base.speed + base.phase) % 1.6) / 1.6
      attr.array[i * 3] = base.x + Math.sin(clock * 1.4 + base.phase) * base.sway
      attr.array[i * 3 + 1] = H * 0.6 + rise * 1.9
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
