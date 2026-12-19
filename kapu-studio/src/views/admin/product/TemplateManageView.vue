<script setup>
import { computed, ref } from 'vue'
import { Trash2 } from 'lucide-vue-next'
import AssetImage from '../../../components/AssetImage.vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import SpliceCanvas from '../../../components/SpliceCanvas.vue'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'

const store = useProductStore()
const exhibition = useExhibitionStore()
const toast = useToast()
const editing = ref(null)
const blocked = ref([])
const trialLayers = ref([])
const previewDark = ref(true)
let regionDrag = null
let cornerDrag = null
const corners = computed(() => editing.value?.quad || [])

const previewTone = computed(() => {
  const theme = exhibition.exhibition.base?.theme || {}
  const valid = (value) => (/^#[0-9a-f]{6}$/i.test(value || '') ? value : undefined)
  return {
    gold: valid(theme.accent),
    crimson: valid(theme.primary)
  }
})

const limits = computed(() => ({
  rotMin: editing.value?.rotation?.min ?? -30,
  rotMax: editing.value?.rotation?.max ?? 30,
  scaleMin: editing.value?.scale?.min ?? 0.5,
  scaleMax: editing.value?.scale?.max ?? 1.5
}))

function blank() {
  return {
    id: '',
    name: '',
    productType: '挂饰',
    image: '',
    allowedGrades: ['A', 'B', 'C'],
    region: { x: 20, y: 20, width: 60, height: 60 },
    quad: null,
    anchor: { x: 50, y: 50 },
    defaultLayerWidthPct: 32,
    scale: { min: 0.5, max: 1.5, default: 1 },
    rotation: { min: -30, max: 30, default: 0 },
    accessoryAnchors: [],
    enabled: true
  }
}

function percentBox(event) {
  const rect = event.currentTarget.getBoundingClientRect()
  return {
    x: ((event.clientX - rect.left) / rect.width) * 100,
    y: ((event.clientY - rect.top) / rect.height) * 100
  }
}

function onRegionDown(event) {
  regionDrag = percentBox(event)
}
function onRegionMove(event) {
  if (!regionDrag) return
  const point = percentBox(event)
  const x = Math.min(regionDrag.x, point.x)
  const y = Math.min(regionDrag.y, point.y)
  editing.value.region = {
    x: Math.max(0, x),
    y: Math.max(0, y),
    width: Math.min(100 - x, Math.abs(point.x - regionDrag.x)),
    height: Math.min(100 - y, Math.abs(point.y - regionDrag.y))
  }
}
function onRegionUp() {
  regionDrag = null
}

function startCorner(index, event) {
  event.stopPropagation()
  cornerDrag = { index, box: event.currentTarget.parentElement.getBoundingClientRect() }
}
function moveCorner(event) {
  if (!cornerDrag) return
  const box = cornerDrag.box
  if (!box) return
  const x = Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100))
  const y = Math.min(100, Math.max(0, ((event.clientY - box.top) / box.height) * 100))
  const quad = [...editing.value.quad]
  quad[cornerDrag.index] = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 }
  editing.value.quad = quad
}
function endCorner() {
  cornerDrag = null
}
function enableQuad() {
  const r = editing.value.region
  const cx = r.x + r.width / 2
  const cy = r.y + r.height / 2
  editing.value.quad = [
    { x: cx, y: r.y },
    { x: r.x + r.width, y: cy },
    { x: cx, y: r.y + r.height },
    { x: r.x, y: cy }
  ]
}
function dropQuad() {
  editing.value.quad = null
}

function addAnchor() {
  const first = store.product.accessories.find((item) => item.visibleLayer)
  editing.value.accessoryAnchors.push({
    accessoryId: first?.id || '',
    x: 50,
    y: 20,
    widthPct: 12
  })
}

function tryPiece() {
  const pattern = store.product.patterns[0]
  if (!pattern) return
  const width = editing.value.defaultLayerWidthPct || 32
  trialLayers.value = [
    {
      id: 'trial',
      src: pattern.image,
      x: editing.value.anchor.x,
      y: editing.value.anchor.y,
      width,
      height: width,
      baseWidth: width,
      baseHeight: width,
      rotation: editing.value.rotation.default || 0
    }
  ]
}

function save() {
  if (!editing.value.name || !editing.value.image) {
    toast.error('请填写名称并上传底图')
    return
  }
  store.save('templates', JSON.parse(JSON.stringify(editing.value)))
  editing.value = null
  toast.success('底板已保存')
}

function remove(row) {
  const result = store.remove('templates', row.id)
  if (!result.ok) blocked.value = result.refs
  else toast.success('已删除')
}
</script>

<template>
  <div>
    <div class="a-toolbar">
      <UiButton variant="primary" @click="editing = blank()">新增底板</UiButton>
    </div>
    <div class="a-card is-table">
      <table class="a-table">
        <thead>
          <tr><th></th><th>编号</th><th>名称</th><th>类型</th><th>拼接区</th><th class="a-col-actions">操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in store.product.templates || []" :key="row.id">
            <td><AssetImage :src="row.image" alt="" class="thumb" /></td>
            <td class="num">{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.productType }}</td>
            <td class="num">{{ Math.round(row.region.width) }}% × {{ Math.round(row.region.height) }}%</td>
            <td class="a-col-actions">
              <div class="a-actions">
                <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row)); trialLayers = []">编辑</UiButton>
                <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!(store.product.templates || []).length" class="a-empty">还没有底板，点右上角「新增底板」开始</p>
    </div>

    <AdminDrawer
      :open="!!editing"
      size="lg"
      title="底板规则"
      subtitle="底图、可拼接区域与配件锚点"
      hint="拖动底图可直接框选拼接区"
      @close="editing = null"
      @save="save"
    >
      <template v-if="editing">
        <p class="a-subhead">图像素材</p>
        <AssetUploader v-model="editing.image" label="底图" />
        <div class="grid-2">
          <UiField label="名称" required><UiInput v-model="editing.name" /></UiField>
          <UiField label="产品类型"><UiInput v-model="editing.productType" /></UiField>
        </div>

        <p class="a-subhead">可拼接区域</p>
        <p class="tip">在图上按住拖动框选，或直接改下面的百分比</p>
        <div class="region-stage" @pointerdown="onRegionDown" @pointermove="onRegionMove" @pointerup="onRegionUp">
          <AssetImage v-if="editing.image" :src="editing.image" alt="" style="width: 100%; height: auto" />
          <div
            class="region-box"
            :style="{
              left: editing.region.x + '%',
              top: editing.region.y + '%',
              width: editing.region.width + '%',
              height: editing.region.height + '%'
            }"
          />
          <template v-if="corners.length === 4">
            <svg class="quad-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polygon
                :points="corners.map((p) => p.x + ',' + p.y).join(' ')"
                vector-effect="non-scaling-stroke"
              />
            </svg>
            <i
              v-for="(point, index) in corners"
              :key="index"
              class="quad-handle"
              :style="{ left: point.x + '%', top: point.y + '%' }"
              @pointerdown="startCorner(index, $event)"
              @pointermove="moveCorner"
              @pointerup="endCorner"
              @pointerleave="endCorner"
            />
          </template>
        </div>
        <div class="pagerow">
          <UiButton v-if="corners.length !== 4" size="sm" @click="enableQuad">按矩形生成织物面</UiButton>
          <UiButton v-else size="sm" variant="ghost" @click="dropQuad">取消透视面</UiButton>
          <span class="tip">织物面四角决定织片怎么跟着布走，可拖动圆点</span>
        </div>
        <div class="grid-4">
          <UiField label="X%"><UiInput v-model.number="editing.region.x" type="number" /></UiField>
          <UiField label="Y%"><UiInput v-model.number="editing.region.y" type="number" /></UiField>
          <UiField label="宽%"><UiInput v-model.number="editing.region.width" type="number" /></UiField>
          <UiField label="高%"><UiInput v-model.number="editing.region.height" type="number" /></UiField>
        </div>

        <p class="a-subhead">缩放与旋转</p>
        <div class="grid-4">
          <UiField label="缩放下限"><UiInput v-model.number="editing.scale.min" type="number" step="0.05" /></UiField>
          <UiField label="缩放上限"><UiInput v-model.number="editing.scale.max" type="number" step="0.05" /></UiField>
          <UiField label="旋转下限"><UiInput v-model.number="editing.rotation.min" type="number" /></UiField>
          <UiField label="旋转上限"><UiInput v-model.number="editing.rotation.max" type="number" /></UiField>
        </div>

        <p class="a-subhead">配件锚点</p>
        <div v-for="(anchor, index) in editing.accessoryAnchors" :key="index" class="a-card is-inner anchor-row">
          <div class="anchor-head">
            <span>锚点 {{ index + 1 }}</span>
            <button type="button" class="a-icon-btn is-danger" title="移除锚点" aria-label="移除锚点" @click="editing.accessoryAnchors.splice(index, 1)">
              <Trash2 :size="14" aria-hidden="true" />
            </button>
          </div>
          <div class="grid-4">
            <UiField label="配件">
              <UiInput kind="select" v-model="anchor.accessoryId">
                <option v-for="item in store.product.accessories" :key="item.id" :value="item.id">{{ item.name }}</option>
              </UiInput>
            </UiField>
            <UiField label="X%"><UiInput v-model.number="anchor.x" type="number" /></UiField>
            <UiField label="Y%"><UiInput v-model.number="anchor.y" type="number" /></UiField>
            <UiField label="宽度%"><UiInput v-model.number="anchor.widthPct" type="number" /></UiField>
          </div>
        </div>
        <div class="pagerow">
          <UiButton size="sm" @click="addAnchor">添加配件锚点</UiButton>
          <UiButton size="sm" @click="tryPiece">放入纹样试拼</UiButton>
        </div>

        <template v-if="trialLayers.length">
          <div class="preview-head">
            <p class="a-subhead preview-subhead">试拼预览</p>
            <div class="a-seg is-compact" role="group" aria-label="试拼预览底色">
              <button
                type="button"
                :class="{ on: previewDark }"
                :aria-pressed="previewDark"
                @click="previewDark = true"
              >
                暗金展厅底
              </button>
              <button
                type="button"
                :class="{ on: !previewDark }"
                :aria-pressed="!previewDark"
                @click="previewDark = false"
              >
                浅色校验底
              </button>
            </div>
          </div>
          <div class="canvas-frame" :class="{ 'is-dark-preview': previewDark }" style="height: 300px">
            <SpliceCanvas
              v-model:layers="trialLayers"
              :base-src="editing.image"
              :region="editing.region"
              :quad="editing.quad"
              :limits="limits"
              :dark="previewDark"
              :tone="previewTone"
            />
          </div>
        </template>

        <p class="a-subhead">状态</p>
        <UiSwitch v-model="editing.enabled" label="启用底板" hint="关闭后前台不提供该底板" />
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>

<style scoped>
.quad-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.quad-svg polygon {
  fill: color-mix(in srgb, var(--a-gold) 12%, transparent);
  stroke: var(--ui-primary);
  stroke-width: 1.6;
  stroke-dasharray: 5 4;
  filter: drop-shadow(0 0 1px var(--a-gold)) drop-shadow(0 0 2px var(--a-gold));
}
.quad-handle {
  position: absolute;
  width: 14px;
  height: 14px;
  margin: -7px 0 0 -7px;
  border-radius: 50%;
  background: var(--ui-surface);
  border: 2px solid var(--ui-primary);
  box-shadow:
    0 0 0 1px var(--a-gold),
    0 0 0 3px color-mix(in srgb, var(--a-gold) 45%, transparent),
    0 1px 4px color-mix(in srgb, var(--a-side-bg) 35%, transparent);
  cursor: grab;
  touch-action: none;
}
.pagerow .tip { margin: 0; }
.tip { margin: -6px 0 0; font-size: 13.5px; color: var(--ui-text-3); }
.anchor-row { gap: 10px; }
.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.preview-subhead {
  flex: 1;
  min-width: 120px;
  margin: 0;
}
.preview-subhead::after { display: none; }
</style>
