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
import UiChipGroup from '../../../components/ui/UiChipGroup.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'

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

function gradeTone(level) {
  return level === 'A' ? 'success' : level === 'B' ? 'primary' : 'neutral'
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
    <div class="a-card is-table">
      <table class="a-table">
        <thead>
          <tr><th></th><th>编号</th><th>名称</th><th>尺寸 mm</th><th>适用等级</th><th>状态</th><th class="a-col-actions">操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td><AssetImage :src="row.image" :alt="row.name" class="thumb" /></td>
            <td class="num">{{ row.id }}</td>
            <td>{{ row.name }}</td>
            <td class="num">{{ row.widthMm }} × {{ row.heightMm }}</td>
            <td>
              <span class="badge-row">
                <UiBadge v-for="level in row.allowedGrades || []" :key="level" :tone="gradeTone(level)">{{ level }} 级</UiBadge>
              </span>
            </td>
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
      <p v-if="!rows.length" class="a-empty">没有匹配的纹样，换个关键词或等级试试</p>
    </div>

    <AdminDrawer :open="!!editing" title="纹样" subtitle="维护图像、寓意与可用等级" @close="editing = null" @save="save">
      <template v-if="editing">
        <p class="a-subhead">图像素材</p>
        <AssetUploader v-model="editing.image" label="原图" />
        <UiField label="矢量或线稿" hint="当前前台只展示「原图」，这个字段仅留档，不会出现在任何前台页面">
          <AssetUploader v-model="editing.vectorImage" label="矢量或线稿" />
        </UiField>
        <p class="a-subhead">基本信息</p>
        <UiField label="名称" required><UiInput v-model="editing.name" placeholder="如：四十八勾" /></UiField>
        <UiField label="寓意" hint="前台档案会展示这段文字"><UiInput kind="textarea" v-model="editing.meaning" /></UiField>
        <UiField label="出处"><UiInput v-model="editing.source" /></UiField>
        <div class="grid-2">
          <UiField label="宽 mm"><UiInput v-model.number="editing.widthMm" type="number" /></UiField>
          <UiField label="高 mm"><UiInput v-model.number="editing.heightMm" type="number" /></UiField>
        </div>
        <p class="a-subhead">规则与状态</p>
        <UiField label="适用残片等级" hint="决定该纹样能配哪些等级的残片">
          <UiChipGroup v-model="editing.allowedGrades" :options="['A', 'B', 'C']" />
        </UiField>
        <UiSwitch v-model="editing.enabled" label="启用纹样" hint="关闭后前台档案与试拼不再出现" />
      </template>
    </AdminDrawer>
    <RefBlock :refs="blocked" @close="blocked = []" />
  </div>
</template>

<style scoped>
.badge-row { display: inline-flex; gap: 4px; flex-wrap: wrap; }
</style>
