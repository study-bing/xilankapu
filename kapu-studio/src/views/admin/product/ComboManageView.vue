<script setup>
import { computed, ref } from 'vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import { assessCombo } from '../../../engine/costEngine.js'
import { useProductStore } from '../../../stores/productStore.js'
import { yuan } from '../../../utils/format.js'
import { useToast } from '../../../utils/toast.js'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'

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

const marginTone = computed(() => {
  const margin = Number(live.value?.margin ?? 0)
  if (margin >= 40) return 'success'
  if (margin >= 25) return 'warn'
  return 'danger'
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

function materialOf(id) {
  return editing.value.materials.find((row) => row.accessoryId === id)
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
    <div class="a-card is-table">
      <table class="a-table">
        <thead>
          <tr><th>编号</th><th>名称</th><th>等级</th><th>单盒成本</th><th>建议售价</th><th>毛利率</th><th>模式</th><th class="a-col-actions">操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in store.product.combos || []" :key="row.id">
            <td class="num">{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td><UiBadge tone="primary">{{ row.grade }} 级</UiBadge></td>
            <td class="num">{{ yuan(row.pricing?.boxCost) }}</td>
            <td class="num">{{ yuan(row.pricing?.suggestedPrice) }}</td>
            <td class="num">
              <UiBadge :tone="Number(row.pricing?.margin || 0) >= 40 ? 'success' : Number(row.pricing?.margin || 0) >= 25 ? 'warn' : 'danger'">
                {{ row.pricing?.margin }}%
              </UiBadge>
            </td>
            <td>{{ row.pricingMode === 'fixed' ? '固定售价' : '自动建议价' }}</td>
            <td class="a-col-actions">
              <div class="a-actions">
                <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row))">编辑</UiButton>
                <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!(store.product.combos || []).length" class="a-empty">还没有组合方案，点右上角「新增组合」开始</p>
    </div>

    <AdminDrawer
      :open="!!editing"
      size="lg"
      title="组合方案"
      subtitle="配件清单、成本参数与实时试算"
      hint="改任何成本项，底部核算会立刻重算"
      @close="editing = null"
      @save="save"
    >
      <template v-if="editing">
        <p class="a-subhead">基础信息</p>
        <UiField label="方案名称" required><UiInput v-model="editing.name" /></UiField>
        <div class="grid-3">
          <UiField label="底板" required>
            <UiInput kind="select" v-model="editing.templateId">
              <option v-for="item in store.product.templates" :key="item.id" :value="item.id">{{ item.name }}</option>
            </UiInput>
          </UiField>
          <UiField label="等级">
            <UiInput kind="select" v-model="editing.grade"><option>A</option><option>B</option><option>C</option></UiInput>
          </UiField>
          <UiField label="产品类型"><UiInput v-model="editing.productType" /></UiField>
        </div>

        <p class="a-subhead">配件清单</p>
        <div class="mat-list">
          <div
            v-for="item in store.product.accessories || []"
            :key="item.id"
            class="mat-item"
            :class="{ on: !!materialOf(item.id) }"
          >
            <label class="mat-head">
              <input type="checkbox" :checked="!!materialOf(item.id)" @change="toggleMaterial(item)" />
              <span class="mat-name">{{ item.name }}</span>
              <span class="mat-price num">{{ yuan(item.purchasePrice) }}/{{ item.unit || '件' }}</span>
            </label>
            <div v-if="materialOf(item.id)" class="mat-qty">
              <UiField label="最少"><UiInput v-model.number="materialOf(item.id).minQty" type="number" /></UiField>
              <UiField label="最多"><UiInput v-model.number="materialOf(item.id).maxQty" type="number" /></UiField>
              <UiField label="默认"><UiInput v-model.number="materialOf(item.id).defaultQty" type="number" /></UiField>
              <UiSwitch v-model="materialOf(item.id).required" label="必选" />
            </div>
          </div>
          <p v-if="!(store.product.accessories || []).length" class="a-empty">还没有配件，先到「配件资产」里录入</p>
        </div>

        <p class="a-subhead">成本参数</p>
        <div class="grid-4">
          <UiField label="残片成本（元）"><UiInput v-model.number="editing.scrapCost" type="number" step="0.01" /></UiField>
          <UiField label="包装成本（元）"><UiInput v-model.number="editing.packagingCost" type="number" step="0.01" /></UiField>
          <UiField label="其他固定费用（元）"><UiInput v-model.number="editing.otherFixedCost" type="number" step="0.01" /></UiField>
          <UiField label="目标毛利率" hint="0.4 = 40%"><UiInput v-model.number="editing.targetMargin" type="number" step="0.01" /></UiField>
        </div>

        <p class="a-subhead">售价方式</p>
        <div class="grid-2">
          <UiField label="定价模式">
            <UiInput kind="select" v-model="editing.pricingMode">
              <option value="auto">自动建议价</option>
              <option value="fixed">固定售价</option>
            </UiInput>
          </UiField>
          <UiField v-if="editing.pricingMode === 'fixed'" label="固定售价（元）">
            <UiInput v-model.number="editing.fixedPrice" type="number" step="0.01" />
          </UiField>
        </div>

        <template v-if="live">
          <p class="a-subhead">实时核算</p>
          <div class="metrics">
            <div class="metric">
              <span>配件成本</span>
              <b class="num">{{ yuan(live.accessoryCost) }}</b>
            </div>
            <div class="metric">
              <span>单盒成本</span>
              <b class="num">{{ yuan(live.boxCost) }}</b>
            </div>
            <div class="metric">
              <span>建议售价</span>
              <b class="num">{{ yuan(live.suggestedPrice) }}</b>
            </div>
            <div class="metric">
              <span>毛利率</span>
              <b class="num"><UiBadge :tone="marginTone">{{ live.margin }}%</UiBadge></b>
            </div>
          </div>
          <p v-if="live.warning" class="warn">{{ live.warning }}</p>
        </template>

        <p class="a-subhead">状态</p>
        <UiSwitch v-model="editing.enabled" label="启用方案" hint="关闭后前台不可选该组合" />
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>

<style scoped>
.mat-list { display: grid; gap: 8px; }
.mat-item {
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--ui-surface);
  padding: 10px 12px;
  display: grid;
  gap: 10px;
}
.mat-item.on { border-color: color-mix(in srgb, var(--ui-primary) 38%, transparent); background: var(--ui-primary-soft); }
.mat-head { display: flex; align-items: center; gap: 8px; cursor: pointer; }
.mat-name { flex: 1; font-size: 16px; color: var(--ui-text); }
.mat-price { font-size: 13.5px; color: var(--ui-text-3); }
.mat-qty { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; gap: 10px; align-items: end; }
.mat-qty :deep(.ui-switch-row) { padding-bottom: 8px; }
.metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.metric {
  display: grid;
  gap: 4px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--ui-border);
  background: var(--ui-surface-2);
}
.metric span { font-size: 13px; color: var(--ui-text-3); }
.metric b { font-size: 17px; font-weight: 650; color: var(--ui-text); }
@media (max-width: 860px) {
  .mat-qty { grid-template-columns: 1fr 1fr; }
  .metrics { grid-template-columns: 1fr 1fr; }
}
</style>
