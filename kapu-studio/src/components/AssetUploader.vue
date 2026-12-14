<script setup>
import { computed, ref } from 'vue'
import AssetImage from './AssetImage.vue'
import { allAssets } from '../data/assetCatalog.js'
import { saveMediaFile } from '../engine/mediaStore.js'
import UiButton from './ui/UiButton.vue'
import UiInput from './ui/UiInput.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  accept: { type: String, default: 'image/*' },
  label: { type: String, default: '图片' }
})
const emit = defineEmits(['update:modelValue'])

const open = ref(false)
const q = ref('')
const busy = ref(false)
const fileEl = ref(null)
const library = computed(() => {
  const keyword = q.value.trim()
  return allAssets()
    .filter((item) => (props.accept.includes('video') ? true : !item.file.endsWith('.mp4')))
    .filter((item) => !keyword || item.name.includes(keyword) || item.groupLabel.includes(keyword))
    .slice(0, 60)
})

async function onFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  busy.value = true
  try {
    const ref = await saveMediaFile(file)
    emit('update:modelValue', ref)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="field">
    <span>{{ label }}</span>
    <div class="pagerow">
      <AssetImage v-if="modelValue" :src="modelValue" alt="" class="thumb" />
      <UiButton size="sm" @click="open = !open">从资料库选择</UiButton>
      <UiButton size="sm" :disabled="busy" @click="fileEl?.click()">
        {{ busy ? '处理中' : '上传文件' }}
      </UiButton>
      <input ref="fileEl" type="file" :accept="accept" hidden @change="onFile" />
      <UiButton size="sm" v-if="modelValue" @click="emit('update:modelValue', '')">移除</UiButton>
    </div>
    <div v-if="open">
      <UiInput v-model="q" placeholder="搜索资料" />
      <div class="asset-grid" style="margin-top: 8px">
        <button
          v-for="item in library"
          :key="item.id"
          type="button"
          :class="{ on: modelValue === item.path }"
          @click="emit('update:modelValue', item.path); open = false"
        >
          <AssetImage v-if="!item.file.endsWith('.mp4')" :src="item.path" :alt="item.name" />
          <span v-else>{{ item.name }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
