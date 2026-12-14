<script setup>
import { ref } from 'vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import { yuan } from '../../../utils/format.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'

const store = useProductStore()
const toast = useToast()
const editing = ref(null)
const blocked = ref([])

function blank() {
  return {
    id: '',
    name: '',
    category: '可见配件',
    unit: '件',
    purchasePrice: 1,
    supplier: '',
    purchaseDate: '',
    productTypes: ['挂饰'],
    allowedGrades: ['A', 'B', 'C'],
    visibleLayer: true,
    image: '',
    enabled: true,
    sort: 99
  }
}

function save() {
  if (!editing.value.name) {
    toast.error('请填写配件名称')
    return
  }
  const previous = (store.product.accessories || []).find((item) => item.id === editing.value.id)
  const priceChanged = previous && Number(previous.purchasePrice) !== Number(editing.value.purchasePrice)
  store.save('accessories', { ...editing.value, purchasePrice: Number(editing.value.purchasePrice) || 0 })
  editing.value = null
  toast.success(priceChanged ? '单价已更新，相关组合的建议售价已重算' : '配件已保存')
}

function remove(row) {
  const result = store.remove('accessories', row.id)
  if (!result.ok) blocked.value = result.refs
  else toast.success('已删除')
}
</script>

<template>
  <div>
    <div class="a-toolbar">
      <UiButton variant="primary" @click="editing = blank()">新增配件</UiButton>
    </div>
    <div class="a-card">
      <table class="a-table">
        <thead>
          <tr><th>编号</th><th>名称</th><th>类别</th><th>采购单价</th><th>可见</th><th>状态</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="row in store.product.accessories || []" :key="row.id">
            <td>{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.category }}</td>
            <td>{{ yuan(row.purchasePrice) }}</td>
            <td>{{ row.visibleLayer ? '进入画面' : '只入清单' }}</td>
            <td>{{ row.enabled ? '启用' : '停用' }}</td>
            <td>
              <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row))">编辑</UiButton>
              <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminDrawer :open="!!editing" title="配件" @close="editing = null" @save="save">
      <template v-if="editing">
        <div class="field"><label>名称</label><UiInput v-model="editing.name" /></div>
        <div class="grid-2">
          <div class="field"><label>类别</label><UiInput v-model="editing.category" /></div>
          <div class="field"><label>单位</label><UiInput v-model="editing.unit" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>采购单价</label><UiInput v-model.number="editing.purchasePrice" type="number" step="0.01" /></div>
          <div class="field"><label>供应商</label><UiInput v-model="editing.supplier" /></div>
        </div>
        <div class="field"><label>适用产品，用逗号分隔</label><UiInput :value="(editing.productTypes || []).join('，')" @input="editing.productTypes = $event.target.value.split(/[,，]/).map(s => s.trim()).filter(Boolean)" /></div>
        <label class="chip"><input v-model="editing.visibleLayer" type="checkbox" /> 可见图层</label>
        <AssetUploader v-if="editing.visibleLayer" v-model="editing.image" label="透明或实拍图" />
        <label class="chip"><input v-model="editing.enabled" type="checkbox" /> 启用</label>
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>
