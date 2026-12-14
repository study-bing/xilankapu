<script setup>
import { computed, ref } from 'vue'
import AssetImage from '../../../components/AssetImage.vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import SpliceCanvas from '../../../components/SpliceCanvas.vue'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'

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
    <div class="a-card">
      <table class="a-table">
        <thead><tr><th></th><th>编号</th><th>名称</th><th>类型</th><th>拼接区</th><th></th></tr></thead>
        <tbody>
          <tr v-for="row in store.product.templates || []" :key="row.id">
            <td><AssetImage :src="row.image" alt="" class="thumb" /></td>
            <td>{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.productType }}</td>
            <td>{{ Math.round(row.region.width) }}% × {{ Math.round(row.region.height) }}%</td>
            <td>
              <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row)); trialLayers = []">编辑</UiButton>
              <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminDrawer :open="!!editing" title="底板规则" @close="editing = null" @save="save">
      <template v-if="editing">
        <AssetUploader v-model="editing.image" label="底图" />
        <div class="field"><label>名称</label><UiInput v-model="editing.name" /></div>
        <div class="field"><label>产品类型</label><UiInput v-model="editing.productType" /></div>
        <p class="field">在图上拖出可拼接区域</p>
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
        <div class="grid-2">
          <div class="field"><label>区域 X%</label><UiInput v-model.number="editing.region.x" type="number" /></div>
          <div class="field"><label>区域 Y%</label><UiInput v-model.number="editing.region.y" type="number" /></div>
          <div class="field"><label>区域宽%</label><UiInput v-model.number="editing.region.width" type="number" /></div>
          <div class="field"><label>区域高%</label><UiInput v-model.number="editing.region.height" type="number" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>缩放下限</label><UiInput v-model.number="editing.scale.min" type="number" step="0.05" /></div>
          <div class="field"><label>缩放上限</label><UiInput v-model.number="editing.scale.max" type="number" step="0.05" /></div>
          <div class="field"><label>旋转下限</label><UiInput v-model.number="editing.rotation.min" type="number" /></div>
          <div class="field"><label>旋转上限</label><UiInput v-model.number="editing.rotation.max" type="number" /></div>
        </div>
        <div class="pagerow">
          <UiButton size="sm" @click="addAnchor">添加配件锚点</UiButton>
          <UiButton size="sm" @click="tryPiece">放入纹样试拼</UiButton>
        </div>
        <div v-for="(anchor, index) in editing.accessoryAnchors" :key="index" class="grid-2">
          <UiInput kind="select" v-model="anchor.accessoryId">
            <option v-for="item in store.product.accessories" :key="item.id" :value="item.id">{{ item.name }}</option>
          </UiInput>
          <UiInput v-model.number="anchor.x" type="number" placeholder="X%" />
          <UiInput v-model.number="anchor.y" type="number" placeholder="Y%" />
          <UiButton size="sm" @click="editing.accessoryAnchors.splice(index, 1)">移除锚点</UiButton>
        </div>
        <div v-if="trialLayers.length" class="canvas-frame" style="height: 280px">
          <SpliceCanvas v-model:layers="trialLayers" :base-src="editing.image" :region="editing.region" :limits="limits" />
        </div>
        <label class="chip"><input v-model="editing.enabled" type="checkbox" /> 启用</label>
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>
