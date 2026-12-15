<script setup>
import { ref, watch } from 'vue'
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import { assetCatalog } from '../../../data/assetCatalog.js'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import AdminSection from '../../../components/admin/AdminSection.vue'
import AdminStickyBar from '../../../components/admin/AdminStickyBar.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'

const exhibition = useExhibitionStore()
const products = useProductStore()
const toast = useToast()
const form = ref(null)
const saved = ref('')

function load() {
  const value = exhibition.exhibition.patternDisplay
  if (value) form.value = JSON.parse(JSON.stringify(value))
}

watch(() => exhibition.exhibition.patternDisplay, load, { immediate: true })

function move(list, index, delta) {
  const next = index + delta
  if (next < 0 || next >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(next, 0, item)
}

function patternName(id) {
  return products.product.patterns.find((row) => row.id === id)?.name || id
}

function toggleFeature(id, on) {
  const set = new Set(form.value.featuredIds)
  if (!on) {
    set.delete(id)
  } else {
    if (set.size >= 5) {
      toast.error('精选最多 5 款')
      return
    }
    set.add(id)
  }
  form.value.featuredIds = [...set]
}

function save() {
  if (form.value.featuredIds.length < 3) {
    toast.error('精选至少 3 款')
    return
  }
  exhibition.patch((draft) => {
    draft.patternDisplay = form.value
  })
  saved.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  toast.success('纹样展陈已保存')
}
</script>

<template>
  <div v-if="form" class="a-form-page">
    <div class="a-stack">
      <AdminSection title="寓意长卷" description="首页长卷的寓意顺序，上下移动即调整">
        <div v-for="(id, index) in form.meaningIds" :key="id" class="order-row">
          <span class="order-index num">{{ index + 1 }}</span>
          <span class="order-name">{{ assetCatalog.meanings.find((item) => item.id === id)?.name || id }}</span>
          <div class="order-ops">
            <button type="button" class="icon-btn" title="上移" :disabled="index === 0" @click="move(form.meaningIds, index, -1)">
              <ArrowUp :size="15" />
            </button>
            <button type="button" class="icon-btn" title="下移" :disabled="index === form.meaningIds.length - 1" @click="move(form.meaningIds, index, 1)">
              <ArrowDown :size="15" />
            </button>
          </div>
        </div>
      </AdminSection>

      <AdminSection title="展陈纹样" description="控制每款纹样的展出与首页精选（精选 3–5 款）">
        <div v-for="item in form.items" :key="item.patternId" class="a-card is-inner">
          <div class="item-head">
            <strong>{{ patternName(item.patternId) }}</strong>
            <UiSwitch v-model="item.enabled" label="展出" />
            <UiSwitch
              label="首页精选"
              :model-value="form.featuredIds.includes(item.patternId)"
              @update:model-value="(v) => toggleFeature(item.patternId, v)"
            />
          </div>
          <UiField label="展出短文案" hint="卡片上的一句话介绍">
            <UiInput kind="textarea" v-model="item.shortCopy" />
          </UiField>
          <UiField label="触觉说明" hint="线下触摸样块时的引导语">
            <UiInput v-model="item.touch" />
          </UiField>
        </div>
      </AdminSection>

      <AdminSection title="拼接纹样顺序" description="互动拼图可选纹样的先后顺序">
        <div v-for="(id, index) in form.splicingIds" :key="id" class="order-row">
          <span class="order-index num">{{ index + 1 }}</span>
          <span class="order-name">{{ patternName(id) }}</span>
          <div class="order-ops">
            <button type="button" class="icon-btn" title="上移" :disabled="index === 0" @click="move(form.splicingIds, index, -1)">
              <ArrowUp :size="15" />
            </button>
            <button type="button" class="icon-btn" title="下移" :disabled="index === form.splicingIds.length - 1" @click="move(form.splicingIds, index, 1)">
              <ArrowDown :size="15" />
            </button>
          </div>
        </div>
      </AdminSection>

      <AdminStickyBar :hint="saved ? `上次保存：${saved}` : '精选纹样至少 3 款、最多 5 款'">
        <UiButton variant="primary" @click="save">保存纹样展陈</UiButton>
      </AdminStickyBar>
    </div>
  </div>
</template>

<style scoped>
.order-row {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--ui-surface-2);
}
.order-index { font-size: 12px; color: var(--ui-text-3); text-align: center; }
.order-name { font-size: 13px; color: var(--ui-text); }
.order-ops { display: inline-flex; gap: 4px; }
.item-head { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.item-head strong { font-size: 13.5px; color: var(--ui-text); margin-right: auto; }
.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 7px;
  color: var(--ui-text-3);
}
.icon-btn:hover:not(:disabled) { background: var(--ui-surface); color: var(--ui-text); }
.icon-btn:disabled { opacity: 0.35; cursor: not-allowed; }
</style>
