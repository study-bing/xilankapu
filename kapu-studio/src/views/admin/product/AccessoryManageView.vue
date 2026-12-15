<script setup>
import { ref } from 'vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import { yuan } from '../../../utils/format.js'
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
    <div class="a-card is-table">
      <table class="a-table">
        <thead>
          <tr><th>编号</th><th>名称</th><th>类别</th><th>采购单价</th><th>可见图层</th><th>状态</th><th class="a-col-actions">操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in store.product.accessories || []" :key="row.id">
            <td class="num">{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.category }}</td>
            <td class="num">{{ yuan(row.purchasePrice) }}</td>
            <td><UiBadge :tone="row.visibleLayer ? 'primary' : 'neutral'">{{ row.visibleLayer ? '进入画面' : '只入清单' }}</UiBadge></td>
            <td><UiBadge :tone="row.enabled ? 'success' : 'neutral'" dot>{{ row.enabled ? '启用' : '停用' }}</UiBadge></td>
            <td class="a-col-actions">
              <div class="a-actions">
                <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row))">编辑</UiButton>
                <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!(store.product.accessories || []).length" class="a-empty">还没有配件，点右上角「新增配件」开始</p>
    </div>

    <AdminDrawer :open="!!editing" title="配件" subtitle="采购成本与适用规则" @close="editing = null" @save="save">
      <template v-if="editing">
        <p class="a-subhead">基本信息</p>
        <UiField label="名称" required><UiInput v-model="editing.name" /></UiField>
        <div class="grid-3">
          <UiField label="类别"><UiInput v-model="editing.category" /></UiField>
          <UiField label="单位" hint="件 / 个 / 米"><UiInput v-model="editing.unit" /></UiField>
          <UiField label="供应商"><UiInput v-model="editing.supplier" /></UiField>
        </div>
        <UiField label="采购单价（元）" hint="改价后相关组合的建议售价会自动重算">
          <UiInput v-model.number="editing.purchasePrice" type="number" step="0.01" />
        </UiField>
        <p class="a-subhead">适用范围</p>
        <UiField label="适用产品类型" hint="换行或逗号分隔，如：挂饰、摆件">
          <UiInput
            :value="(editing.productTypes || []).join('，')"
            @input="editing.productTypes = $event.target.value.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean)"
          />
        </UiField>
        <UiField label="适用残片等级">
          <UiChipGroup v-model="editing.allowedGrades" :options="['A', 'B', 'C']" />
        </UiField>
        <p class="a-subhead">展示与状态</p>
        <UiSwitch
          v-model="editing.visibleLayer"
          label="进入拼贴画面"
          hint="关闭后只计入清单与成本，不画在成品图上"
        />
        <AssetUploader v-if="editing.visibleLayer" v-model="editing.image" label="透明或实拍图" />
        <UiSwitch v-model="editing.enabled" label="启用配件" hint="关闭后不出现在组合与前台" />
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>
