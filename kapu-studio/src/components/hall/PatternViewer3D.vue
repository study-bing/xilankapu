<script setup>
/**
 * 3D 纹样检视器：把一块织片立起来看。
 *  - 几何：带微厚度的长方体，正反两面是纹样，四边是布边；
 *  - 材质：纹样原图做 map，Phase 1 的 weaveTexture 提供法线与粗糙度，
 *    再加一层 sheen 模拟丝线掠射光；
 *  - 灯光：三盏暖金聚光（主光 / 补光 / 轮廓光）+ 低强度环境光；
 *  - 交互：拖拽 360° 旋转、滚轮缩放、自动巡展、双击复位；
 *  - 关闭：renderer / geometry / material / texture 全部 dispose，并主动丢失 WebGL 上下文，
 *    反复开合不会堆积上下文。
 * 纹样图加载失败或 WebGL 不可用时退回静态图，铭牌照常展示。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import * as THREE from 'three'
import { RotateCcw, Sparkles, X } from 'lucide-vue-next'
import MuseumFrame from './MuseumFrame.vue'
import { createWeaveTextures, disposeWeaveTextures } from '../../engine/weaveTexture.js'
import { settings } from '../../engine/settings.js'
import { sound } from '../../engine/soundEngine.js'
import { resolveAssetUrl } from '../../utils/assetUrl.js'
import { toParagraphs } from '../../utils/paragraphs.js'

const props = defineProps({
  pattern: { type: Object, required: true },
  exhibit: { type: Object, default: null }
})
const emit = defineEmits(['close', 'customize'])

const target = typeof document !== 'undefined' ? document.querySelector('.portal-root') : null
const stage = ref(null)
const dragging = ref(false)
const auto = ref(!settings.liteFx)
const failed = ref(false)
const fallbackUrl = ref('')

const meaning = computed(() => props.exhibit?.shortCopy || props.pattern.meaning || '')
const meaningParagraphs = computed(() => toParagraphs(meaning.value))
const grades = computed(() => props.pattern.allowedGrades || [])
const sizeText = computed(() =>
  props.pattern.widthMm && props.pattern.heightMm ? `${props.pattern.widthMm} × ${props.pattern.heightMm} mm` : ''
)

let renderer = null
let scene = null
let camera = null
let swatch = null
let geometry = null
let fabric = null
let edgeMaterial = null
let frameGeometry = null
let frameMaterial = null
let mapTexture = null
let weave = null
let observer = null
let raf = 0
let last = 0
let alive = false
let disposed = false
let pointer = null
const rotation = { x: -0.1, y: 0.38 }
const goal = { x: -0.1, y: 0.38 }
let distance = 4.8
let distanceGoal = 4.8
let tourTime = 0
let dirty = true

const MIN_DISTANCE = 2.4
const MAX_DISTANCE = 7.5
const MAX_TILT = 1.15

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function buildSwatch(image) {
  const aspect = image && image.width && image.height ? image.width / image.height : 4 / 3
  const maxSide = 2.3
  const width = aspect >= 1 ? maxSide : maxSide * aspect
  const height = aspect >= 1 ? maxSide / aspect : maxSide
  const depth = 0.035

  geometry = new THREE.BoxGeometry(width, height, depth)
  // 丝线密度跟着尺寸走：每 0.11 个单位一格平纹（16 根线）
  const repeat = [Math.max(2, Math.round(width / 0.11)), Math.max(2, Math.round(height / 0.11))]
  weave = createWeaveTextures({ repeat, threads: 16, strength: 2.2, size: 256 })

  fabric = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: mapTexture,
    normalMap: weave.normalMap,
    roughnessMap: weave.roughnessMap,
    roughness: 1,
    metalness: 0,
    normalScale: new THREE.Vector2(0.75, 0.75),
    sheen: 0.55,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0xffe2b0)
  })
  edgeMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2019, roughness: 0.92, metalness: 0 })
  swatch = new THREE.Mesh(geometry, [edgeMaterial, edgeMaterial, edgeMaterial, edgeMaterial, fabric, fabric])

  // 布边细节：沿几何体棱线描一圈细金线，像被装裱起来的标本
  frameGeometry = new THREE.EdgesGeometry(geometry)
  frameMaterial = new THREE.LineBasicMaterial({ color: 0xd9b26f, transparent: true, opacity: 0.55 })
  const frame = new THREE.LineSegments(frameGeometry, frameMaterial)
  swatch.add(frame)
  scene.add(swatch)
  dirty = true
}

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

  scene.add(new THREE.AmbientLight(0xfff1dc, 0.3))
  const key = new THREE.SpotLight(0xffe3b3, 44, 0, Math.PI / 6, 0.6, 2)
  key.position.set(2.6, 3.2, 4.2)
  const fill = new THREE.SpotLight(0xffd9a0, 16, 0, Math.PI / 5, 0.8, 2)
  fill.position.set(-3.4, 1.2, 3.4)
  const rim = new THREE.SpotLight(0xfff6dc, 22, 0, Math.PI / 5, 0.7, 2)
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

async function loadPattern() {
  const src = props.pattern.image
  if (!src) {
    failed.value = true
    return
  }
  try {
    const url = await resolveAssetUrl(src)
    fallbackUrl.value = url
    if (disposed) return
    const loader = new THREE.TextureLoader()
    loader.load(
      url,
      (texture) => {
        if (disposed) {
          texture.dispose()
          return
        }
        mapTexture = texture
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 1
        buildSwatch(texture.image)
      },
      undefined,
      () => {
        failed.value = true
      }
    )
  } catch {
    failed.value = true
  }
}

function frame(now) {
  if (!alive) return
  raf = window.requestAnimationFrame(frame)
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
  last = now

  if (auto.value && !pointer) {
    tourTime += dt
    goal.y += dt * 0.5
    goal.x = -0.08 + Math.sin(tourTime * 0.6) * 0.2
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
  if (swatch) swatch.rotation.set(rotation.x, rotation.y, 0)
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
  goal.x = -0.1
  goal.y = 0.38
  distanceGoal = 4.8
  tourTime = 0
  dirty = true
  sound.playShuttle()
}
function toggleAuto() {
  auto.value = !auto.value
  sound.playHover()
}
function close() {
  sound.playClose()
  emit('close')
}
function onKey(event) {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  close()
}

function disposeAll() {
  disposed = true
  alive = false
  window.cancelAnimationFrame(raf)
  if (observer) observer.disconnect()
  if (geometry) geometry.dispose()
  if (frameGeometry) frameGeometry.dispose()
  if (fabric) fabric.dispose()
  if (edgeMaterial) edgeMaterial.dispose()
  if (frameMaterial) frameMaterial.dispose()
  if (mapTexture) mapTexture.dispose()
  disposeWeaveTextures(weave || {})
  if (renderer) {
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement?.remove()
  }
  renderer = null
  scene = null
  camera = null
  swatch = null
}

onMounted(() => {
  window.addEventListener('keydown', onKey, true)
  sound.playOpen()
  try {
    initScene()
  } catch {
    failed.value = true
    renderer = null
  }
  if (renderer) {
    alive = true
    raf = window.requestAnimationFrame(frame)
    loadPattern()
  } else {
    resolveAssetUrl(props.pattern.image || '').then((url) => {
      fallbackUrl.value = url
    })
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  disposeAll()
})
</script>

<template>
  <Teleport to=".portal-root" :disabled="!target">
    <div class="ex-mask" data-museum="1" @click.self="close">
      <MuseumFrame as="section" class="ex-panel ex-viewer" :inner="false">
        <button class="ex-icon-btn ex-close" type="button" aria-label="关闭" @click="close">
          <X :size="18" />
        </button>
        <div
          ref="stage"
          class="ex-viewer-stage"
          :class="{ 'is-dragging': dragging }"
          @pointerdown="onDown"
          @pointermove="onMove"
          @pointerup="onUp"
          @pointercancel="onUp"
          @wheel.prevent="onWheel"
          @dblclick="reset"
        >
          <div v-if="failed" class="ex-viewer-fallback">
            <img v-if="fallbackUrl" :src="fallbackUrl" :alt="pattern.name" draggable="false" />
          </div>
          <p class="ex-viewer-hint">拖拽 360° 旋转 · 滚轮缩放 · 双击复位</p>
          <div class="ex-viewer-tools" @pointerdown.stop @dblclick.stop>
            <button class="m-btn m-btn-ghost" :class="{ 'is-on': auto }" type="button" @click="toggleAuto">
              <Sparkles :size="15" />
              自动巡展
            </button>
            <button class="ex-icon-btn" type="button" aria-label="复位视角" @click="reset">
              <RotateCcw :size="17" />
            </button>
          </div>
        </div>
        <aside class="ex-side">
          <p class="ex-kicker">{{ pattern.id }}</p>
          <h2>{{ pattern.name }}</h2>
          <dl class="ex-plaque">
            <div v-if="meaning">
              <dt>寓意</dt>
              <dd class="is-lead">
                <p v-for="(line, index) in meaningParagraphs" :key="index">{{ line }}</p>
              </dd>
            </div>
            <div v-if="sizeText">
              <dt>尺寸</dt>
              <dd>{{ sizeText }}</dd>
            </div>
            <div v-if="exhibit?.touch">
              <dt>触觉评级</dt>
              <dd>{{ exhibit.touch }}</dd>
            </div>
            <div v-if="grades.length">
              <dt>适配等级</dt>
              <dd>
                <span class="ex-card-grades">
                  <i v-for="grade in grades" :key="grade" class="ex-grade">{{ grade }}</i>
                </span>
              </dd>
            </div>
            <div v-if="pattern.source">
              <dt>出处</dt>
              <dd>{{ pattern.source }}</dd>
            </div>
          </dl>
          <div class="ex-side-foot">
            <button class="m-btn m-btn-gold gold-sheen" type="button" @click="emit('customize')">
              以此纹样去定制 →
            </button>
          </div>
        </aside>
      </MuseumFrame>
    </div>
  </Teleport>
</template>
