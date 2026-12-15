<script setup>
import { ref } from 'vue'
import AssetImage from '../../../components/AssetImage.vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiChipGroup from '../../../components/ui/UiChipGroup.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'

const store = useProductStore()
const toast = useToast()
const editing = ref(null)
const blocked = ref([])

const salesText = { reserve: '预约定制', link: '购买外链', both: '预约与外链' }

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
    <div class="a-card is-table">
      <table class="a-table">
        <thead>
          <tr><th></th><th>编号</th><th>名称</th><th>底板</th><th>销售方式</th><th>状态</th><th class="a-col-actions">操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in store.product.skus || []" :key="row.id">
            <td><AssetImage :src="row.cover" alt="" class="thumb" /></td>
            <td class="num">{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.templateId }}</td>
            <td><UiBadge tone="primary">{{ salesText[row.salesMode] || '预约定制' }}</UiBadge></td>
            <td><UiBadge :tone="row.enabled ? 'success' : 'neutral'" dot>{{ row.enabled ? '在售' : '停用' }}</UiBadge></td>
            <td class="a-col-actions">
              <div class="a-actions">
                <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row))">编辑</UiButton>
                <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!(store.product.skus || []).length" class="a-empty">还没有商品，点右上角「新增商品」开始</p>
    </div>

    <AdminDrawer :open="!!editing" title="商品" subtitle="成品图、底板与售卖方式" @close="editing = null" @save="save">
      <template v-if="editing">
        <p class="a-subhead">展示</p>
        <AssetUploader v-model="editing.cover" label="成品图" />
        <UiField label="名称" required><UiInput v-model="editing.name" /></UiField>
        <UiField label="说明"><UiInput kind="textarea" v-model="editing.description" /></UiField>
        <p class="a-subhead">结构与组合</p>
        <UiField label="底板" required hint="决定拼贴区域与配件锚点">
          <UiInput kind="select" v-model="editing.templateId">
            <option v-for="item in store.product.templates" :key="item.id" :value="item.id">{{ item.name }}</option>
          </UiInput>
        </UiField>
        <UiField label="绑定组合" hint="顾客可在这些方案之间选择">
          <UiChipGroup v-model="editing.comboIds" :options="(store.product.combos || []).map((item) => ({ value: item.id, label: item.name }))" />
        </UiField>
        <p class="a-subhead">售卖</p>
        <UiField label="销售方式">
          <UiInput kind="select" v-model="editing.salesMode">
            <option value="reserve">预约定制</option>
            <option value="link">购买外链</option>
            <option value="both">预约与外链</option>
          </UiInput>
        </UiField>
        <UiField v-if="editing.salesMode !== 'reserve'" label="购买链接" hint="外链需带 https://">
          <UiInput v-model="editing.purchaseUrl" placeholder="https://" />
        </UiField>
        <UiSwitch v-model="editing.showPrice" label="公开展示售价" hint="关闭后前台只显示「询价」" />
        <UiSwitch v-model="editing.enabled" label="上架商品" hint="关闭后前台商品柜不出现" />
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>
