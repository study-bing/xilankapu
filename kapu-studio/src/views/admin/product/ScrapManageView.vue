<script setup>
import { computed, ref } from 'vue'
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
    <div class="a-card">
      <table class="a-table">
        <thead>
          <tr><th></th><th>编号</th><th>名称</th><th>纹样</th><th>等级</th><th>公开说明</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="row in store.product.scraps || []" :key="row.id">
            <td><AssetImage :src="row.image" alt="" class="thumb" /></td>
            <td>{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.patternId }}</td>
            <td>{{ row.grade }}</td>
            <td>{{ row.publicDefectNote }}</td>
            <td>
              <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row))">编辑</UiButton>
              <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminDrawer :open="!!editing" title="残片" @close="editing = null" @save="save">
      <template v-if="editing">
        <AssetUploader v-model="editing.image" label="实拍" />
        <div class="field">
          <label>关联纹样</label>
          <UiInput kind="select" v-model="editing.patternId">
            <option v-for="item in store.product.patterns" :key="item.id" :value="item.id">{{ item.id }} {{ item.name }}</option>
          </UiInput>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>等级</label>
            <UiInput kind="select" v-model="editing.grade"><option>A</option><option>B</option><option>C</option></UiInput>
          </div>
          <div class="field"><label>规则版本</label><UiInput v-model="editing.ruleVersion" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>宽 mm</label><UiInput v-model.number="editing.widthMm" type="number" /></div>
          <div class="field"><label>高 mm</label><UiInput v-model.number="editing.heightMm" type="number" /></div>
        </div>
        <div class="field"><label>公开说明</label><UiInput kind="textarea" v-model="editing.publicDefectNote" /></div>
        <div class="field"><label>内部记录</label><UiInput kind="textarea" v-model="editing.internalDefectNote" /></div>
        <label class="chip"><input v-model="editing.enabled" type="checkbox" /> 启用</label>
      </template>
    </AdminDrawer>
    <AdminDrawer :open="rulesOpen" title="分级标准" @close="rulesOpen = false" @save="saveRules">
      <template v-if="rules">
        <div class="field"><label>版本</label><UiInput v-model="rules.version" /></div>
        <div v-for="level in rules.levels" :key="level.grade" class="field">
          <label>{{ level.grade }} 级 {{ level.title }}</label>
          <UiInput kind="textarea" v-model="level.rule" />
        </div>
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>
