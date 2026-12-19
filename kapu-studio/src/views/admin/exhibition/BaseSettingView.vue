<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowDown, ArrowUp } from 'lucide-vue-next'
import AssetUploader from '../../../components/AssetUploader.vue'
import AdminSection from '../../../components/admin/AdminSection.vue'
import AdminStickyBar from '../../../components/admin/AdminStickyBar.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiChipGroup from '../../../components/ui/UiChipGroup.vue'
import UiColorInput from '../../../components/ui/UiColorInput.vue'
import UiField from '../../../components/ui/UiField.vue'
import UiInput from '../../../components/ui/UiInput.vue'
import UiSwitch from '../../../components/ui/UiSwitch.vue'
import { useExhibitionStore } from '../../../stores/exhibitionStore.js'
import { useProductStore } from '../../../stores/productStore.js'
import { useToast } from '../../../utils/toast.js'

const exhibition = useExhibitionStore()
const products = useProductStore()
const toast = useToast()
const form = ref(null)
const saved = ref('')

function safeHex(value, fallback) {
  return /^#[0-9a-f]{6}$/i.test(value || '') ? value.toUpperCase() : fallback
}

// 实时派生色与前台展厅的 --m-* 令牌保持同一套 color-mix 计算方式
const previewStyle = computed(() => {
  const theme = form.value?.base?.theme || {}
  const crimson = safeHex(theme.primary, '#8F3049')
  const gold = safeHex(theme.accent, '#B98746')
  return {
    '--pv-bg': '#0b0a09',
    '--pv-crimson': crimson,
    '--pv-crimson-bright': `color-mix(in srgb, ${crimson} 70%, #ff7a78)`,
    '--pv-crimson-soft': `color-mix(in srgb, ${crimson} 20%, transparent)`,
    '--pv-gold': gold,
    '--pv-gold-light': `color-mix(in srgb, ${gold} 40%, #fff6dc)`,
    '--pv-gold-line': `color-mix(in srgb, ${gold} 32%, transparent)`,
    '--pv-gold-soft': `color-mix(in srgb, ${gold} 14%, transparent)`
  }
})

function load() {
  if (!exhibition.exhibition.base) return
  const next = JSON.parse(JSON.stringify({ base: exhibition.exhibition.base, sections: exhibition.exhibition.sections }))
  next.base.welcome = next.base.welcome || { kicker: '土家织锦', title: '西兰卡普', verse: '', button: '启门入厅', hint: '' }
  form.value = next
}

watch(() => exhibition.exhibition.base, load, { immediate: true })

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

function save() {
  exhibition.patch((draft) => {
    draft.base = form.value.base
    draft.sections = form.value.sections
  })
  saved.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  toast.success('展厅基础已保存')
}

function reset() {
  load()
  toast.success('已恢复为上次保存的内容')
}
</script>

<template>
  <div v-if="form" class="a-form-page">
    <div class="a-stack">
      <AdminSection title="品牌与主视觉" description="前台只读取品牌名；副标题、标志与主视觉图属于旧版首页配置，已挪到页面底部">
        <UiField label="品牌名" required hint="展厅顶栏、迎宾幕主标题兜底、DIY 与重生页顶栏都用它">
          <UiInput v-model="form.base.brand" />
        </UiField>
      </AdminSection>

      <AdminSection title="主题配色" description="暗金展厅实际生效的是朱砂主色与鎏金点缀色；保存并刷新前台后即时生效">
        <div class="theme-grid">
          <div class="theme-fields">
            <div class="grid-2">
              <UiField label="朱砂主色" hint="映射 --m-crimson，用于主按钮与强调">
                <UiColorInput v-model="form.base.theme.primary" />
              </UiField>
              <UiField label="鎏金点缀色" hint="映射 --m-gold，用于分割线、标签与光效">
                <UiColorInput v-model="form.base.theme.accent" />
              </UiField>
            </div>
            <details class="legacy-theme">
              <summary>旧版浅色页面兼容（当前暗金展厅不使用）</summary>
              <p class="legacy-note">背景色与辅色仅保留给旧版浅色页面与历史数据兼容，暗金展厅不会读取。</p>
              <div class="grid-2">
                <UiField label="背景色"><UiColorInput v-model="form.base.theme.background" /></UiField>
                <UiField label="辅色"><UiColorInput v-model="form.base.theme.secondary" /></UiField>
              </div>
            </details>
          </div>

          <div class="a-theme-preview" :style="previewStyle" aria-label="暗金展厅实时预览">
            <div class="pv-head">
              <span>暗金展厅实时预览</span>
              <span class="pv-badge">OBSIDIAN</span>
            </div>
            <div class="pv-stage">
              <p class="pv-title">{{ form.base.welcome?.title || form.base.brand || '西兰卡普' }}</p>
              <p class="pv-sub">{{ form.base.welcome?.kicker || '土家织锦 · 国家级非物质文化遗产' }}</p>
              <div class="pv-rule" aria-hidden="true" />
              <p class="pv-verse">{{ (form.base.welcome?.verse || '经线不断，纬线成花。').split('\n')[0] }}</p>
              <div class="pv-actions">
                <span class="pv-btn pv-btn-primary">{{ form.base.welcome?.button || '推开织锦之门' }}</span>
              </div>
              <div class="pv-tags">
                <span>鎏金标签</span>
                <span>朱砂印记</span>
              </div>
            </div>
            <p class="pv-hint">主色映射 --m-crimson，点缀色映射 --m-gold；输入颜色后实时更新。</p>
          </div>
        </div>
      </AdminSection>

      <AdminSection title="页脚" description="DIY 与重生挑战页底部的署名文案；展厅页不显示页脚">
        <UiField label="页脚文案"><UiInput v-model="form.base.footer" /></UiField>
      </AdminSection>

      <AdminSection title="迎宾幕" description="入厅前那一屏的文字">
        <div class="grid-2">
          <UiField label="眉题"><UiInput v-model="form.base.welcome.kicker" /></UiField>
          <UiField label="主标题"><UiInput v-model="form.base.welcome.title" /></UiField>
        </div>
        <UiField label="入厅诗句"><UiInput v-model="form.base.welcome.verse" kind="textarea" /></UiField>
        <div class="grid-2">
          <UiField label="按钮文字"><UiInput v-model="form.base.welcome.button" /></UiField>
          <UiField label="补充说明"><UiInput v-model="form.base.welcome.hint" /></UiField>
        </div>
      </AdminSection>

      <AdminSection title="五区导航" description="调整顺序与显隐，数字顺序即前台顺序">
        <div class="nav-list">
          <div v-for="(item, index) in form.sections" :key="item.id" class="nav-row">
            <span class="nav-index num">{{ index + 1 }}</span>
            <UiInput v-model="item.title" />
            <UiSwitch v-model="item.enabled" label="启用" />
            <div class="nav-ops">
              <button type="button" class="a-icon-btn" title="上移" aria-label="上移" :disabled="index === 0" @click="move(index, -1)">
                <ArrowUp :size="15" aria-hidden="true" />
              </button>
              <button type="button" class="a-icon-btn" title="下移" aria-label="下移" :disabled="index === form.sections.length - 1" @click="move(index, 1)">
                <ArrowDown :size="15" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </AdminSection>

      <details class="legacy-theme">
        <summary>旧版首页配置（当前前台不使用）</summary>
        <p class="legacy-note">
          下面这些字段来自早期带「首页长卷 + 首页展柜」的版本。现在前台已经改成迎宾幕 + 五大展厅，
          这些内容不会出现在任何前台页面，改完保存也不会有任何变化；保留它们只是为了兼容已经导出的配置文件，可以不用管。
        </p>
        <div class="grid-2">
          <UiField label="副标题"><UiInput v-model="form.base.subtitle" /></UiField>
          <UiField label="主视觉说明"><UiInput v-model="form.base.heroCaption" /></UiField>
        </div>
        <div class="grid-2">
          <AssetUploader v-model="form.base.logo" label="品牌标志" />
          <AssetUploader v-model="form.base.hero" label="主视觉" />
        </div>
        <div class="grid-2">
          <UiField label="主按钮文字"><UiInput v-model="form.base.primaryAction.label" /></UiField>
          <UiField label="主按钮去向"><UiInput v-model="form.base.primaryAction.to" /></UiField>
          <UiField label="次按钮文字"><UiInput v-model="form.base.secondaryAction.label" /></UiField>
          <UiField label="次按钮去向"><UiInput v-model="form.base.secondaryAction.to" /></UiField>
        </div>
        <UiField label="首页精选纹样" hint="旧版首页长卷用，当前前台不显示">
          <UiChipGroup
            v-model="form.base.featuredPatternIds"
            :options="(products.product.patterns || []).map((item) => ({ value: item.id, label: item.name }))"
          />
        </UiField>
        <UiField label="首页精选商品" hint="旧版首页展柜用，当前前台不显示">
          <UiChipGroup
            v-model="form.base.featuredSkuIds"
            :options="(products.product.skus || []).map((item) => ({ value: item.id, label: item.name }))"
          />
        </UiField>
      </details>

      <AdminStickyBar :hint="saved ? `上次保存：${saved}，修改后需再次保存` : '修改后需点击保存才会同步到前台'">
        <UiButton @click="reset">重置</UiButton>
        <UiButton variant="primary" @click="save">保存展厅基础</UiButton>
      </AdminStickyBar>
    </div>
  </div>
</template>

<style scoped>
.nav-list { display: grid; gap: 8px; }
.nav-row {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--ui-surface-2);
}
.nav-index { font-size: 13.5px; color: var(--ui-text-3); text-align: center; }
.nav-ops { display: inline-flex; gap: 4px; }
.theme-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(260px, 340px);
  gap: 16px;
  align-items: start;
}
.theme-fields { display: grid; gap: 14px; min-width: 0; }
.legacy-theme {
  padding: 10px 12px;
  border: 1px dashed var(--ui-border);
  border-radius: 10px;
  background: var(--ui-surface-2);
}
.legacy-theme summary {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  font-size: 15px;
  font-weight: 600;
  color: var(--ui-text-2);
  list-style: none;
}
.legacy-theme summary::-webkit-details-marker { display: none; }
.legacy-theme summary::before {
  content: '+';
  width: 14px;
  color: var(--a-gold-ink);
  font-weight: 700;
}
.legacy-theme[open] summary::before { content: '−'; }
.legacy-note { margin: 8px 0 10px; font-size: 13px; line-height: 1.55; color: var(--ui-text-3); }
.a-theme-preview {
  display: grid;
  gap: 10px;
  padding: 14px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--pv-bg, #0b0a09);
  border: 1px solid color-mix(in srgb, var(--pv-gold, #d9b26f) 28%, transparent);
  box-shadow: 0 18px 40px -26px rgba(0, 0, 0, 0.75);
}
.pv-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  letter-spacing: 0.14em;
  color: var(--pv-gold, #d9b26f);
}
.pv-badge {
  padding: 2px 6px;
  border: 1px solid var(--pv-gold-line);
  border-radius: 999px;
  background: var(--pv-gold-soft);
  font-size: 12px;
  letter-spacing: 0.12em;
}
.pv-stage {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 12px 8px 4px;
  border-radius: 10px;
  text-align: center;
  background: radial-gradient(ellipse at 50% 0%, var(--pv-gold-soft), transparent 64%);
}
.pv-title {
  margin: 0;
  font-family: var(--a-serif, serif);
  font-size: 22px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--pv-gold-light, #fff6dc);
}
.pv-sub {
  margin: -4px 0 0;
  font-size: 13px;
  color: color-mix(in srgb, var(--pv-gold) 52%, white);
}
.pv-rule {
  width: 72%;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--pv-gold, #d9b26f), transparent);
}
.pv-verse {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.7;
  color: color-mix(in srgb, var(--pv-gold-light, #fff6dc) 78%, transparent);
}
.pv-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 4px;
}
.pv-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 13.5px;
  font-weight: 600;
}
.pv-btn-primary {
  background: linear-gradient(135deg, var(--pv-crimson, #a62c3b), var(--pv-crimson-bright, #c94a58));
  color: var(--a-side-text, white);
  box-shadow: 0 6px 18px -8px var(--pv-crimson, #a62c3b);
}
.pv-btn-secondary {
  border: 1px solid var(--pv-gold-line);
  background: transparent;
  color: var(--pv-gold-light, #fff6dc);
}
.pv-tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin-top: 2px;
}
.pv-tags span {
  padding: 2px 8px;
  border: 1px solid var(--pv-gold-line);
  border-radius: 999px;
  background: var(--pv-gold-soft);
  color: var(--pv-gold-light, #fff6dc);
  font-size: 12px;
}
.pv-tags span:last-child {
  border-color: color-mix(in srgb, var(--pv-crimson) 55%, transparent);
  background: var(--pv-crimson-soft);
  color: color-mix(in srgb, var(--pv-crimson-bright) 75%, white);
}
.pv-hint {
  margin: 0;
  text-align: center;
  font-size: 12px;
  line-height: 1.5;
  color: color-mix(in srgb, var(--pv-gold) 45%, white);
}
@media (max-width: 720px) {
  .nav-row { grid-template-columns: 24px minmax(0, 1fr) auto; }
  .theme-grid { grid-template-columns: 1fr; }
}
</style>
