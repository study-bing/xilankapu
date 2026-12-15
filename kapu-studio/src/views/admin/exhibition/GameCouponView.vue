<script setup>
import { ref, watch } from 'vue'
import { Trash2 } from 'lucide-vue-next'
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
  saved.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  toast.success('互动与礼遇券已保存')
}
</script>

<template>
  <div v-if="form" class="a-form-page">
    <div class="a-stack">
      <AdminSection title="纹样拼图" description="观众把打散的纹样拖回原位">
        <UiField label="玩法标题"><UiInput v-model="form.games.puzzle.title" /></UiField>
        <div class="grid-2">
          <UiField label="拼图纹样">
            <UiInput kind="select" v-model="form.games.puzzle.patternId">
              <option v-for="item in products.product.patterns" :key="item.id" :value="item.id">{{ item.name }}</option>
            </UiInput>
          </UiField>
          <UiField label="格子数量">
            <UiInput kind="select" v-model.number="form.games.puzzle.grid">
              <option :value="3">3 × 3</option>
              <option :value="4">4 × 4</option>
            </UiInput>
          </UiField>
        </div>
        <UiField label="通关文案"><UiInput v-model="form.games.puzzle.rewardCopy" /></UiField>
        <UiSwitch v-model="form.games.puzzle.enabled" label="启用拼图" hint="关闭后前台不出现拼图入口" />
      </AdminSection>

      <AdminSection title="知识问答" description="答对指定题数即可领券">
        <UiField label="过关题数" hint="答对多少题算通关">
          <UiInput v-model.number="form.games.quiz.passCount" type="number" />
        </UiField>
        <div v-for="(item, index) in form.games.quiz.questions" :key="item.id" class="a-card is-inner">
          <div class="q-head">
            <strong>第 {{ index + 1 }} 题</strong>
            <button type="button" class="icon-btn" title="删除题目" @click="form.games.quiz.questions.splice(index, 1)">
              <Trash2 :size="14" />
            </button>
          </div>
          <UiField label="题目"><UiInput v-model="item.question" /></UiField>
          <div class="grid-3">
            <UiField v-for="(_, option) in item.options" :key="option" :label="`选项 ${option + 1}`">
              <UiInput v-model="item.options[option]" />
            </UiField>
          </div>
          <div class="grid-2">
            <UiField label="正确选项">
              <UiInput kind="select" v-model.number="item.answer">
                <option v-for="(_, option) in item.options" :key="option" :value="option">选项 {{ option + 1 }}</option>
              </UiInput>
            </UiField>
          </div>
          <UiField label="答案解析" hint="答完后展示给观众"><UiInput kind="textarea" v-model="item.explanation" /></UiField>
        </div>
        <div>
          <UiButton size="sm" @click="addQuestion">添加题目</UiButton>
        </div>
      </AdminSection>

      <AdminSection title="礼遇券" description="通关后可领取的到店优惠">
        <UiField label="券名称"><UiInput v-model="form.coupon.name" /></UiField>
        <div class="grid-4">
          <UiField label="面额（元）"><UiInput v-model.number="form.coupon.amount" type="number" /></UiField>
          <UiField label="满减门槛（元）"><UiInput v-model.number="form.coupon.threshold" type="number" /></UiField>
          <UiField label="开始日期"><UiInput v-model="form.coupon.validFrom" placeholder="2026-01-01" /></UiField>
          <UiField label="结束日期"><UiInput v-model="form.coupon.validTo" placeholder="2026-12-31" /></UiField>
        </div>
        <UiField label="领取条件"><UiInput kind="textarea" v-model="form.coupon.claimCondition" /></UiField>
        <UiField label="使用须知"><UiInput kind="textarea" v-model="form.coupon.notice" /></UiField>
      </AdminSection>

      <AdminStickyBar :hint="saved ? `上次保存：${saved}` : '拼图、问答与券一并保存'">
        <UiButton variant="primary" @click="save">保存互动配置</UiButton>
      </AdminStickyBar>
    </div>
  </div>
</template>

<style scoped>
.q-head { display: flex; align-items: center; justify-content: space-between; }
.q-head strong { font-size: 13px; color: var(--ui-text-2); }
.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  color: var(--ui-text-3);
}
.icon-btn:hover { background: var(--danger-soft); color: var(--danger); }
</style>
