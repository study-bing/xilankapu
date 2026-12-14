<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  MessageSquare,
  Scissors,
  ShieldCheck,
  Truck
} from 'lucide-vue-next'
import ChatWidget from '../../components/ChatWidget.vue'
import WeaveMotif from '../../components/WeaveMotif.vue'
import { useAgentStore } from '../../stores/agentStore.js'
import { useChatStore } from '../../stores/chatStore.js'
import { useToast } from '../../utils/toast.js'

const store = useAgentStore()
const chatStore = useChatStore()
const toast = useToast()
const route = useRoute()

const widgetRef = ref(null)
const messages = ref([])

/* 客服助手：优先取链接指定，其次取客服类，最后取第一个已发布 */
const agent = computed(() => {
  const wanted = String(route.query.agent || '')
  if (wanted) {
    const hit = store.publishedAgents.find((a) => a.id === wanted)
    if (hit) return hit
  }
  if (store.primaryAgent) return store.primaryAgent
  const list = store.publishedAgents
  return list.find((a) => a.category === '客服助手') || list[0] || null
})

/* 前台统一使用机器人形象 */
const BOT_AVATAR = {
  type: 'image',
  value: `${import.meta.env.BASE_URL}bot.png`,
  bgColor: '#EEF0FF'
}

const widgetAgent = computed(() => (agent.value ? { ...agent.value, avatar: BOT_AVATAR } : null))

const config = computed(() => agent.value?.publishedConfig || {})
const autoOpen = computed(() => String(route.query.open || '') === '1')

const products = [
  {
    id: 'blindbox',
    name: '残片盲盒',
    en: 'SCRAP BLIND BOX',
    desc: '随机纹样织片，配针线、底板与步骤卡。A、B、C 三级随机发出，每一片都不重复。',
    price: '68',
    tags: ['随机纹样', '含材料包', '适合入门'],
    grade: 'A / B / C',
    tone: 'indigo',
    question: 'A、B、C 三级残片有什么区别？'
  },
  {
    id: 'sachet',
    name: '香囊材料包',
    en: 'SACHET KIT',
    desc: '以完整纹样为主的香囊套件，含香料内袋与收边线材，适合有一定缝制经验的人。',
    price: '89',
    tags: ['完整纹样', '含香料', '需缝制'],
    grade: 'A 级',
    tone: 'red',
    question: '香囊款能做吗？'
  },
  {
    id: 'collage',
    name: '拼贴画套装',
    en: 'COLLAGE SET',
    desc: '多片 C 级残片自由拼贴，附底板与配色卡，把不完整的纹样重新组织成一幅画。',
    price: '128',
    tags: ['多片装', '含底板', '适合创作'],
    grade: 'C 级',
    tone: 'gold',
    question: '三级分别适合做什么成品？'
  }
]

const grades = [
  {
    level: 'A',
    title: '纹样完整',
    text: '纹样最完整、色差小，适合做挂饰、杯垫这类需要露出完整图案的小件。',
    tone: 'indigo'
  },
  {
    level: 'B',
    title: '局部跳线',
    text: '有局部跳线或轻微色差，性价比更高，适合杯垫、卡套，也适合第一次上手练针。',
    tone: 'red'
  },
  {
    level: 'C',
    title: '残片质感',
    text: '残片感最明显，适合做拼贴创作。缝错了可以拆开重来，织片本身很耐折腾。',
    tone: 'gold'
  }
]

const crafts = [
  {
    no: '01',
    title: '通经断纬',
    text: '经线从机头贯穿到机尾，全程不断；纬线只在需要成纹的区域往复，不贯穿整个门幅。'
  },
  {
    no: '02',
    title: '反面挑织',
    text: '织娘在织机背面依纹样数纱挑织，正面看不到图案，一幅复杂纹样要记几百组挑纱次序。'
  },
  {
    no: '03',
    title: '天然配色',
    text: '以靛蓝、朱红、墨黑为底，辅以黄、白、绿跳色，形成西兰卡普标志性的强对比。'
  }
]

function scrollTo(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function loadMessages() {
  if (!agent.value) {
    messages.value = []
    return
  }
  messages.value = chatStore.getMessages(agent.value.id)
}

function onMessagesUpdate(next) {
  messages.value = next
  if (agent.value) chatStore.setMessages(agent.value.id, next)
}

function ask(question) {
  widgetRef.value?.ask(question)
}

function openChat() {
  widgetRef.value?.open()
}

function onTransfer() {
  toast.info('已记录你的问题，客服会在工作时间内跟进')
}

watch(() => agent.value?.id, loadMessages)

onMounted(async () => {
  store.reloadFromStorage()
  chatStore.load()
  loadMessages()
  await nextTick()
  if (autoOpen.value) widgetRef.value?.open()
})
</script>

<template>
  <div class="shop">
    <!-- 导航 -->
    <header class="nav">
      <a class="brand" href="#/portal" @click.prevent="scrollTo('top')">
        <span class="brand-mark">
          <WeaveMotif tone="light" :size="11" :opacity="0.95" />
        </span>
        <span class="brand-text">
          <b>西兰卡普</b>
          <i>XILANKAPU · 土家织锦</i>
        </span>
      </a>

      <nav class="nav-links">
        <button @click="scrollTo('products')">材料包</button>
        <button @click="scrollTo('grades')">残片分级</button>
        <button @click="scrollTo('craft')">织造工艺</button>
        <button @click="scrollTo('about')">关于</button>
      </nav>

      <button class="nav-cta" @click="openChat">
        <span class="nav-cta-dot" />
        在线咨询
      </button>
    </header>

    <main id="top" class="page">
      <!-- 首屏 -->
      <section class="hero">
        <div class="hero-weave">
          <WeaveMotif tone="dark" :size="54" :opacity="0.055" />
        </div>

        <div class="hero-copy">
          <span class="eyebrow"><i />国家级非物质文化遗产 · 土家织锦</span>
          <h1 class="hero-title">
            把一片织锦，<br />
            <em>缝进日常</em>。
          </h1>
          <p class="hero-lede">
            西兰卡普是土家族的传统织锦。我们从整幅织锦里留下仍可再用的织片，配上针线、底板与步骤卡，
            让它成为你手里的一件小物——挂饰、杯垫、香囊，或一幅拼贴画。
          </p>
          <div class="hero-actions">
            <button class="btn-solid" @click="scrollTo('products')">
              挑选材料包<ArrowRight :size="15" />
            </button>
            <button class="btn-line" @click="openChat">
              <Bot :size="15" />问问客服
            </button>
          </div>
          <dl class="hero-stats">
            <div>
              <dt>三级可选</dt>
              <dd>A / B / C</dd>
            </div>
            <div>
              <dt>手工织造</dt>
              <dd>每片唯一</dd>
            </div>
            <div>
              <dt>材料齐备</dt>
              <dd>针线到齐</dd>
            </div>
          </dl>
        </div>

        <div class="hero-visual">
          <div class="stack">
            <div class="piece piece-3">
              <WeaveMotif tone="light" :size="30" :opacity="0.5" />
            </div>
            <div class="piece piece-2">
              <WeaveMotif tone="light" :size="26" :opacity="0.55" />
            </div>
            <div class="piece piece-1">
              <WeaveMotif tone="light" :size="34" :opacity="0.92" />
              <span class="piece-tag">A 级 · 纹样完整</span>
            </div>
            <span class="stack-note">每一片纹样都不相同</span>
          </div>
        </div>
      </section>

      <!-- 产品 -->
      <section id="products" class="section">
        <div class="section-head">
          <div>
            <span class="eyebrow plain">材料包</span>
            <h2 class="section-title">从一片织锦开始</h2>
          </div>
          <p class="section-sub">
            三款材料包，从第一次拿针到完整拼贴。所有织片均为手工织造，纹样与色差以实物为准。
          </p>
        </div>

        <div class="product-grid">
          <article v-for="p in products" :key="p.id" class="product">
            <div class="product-media" :class="`tone-${p.tone}`">
              <WeaveMotif tone="light" :size="32" :opacity="0.28" />
              <span class="product-en">{{ p.en }}</span>
              <span class="product-grade">{{ p.grade }}</span>
            </div>
            <div class="product-body">
              <h3 class="product-name">{{ p.name }}</h3>
              <p class="product-desc">{{ p.desc }}</p>
              <div class="product-tags">
                <span v-for="t in p.tags" :key="t">{{ t }}</span>
              </div>
              <div class="product-foot">
                <div class="price">
                  <span class="price-cur">¥</span>{{ p.price }}
                  <span class="price-unit">起</span>
                </div>
                <button class="ask-btn" @click="ask(p.question)">
                  咨询这款<ArrowUpRight :size="13" />
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>

      <!-- 分级 -->
      <section id="grades" class="grades">
        <WeaveMotif tone="light" :size="58" :opacity="0.06" />
        <div class="grades-inner">
          <div class="grades-head">
            <span class="eyebrow on-dark">分级说明</span>
            <h2 class="section-title on-dark">A、B、C 三级，差别在哪</h2>
            <p>
              分级看三点：纹样完整度、色差、织造密度。轻微跳线与线头属于手工织造的正常工艺痕迹，
              不影响纹样识别就不算瑕疵。
            </p>
          </div>

          <div class="grade-grid">
            <div v-for="g in grades" :key="g.level" class="grade">
              <div class="grade-badge" :class="`badge-${g.tone}`">{{ g.level }}</div>
              <h4>{{ g.title }}</h4>
              <p>{{ g.text }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- 工艺 -->
      <section id="craft" class="section craft">
        <div class="craft-visual">
          <div class="craft-panel">
            <WeaveMotif tone="light" :size="40" :opacity="0.32" />
            <span class="craft-caption">通经断纬 · 反面挑织</span>
          </div>
          <div class="craft-meta">
            <span>土家语「西兰」为铺盖，「卡普」为花</span>
            <span>2006 年列入第一批国家级非遗名录</span>
          </div>
        </div>

        <div class="craft-copy">
          <span class="eyebrow plain">织造工艺</span>
          <h2 class="section-title">一片织锦要经过的手</h2>
          <div class="craft-list">
            <div v-for="c in crafts" :key="c.no" class="craft-item">
              <span class="craft-no">{{ c.no }}</span>
              <div>
                <h4>{{ c.title }}</h4>
                <p>{{ c.text }}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 服务 -->
      <section class="promise">
        <div class="promise-item">
          <Scissors :size="18" />
          <div>
            <b>手工织造</b>
            <span>纹样与色差天然不同</span>
          </div>
        </div>
        <div class="promise-item">
          <ShieldCheck :size="18" />
          <div>
            <b>分级透明</b>
            <span>每片标注实际等级</span>
          </div>
        </div>
        <div class="promise-item">
          <Truck :size="18" />
          <div>
            <b>48 小时发出</b>
            <span>节假日顺延</span>
          </div>
        </div>
        <div class="promise-item">
          <MessageSquare :size="18" />
          <div>
            <b>随时可问</b>
            <span>右下角客服在线</span>
          </div>
        </div>
      </section>

      <!-- 咨询引导 -->
      <section class="cta">
        <WeaveMotif tone="dark" :size="46" :opacity="0.07" />
        <div class="cta-inner">
          <h2>不确定选哪一款？</h2>
          <p>把想做的成品告诉客服，它会按纹样完整度和缝制难度帮你挑一片合适的织片。</p>
          <button class="btn-solid" @click="openChat">
            <Bot :size="15" />让客服帮我挑
          </button>
        </div>
      </section>

      <!-- 页脚 -->
      <footer id="about" class="foot">
        <div class="foot-main">
          <div class="foot-brand">
            <span class="brand-mark">
              <WeaveMotif tone="light" :size="11" :opacity="0.95" />
            </span>
            <div>
              <b>西兰卡普</b>
              <p>土家织锦 · 手作织片与材料包</p>
              <button v-if="agent" class="foot-service" @click="openChat">
                <i />在线客服 · {{ agent.name }}
              </button>
            </div>
          </div>

          <div class="foot-cols">
            <div>
              <h5>材料包</h5>
              <button @click="scrollTo('products')">残片盲盒</button>
              <button @click="scrollTo('products')">香囊材料包</button>
              <button @click="scrollTo('products')">拼贴画套装</button>
            </div>
            <div>
              <h5>帮助</h5>
              <button @click="ask('多久发货？')">发货与物流</button>
              <button @click="ask('可以退换吗？')">退换与售后</button>
              <button @click="openChat">联系客服</button>
            </div>
            <div>
              <h5>关于</h5>
              <button @click="scrollTo('craft')">织造工艺</button>
              <button @click="scrollTo('grades')">残片分级</button>
              <a href="#/studio" target="_blank" rel="noopener">运营后台</a>
            </div>
          </div>
        </div>

        <div class="foot-bottom">
          <span>© 2026 西兰卡普 · 手作织片</span>
          <span>商品图片与说明以实物为准，客服在线 9:00–21:00</span>
        </div>
      </footer>
    </main>

    <ChatWidget
      v-if="widgetAgent"
      ref="widgetRef"
      :agent="widgetAgent"
      :config="config"
      :messages="messages"
      :auto-open="autoOpen"
      greeting="有想了解的材料包吗？"
      @update:messages="onMessagesUpdate"
      @transfer="onTransfer"
    />
  </div>
</template>

<style scoped>
.shop {
  --paper: #fbf7f0;
  --paper-2: #f5ede1;
  --ink: #1b1d26;
  --ink-2: #4c4f5c;
  --ink-3: #8b877f;
  --line: rgba(27, 29, 38, 0.1);
  --indigo: #1f2a5c;
  --red: #a8392a;
  --gold: #b98a2e;

  min-height: 100vh;
  background: var(--paper);
  color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB',
    'Microsoft YaHei', sans-serif;
}

/* 导航 */
.nav {
  position: sticky;
  top: 0;
  z-index: 40;
  height: 64px;
  display: flex;
  align-items: center;
  gap: 28px;
  padding: 0 clamp(18px, 4vw, 56px);
  background: rgba(251, 247, 240, 0.86);
  backdrop-filter: blur(16px) saturate(160%);
  border-bottom: 1px solid var(--line);
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 0 0 auto;
  cursor: pointer;
}
.brand-mark {
  position: relative;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--indigo);
  overflow: hidden;
  flex: 0 0 auto;
  box-shadow: 0 6px 14px -9px rgba(31, 42, 92, 0.9);
}
.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}
.brand-text b {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.06em;
}
.brand-text i {
  font-style: normal;
  font-size: 9px;
  letter-spacing: 0.16em;
  color: var(--ink-3);
  margin-top: 2px;
}
.nav-links {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
}
.nav-links button {
  padding: 6px 11px;
  border-radius: 7px;
  font-size: 13px;
  color: var(--ink-2);
  transition: background 0.15s ease, color 0.15s ease;
}
.nav-links button:hover {
  background: rgba(31, 42, 92, 0.06);
  color: var(--ink);
}
.nav-cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid rgba(31, 42, 92, 0.16);
  background: #fff;
  font-size: 12.5px;
  color: var(--indigo);
  flex: 0 0 auto;
  transition: all 0.16s ease;
}
.nav-cta:hover {
  border-color: var(--indigo);
  box-shadow: 0 6px 16px -12px rgba(31, 42, 92, 0.8);
}
.nav-cta-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #34c98e;
  box-shadow: 0 0 0 3px rgba(52, 201, 142, 0.16);
}

/* 首屏 */
.page {
  width: 100%;
}
.hero {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
  align-items: center;
  gap: clamp(24px, 4vw, 64px);
  min-height: min(820px, calc(100vh - 64px));
  padding: clamp(44px, 6vw, 84px) clamp(18px, 4vw, 56px) clamp(40px, 5vw, 68px);
  overflow: hidden;
}
.hero-weave {
  position: absolute;
  inset: 0;
  -webkit-mask-image: radial-gradient(90% 120% at 72% 20%, #000 0%, transparent 72%);
  mask-image: radial-gradient(90% 120% at 72% 20%, #000 0%, transparent 72%);
}
.hero::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1px;
  background: var(--line);
}
.hero-copy {
  position: relative;
  max-width: 620px;
}
.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  letter-spacing: 0.06em;
  color: var(--red);
}
.eyebrow i {
  width: 16px;
  height: 1px;
  background: var(--red);
}
.eyebrow.plain {
  color: var(--ink-3);
  letter-spacing: 0.14em;
}
.eyebrow.on-dark {
  color: rgba(255, 255, 255, 0.62);
}
.hero-title {
  margin: 18px 0 0;
  font-family: 'Songti SC', 'Noto Serif SC', 'Source Han Serif SC', serif;
  font-size: clamp(34px, 4.4vw, 60px);
  font-weight: 600;
  line-height: 1.24;
  letter-spacing: 0.01em;
}
.hero-title em {
  font-style: normal;
  position: relative;
  color: var(--indigo);
}
.hero-title em::after {
  content: '';
  position: absolute;
  left: 2px;
  right: 2px;
  bottom: 6px;
  height: 8px;
  background: rgba(168, 57, 42, 0.16);
  z-index: -1;
}
.hero-lede {
  margin: 20px 0 0;
  max-width: 520px;
  font-size: 14px;
  line-height: 1.85;
  color: var(--ink-2);
}
.hero-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 26px;
  flex-wrap: wrap;
}
.btn-solid {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 42px;
  padding: 0 20px;
  border-radius: 10px;
  background: var(--indigo);
  color: #fff;
  font-size: 13.5px;
  font-weight: 500;
  box-shadow: 0 12px 24px -16px rgba(31, 42, 92, 0.9);
  transition: all 0.16s ease;
}
.btn-solid:hover {
  background: #16204b;
  transform: translateY(-1px);
}
.btn-line {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 42px;
  padding: 0 18px;
  border-radius: 10px;
  border: 1px solid rgba(27, 29, 38, 0.16);
  background: rgba(255, 255, 255, 0.7);
  font-size: 13.5px;
  color: var(--ink);
  transition: all 0.16s ease;
}
.btn-line:hover {
  border-color: var(--indigo);
  color: var(--indigo);
}
.hero-stats {
  display: flex;
  gap: clamp(20px, 3vw, 44px);
  margin: 34px 0 0;
  padding-top: 20px;
  border-top: 1px solid var(--line);
}
.hero-stats dt {
  font-size: 11px;
  color: var(--ink-3);
  letter-spacing: 0.04em;
}
.hero-stats dd {
  margin: 4px 0 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--ink);
}

/* 织片堆叠 */
.hero-visual {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 380px;
}
.stack {
  position: relative;
  width: clamp(300px, 27vw, 470px);
  height: clamp(340px, 30vw, 500px);
}
.piece {
  position: absolute;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 24px 46px -30px rgba(27, 29, 38, 0.55);
}
.piece-1 {
  left: 0;
  top: 11%;
  width: 76%;
  height: 74%;
  background: linear-gradient(150deg, #2a3a72 0%, #1f2a5c 55%, #172045 100%);
  border: 1px solid rgba(255, 255, 255, 0.16);
  transform: rotate(-2.5deg);
  z-index: 3;
}
.piece-2 {
  right: 0;
  top: 3%;
  width: 62%;
  height: 62%;
  background: linear-gradient(150deg, #b8482f 0%, #a8392a 60%, #8d2c20 100%);
  border: 1px solid rgba(255, 255, 255, 0.14);
  transform: rotate(4deg);
  z-index: 2;
}
.piece-3 {
  left: 16%;
  bottom: 0;
  width: 58%;
  height: 47%;
  background: linear-gradient(150deg, #c79a3c 0%, #b98a2e 60%, #9c711f 100%);
  border: 1px solid rgba(255, 255, 255, 0.16);
  transform: rotate(2deg);
  z-index: 1;
}
.piece-tag {
  position: absolute;
  left: 14px;
  bottom: 14px;
  padding: 4px 9px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.92);
  color: var(--indigo);
  font-size: 10.5px;
  letter-spacing: 0.02em;
  z-index: 2;
}
.stack-note {
  position: absolute;
  right: 0;
  top: -26px;
  font-size: 11px;
  color: var(--ink-3);
  letter-spacing: 0.04em;
}

/* 通用区块 */
.section {
  padding: clamp(48px, 6vw, 84px) clamp(18px, 4vw, 56px);
  scroll-margin-top: 64px;
}
.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 28px;
  flex-wrap: wrap;
}
.section-title {
  margin: 10px 0 0;
  font-family: 'Songti SC', 'Noto Serif SC', serif;
  font-size: clamp(24px, 2.6vw, 34px);
  font-weight: 600;
  letter-spacing: 0.01em;
}
.section-title.on-dark {
  color: #fff;
}
.section-sub {
  margin: 0;
  max-width: 380px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--ink-3);
}

/* 产品 */
.product-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(288px, 1fr));
  gap: clamp(14px, 1.6vw, 22px);
  margin-top: 30px;
}
.product {
  display: flex;
  flex-direction: column;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 16px;
  overflow: hidden;
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease;
}
.product:hover {
  transform: translateY(-3px);
  box-shadow: 0 26px 48px -34px rgba(27, 29, 38, 0.5);
}
.product-media {
  position: relative;
  height: 168px;
  overflow: hidden;
}
.tone-indigo {
  background: linear-gradient(150deg, #2b3a72 0%, #1f2a5c 60%, #172045 100%);
}
.tone-red {
  background: linear-gradient(150deg, #b8482f 0%, #a8392a 60%, #8d2c20 100%);
}
.tone-gold {
  background: linear-gradient(150deg, #c79a3c 0%, #b98a2e 60%, #9c711f 100%);
}
.product-en {
  position: absolute;
  left: 16px;
  top: 14px;
  font-size: 9px;
  letter-spacing: 0.2em;
  color: rgba(255, 255, 255, 0.72);
}
.product-grade {
  position: absolute;
  right: 14px;
  bottom: 13px;
  padding: 3px 8px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.92);
  font-size: 10.5px;
  font-weight: 500;
  color: var(--ink);
}
.product-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  padding: 16px 17px 15px;
}
.product-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.01em;
}
.product-desc {
  margin: 8px 0 0;
  font-size: 12.5px;
  line-height: 1.75;
  color: var(--ink-2);
  flex: 1;
}
.product-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}
.product-tags span {
  font-size: 10.5px;
  color: var(--ink-3);
  background: var(--paper-2);
  border-radius: 4px;
  padding: 2px 7px;
}
.product-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 16px;
  padding-top: 13px;
  border-top: 1px solid rgba(27, 29, 38, 0.07);
}
.price {
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--ink);
}
.price-cur {
  font-size: 12px;
  margin-right: 1px;
}
.price-unit {
  font-size: 11px;
  font-weight: 400;
  color: var(--ink-3);
  margin-left: 2px;
}
.ask-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid rgba(31, 42, 92, 0.16);
  font-size: 12px;
  color: var(--indigo);
  transition: all 0.16s ease;
}
.ask-btn:hover {
  background: var(--indigo);
  border-color: var(--indigo);
  color: #fff;
}

/* 分级 */
.grades {
  position: relative;
  overflow: hidden;
  background: var(--indigo);
  padding: clamp(48px, 6vw, 78px) clamp(18px, 4vw, 56px);
  scroll-margin-top: 64px;
}
.grades-inner {
  position: relative;
}
.grades-head {
  max-width: 640px;
}
.grades-head p {
  margin: 14px 0 0;
  font-size: 13px;
  line-height: 1.85;
  color: rgba(255, 255, 255, 0.66);
}
.grade-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
  margin-top: 34px;
}
.grade {
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  background: rgba(255, 255, 255, 0.05);
  padding: 18px 18px 20px;
}
.grade-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
}
.badge-indigo {
  background: #4a5aa0;
}
.badge-red {
  background: #b8482f;
}
.badge-gold {
  background: #b98a2e;
}
.grade h4 {
  margin: 12px 0 6px;
  font-size: 14.5px;
  font-weight: 500;
  color: #fff;
}
.grade p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.8;
  color: rgba(255, 255, 255, 0.62);
}

/* 工艺 */
.craft {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: clamp(24px, 4vw, 60px);
  align-items: center;
}
.craft-visual {
  position: relative;
}
.craft-panel {
  position: relative;
  height: clamp(260px, 32vw, 380px);
  border-radius: 18px;
  overflow: hidden;
  background: linear-gradient(150deg, #2a3a72 0%, #1f2a5c 58%, #172045 100%);
  display: flex;
  align-items: flex-end;
  padding: 18px;
  box-shadow: 0 30px 56px -38px rgba(27, 29, 38, 0.6);
}
.craft-caption {
  position: relative;
  font-size: 11px;
  letter-spacing: 0.12em;
  color: rgba(255, 255, 255, 0.7);
}
.craft-meta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 12px;
  font-size: 11px;
  color: var(--ink-3);
}
.craft-copy {
  max-width: 560px;
}
.craft-list {
  margin-top: 26px;
  display: flex;
  flex-direction: column;
}
.craft-item {
  display: flex;
  gap: 16px;
  padding: 18px 0;
  border-top: 1px solid var(--line);
}
.craft-no {
  font-size: 11px;
  letter-spacing: 0.1em;
  color: var(--red);
  padding-top: 3px;
  flex: 0 0 auto;
}
.craft-item h4 {
  margin: 0 0 5px;
  font-size: 14.5px;
  font-weight: 500;
}
.craft-item p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--ink-2);
}

/* 服务承诺 */
.promise {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1px;
  background: var(--line);
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
}
.promise-item {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 22px clamp(18px, 4vw, 56px);
  background: var(--paper);
  color: var(--ink-2);
}
.promise-item b {
  display: block;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ink);
}
.promise-item span {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: var(--ink-3);
}

/* CTA */
.cta {
  position: relative;
  overflow: hidden;
  margin: clamp(40px, 5vw, 68px) clamp(18px, 4vw, 56px);
  border-radius: 20px;
  background: linear-gradient(140deg, #f5ede1 0%, #f0e3d1 100%);
  border: 1px solid rgba(31, 42, 92, 0.1);
  padding: clamp(32px, 4vw, 52px);
  text-align: center;
}
.cta-inner {
  position: relative;
}
.cta h2 {
  margin: 0;
  font-family: 'Songti SC', 'Noto Serif SC', serif;
  font-size: clamp(21px, 2.3vw, 28px);
  font-weight: 600;
}
.cta p {
  margin: 10px auto 0;
  max-width: 460px;
  font-size: 13px;
  line-height: 1.8;
  color: var(--ink-2);
}
.cta .btn-solid {
  margin-top: 22px;
}

/* 页脚 */
.foot {
  /* 底部留白，避免右下角客服按钮压住页脚信息 */
  padding: clamp(34px, 4vw, 54px) clamp(18px, 4vw, 56px) clamp(78px, 8vh, 104px);
  border-top: 1px solid var(--line);
  scroll-margin-top: 64px;
}
.foot-main {
  display: flex;
  justify-content: space-between;
  gap: 40px;
  flex-wrap: wrap;
}
.foot-brand {
  display: flex;
  gap: 11px;
}
.foot-brand b {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.06em;
}
.foot-brand p {
  margin: 5px 0 0;
  font-size: 11.5px;
  color: var(--ink-3);
}
.foot-service {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 9px;
  padding: 3px 9px 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(31, 42, 92, 0.14);
  background: #fff;
  font-size: 11px;
  color: var(--ink-2);
  transition: all 0.16s ease;
}
.foot-service:hover {
  border-color: var(--indigo);
  color: var(--indigo);
}
.foot-service i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #34c98e;
}
.foot-cols {
  display: flex;
  gap: clamp(32px, 6vw, 80px);
  flex-wrap: wrap;
}
.foot-cols h5 {
  margin: 0 0 10px;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--ink-3);
}
.foot-cols button,
.foot-cols a {
  display: block;
  padding: 3px 0;
  font-size: 12.5px;
  color: var(--ink-2);
  text-align: left;
  cursor: pointer;
  transition: color 0.15s ease;
}
.foot-cols button:hover,
.foot-cols a:hover {
  color: var(--indigo);
}
.foot-bottom {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-top: 38px;
  padding-top: 16px;
  border-top: 1px solid var(--line);
  font-size: 11px;
  color: var(--ink-3);
}

@media (max-width: 960px) {
  .hero {
    grid-template-columns: 1fr;
    padding-bottom: 24px;
  }
  .hero-visual {
    min-height: 300px;
    margin-top: 8px;
  }
  .stack {
    height: 320px;
    max-width: 320px;
  }
  .stack-note {
    display: none;
  }
  .craft {
    grid-template-columns: 1fr;
  }
  .craft-visual {
    order: 2;
  }
  .nav-links {
    display: none;
  }
}

@media (max-width: 640px) {
  .nav {
    height: 58px;
    gap: 12px;
  }
  .nav-cta {
    margin-left: auto;
    height: 32px;
    padding: 0 12px;
  }
  .brand-text i {
    display: none;
  }
  .hero-stats {
    gap: 18px;
  }
  .hero-stats dd {
    font-size: 13px;
  }
  .promise-item {
    padding: 16px 18px;
  }
  .cta {
    border-radius: 16px;
  }
}
</style>
