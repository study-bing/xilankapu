<script setup>
import { computed, ref } from 'vue'
import AssetImage from '../../../components/AssetImage.vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminDrawer from '../../../components/admin/AdminDrawer.vue'
import RefBlock from '../../../components/admin/RefBlock.vue'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'

const store = useProductStore()
const toast = useToast()
const editing = ref(null)
const rulesOpen = ref(false)
const rules = ref(null)
const blocked = ref([])

const counts = computed(() => {
  const bag = { A: 0, B: 0, C: 0 }
  for (const item of store.product.scraps || []) {
    if (bag[item.grade] != null) bag[item.grade] += 1
  }
  return bag
})

function blank() {
  return {
    id: '',
    name: '',
    patternId: store.product.patterns?.[0]?.id || '',
    image: '',
    grade: 'A',
    widthMm: 80,
    heightMm: 80,
    ruleVersion: store.product.gradeRules?.version || 'GRD-001',
    publicDefectNote: '',
    internalDefectNote: '',
    enabled: true
  }
}

function save() {
  if (!editing.value.image || !editing.value.patternId) {
    toast.error('请选择关联纹样和残片图片')
    return
  }
  const pattern = store.product.patterns.find((item) => item.id === editing.value.patternId)
  if (!editing.value.name) editing.value.name = `${pattern?.name || '纹样'}残片`
  store.save('scraps', { ...editing.value })
  editing.value = null
  toast.success('残片已保存')
}

function remove(row) {
  const result = store.remove('scraps', row.id)
  if (!result.ok) blocked.value = result.refs
  else toast.success('已删除')
}

function openRules() {
  rules.value = JSON.parse(JSON.stringify(store.product.gradeRules))
  rulesOpen.value = true
}

function saveRules() {
  store.setGradeRules(rules.value)
  rulesOpen.value = false
  toast.success('分级标准已保存')
}

function gradeTone(level) {
  return level === 'A' ? 'success' : level === 'B' ? 'primary' : 'neutral'
}
</script>

<template>
  <div>
    <div class="stat-grid">
      <div v-for="level in ['A', 'B', 'C']" :key="level" class="stat">
        <b>{{ counts[level] }}</b>
        <span>{{ level }} 级残片</span>
      </div>
    </div>
    <div class="a-toolbar">
      <UiButton variant="primary" @click="editing = blank()">录入残片</UiButton>
      <UiButton @click="openRules">分级标准</UiButton>
    </div>
    <div class="a-card is-table">
      <table class="a-table">
        <thead>
          <tr><th></th><th>编号</th><th>名称</th><th>纹样</th><th>等级</th><th>公开说明</th><th class="a-col-actions">操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in store.product.scraps || []" :key="row.id">
            <td><AssetImage :src="row.image" alt="" class="thumb" /></td>
            <td class="num">{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.patternId }}</td>
            <td><UiBadge :tone="gradeTone(row.grade)">{{ row.grade }} 级</UiBadge></td>
            <td class="note-cell">{{ row.publicDefectNote }}</td>
            <td class="a-col-actions">
              <div class="a-actions">
                <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row))">编辑</UiButton>
                <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!(store.product.scraps || []).length" class="a-empty">还没有录入残片，点右上角「录入残片」开始</p>
    </div>

    <AdminDrawer :open="!!editing" title="残片" subtitle="残片图、等级与公开说明" @close="editing = null" @save="save">
      <template v-if="editing">
        <p class="a-subhead">图像与归属</p>
        <AssetUploader v-model="editing.image" label="实拍" />
        <UiField label="关联纹样" required>
          <UiInput kind="select" v-model="editing.patternId">
            <option v-for="item in store.product.patterns" :key="item.id" :value="item.id">{{ item.id }} {{ item.name }}</option>
          </UiInput>
        </UiField>
        <UiField label="名称" hint="留空会自动用「纹样名 + 残片」"><UiInput v-model="editing.name" /></UiField>
        <p class="a-subhead">等级与规格</p>
        <div class="grid-3">
          <UiField label="等级">
            <UiInput kind="select" v-model="editing.grade"><option>A</option><option>B</option><option>C</option></UiInput>
          </UiField>
          <UiField label="宽 mm"><UiInput v-model.number="editing.widthMm" type="number" /></UiField>
          <UiField label="高 mm"><UiInput v-model.number="editing.heightMm" type="number" /></UiField>
        </div>
        <UiField label="规则版本" hint="对应分级标准里的版本号；仅后台对账用，前台不显示"><UiInput v-model="editing.ruleVersion" /></UiField>
        <p class="a-subhead">缺陷说明</p>
        <UiField label="公开说明" hint="前台可见，建议写不伤客的客观描述"><UiInput kind="textarea" v-model="editing.publicDefectNote" /></UiField>
        <UiField label="内部记录" hint="仅后台可见"><UiInput kind="textarea" v-model="editing.internalDefectNote" /></UiField>
        <UiSwitch v-model="editing.enabled" label="启用残片" hint="关闭后不参与组合与试拼" />
      </template>
    </AdminDrawer>

    <AdminDrawer :open="rulesOpen" title="分级标准" subtitle="A / B / C 三级的判定口径" @close="rulesOpen = false" @save="saveRules">
      <template v-if="rules">
        <UiField label="版本号"><UiInput v-model="rules.version" /></UiField>
        <UiField v-for="level in rules.levels" :key="level.grade" :label="`${level.grade} 级 · ${level.title}`">
          <UiInput kind="textarea" v-model="level.rule" />
        </UiField>
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>

<style scoped>
.note-cell { max-width: 240px; color: var(--ui-text-2); }
</style>
