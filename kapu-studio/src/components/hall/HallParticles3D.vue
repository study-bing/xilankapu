<script setup>
/**
 * 大屏氛围粒子层（Three.js，透明画布叠在底图之上）。
 *
 * - 按 hallKey 切换五种氛围：历史暖金浮尘、技艺彩丝微光、纹样旋转星芒、产品柔光、互动朱砂金粉；
 * - 有弹窗打开（paused）或开启性能降级（settings.liteFx）时停掉 requestAnimationFrame，关闭后恢复；
 * - liteFx 下只画一帧静态粒子，不起循环；
 * - 组件卸载时把 geometry / material / renderer 全部 dispose，并释放 WebGL 上下文。
 *
 * 画布不接收指针事件，舞台的拖拽、视差、热点仍然由 HallStage 负责。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { settings } from '../../engine/settings.js'

const props = defineProps({
  hallKey: { type: String, default: 'history' },
  paused: { type: Boolean, default: false }
})

const hostEl = ref(null)

const PRESETS = {
  history: { count: 150, colors: [0xf5dfa9, 0xd9b26f, 0xb98746], size: 0.16, opacity: 0.6, motion: 'rise', speed: 0.22 },
  craft: { count: 130, colors: [0xd9b26f, 0xc93b4d, 0x3f8f8a, 0xf5dfa9], size: 0.13, opacity: 0.7, motion: 'drift', speed: 0.5 },
  patterns: { count: 170, colors: [0xf5dfa9, 0xd9b26f], size: 0.14, opacity: 0.75, motion: 'orbit', speed: 0.16 },
  products: { count: 70, colors: [0xf5dfa9, 0xe8c580], size: 0.62, opacity: 0.24, motion: 'float', speed: 0.06 },
  interactive: { count: 150, colors: [0xc93b4d, 0xd9b26f, 0xf5dfa9], size: 0.14, opacity: 0.8, motion: 'spark', speed: 1.2 }
}

const VERTEX = `
  attribute float aSize;
  attribute float aAlpha;
  varying float vAlpha;
  varying vec3 vColor;
  uniform float uScale;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / -mv.z;
    vAlpha = aAlpha;
    vColor = color;
    gl_Position = projectionMatrix * mv;
  }
`

const FRAGMENT = `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor, a * a * vAlpha);
  }
`

const rand = (min, max) => min + Math.random() * (max - min)

let renderer = null
let scene = null
let camera = null
let points = null
let geometry = null
let material = null
let observer = null
let raf = 0
let lastAt = 0
let elapsed = 0
let particles = []
let preset = PRESETS.history
let failed = false

function setup() {
  const host = hostEl.value
  if (!host || renderer || failed) return
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' })
  } catch {
    // 没有 WebGL 的机器（极少数老一体机）直接不出粒子层，大屏照常显示
    failed = true
    return
  }
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.appendChild(renderer.domElement)

  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 100)
  camera.position.set(0, 0, 10)

  material = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1 } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true
  })

  points = new THREE.Points(new THREE.BufferGeometry(), material)
  points.frustumCulled = false
  scene.add(points)

  build()
  resize()
}

function build() {
  if (!points) return
  preset = PRESETS[props.hallKey] || PRESETS.history
  const count = preset.count
  const positions = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  const sizes = new Float32Array(count)
  const alphas = new Float32Array(count)
  const tint = new THREE.Color()
  particles = []
  for (let i = 0; i < count; i += 1) {
    const p = {
      x: rand(-11, 11),
      y: rand(-7, 7),
      z: rand(-3, 3),
      speed: rand(0.5, 1.5),
      phase: rand(0, Math.PI * 2),
      alpha: rand(0.35, 1) * preset.opacity,
      size: rand(0.6, 1.4) * preset.size,
      a: rand(0, Math.PI * 2),
      r: rand(1.2, 7),
      tx: rand(-10, 10),
      ty: rand(-6, 6)
    }
    particles.push(p)
    positions[i * 3] = p.x
    positions[i * 3 + 1] = p.y
    positions[i * 3 + 2] = p.z
    tint.setHex(preset.colors[i % preset.colors.length])
    colors[i * 3] = tint.r
    colors[i * 3 + 1] = tint.g
    colors[i * 3 + 2] = tint.b
    sizes[i] = p.size
    alphas[i] = p.alpha
  }
  // 换展厅时整块换新几何体并释放旧的那块，避免旧顶点缓冲留在显存里
  const next = new THREE.BufferGeometry()
  next.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  next.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  next.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  next.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1))
  geometry?.dispose()
  geometry = next
  points.geometry = next
}

function resize() {
  const host = hostEl.value
  if (!host || !renderer) return
  const w = Math.max(1, host.clientWidth)
  const h = Math.max(1, host.clientHeight)
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  // 世界单位 → 像素：粒子大小随距离衰减
  material.uniforms.uScale.value = (h * renderer.getPixelRatio() * 0.5) / Math.tan((camera.fov * Math.PI) / 360)
  draw()
}

function update(dt) {
  const t = elapsed
  const position = geometry.attributes.position
  const alpha = geometry.attributes.aAlpha
  const motion = preset.motion
  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i]
    if (motion === 'rise') {
      p.y += preset.speed * p.speed * dt
      p.x += Math.sin(t * 0.4 + p.phase) * 0.004
      if (p.y > 7) {
        p.y = -7
        p.x = rand(-11, 11)
      }
    } else if (motion === 'drift') {
      // 沿织机的斜向流动：像梭子带过来的彩丝
      p.x += preset.speed * p.speed * dt * 1.4
      p.y += preset.speed * p.speed * dt * 0.5
      if (p.x > 11) p.x = -11
      if (p.y > 7) p.y = -7
    } else if (motion === 'orbit') {
      p.a += (preset.speed * p.speed * dt) / Math.max(1.2, p.r)
      p.x = Math.cos(p.a) * p.r * 1.5
      p.y = Math.sin(p.a) * p.r * 0.9
      p.z = Math.sin(p.a * 2 + p.phase) * 2
    } else if (motion === 'float') {
      p.x += Math.sin(t * 0.25 + p.phase) * 0.006
      p.y += Math.cos(t * 0.2 + p.phase * 1.7) * 0.005
    } else {
      // spark：朝随机目标跳，到位后换下一个目标
      const dx = p.tx - p.x
      const dy = p.ty - p.y
      const d = Math.hypot(dx, dy)
      if (d < 0.15) {
        p.tx = rand(-10, 10)
        p.ty = rand(-6, 6)
      } else {
        p.x += (dx / d) * preset.speed * p.speed * dt
        p.y += (dy / d) * preset.speed * p.speed * dt
      }
    }
    position.array[i * 3] = p.x
    position.array[i * 3 + 1] = p.y
    position.array[i * 3 + 2] = p.z
    const twinkle = 0.5 + 0.5 * Math.sin(t * 1.6 * p.speed + p.phase)
    alpha.array[i] = p.alpha * (0.35 + 0.65 * twinkle)
  }
  position.needsUpdate = true
  alpha.needsUpdate = true
}

function draw() {
  if (!renderer) return
  renderer.render(scene, camera)
}

function frame(now) {
  raf = requestAnimationFrame(frame)
  const dt = Math.min(0.05, (now - lastAt) / 1000 || 0)
  lastAt = now
  elapsed += dt
  update(dt)
  draw()
}

function stop() {
  if (raf) cancelAnimationFrame(raf)
  raf = 0
}

function sync() {
  if (!renderer) return
  if (props.paused) {
    stop()
    return
  }
  if (settings.liteFx) {
    // 降级：只留一帧静态粒子，不占 GPU 循环
    stop()
    draw()
    return
  }
  if (!raf) {
    lastAt = performance.now()
    raf = requestAnimationFrame(frame)
  }
}

function dispose() {
  stop()
  observer?.disconnect()
  observer = null
  geometry?.dispose()
  material?.dispose()
  renderer?.dispose()
  renderer?.forceContextLoss?.()
  renderer?.domElement?.remove()
  geometry = null
  material = null
  points = null
  scene = null
  camera = null
  renderer = null
  particles = []
}

onMounted(() => {
  setup()
  if (typeof ResizeObserver !== 'undefined' && hostEl.value) {
    observer = new ResizeObserver(() => resize())
    observer.observe(hostEl.value)
  } else {
    window.addEventListener('resize', resize)
  }
  sync()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  dispose()
})

watch(
  () => props.hallKey,
  () => {
    if (!renderer) return
    build()
    resize()
  }
)
watch(() => props.paused, sync)
watch(() => settings.liteFx, sync)
</script>

<template>
  <div ref="hostEl" class="hall-particles" aria-hidden="true" />
</template>
