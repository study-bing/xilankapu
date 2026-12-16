/**
 * 展厅分步讲解词（讲解员导览）。
 * 每厅若干 step：讲解员按顺序逐条讲，高亮对应热区；不点聊天框也能被带着走。
 * hotspotId 留空表示"整厅总览"；step 只在该厅内有效，换厅自动回到第 1 讲。
 * 语音文件按 `${hallId}-${index}.mp3` 放在 public/assets/guide/voices/，缺失时回退浏览器 TTS。
 */
export const GUIDE_SCRIPT = {
  history: [
    {
      hotspotId: '',
      title: '岁月织史厅',
      speech: '这一厅展示西兰卡普的来路：从土家人日常用的花铺盖，到 2006 年列入国家级非遗。墙上这条卷轴按年份把线索串起来。'
    },
    {
      hotspotId: 'HZ-H1',
      title: '织史卷轴',
      speech: '织史卷轴按年份串起十二条线索：被面、服饰、嫁妆和今天的文创。这里能看到织锦最早是家里天天盖、天天用的东西。'
    },
    {
      hotspotId: 'HZ-H2',
      title: '非遗光柱',
      speech: '非遗光柱标注 2006 年：西兰卡普织造技艺进入第一批国家级非物质文化遗产名录，这门手艺从此被正式保护和记录。'
    },
    {
      hotspotId: 'HZ-H3',
      title: '壁上织锦',
      speech: '壁上这幅是传统被面纹样。经线从头到尾不断，纬线只在局部往返成花，也就是下一厅要展开的通经断纬。'
    }
  ],
  craft: [
    {
      hotspotId: '',
      title: '通经技艺厅',
      speech: '这一厅走近织机。西兰卡普最特殊的地方是反面挑织：正面看着沉默，翻过来花才完整出现。'
    },
    {
      hotspotId: 'HZ-C1',
      title: '斜织机',
      speech: '中央是传统木质斜织机。织娘把腰和经线连在一起，力度压在身体上，一幅锦往往要坐很多天。'
    },
    {
      hotspotId: 'HZ-C2',
      title: '彩丝经纬',
      speech: '左侧是经纬丝线。传统用色讲究对比：深红、靛蓝、明黄、墨绿常并排，颜色服帖了纹样才跳得出来。'
    },
    {
      hotspotId: 'HZ-C3',
      title: '技法灯箱',
      speech: '右侧灯箱把通经断纬、反面挑织分成几步拆开：哪一段要成花，色纬就在哪一段往返，其余仍是底经。'
    }
  ],
  patterns: [
    {
      hotspotId: '',
      title: '纹样寓意厅',
      speech: '这一厅看纹样和它的寓意：先看寓意长卷，再看十五种原纹样，最后看残片被重新拼起来的样子。'
    },
    {
      hotspotId: 'HZ-P1',
      title: '寓意长卷',
      speech: '寓意长卷把纹样和说法对应起来：台台虎护佑，凤穿牡丹祝福，阳雀花报春。纹样不是装饰，是把愿望织进布里。'
    },
    {
      hotspotId: 'HZ-P2',
      title: '原纹样',
      speech: '左侧是十五种原纹样，等级不同、可用范围不同。点开任一纹样，能看到尺寸、适合的残片等级和说明。'
    },
    {
      hotspotId: 'HZ-P3',
      title: '拼接纹样',
      speech: '右下是拼接后的效果：不完整的残片在底板上重新组织成画面，后面定制工坊和重生挑战做的就是这件事。'
    }
  ],
  products: [
    {
      hotspotId: '',
      title: '锦物定制厅',
      speech: '这一厅把成品陈列和可以当场改纹样的小件放在一面墙上：左边是做好的锦物，右边是定制台。'
    },
    {
      hotspotId: 'HZ-D1',
      title: '锦物展柜',
      speech: '展柜里是香囊、杯垫、卡套等小件，纹样来自不同等级的残片。A 级完整，B 级保留手工起伏，C 级多用于拼贴画。'
    },
    {
      hotspotId: 'HZ-D2',
      title: '定制台',
      speech: '定制台对应后面的工坊：先选底板，再选残片等级和配件，织片贴合在面料拼接区上，最后可导出预览图留档。'
    }
  ],
  interactive: [
    {
      hotspotId: '',
      title: '织趣礼遇厅',
      speech: '这一厅做互动：完成纹样拼图或答对织造问答，可以领取展厅礼遇券；残片也可以在这里进入重生挑战。'
    },
    {
      hotspotId: 'HZ-I1',
      title: '纹样拼图',
      speech: '中间是纹样拼图，把打散的织片放回正确位置，完成后即可领取互动券，规则以厅内公示为准。'
    },
    {
      hotspotId: 'HZ-I2',
      title: '礼遇兑换',
      speech: '右侧是礼遇兑换台，凭拼图或问答获得的券号，兑换展厅准备的织锦小礼。'
    },
    {
      hotspotId: 'HZ-I3',
      title: '残片重生',
      speech: '左下角通向残片重生挑战：从退下来的纹样里抽一块，为它找一件旧物重新组合，把不完整再接成一幅。'
    }
  ]
}

export function scriptForHall(hallId) {
  return GUIDE_SCRIPT[hallId] || []
}
