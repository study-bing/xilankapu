<script setup>
import { ref, watch } from 'vue'
import AssetUploader from '../../../components/AssetUploader.vue'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useToast } from '../../../utils/toast.js'
import UiButton from '../../../components/ui/UiButton.vue'
import UiInput from '../../../components/ui/UiInput.vue'

const exhibition = useExhibitionStore()
const toast = useToast()
const form = ref(null)

watch(
  () => exhibition.exhibition.rebirth,
  () => {
    form.value = JSON.parse(JSON.stringify({ popup: exhibition.exhibition.popup, rebirth: exhibition.exhibition.rebirth }))
  },
  { immediate: true }
)

function save() {
  exhibition.patch((draft) => {
    draft.popup = form.value.popup
    draft.rebirth = form.value.rebirth
  })
  toast.success('弹窗与重生配置已保存')
}
</script>

<template>
  <div v-if="form" style="display: grid; gap: 14px; max-width: 860px">
    <section class="a-card is-form" style="display: grid; gap: 8px">
      <h3>活动弹窗</h3>
      <label class="chip"><input v-model="form.popup.enabled" type="checkbox" /> 启用</label>
      <UiInput v-model="form.popup.title" />
      <UiInput kind="textarea" v-model="form.popup.body" />
      <div class="grid-2">
        <UiInput v-model.number="form.popup.delaySeconds" type="number" placeholder="延迟秒数" />
        <UiInput v-model="form.popup.actionLabel" />
        <UiInput v-model="form.popup.actionTo" />
      </div>
    </section>
    <section class="a-card is-form" style="display: grid; gap: 8px">
      <h3>开场</h3>
      <UiInput v-model="form.rebirth.opening.title" />
      <UiInput kind="textarea" v-model="form.rebirth.opening.body" />
      <UiInput v-model="form.rebirth.opening.button" />
      <AssetUploader v-model="form.rebirth.opening.background" label="背景" />
    </section>
    <section class="a-card is-form" style="display: grid; gap: 8px">
      <h3>残片池</h3>
      <div v-for="item in form.rebirth.draw.fragments" :key="item.id" class="grid-2">
        <span>{{ item.id }}</span>
        <UiInput v-model="item.line" />
      </div>
    </section>
    <section class="a-card is-form" style="display: grid; gap: 8px">
      <h3>旧物底板</h3>
      <div v-for="item in form.rebirth.bases" :key="item.id" class="a-card is-inner" style="display: grid; gap: 6px">
        <UiInput v-model="item.name" />
        <AssetUploader v-model="item.image" label="原件" />
        <div class="grid-2">
          <UiInput v-model.number="item.region.x" type="number" placeholder="X%" />
          <UiInput v-model.number="item.region.y" type="number" placeholder="Y%" />
          <UiInput v-model.number="item.region.width" type="number" placeholder="宽%" />
          <UiInput v-model.number="item.region.height" type="number" placeholder="高%" />
        </div>
      </div>
    </section>
    <section class="a-card is-form" style="display: grid; gap: 8px">
      <h3>纪念海报</h3>
      <UiInput kind="textarea" v-model="form.rebirth.poster.slogan" />
      <AssetUploader v-model="form.rebirth.poster.frame" label="条框" />
      <UiInput v-model="form.rebirth.poster.link" placeholder="链接，留空则用当前页面" />
    </section>
    <UiButton size="sm" variant="primary" @click="save">保存</UiButton>
  </div>
</template>
