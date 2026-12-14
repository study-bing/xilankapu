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
const q = ref('')
const grade = ref('')
const editing = ref(null)
const blocked = ref([])

const rows = computed(() =>
  (store.product.patterns || []).filter((item) => {
    const text = `${item.id}${item.name}${item.meaning || ''}`
    const hit = !q.value.trim() || text.includes(q.value.trim())
    const level = !grade.value || (item.allowedGrades || []).includes(grade.value)
    return hit && level
  })
)

function blank() {
  return {
    id: '',
    name: '',
    image: '',
    vectorImage: '',
    source: '西兰卡普纹样图录',
    meaning: '',
    widthMm: 120,
    heightMm: 120,
    allowedGrades: ['A'],
    enabled: true
  }
}

function toggleGrade(level) {
  const list = new Set(editing.value.allowedGrades || [])
  if (list.has(level)) list.delete(level)
  else list.add(level)
  editing.value.allowedGrades = [...list]
}

function save() {
  if (!editing.value.name || !editing.value.image) {
    toast.error('请填写名称并选择纹样图')
    return
  }
  store.save('patterns', { ...editing.value })
  editing.value = null
  toast.success('纹样已保存')
}

function remove(row) {
  const result = store.remove('patterns', row.id)
  if (!result.ok) blocked.value = result.refs
  else toast.success('已删除')
}
</script>

<template>
  <div>
    <div class="a-toolbar">
      <UiInput v-model="q" style="max-width: 240px" placeholder="搜索纹样" />
      <UiInput kind="select" v-model="grade" style="max-width: 140px">
        <option value="">全部等级</option>
        <option>A</option>
        <option>B</option>
        <option>C</option>
      </UiInput>
      <UiButton variant="primary" @click="editing = blank()">新增纹样</UiButton>
    </div>
    <div class="a-card">
      <table class="a-table">
        <thead>
          <tr><th></th><th>编号</th><th>名称</th><th>尺寸 mm</th><th>等级</th><th>状态</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td><AssetImage :src="row.image" :alt="row.name" class="thumb" /></td>
            <td>{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td>{{ row.widthMm }} × {{ row.heightMm }}</td>
            <td>{{ (row.allowedGrades || []).join(' / ') }}</td>
            <td>{{ row.enabled ? '启用' : '停用' }}</td>
            <td>
              <UiButton size="sm" @click="editing = JSON.parse(JSON.stringify(row))">编辑</UiButton>
              <UiButton size="sm" variant="danger" @click="remove(row)">删除</UiButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <AdminDrawer :open="!!editing" title="纹样" @close="editing = null" @save="save">
      <template v-if="editing">
        <AssetUploader v-model="editing.image" label="原图" />
        <AssetUploader v-model="editing.vectorImage" label="矢量或线稿" />
        <div class="field"><label>名称</label><UiInput v-model="editing.name" /></div>
        <div class="field"><label>寓意</label><UiInput kind="textarea" v-model="editing.meaning" /></div>
        <div class="field"><label>出处</label><UiInput v-model="editing.source" /></div>
        <div class="grid-2">
          <div class="field"><label>宽 mm</label><UiInput v-model.number="editing.widthMm" type="number" /></div>
          <div class="field"><label>高 mm</label><UiInput v-model.number="editing.heightMm" type="number" /></div>
        </div>
        <div class="pagerow">
          <label v-for="level in ['A', 'B', 'C']" :key="level" class="chip">
            <input type="checkbox" :checked="editing.allowedGrades.includes(level)" @change="toggleGrade(level)" />
            {{ level }} 级
          </label>
          <label class="chip"><input v-model="editing.enabled" type="checkbox" /> 启用</label>
        </div>
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>
