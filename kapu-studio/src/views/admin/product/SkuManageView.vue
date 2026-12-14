<script setup>
import { ref } from 'vue'
import AssetImage from '../../../components/AssetImage.vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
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
    productType: '挂饰',
    cover: '',
    description: '',
    templateId: store.product.templates?.[0]?.id || '',
    comboIds: [],
    salesMode: 'reserve',
    purchaseUrl: '',
    enabled: true,
    showPrice: true,
    sort: 10
  }
}

function toggleCombo(id) {
  const set = new Set(editing.value.comboIds)
  if (set.has(id)) set.delete(id)
  else set.add(id)
  editing.value.comboIds = [...set]
}

function save() {
  if (!editing.value.name || !editing.value.templateId) {
    toast.error('请填写商品名称并绑定底板')
    return
  }
  store.save('skus', JSON.parse(JSON.stringify(editing.value)))
  editing.value = null
  toast.success('商品已保存')
}

function remove(row) {
  const result = store.remove('skus', row.id)
  if (!result.ok) blocked.value = result.refs
  else toast.success('已删除')
}
</script>

<template>
  <div>
    <div class="a-toolbar">
      <UiButton variant="primary" @click="editing = blank()">新增商品</UiButton>
    </div>
    <div class="a-card">
      <table class="a-table">
        <thead><tr><th></th><th>编号</th><th>名称</th><th>底板</th><th>销售方式</th><th>状态</th><th></th></tr></thead>
        <tbody>
          <tr v-for="row in store.product.skus || []" :key="row.id">
            <td><AssetImage :src="row.cover" alt="" class="thumb" /></td>
            <td>{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.templateId }}</td>
            <td>{{ row.salesMode === 'link' ? '外链' : row.salesMode === 'both' ? '预约与外链' : '预约定制' }}</td>
            <td>{{ row.enabled ? '在售' : '停用' }}</td>
            <td>
              <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row))">编辑</UiButton>
              <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminDrawer :open="!!editing" title="商品" @close="editing = null" @save="save">
      <template v-if="editing">
        <AssetUploader v-model="editing.cover" label="成品图" />
        <div class="field"><label>名称</label><UiInput v-model="editing.name" /></div>
        <div class="field"><label>说明</label><UiInput kind="textarea" v-model="editing.description" /></div>
        <div class="field">
          <label>底板</label>
          <UiInput kind="select" v-model="editing.templateId">
            <option v-for="item in store.product.templates" :key="item.id" :value="item.id">{{ item.name }}</option>
          </UiInput>
        </div>
        <div class="field">
          <label>绑定组合</label>
          <label v-for="item in store.product.combos" :key="item.id" class="chip" style="margin: 4px">
            <input type="checkbox" :checked="editing.comboIds.includes(item.id)" @change="toggleCombo(item.id)" />
            {{ item.name }}
          </label>
        </div>
        <div class="field">
          <label>销售方式</label>
          <UiInput kind="select" v-model="editing.salesMode">
            <option value="reserve">预约定制</option>
            <option value="link">购买外链</option>
            <option value="both">预约与外链</option>
          </UiInput>
        </div>
        <div class="field"><label>购买链接</label><UiInput v-model="editing.purchaseUrl" /></div>
        <label class="chip"><input v-model="editing.showPrice" type="checkbox" /> 公开展示售价</label>
        <label class="chip"><input v-model="editing.enabled" type="checkbox" /> 启用</label>
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>
