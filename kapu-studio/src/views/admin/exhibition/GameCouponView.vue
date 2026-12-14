<script setup>
import { ref, watch } from 'vue'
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
  () => exhibition.exhibition.games,
  () => {
    form.value = JSON.parse(JSON.stringify({ games: exhibition.exhibition.games, coupon: exhibition.exhibition.coupon }))
  },
  { immediate: true }
)

function addQuestion() {
  form.value.games.quiz.questions.push({
    id: `Q-${Date.now().toString(36)}`,
    question: '',
    options: ['', '', ''],
    answer: 0,
    explanation: ''
  })
}

function save() {
  exhibition.patch((draft) => {
    draft.games = form.value.games
    draft.coupon = form.value.coupon
  })
  toast.success('互动与礼遇券已保存')
}
</script>

<template>
  <div v-if="form" style="display: grid; gap: 14px; max-width: 860px">
    <section class="a-card is-form" style="display: grid; gap: 8px">
      <h3>纹样拼图</h3>
      <UiInput v-model="form.games.puzzle.title" />
      <UiInput kind="select" v-model="form.games.puzzle.patternId">
        <option v-for="item in products.product.patterns" :key="item.id" :value="item.id">{{ item.name }}</option>
      </UiInput>
      <UiInput kind="select" v-model.number="form.games.puzzle.grid">
        <option :value="3">3 × 3</option>
        <option :value="4">4 × 4</option>
      </UiInput>
      <UiInput v-model="form.games.puzzle.rewardCopy" />
      <label class="chip"><input v-model="form.games.puzzle.enabled" type="checkbox" /> 启用</label>
    </section>
    <section class="a-card is-form" style="display: grid; gap: 8px">
      <h3>知识问答</h3>
      <div class="field"><label>过关题数</label><UiInput v-model.number="form.games.quiz.passCount" type="number" /></div>
      <div v-for="(item, index) in form.games.quiz.questions" :key="item.id" class="a-card is-inner" style="display: grid; gap: 6px">
        <UiInput v-model="item.question" placeholder="题目" />
        <UiInput v-for="(_, option) in item.options" :key="option" v-model="item.options[option]" />
        <UiInput kind="select" v-model.number="item.answer">
          <option v-for="(_, option) in item.options" :key="option" :value="option">正确项 {{ option + 1 }}</option>
        </UiInput>
        <UiInput kind="textarea" v-model="item.explanation" placeholder="解析" />
        <UiButton size="sm" @click="form.games.quiz.questions.splice(index, 1)">删除题目</UiButton>
      </div>
      <UiButton size="sm" @click="addQuestion">添加题目</UiButton>
    </section>
    <section class="a-card is-form" style="display: grid; gap: 8px">
      <h3>礼遇券</h3>
      <UiInput v-model="form.coupon.name" />
      <div class="grid-2">
        <UiInput v-model.number="form.coupon.amount" type="number" placeholder="面额" />
        <UiInput v-model.number="form.coupon.threshold" type="number" placeholder="满减门槛" />
        <UiInput v-model="form.coupon.validFrom" placeholder="开始日期" />
        <UiInput v-model="form.coupon.validTo" placeholder="结束日期" />
      </div>
      <UiInput kind="textarea" v-model="form.coupon.claimCondition" />
      <UiInput kind="textarea" v-model="form.coupon.notice" />
    </section>
    <UiButton size="sm" variant="primary" @click="save">保存</UiButton>
  </div>
</template>
