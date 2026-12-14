<script setup>
import { ref, watch } from 'vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCard from '../../../components/ui/UiCard.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'

const exhibition = useExhibitionStore()
const products = useProductStore()
const toast = useToast()
const form = ref(null)

watch(
  () => exhibition.exhibition.base,
  (value) => {
    if (value) {
      const next = JSON.parse(JSON.stringify({ base: value, sections: exhibition.exhibition.sections }))
      next.base.welcome = next.base.welcome || { kicker: '土家织锦', title: '西兰卡普', verse: '', button: '启门入厅', hint: '' }
      form.value = next
    }
  },
  { immediate: true }
)

function move(index, delta) {
  const next = index + delta
  const list = form.value.sections
  if (next < 0 || next >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(next, 0, item)
  list.forEach((row, order) => {
    row.sort = order + 1
  })
}

function toggleFeature(list, id) {
  const set = new Set(list)
  if (set.has(id)) set.delete(id)
  else set.add(id)
  return [...set]
}

function save() {
  exhibition.patch((draft) => {
    draft.base = form.value.base
    draft.sections = form.value.sections
  })
  toast.success('展厅基础已保存')
}
</script>

<template>
  <UiCard v-if="form" class="grid max-w-[820px] gap-3">
    <div class="grid-2">
      <UiField label="品牌名"><UiInput v-model="form.base.brand" /></UiField>
      <UiField label="副标题"><UiInput v-model="form.base.subtitle" /></UiField>
    </div>
    <AssetUploader v-model="form.base.logo" label="标志" />
    <AssetUploader v-model="form.base.hero" label="主视觉" />
    <UiField label="主视觉说明"><UiInput v-model="form.base.heroCaption" /></UiField>
    <div class="grid-2">
      <UiField label="背景色"><UiInput v-model="form.base.theme.background" type="color" /></UiField>
      <UiField label="主色"><UiInput v-model="form.base.theme.primary" type="color" /></UiField>
      <UiField label="辅色"><UiInput v-model="form.base.theme.secondary" type="color" /></UiField>
      <UiField label="点缀色"><UiInput v-model="form.base.theme.accent" type="color" /></UiField>
    </div>
    <div class="grid-2">
      <UiField label="主按钮文字"><UiInput v-model="form.base.primaryAction.label" /></UiField>
      <UiField label="主按钮去向"><UiInput v-model="form.base.primaryAction.to" /></UiField>
      <UiField label="次按钮文字"><UiInput v-model="form.base.secondaryAction.label" /></UiField>
      <UiField label="次按钮去向"><UiInput v-model="form.base.secondaryAction.to" /></UiField>
    </div>
    <UiField label="页脚"><UiInput v-model="form.base.footer" /></UiField>
    <h3 class="m-0 font-serif-portal text-[18px]">迎宾幕</h3>
    <div class="grid-2">
      <UiField label="眉题"><UiInput v-model="form.base.welcome.kicker" /></UiField>
      <UiField label="主标题"><UiInput v-model="form.base.welcome.title" /></UiField>
    </div>
    <UiField label="入厅诗句">
      <UiInput v-model="form.base.welcome.verse" kind="textarea" />
    </UiField>
    <div class="grid-2">
      <UiField label="按钮"><UiInput v-model="form.base.welcome.button" /></UiField>
      <UiField label="补充说明"><UiInput v-model="form.base.welcome.hint" /></UiField>
    </div>
    <h3 class="m-0 font-serif-portal text-[18px]">五区导航</h3>
    <div v-for="(item, index) in form.sections" :key="item.id" class="pagerow">
      <UiInput v-model="item.title" />
      <label class="chip"><input v-model="item.enabled" type="checkbox" /> 启用</label>
      <UiButton size="sm" @click="move(index, -1)">上移</UiButton>
      <UiButton size="sm" @click="move(index, 1)">下移</UiButton>
    </div>
    <UiField label="首页精选纹样">
      <div>
        <label v-for="item in products.product.patterns" :key="item.id" class="chip" style="margin: 4px">
          <input type="checkbox" :checked="form.base.featuredPatternIds.includes(item.id)" @change="form.base.featuredPatternIds = toggleFeature(form.base.featuredPatternIds, item.id)" />
          {{ item.name }}
        </label>
      </div>
    </UiField>
    <UiField label="首页精选商品">
      <div>
        <label v-for="item in products.product.skus" :key="item.id" class="chip" style="margin: 4px">
          <input type="checkbox" :checked="form.base.featuredSkuIds.includes(item.id)" @change="form.base.featuredSkuIds = toggleFeature(form.base.featuredSkuIds, item.id)" />
          {{ item.name }}
        </label>
      </div>
    </UiField>
    <UiButton variant="primary" @click="save">保存</UiButton>
  </UiCard>
</template>
