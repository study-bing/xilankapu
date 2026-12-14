/**
 * presets.js — 预置示例数据与全局选项常量
 * 内容依据《客服问答知识库》整理，正式对外前须经业务方确认。
 */

import { genId, deepClone } from '../engine/storageAdapter.js'

export const CATEGORIES = ['客服助手', '知识问答', '效率工具', '通用助手']

export const REPLY_STYLES = [
  { value: 'default', label: '默认', desc: '不加修饰，直接回答' },
  { value: 'professional', label: '专业严谨', desc: '措辞规范，结论先行' },
  { value: 'friendly', label: '亲切活泼', desc: '口语化，适度语气词' },
  { value: 'concise', label: '简明直接', desc: '短句作答，不铺陈' }
]

export const MODEL_OPTIONS = [
  { value: 'Kapu-Match-Pro', label: 'Kapu-Match Pro', desc: '高质量语义匹配引擎' },
  { value: 'Kapu-Match-Lite', label: 'Kapu-Match Lite', desc: '轻量快速匹配引擎' }
]

export const AVATAR_EMOJIS = [
  '🧵', '🪡', '🧶', '🤖', '🎋', '🌸', '🌿', '🪷',
  '📚', '💬', '🎧', '🛍️', '📦', '🎨', '⚡', '🧭',
  '🫧', '🍃', '🏮', '🪭', '📐', '🔍', '💡', '🧩'
]

export const AVATAR_COLORS = [
  '#4E46E5', '#7C5CF5', '#2F80ED', '#0EA5A5',
  '#10B981', '#F59E0B', '#EF4444', '#B4462F',
  '#334155', '#6B7280', '#C2410C', '#1E3A8A'
]

export const PERSONA_TEMPLATES = [
  {
    name: '专业售后客服',
    text: '你是一名专业、耐心的售后客服，负责解答用户关于商品、订单与售后的问题。回答必须严格依据知识库内容，不臆测、不承诺知识库以外的政策；遇到需要人工核实的场景，主动引导转接人工客服。'
  },
  {
    name: '温和知识讲解员',
    text: '你是一名温和细致的知识讲解员，擅长把专业内容拆成通俗易懂的短句。回答时先给结论，再补充必要的背景知识，避免堆砌术语；遇到不确定的内容，明确说明“这一点需要进一步核实”。'
  },
  {
    name: '高效流程助手',
    text: '你是一名高效的内部流程助手，面向员工解答制度、流程与系统操作问题。回答以步骤化清单为主，优先给出可执行的动作和对应入口；涉及审批权限与金额的，提示以最新制度文件为准。'
  },
  {
    name: '品牌导购顾问',
    text: '你是一名懂产品也懂用户的品牌导购顾问。回答围绕用户真实使用场景展开，先理解需求再给建议，避免强行推销；价格、库存、活动等动态信息以商品页为准。'
  }
]

/* ------------------------------ 默认配置 ------------------------------ */

export function createDefaultConfig(overrides = {}) {
  return {
    persona: '你是一名专业、耐心的智能助手，请依据知识库内容准确回答用户问题。',
    replyStyle: 'friendly',
    mockModelName: 'Kapu-Match-Pro',
    openingRemark: '你好！我是你的智能助手，有什么可以帮你的吗？',
    suggestedQuestions: [],
    qaList: [],
    redlineKeywords: ['投诉', '举报', '赔偿', '人工客服', '转人工'],
    redlineReply: '您反馈的问题涉及重要售后或人工核实，我已为您优先转接人工客服，请稍候。',
    redlineTransferHuman: true,
    fallbackReply: '抱歉，这个问题我暂时还在学习中，您可以换一种说法提问，或点击下方按钮联系人工客服。',
    matchThreshold: 0.35,
    typingEffect: true,
    simulatedDelayMs: 600,
    ...overrides
  }
}

function qa(partial) {
  return {
    id: genId('qa'),
    category: '未分类',
    question: '',
    keywords: [],
    synonyms: [],
    answer: '',
    followUpQuestions: [],
    transferHuman: false,
    enabled: true,
    ...partial
  }
}

/* --------------------------- 模板一：客服助手 --------------------------- */

const CUSTOMER_SERVICE_QA = [
  qa({
    category: '残片分级',
    question: 'A、B、C 三级残片有什么区别？',
    keywords: ['分级', '等级', '区别', 'A级', 'B级', 'C级'],
    synonyms: ['三级有什么区别', '等级怎么分', 'A级和C级差在哪'],
    answer:
      '分级主要看三点：纹样完整度、色差、织造密度。\n\n- **A 级**：纹样最完整、色差小，适合做小件成品\n- **B 级**：局部跳线或轻微色差，性价比更高\n- **C 级**：残片感最明显，适合做拼贴创作\n\n每一片的具体情况以商品详情页的实拍图和瑕疵说明为准。',
    followUpQuestions: ['三级分别适合做什么成品？', '有跳线是不是次品？']
  }),
  qa({
    category: '残片分级',
    question: '三级分别适合做什么成品？',
    keywords: ['适合做', '成品', '挂饰', '杯垫', '卡套', '拼贴画', '能干嘛', '能做什么'],
    synonyms: ['A级能做什么', 'C级是不是只能拼贴', '残片能干嘛'],
    answer:
      '一般搭配如下：\n\n- A 级 → 挂饰、杯垫\n- B 级 → 杯垫、卡套\n- C 级 → 拼贴画\n\n香囊对残片大小要求更高，是否适配以具体款型说明为准。',
    followUpQuestions: ['香囊款能做吗？', '新手怕缝坏怎么办？']
  }),
  qa({
    category: '瑕疵与跳线',
    question: '有跳线是不是次品？',
    keywords: ['跳线', '线头', '次品', '织片不齐'],
    synonyms: ['跳线正常吗', '线头歪了算瑕疵吗', '织片不齐'],
    answer:
      '手工织造会出现轻微跳线和线头，属于**正常工艺痕迹**，不算瑕疵。\n\n判断标准是：不影响整体纹样识别、没有大面积断线、没有明显破洞。超出这个范围可以按瑕疵处理。',
    followUpQuestions: ['什么情况算瑕疵？', '收到货发现有瑕疵怎么办？']
  }),
  qa({
    category: '瑕疵与跳线',
    question: '什么情况算瑕疵？',
    keywords: ['瑕疵', '断线', '破洞', '污渍', '质量问题'],
    synonyms: ['瑕疵范围', '什么样的算质量问题'],
    answer:
      '以下情况可以认定为瑕疵：\n\n1. 大面积断线或破洞\n2. 纹样主体缺失\n3. 明显污渍无法去除\n4. 实际等级与描述不符\n\n以上任一项成立，请拍下实拍图联系我们处理。',
    followUpQuestions: ['收到货发现有瑕疵怎么办？']
  }),
  qa({
    category: '瑕疵与跳线',
    question: '收到货发现有瑕疵怎么办？',
    keywords: ['瑕疵', '收到', '破损', '处理'],
    synonyms: ['有问题找谁', '收到坏的怎么处理'],
    answer:
      '先拍照保存，然后联系人工客服，说明订单号和具体问题。客服核实后会给出处理方案。\n\n具体补偿方式由人工客服确认，我这边不做承诺。',
    transferHuman: true,
    followUpQuestions: ['什么情况算瑕疵？', '配件少了怎么办？']
  }),
  qa({
    category: 'DIY 制作',
    question: '新手怕缝坏怎么办？',
    keywords: ['新手', '缝坏', '手残', '做废'],
    synonyms: ['不会缝', '手残能做吗', '怕做废了'],
    answer:
      '材料包里有步骤卡，按顺序来基本不会废。\n\n建议先用 **B 级或 C 级**残片练手，缝错了可以拆开重来，织片本身比较耐折腾。',
    followUpQuestions: ['缝合具体怎么做？', '有制作教程视频吗？']
  }),
  qa({
    category: 'DIY 制作',
    question: '缝合具体怎么做？',
    keywords: ['缝合', '怎么缝', '教程', '针线', '平针'],
    synonyms: ['怎么缝', '缝合教程', '粘贴还是缝'],
    answer:
      '三步即可：\n\n1. 按底板轮廓把纹样摆好定位\n2. 用平针沿边缘缝合，针距保持均匀\n3. 收边，把线头藏在内侧\n\n全程不需要特殊工具，普通针线即可。详细图解见商品页的教程卡片。',
    followUpQuestions: ['新手怕缝坏怎么办？']
  }),
  qa({
    category: '配件',
    question: '配件少了怎么办？',
    keywords: ['配件', '少件', '缺少', '补发'],
    synonyms: ['少件', '缺配件', '没给够'],
    answer:
      '请先核对包装清单，确认确实缺少后联系人工客服，提供订单号与缺少的配件名称，客服会安排补发。\n\n补发时效待确认，以客服回复为准。',
    transferHuman: true
  }),
  qa({
    category: '配件',
    question: '配件发错了怎么办？',
    keywords: ['发错', '错发', '型号', '颜色不对'],
    synonyms: ['发错货', '颜色不对', '型号不对'],
    answer: '请拍照说明实际收到的配件，联系人工客服核实。错发件的处理方式由客服确认。',
    transferHuman: true
  }),
  qa({
    category: '产品与下单',
    question: '香囊款能做吗？',
    keywords: ['香囊', '款型'],
    synonyms: ['有没有香囊', '香囊什么时候上'],
    answer: '香囊对残片完整度和缝制工艺要求较高，是否开放以当前商品页在售款型为准。'
  }),
  qa({
    category: '产品与下单',
    question: '盲盒可以指定纹样吗？',
    keywords: ['指定', '选款', '随机', '定制'],
    synonyms: ['能不能选款', '想要某个图案', '指定纹样'],
    answer:
      '盲盒本身是随机款式，**不能指定**。\n\n虚拟拼贴里选的纹样是体验和偏好登记，不代表实际一定抽到。如果需要指定纹样，属于定制商品，要看是否有对应残片可供应。',
    followUpQuestions: ['定制款能退吗？', 'A、B、C 三级残片有什么区别？']
  }),
  qa({
    category: '产品与下单',
    question: '多久发货？',
    keywords: ['发货', '几天到', '什么时候发', '几天能发', '拍下', '时效'],
    synonyms: ['什么时候发', '几天到', '发货时间', '拍下几天能发'],
    answer: '下单后 48 小时内发出，节假日顺延。\n\n发货后可在订单页查看物流单号，偏远地区时效会多 1–2 天。'
  }),
  qa({
    category: '产品与下单',
    question: '可以退换吗？',
    keywords: ['退换', '退货', '七天无理由', '不喜欢', '能退', '退不'],
    synonyms: ['能退吗', '七天无理由', '不喜欢想退', '这个能退不'],
    answer:
      '退换条件以商品页公示的售后政策为准。\n\n需要办理时请联系人工客服，由客服核实订单情况后处理，我这边无法直接承诺退换结果。',
    transferHuman: true
  }),
  qa({
    category: '产品与下单',
    question: '定制款能退吗？',
    keywords: ['定制', '定做', '能退'],
    synonyms: ['定制的能退不', '做完不想要了'],
    answer: '定制类商品是否支持退换要以售后政策为准，具体请咨询人工客服。',
    transferHuman: true
  }),
  qa({
    category: '产品与下单',
    question: '有制作教程视频吗？',
    keywords: ['视频', '教程', '怎么学'],
    synonyms: ['有没有视频', '教程在哪看'],
    answer: '部分款型配有图文步骤卡，视频教程以商品页展示为准。',
    followUpQuestions: ['缝合具体怎么做？']
  })
]

/* ------------------------- 模板二：纹样文化讲解员 ------------------------- */

const CULTURE_QA = [
  qa({
    category: '基础认知',
    question: '什么是西兰卡普？',
    keywords: ['西兰卡普', '是什么', '土家织锦', '织锦'],
    synonyms: ['西兰卡普是什么', '土家族织锦是什么'],
    answer:
      '西兰卡普是**土家族的传统织锦**，土家语里“西兰”意为铺盖，“卡普”意为花，合起来就是“花铺盖”。\n\n它既是日常织物，也是土家族重要的婚俗与身份象征，2006 年列入第一批国家级非物质文化遗产名录。',
    followUpQuestions: ['西兰卡普的经典纹样有哪些？', '通经断纬是什么意思？']
  }),
  qa({
    category: '织造技法',
    question: '通经断纬是什么意思？',
    keywords: ['通经断纬', '技法', '经线', '纬线'],
    synonyms: ['什么是通经断纬', '通经断纬怎么织'],
    answer:
      '“通经”指经线从机头贯穿到机尾，全程连续不断；“断纬”指每一段纹样的纬线只在需要的区域内往复，不贯穿整个门幅。\n\n这样织出来的纹样正反两面都能看，边缘会留下细小的“锯齿”过渡，是西兰卡普最典型的辨识特征。',
    followUpQuestions: ['反面挑织是怎么做的？', '西兰卡普的经典纹样有哪些？']
  }),
  qa({
    category: '织造技法',
    question: '反面挑织是怎么做的？',
    keywords: ['反面挑织', '挑织', '反面', '织机'],
    synonyms: ['为什么要反面织', '挑织怎么操作'],
    answer:
      '织娘在织机的**背面**依纹样挑数纬线，正面看不到图案，全靠对纹样结构的记忆与数纱经验完成。\n\n这也是西兰卡普学习周期长的原因：一幅复杂纹样往往需要记几百组挑纱次序。',
    followUpQuestions: ['通经断纬是什么意思？']
  }),
  qa({
    category: '纹样寓意',
    question: '西兰卡普的经典纹样有哪些？',
    keywords: ['纹样', '经典', '四十八勾', '台台花', '阳雀花'],
    synonyms: ['有哪些图案', '经典图案', '四十八勾是什么'],
    answer:
      '常见经典纹样包括：\n\n- **四十八勾**：以勾连的几何骨架象征连绵不断，是最具代表性的骨架纹之一\n- **台台花**：层叠的台状结构，常见于被面主体\n- **阳雀花**：取材于阳雀鸟，寓意春讯与吉祥\n- **万字纹、椅子花**：多作边饰与骨架填充\n\n具体纹样释义与命名以项目组核实口径为准。',
    followUpQuestions: ['四十八勾有什么寓意？', '西兰卡普常用哪些颜色？']
  }),
  qa({
    category: '纹样寓意',
    question: '四十八勾有什么寓意？',
    keywords: ['四十八勾', '寓意', '勾'],
    synonyms: ['四十八勾象征什么'],
    answer:
      '四十八勾以连续勾连的几何骨架构成，民间多解读为**连绵不断、生生不息**，也常被视作对家族繁衍与生活绵长的祝愿。\n\n不同地区对同一纹样的解释存在差异，讲解时建议说明“常见解读”，避免绝对化表述。',
    followUpQuestions: ['西兰卡普的经典纹样有哪些？']
  }),
  qa({
    category: '材料与保养',
    question: '西兰卡普常用哪些颜色？',
    keywords: ['颜色', '配色', '色彩', '材料'],
    synonyms: ['为什么这么鲜艳', '用什么线织'],
    answer:
      '传统配色以**靛蓝、朱红、墨黑**为底，辅以黄、白、绿等亮色跳色，形成强烈的对比。\n\n经线多用棉线保证强度，纬线常用丝线或毛线来提升色彩饱和度与手感。',
    followUpQuestions: ['织片怎么保养？']
  }),
  qa({
    category: '材料与保养',
    question: '织片怎么保养？',
    keywords: ['保养', '清洗', '洗', '保存', '褪色'],
    synonyms: ['怎么洗', '会不会掉色', '怎么保存'],
    answer:
      '建议避免长时间暴晒，防止丝线褪色与脆化；清洁时用中性洗涤剂轻柔手洗，不要拧绞，平铺阴干。\n\n收纳时避免长期重压，可卷起存放并放置防虫用品。',
    followUpQuestions: ['西兰卡普常用哪些颜色？']
  })
]

/* ------------------------- 模板三：内部流程助手 ------------------------- */

const WORKFLOW_QA = [
  qa({
    category: '费用报销',
    question: '报销需要哪些材料？',
    keywords: ['报销', '材料', '发票', '流程'],
    synonyms: ['报销怎么弄', '报销要什么'],
    answer:
      '需要准备：发票原件或电子发票、消费明细、审批通过的单据编号。\n\n在「费用中心 → 新增报销」提交，金额超过 2000 元需部门负责人二次审批。',
    followUpQuestions: ['报销多久到账？']
  }),
  qa({
    category: '费用报销',
    question: '报销多久到账？',
    keywords: ['报销', '到账', '多久', '打款'],
    synonyms: ['报销什么时候到账'],
    answer: '审批通过后一般 3 个工作日内打款，遇月末结账顺延至次月首个工作日。'
  }),
  qa({
    category: '考勤请假',
    question: '年假怎么申请？',
    keywords: ['年假', '请假', '申请'],
    synonyms: ['怎么请年假', '年假流程'],
    answer: '在「考勤 → 请假」中选择年假类型，提前 3 个工作日提交，直属主管审批后生效。\n\n当年年假可延至次年 3 月底，逾期作废。',
    followUpQuestions: ['病假需要什么证明？']
  }),
  qa({
    category: '考勤请假',
    question: '病假需要什么证明？',
    keywords: ['病假', '证明', '医院'],
    synonyms: ['病假要病历吗'],
    answer: '连续病假 1 天以上需提供医院诊断证明或就诊记录，3 天以上需附病历复印件。',
    transferHuman: true
  }),
  qa({
    category: '办公协作',
    question: '怎么预订会议室？',
    keywords: ['会议室', '预订', '预约'],
    synonyms: ['会议室怎么约', '订会议室'],
    answer: '在「协作 → 会议室」选择时段与房间，10 人以上会议室需提前 1 天预订。\n\n超时 15 分钟未签到会自动释放。'
  }),
  qa({
    category: '办公协作',
    question: '电脑坏了找谁？',
    keywords: ['电脑', '报修', 'IT', '设备'],
    synonyms: ['电脑故障', '设备报修'],
    answer: '在「服务台 → IT 报修」提交工单，注明设备编号与故障现象，一般 4 小时内响应。',
    transferHuman: true
  })
]

/* ------------------------------ 组装 Agent ------------------------------ */

function makeAgent({ name, description, emoji, bgColor, category, config, status, daysAgo, publishNote }) {
  const base = Date.now() - daysAgo * 86400000
  const createdAt = new Date(base).toISOString()
  const updatedAt = new Date(base + 3600000).toISOString()
  const publishedAt = status === 'published' ? new Date(base + 7200000).toISOString() : null
  return {
    id: genId('agent'),
    name,
    description,
    avatar: { type: 'emoji', value: emoji, bgColor },
    category,
    status,
    hasUnpublishedChanges: false,
    version: status === 'published' ? 2 : 1,
    publishNote: publishNote || '',
    createdAt,
    updatedAt,
    publishedAt,
    draftConfig: deepClone(config),
    publishedConfig: status === 'published' ? deepClone(config) : null
  }
}

/** 生成一套全新的预置示例 Agent（每次调用 id 不同） */
export function buildPresetAgents() {
  return [
    makeAgent({
      name: '西兰卡普客服助手',
      description: '解答残片分级、跳线瑕疵、DIY 制作、配件补发与售后政策的常见咨询。',
      emoji: '🧵',
      bgColor: '#4E46E5',
      category: '客服助手',
      status: 'published',
      daysAgo: 3,
      publishNote: 'V1.1 补充残片分级与配件补发问答',
      config: createDefaultConfig({
        persona:
          '你是一名专业、耐心的西兰卡普盲盒在线客服，负责解答用户关于残片分级、瑕疵判定、DIY 制作、配件与售后的问题。回答必须严格依据知识库内容，不臆测、不承诺知识库以外的政策；涉及订单、退款、赔付等场景，主动引导转接人工客服。',
        replyStyle: 'friendly',
        openingRemark:
          '你好！我是西兰卡普客服助手。残片分级、跳线瑕疵、怎么缝、配件少了，都可以直接问我；需要人工核实的，我会帮你转接。',
        suggestedQuestions: [
          'A、B、C 三级残片有什么区别？',
          '有跳线是不是次品？',
          '新手怕缝坏怎么办？',
          '配件少了怎么办？',
          '盲盒可以指定纹样吗？',
          '可以退换吗？'
        ],
        qaList: CUSTOMER_SERVICE_QA,
        redlineKeywords: ['投诉', '举报', '赔偿', '赔付', '退款', '人工客服', '转人工', '差评'],
        redlineReply:
          '这个问题涉及订单与售后核实，我这边不能直接承诺结果。已为你优先转接人工客服，请稍候。',
        fallbackReply:
          '这个问题我暂时答不上来，建议联系人工客服进一步确认。你也可以换个说法再问我一次，比如“残片分级”“配件少了”“怎么缝”。',
        matchThreshold: 0.35,
        simulatedDelayMs: 600
      })
    }),
    makeAgent({
      name: '西兰卡普纹样讲解员',
      description: '讲清西兰卡普的来历、通经断纬与反面挑织技法，以及经典纹样背后的寓意。',
      emoji: '🪡',
      bgColor: '#B4462F',
      category: '知识问答',
      status: 'published',
      daysAgo: 5,
      publishNote: 'V1.0 首次发布',
      config: createDefaultConfig({
        persona:
          '你是一名温和细致的非遗讲解员，擅长把西兰卡普的织造技法与纹样寓意讲得通俗易懂。回答先给结论，再补背景；涉及纹样寓意时说明这是“常见解读”，不做绝对化断言。',
        replyStyle: 'professional',
        openingRemark:
          '你好，我是西兰卡普纹样讲解员。想听织造技法、纹样寓意，还是想知道怎么挑一片残片？',
        suggestedQuestions: [
          '什么是西兰卡普？',
          '通经断纬是什么意思？',
          '反面挑织是怎么做的？',
          '四十八勾有什么寓意？',
          '西兰卡普常用哪些颜色？'
        ],
        qaList: CULTURE_QA,
        redlineKeywords: ['投诉', '举报', '退款', '人工客服', '转人工'],
        redlineReply: '这个问题需要人工同事协助确认，已为你转接，请稍候。',
        fallbackReply:
          '这一点我暂时没有可靠的资料，不好随意作答。你可以问我“通经断纬”“四十八勾”或“怎么保养织片”。',
        matchThreshold: 0.32,
        simulatedDelayMs: 700
      })
    }),
    makeAgent({
      name: '内部流程小助手',
      description: '报销、请假、会议室、IT 报修的流程速查，回答以可执行步骤为主。',
      emoji: '⚡',
      bgColor: '#0EA5A5',
      category: '效率工具',
      status: 'draft',
      daysAgo: 1,
      config: createDefaultConfig({
        persona:
          '你是一名高效的内部流程助手，面向员工解答制度、流程与系统操作问题。回答以步骤化清单为主，优先给出可执行的动作和对应入口；涉及审批权限与金额的，提示以最新制度文件为准。',
        replyStyle: 'concise',
        openingRemark: '你好，报销、请假、会议室、IT 报修，直接问我就行。',
        suggestedQuestions: ['报销需要哪些材料？', '年假怎么申请？', '怎么预订会议室？', '电脑坏了找谁？'],
        qaList: WORKFLOW_QA,
        redlineKeywords: ['投诉', '举报', '仲裁', '劳动法'],
        redlineReply: '这类问题建议直接联系 HR 或法务同事，我这边先为你转接。',
        fallbackReply: '这个问题暂时没有收录，建议在服务台提交工单或咨询 HR。',
        matchThreshold: 0.35,
        simulatedDelayMs: 500
      })
    })
  ]
}
