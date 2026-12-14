<script setup>
import { computed, ref } from 'vue'
import AssetImage from '../../../components/AssetImage.vue'
import { allAssets } from '../../../data/assetCatalog.js'
import { deleteMediaBlob, saveMediaFile } from '../../../engine/mediaStore.js'
import { findValueUsage } from '../../../engine/platformRepository.js'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'

const exhibition = useExhibitionStore()
const toast = useToast()
const q = ref('')
const group = ref('')
const fileEl = ref(null)
const editing = ref(null)

const rows = computed(() => {
  const notes = exhibition.exhibition.mediaNotes || {}
  const builtins = allAssets().map((item) => ({
    key: item.path,
    title: notes[item.path]?.title || item.name,
    category: notes[item.path]?.category || item.groupLabel,
    license: notes[item.path]?.license || '馆藏资料',
    ref: item.path,
    video: item.file.endsWith('.mp4'),
    builtin: true
  }))
  const uploads = (exhibition.exhibition.uploads || []).map((item) => ({
    key: item.id,
    title: item.title,
    category: item.category || '上传',
    license: item.license || '',
    ref: item.ref,
    video: String(item.mime || '').includes('video'),
    builtin: false,
    id: item.id
  }))
  return [...uploads, ...builtins].filter((item) => {
    const text = `${item.title}${item.category}`
    return (!q.value.trim() || text.includes(q.value.trim())) && (!group.value || item.category === group.value)
  })
})

const groups = computed(() => {
  const notes = exhibition.exhibition.mediaNotes || {}
  const names = allAssets().map((item) => notes[item.path]?.category || item.groupLabel)
  const uploads = (exhibition.exhibition.uploads || []).map((item) => item.category || '上传')
  return [...new Set([...names, ...uploads])]
})

function usage(ref) {
  return findValueUsage(exhibition.db, ref)
}

function open(row) {
  editing.value = { ...row }
}

async function onUpload(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  const ref = await saveMediaFile(file)
  exhibition.saveUpload({
    id: '',
    ref,
    title: file.name.replace(/\.[^.]+$/, ''),
    category: '上传',
    license: '',
    mime: file.type
  })
  toast.success('已上传')
}

function saveNote() {
  if (editing.value.builtin) {
    exhibition.patch((draft) => {
      draft.mediaNotes[editing.value.ref] = {
        title: editing.value.title,
        category: editing.value.category,
        license: editing.value.license
      }
    })
  } else {
    exhibition.saveUpload({
      id: editing.value.id,
      ref: editing.value.ref,
      title: editing.value.title,
      category: editing.value.category,
      license: editing.value.license,
      mime: editing.value.video ? 'video/mp4' : 'image/webp'
    })
  }
  editing.value = null
  toast.success('素材信息已保存')
}

async function remove(row) {
  const result = exhibition.removeUpload(row.id)
  if (!result.ok) {
    toast.error(`仍被引用：${result.refs.slice(0, 3).join('、')}`)
    return
  }
  await deleteMediaBlob(result.ref)
  toast.success('已删除')
}
</script>

<template>
  <div>
    <div class="a-toolbar">
      <UiInput v-model="q" style="max-width: 220px" placeholder="搜索素材" />
      <UiInput kind="select" v-model="group" style="max-width: 160px">
        <option value="">全部分类</option>
        <option v-for="item in groups" :key="item" :value="item">{{ item }}</option>
      </UiInput>
      <UiButton variant="primary" @click="fileEl?.click()">上传</UiButton>
      <input ref="fileEl" type="file" accept="image/*,video/*" hidden @change="onUpload" />
    </div>
    <div class="a-card">
      <table class="a-table">
        <thead><tr><th></th><th>名称</th><th>分类</th><th>引用</th><th></th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key">
            <td>
              <AssetImage v-if="!row.video" :src="row.ref" alt="" class="thumb" />
              <span v-else>视频</span>
            </td>
            <td>{{ row.title }}</td>
            <td>{{ row.category }}</td>
            <td>{{ usage(row.ref).length }} 处</td>
            <td>
              <UiButton size="sm" @click="open(row)">编辑</UiButton>
              <UiButton size="sm" variant="danger" v-if="!row.builtin" @click="remove(row)">删除</UiButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="editing" class="a-modal-mask" @click.self="editing = null">
      <div class="a-modal">
        <header><h3>素材信息</h3></header>
        <div class="body" style="display: grid; gap: 8px">
          <UiInput v-model="editing.title" />
          <UiInput v-model="editing.category" />
          <UiInput kind="textarea" v-model="editing.license" placeholder="授权或来源备注" />
          <p v-if="usage(editing.ref).length">引用：{{ usage(editing.ref).slice(0, 6).join('、') }}</p>
          <UiButton size="sm" variant="primary" @click="saveNote">保存</UiButton>
        </div>
      </div>
    </div>
  </div>
</template>
