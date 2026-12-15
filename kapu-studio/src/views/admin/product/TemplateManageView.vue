<script setup>
import { computed, ref } from 'vue'
import { Trash2 } from 'lucide-vue-next'
import AssetImage from '../../../components/AssetImage.vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import SpliceCanvas from '../../../components/SpliceCanvas.vue'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'

const store = useProductStore()
const toast = useToast()
const editing = ref(null)
const blocked = ref([])
const trialLayers = ref([])
let regionDrag = null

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
            <button type="button" class="icon-btn" title="移除锚点" @click="editing.accessoryAnchors.splice(index, 1)">
              <Trash2 :size="14" />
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
          <p class="a-subhead">试拼预览</p>
          <div class="canvas-frame" style="height: 300px">
            <SpliceCanvas v-model:layers="trialLayers" :base-src="editing.image" :region="editing.region" :limits="limits" />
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
.tip { margin: -6px 0 0; font-size: 12px; color: var(--ui-text-3); }
.anchor-row { gap: 10px; }
.anchor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ui-text-2);
}
.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  color: var(--ui-text-3);
}
.icon-btn:hover { background: var(--danger-soft); color: var(--danger); }
</style>
