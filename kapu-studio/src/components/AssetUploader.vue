<script setup>
import { computed, ref } from 'vue'
import { ImagePlus, X } from 'lucide-vue-next'
import AssetImage from './AssetImage.vue'
import { allAssets } from '../data/assetCatalog.js'
import { saveMediaFile } from '../engine/mediaStore.js'
import UiButton from './ui/UiButton.vue'
import UiInput from './ui/UiInput.vue'
import UiModal from './ui/UiModal.vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  accept: { type: String, default: 'image/*' },
  label: { type: String, default: '图片' },
  // 透明 PNG / 线稿默认 contain，避免被 cover 裁边或浅色边缘融进白底
  fit: {
    type: String,
    default: 'contain',
    validator: (value) => ['contain', 'cover'].includes(value)
  }
})
const emit = defineEmits(['update:modelValue'])

const open = ref(false)
const q = ref('')
const busy = ref(false)
const previewOpen = ref(false)
const fileEl = ref(null)
const bgMode = ref('light')

// 当前选中素材的展示名，资料库里的路径太长，只留文件名
const currentName = computed(() => {
  if (!props.modelValue) return ''
  const name = props.modelValue.split('/').pop() || props.modelValue
  return decodeURIComponent(name)
})
const isVideo = computed(() => /\.(mp4|webm|mov)$/i.test(props.modelValue))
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

function pick(path) {
  emit('update:modelValue', path)
  open.value = false
}

function preview() {
  if (!props.modelValue || isVideo.value) return
  previewOpen.value = true
}
</script>

<template>
  <div class="asset-uploader">
    <span class="asset-label">{{ label }}</span>
    <div class="asset-main">
      <button
        type="button"
        class="asset-box"
        :class="[`bg-${bgMode}`, `fit-${fit}`, { empty: !modelValue }]"
        :title="modelValue ? '点击放大' : '尚未选择'"
        :aria-label="modelValue ? `查看${label}大图` : `尚未选择${label}`"
        @click="preview"
      >
        <AssetImage v-if="modelValue && !isVideo" :src="modelValue" :alt="label" />
        <ImagePlus v-else-if="!modelValue" :size="20" class="ph" aria-hidden="true" />
        <span v-else class="ph-text">视频</span>
      </button>
      <div class="asset-info">
        <div class="ops">
          <UiButton size="sm" @click="open = !open">
            {{ open ? '收起资料库' : '从资料库选择' }}
          </UiButton>
          <UiButton size="sm" :disabled="busy" @click="fileEl?.click()">
            {{ busy ? '处理中…' : '上传文件' }}
          </UiButton>
          <UiButton v-if="modelValue" size="sm" variant="ghost" @click="emit('update:modelValue', '')">移除</UiButton>
          <div class="asset-bg-switch" role="group" aria-label="预览底色">
            <button
              type="button"
              :class="{ on: bgMode === 'light' }"
              :aria-pressed="bgMode === 'light'"
              @click="bgMode = 'light'"
            >
              浅底
            </button>
            <button
              type="button"
              :class="{ on: bgMode === 'dark' }"
              :aria-pressed="bgMode === 'dark'"
              @click="bgMode = 'dark'"
            >
              深底
            </button>
          </div>
        </div>
        <p class="path" :title="modelValue">
          {{ modelValue ? currentName : '尚未选择素材' }}
        </p>
        <input ref="fileEl" type="file" :accept="accept" hidden @change="onFile" />
      </div>
    </div>

    <div v-if="open" class="asset-lib">
      <div class="lib-head">
        <UiInput v-model="q" placeholder="搜索资料库" />
        <button type="button" class="lib-close" aria-label="收起资料库" @click="open = false">
          <X :size="15" />
        </button>
      </div>
      <div class="asset-grid" :class="`bg-${bgMode}`">
        <button
          v-for="item in library"
          :key="item.id"
          type="button"
          :class="{ on: modelValue === item.path }"
          :title="item.name"
          :aria-pressed="modelValue === item.path"
          @click="pick(item.path)"
        >
          <AssetImage v-if="!item.file.endsWith('.mp4')" :src="item.path" :alt="item.name" />
          <span v-else class="asset-video">视频</span>
          <span class="asset-name">{{ item.name }}</span>
        </button>
        <p v-if="!library.length" class="lib-empty">没有匹配的素材</p>
      </div>
    </div>

    <UiModal v-model="previewOpen" :title="currentName" width="720">
      <div class="preview-tools">
        <span class="preview-tip">透明或线稿素材可切换底色检查边缘</span>
        <div class="asset-bg-switch" role="group" aria-label="预览底色">
          <button
            type="button"
            :class="{ on: bgMode === 'light' }"
            :aria-pressed="bgMode === 'light'"
            @click="bgMode = 'light'"
          >
            浅底
          </button>
          <button
            type="button"
            :class="{ on: bgMode === 'dark' }"
            :aria-pressed="bgMode === 'dark'"
            @click="bgMode = 'dark'"
          >
            深底
          </button>
        </div>
      </div>
      <div class="preview-stage" :class="`bg-${bgMode}`">
        <img
          v-if="modelValue"
          :src="modelValue"
          alt=""
          class="preview-img"
          :class="`fit-${fit}`"
        />
      </div>
    </UiModal>
  </div>
</template>

<style scoped>
.asset-uploader { display: grid; gap: 8px; }
.asset-label { font-size: 12.5px; font-weight: 600; color: var(--ui-text-2); }
.asset-main { display: flex; align-items: center; gap: 12px; }
.asset-box {
  flex: 0 0 auto;
  width: 64px;
  height: 64px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 1px solid var(--ui-border-strong);
  border-radius: 10px;
  --check-a: var(--a-checker-a, var(--ui-surface-2));
  --check-b: var(--a-checker-b, var(--ui-line-soft));
  background-color: var(--check-a);
  background-image: repeating-conic-gradient(var(--check-b) 0% 25%, transparent 0% 50%);
  background-size: 14px 14px;
  cursor: zoom-in;
  padding: 0;
}
.asset-box.empty {
  border-style: dashed;
  cursor: default;
  color: var(--ui-text-3);
  background-image: none;
  background-color: var(--ui-surface-2);
}
.asset-box :deep(img) { width: 100%; height: 100%; display: block; }
.asset-box.fit-contain :deep(img) { object-fit: contain; }
.asset-box.fit-cover :deep(img) { object-fit: cover; }
.ph-text { font-size: 11.5px; color: var(--ui-text-3); }
.asset-info { display: grid; gap: 6px; min-width: 0; }
.ops { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.asset-bg-switch {
  display: inline-flex;
  align-items: center;
  gap: 1px;
  padding: 2px;
  border: 1px solid var(--ui-border);
  border-radius: 999px;
  background: var(--ui-surface-2);
}
.asset-bg-switch button {
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  color: var(--ui-text-3);
  font-size: 11.5px;
  line-height: 1;
  transition: background 0.14s ease, color 0.14s ease;
}
.asset-bg-switch button:hover { color: var(--ui-text); }
.asset-bg-switch button.on {
  background: var(--ui-surface);
  color: var(--ui-text);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(42, 30, 16, 0.14);
}
.path {
  margin: 0;
  font-size: 11.5px;
  color: var(--ui-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.asset-lib {
  display: grid;
  gap: 10px;
  padding: 12px;
  border: 1px solid var(--ui-border);
  border-radius: 12px;
  background: var(--ui-surface-2);
}
.lib-head { display: flex; align-items: center; gap: 8px; }
.lib-head :deep(.ui-input) { background: var(--ui-surface); }
.lib-close {
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  color: var(--ui-text-3);
}
.lib-close:hover { background: var(--ui-surface); color: var(--ui-text); }
.lib-empty { grid-column: 1 / -1; margin: 0; padding: 12px 0; text-align: center; font-size: 12px; color: var(--ui-text-3); }
.asset-video {
  height: 68px;
  display: grid;
  place-items: center;
  border-radius: 6px;
  font-size: 11.5px;
  color: var(--ui-text-3);
}
.preview-tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.preview-tip { font-size: 11.5px; color: var(--ui-text-3); }
.preview-stage,
.asset-box,
.asset-grid {
  --check-a: var(--a-checker-a, var(--ui-surface-2));
  --check-b: var(--a-checker-b, var(--ui-line-soft));
}
.preview-stage.bg-dark,
.asset-box.bg-dark,
.asset-grid.bg-dark {
  --check-a: var(--a-checker-dark-a, var(--a-side-surface));
  --check-b: var(--a-checker-dark-b, var(--a-side-border));
}
.preview-stage {
  display: grid;
  place-items: center;
  min-height: 180px;
  padding: 8px;
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background-color: var(--check-a);
  background-image: repeating-conic-gradient(var(--check-b) 0% 25%, transparent 0% 50%);
  background-size: 16px 16px;
}
.preview-img {
  width: 100%;
  max-height: 70vh;
  display: block;
  border-radius: 8px;
  background: transparent;
}
.preview-img.fit-contain { object-fit: contain; }
.preview-img.fit-cover { object-fit: cover; }
.lib-close:focus-visible,
.asset-box:focus-visible,
.asset-bg-switch button:focus-visible {
  outline: 2px solid var(--a-gold, var(--ui-primary));
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .asset-bg-switch button,
  .asset-box {
    transition: none;
  }
}
</style>
