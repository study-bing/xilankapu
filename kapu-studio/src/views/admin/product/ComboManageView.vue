<script setup>
import { computed, ref } from 'vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import { assessCombo } from '../../../engine/costEngine.js'
import { useProductStore } from '../../../stores/productStore.js'
import { yuan } from '../../../utils/format.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'

const store = useProductStore()
const toast = useToast()
const editing = ref(null)
const blocked = ref([])

const live = computed(() => {
  if (!editing.value) return null
  try {
    return assessCombo(editing.value, store.product.accessories || [])
  } catch {
    return null
  }
})

function blank() {
  const template = store.product.templates?.[0]
  return {
    id: '',
    templateId: template?.id || '',
    grade: 'A',
    name: '',
    productType: template?.productType || '',
    materials: [],
    scrapCost: 8,
    packagingCost: 2,
    otherFixedCost: 0,
    costScope: '含残片、配件与包装',
    targetMargin: 0.4,
    pricingMode: 'auto',
    fixedPrice: 0,
    enabled: true
  }
}

function toggleMaterial(accessory) {
  const list = editing.value.materials
  const index = list.findIndex((item) => item.accessoryId === accessory.id)
  if (index >= 0) list.splice(index, 1)
  else list.push({ accessoryId: accessory.id, required: true, minQty: 1, maxQty: 1, defaultQty: 1 })
}

function save() {
  if (!editing.value.name || !editing.value.templateId) {
    toast.error('请填写方案名称并选择底板')
    return
  }
  const copy = JSON.parse(JSON.stringify(editing.value))
  if (copy.pricingMode === 'fixed') copy.fixedPrice = Number(copy.fixedPrice)
  store.save('combos', copy)
  editing.value = null
  toast.success('组合已保存')
}

function remove(row) {
  const result = store.remove('combos', row.id)
  if (!result.ok) blocked.value = result.refs
  else toast.success('已删除')
}

function exportCsv() {
  const header = ['方案', '等级', '配件成本', '单盒成本', '建议售价', '固定售价', '毛利率', '预警']
  const lines = [header.join(',')]
  for (const combo of store.product.combos || []) {
    const pricing = combo.pricing || {}
    lines.push(
      [combo.id, combo.grade, pricing.accessoryCost, pricing.boxCost, pricing.suggestedPrice, combo.fixedPrice, pricing.margin, pricing.warning || '']
        .map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`)
        .join(',')
    )
  }
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = '组合核算.csv'
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div>
    <div class="a-toolbar">
      <UiButton variant="primary" @click="editing = blank()">新增组合</UiButton>
      <UiButton @click="exportCsv">导出核算表</UiButton>
    </div>
    <div class="a-card">
      <table class="a-table">
        <thead>
          <tr><th>编号</th><th>名称</th><th>等级</th><th>单盒成本</th><th>建议售价</th><th>模式</th><th>提示</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="row in store.product.combos || []" :key="row.id">
            <td>{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.grade }}</td>
            <td>{{ yuan(row.pricing?.boxCost) }}</td>
            <td>{{ yuan(row.pricing?.suggestedPrice) }}</td>
            <td>{{ row.pricingMode === 'fixed' ? '固定售价' : '自动建议价' }}</td>
            <td>{{ row.pricing?.warning }}</td>
            <td>
              <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row))">编辑</UiButton>
              <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminDrawer :open="!!editing" title="组合方案" @close="editing = null" @save="save">
      <template v-if="editing">
        <div class="field"><label>名称</label><UiInput v-model="editing.name" /></div>
        <div class="grid-2">
          <div class="field">
            <label>底板</label>
            <UiInput kind="select" v-model="editing.templateId">
              <option v-for="item in store.product.templates" :key="item.id" :value="item.id">{{ item.name }}</option>
            </UiInput>
          </div>
          <div class="field">
            <label>等级</label>
            <UiInput kind="select" v-model="editing.grade"><option>A</option><option>B</option><option>C</option></UiInput>
          </div>
        </div>
        <div class="field"><label>产品类型</label><UiInput v-model="editing.productType" /></div>
        <div v-for="item in store.product.accessories" :key="item.id" class="field">
          <label class="chip">
            <input type="checkbox" :checked="editing.materials.some((row) => row.accessoryId === item.id)" @change="toggleMaterial(item)" />
            {{ item.name }}
          </label>
          <div v-for="row in editing.materials.filter((mat) => mat.accessoryId === item.id)" :key="row.accessoryId" class="grid-2">
            <label class="chip"><input v-model="row.required" type="checkbox" /> 必选</label>
            <UiInput v-model.number="row.minQty" type="number" placeholder="最少" />
            <UiInput v-model.number="row.maxQty" type="number" placeholder="最多" />
            <UiInput v-model.number="row.defaultQty" type="number" placeholder="默认" />
          </div>
        </div>
        <div class="grid-2">
          <div class="field"><label>残片成本</label><UiInput v-model.number="editing.scrapCost" type="number" step="0.01" /></div>
          <div class="field"><label>包装成本</label><UiInput v-model.number="editing.packagingCost" type="number" step="0.01" /></div>
          <div class="field"><label>其他固定费用</label><UiInput v-model.number="editing.otherFixedCost" type="number" step="0.01" /></div>
          <div class="field"><label>目标毛利率</label><UiInput v-model.number="editing.targetMargin" type="number" step="0.01" /></div>
        </div>
        <div class="field">
          <label>售价方式</label>
          <UiInput kind="select" v-model="editing.pricingMode">
            <option value="auto">自动建议价</option>
            <option value="fixed">固定售价</option>
          </UiInput>
        </div>
        <div v-if="editing.pricingMode === 'fixed'" class="field">
          <label>固定售价</label>
          <UiInput v-model.number="editing.fixedPrice" type="number" step="0.01" />
        </div>
        <div v-if="live" class="a-card is-inner">
          <div>配件成本 {{ yuan(live.accessoryCost) }}</div>
          <div>单盒成本 {{ yuan(live.boxCost) }}</div>
          <div>建议售价 {{ yuan(live.suggestedPrice) }}</div>
          <div>毛利率 {{ live.margin }}%</div>
          <div v-if="live.warning" class="warn" style="margin-top: 8px">{{ live.warning }}</div>
        </div>
        <label class="chip"><input v-model="editing.enabled" type="checkbox" /> 启用</label>
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>
