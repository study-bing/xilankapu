<script setup>
import { ref, watch } from 'vue'
import { assetCatalog } from '../../../data/assetCatalog.js'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'

const exhibition = useExhibitionStore()
const products = useProductStore()
const toast = useToast()
const form = ref(null)

watch(
  () => exhibition.exhibition.patternDisplay,
  (value) => {
    if (value) form.value = JSON.parse(JSON.stringify(value))
  },
  { immediate: true }
)

function move(list, index, delta) {
  const next = index + delta
  if (next < 0 || next >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(next, 0, item)
}

function toggleFeature(id) {
  const set = new Set(form.value.featuredIds)
  if (set.has(id)) set.delete(id)
  else if (set.size >= 5) {
    toast.error('精选最多 5 款')
    return
  } else set.add(id)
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
  toast.success('纹样展陈已保存')
}
</script>

<template>
  <div v-if="form" style="display: grid; gap: 16px">
    <section class="a-card is-form">
      <h3>寓意长卷</h3>
      <div v-for="(id, index) in form.meaningIds" :key="id" class="pagerow">
        <span>{{ assetCatalog.meanings.find((item) => item.id === id)?.name }}</span>
        <UiButton size="sm" @click="move(form.meaningIds, index, -1)">上移</UiButton>
        <UiButton size="sm" @click="move(form.meaningIds, index, 1)">下移</UiButton>
      </div>
    </section>
    <section class="a-card is-form">
      <h3>展陈纹样</h3>
      <div v-for="item in form.items" :key="item.patternId" class="a-card is-inner" style="margin-top: 8px">
        <label class="chip">
          <input v-model="item.enabled" type="checkbox" />
          {{ products.product.patterns.find((row) => row.id === item.patternId)?.name }}
        </label>
        <label class="chip"><input type="checkbox" :checked="form.featuredIds.includes(item.patternId)" @change="toggleFeature(item.patternId)" /> 精选</label>
        <UiInput kind="textarea" v-model="item.shortCopy" />
        <UiInput v-model="item.touch" placeholder="触觉说明" />
      </div>
    </section>
    <section class="a-card is-form">
      <h3>拼接纹样顺序</h3>
      <div v-for="(id, index) in form.splicingIds" :key="id" class="pagerow">
        <span>{{ id }}</span>
        <UiButton size="sm" @click="move(form.splicingIds, index, -1)">上移</UiButton>
        <UiButton size="sm" @click="move(form.splicingIds, index, 1)">下移</UiButton>
      </div>
    </section>
    <UiButton size="sm" variant="primary" @click="save">保存</UiButton>
  </div>
</template>
