<script setup>
import { computed, ref } from 'vue'
import AssetImage from '../../../components/AssetImage.vue'
import { useProductStore } from '../../../stores/productStore.js'
import { yuan } from '../../../utils/format.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'

const store = useProductStore()
const tab = ref('patterns')
const q = ref('')
const grade = ref('')

const tabs = [
  ['patterns', '纹样'],
  ['scraps', '残片'],
  ['accessories', '配件'],
  ['combos', '组合']
]

const rows = computed(() => {
  const list = store.product[tab.value] || []
  return list.filter((item) => {
    const text = `${item.id || ''}${item.name || ''}`
    const hit = !q.value.trim() || text.includes(q.value.trim())
    const level = !grade.value || item.grade === grade.value || (item.allowedGrades || []).includes(grade.value)
    return hit && level
  })
})

function exportCsv() {
  const lines = [['编号', '名称', '等级', '成本', '建议售价', '毛利率'].join(',')]
  for (const item of rows.value) {
    lines.push(
      [item.id, item.name, item.grade || (item.allowedGrades || []).join('/'), item.pricing?.boxCost || '', item.pricing?.suggestedPrice || item.purchasePrice || '', item.pricing?.margin || '']
        .map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`)
        .join(',')
    )
  }
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `资产图谱_${tab.value}.csv`
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div>
    <div class="a-seg" role="tablist">
      <button
        v-for="[key, label] in tabs"
        :key="key"
        type="button"
        role="tab"
        :aria-selected="tab === key"
        :class="{ on: tab === key }"
        @click="tab = key"
      >
        {{ label }}
      </button>
    </div>
    <div class="a-toolbar">
      <UiInput v-model="q" style="max-width: 220px" placeholder="搜索" />
      <UiInput kind="select" v-model="grade" style="max-width: 120px">
        <option value="">全部等级</option>
        <option>A</option><option>B</option><option>C</option>
      </UiInput>
      <UiButton @click="exportCsv">导出当前表</UiButton>
    </div>
    <div class="a-card is-table">
      <table class="a-table">
        <thead>
          <tr><th></th><th>编号</th><th>名称</th><th>补充</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td><AssetImage v-if="row.image || row.cover" :src="row.image || row.cover" alt="" class="thumb" /></td>
            <td class="num">{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td class="num">
              <template v-if="tab === 'combos'">
                成本 {{ yuan(row.pricing?.boxCost) }} · 建议 {{ yuan(row.pricing?.suggestedPrice) }} · 毛利 {{ row.pricing?.margin }}%
                <div v-if="row.pricing?.warning">{{ row.pricing.warning }}</div>
              </template>
              <template v-else-if="tab === 'accessories'">采购单价 {{ yuan(row.purchasePrice) }} · {{ row.supplier }}</template>
              <template v-else-if="tab === 'scraps'">{{ row.grade }} 级 · {{ row.publicDefectNote }}</template>
              <template v-else>{{ (row.allowedGrades || []).join(' / ') }} · {{ row.widthMm }}×{{ row.heightMm }} mm</template>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!rows.length" class="a-empty">当前分类下没有匹配记录</p>
    </div>
  </div>
</template>
