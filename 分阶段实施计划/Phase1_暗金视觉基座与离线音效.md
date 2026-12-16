# Phase 1：暗金博物馆视觉基座、离线声景引擎与样式规范

> **建议运行模型**：`GLM 5.4 (0.80x)` 或 `Kimi K3.1 Pro (0.95x)`（本阶段定调全站审美，建议用主力旗舰）
> **工作目录**：`/Users/a1234/Desktop/展厅/西兰卡普/kapu-studio`
> **总设计参考**：`../西兰卡普_暗金博物馆3D重设计方案_V2.0.md`（仅作背景参考，**严禁提前实现 Phase 2~5 的任何页面**）

---

## ⚠️ 严格执行纪律（必读）

1. **本轮只完成 Phase 1 的内容，做完立即停止并汇报**，严禁顺手修改大屏 `HallStage`、五大展区、DIY 工坊或重生挑战页面。
2. **零外网依赖**：本项目运行在纯离线展厅一体机，**禁止引入任何外部 CDN 字体、外部图片或在线音频链接**。
3. **严禁破坏后台与智能体工坊**：`[data-theme='admin']`、`[data-theme='studio']` 以及 `src/views/admin/*`、`src/stores/*`、`src/engine/platformRepository.js` 保持原样不动。
4. 完成后必须执行 `npm run check:style` 和 `npm run build`，确保零报错通过。

---

## 本阶段目标与任务清单

### 1. 安装本地 3D 依赖（为后续阶段铺路）
- 在 `kapu-studio` 中本地安装 `three`（仅安装依赖并确认 `package.json` 记录，本阶段暂不写业务 3D 场景）。

### 2. 重构门户端「暗金博物馆」设计令牌（`src/styles/tokens.css` & `src/styles/portal/base.css`）
- 仅修改 `[data-theme='portal']` 作用域下的样式令牌与基础样式：
  - **玄墨底色**：`--m-bg: #0b0a09`、`--m-bg-deep: #14110e`
  - **黑曜石毛玻璃**：`--m-glass: rgba(18, 15, 13, 0.78)`、`--m-glass-strong: rgba(14, 12, 10, 0.90)`、`--m-blur: blur(22px) saturate(140%)`
  - **展柜深绒面**：`--m-surface: #191512`、`--m-surface-2: #221c17`
  - **鎏金主高亮**：`--m-gold: #d9b26f`、`--m-gold-light: #f5dfa9`、`--m-gold-deep: #8f6830`、`--m-gold-line: rgba(217, 178, 111, 0.28)`
  - **土家朱砂红**：`--m-crimson: #a62c3b`、`--m-crimson-bright: #c93b4d`
  - **武陵青黛色**：`--m-indigo: #234b52`
  - **宣纸暖白字**：`--m-ink-1: #f4ede1`、`--m-ink-2: #c8beb0`、`--m-ink-3: #8e8477`
  - 兼容映射原有 `--p-bg` / `--p-surface` / `--p-text` / `--p-primary` / `--p-accent` 变量，确保旧组件过渡期不出现白字白底或黑字黑底。
- 在 `src/styles/portal/base.css` 中建立公共暗金组件基础类：
  - 暗金滚动条（细金条）
  - 展柜顶光灯锥工具类（`.museum-spotlight`）
  - 动态香槟金高光扫过动效（`.gold-sheen`）
  - 暗金主/次按钮规范（`.m-btn-primary` 朱砂鎏金、`.m-btn-gold` 鎏金描边、`.m-btn-ghost` 黑曜石玻璃）
  - 硬件降级模式开关支持（当 `document.documentElement.dataset.liteFx === '1'` 时关闭重毛玻璃与高耗粒子动画）。

### 3. 创建公共「暗金回纹角标与展柜框」轻量组件
- 新建 `src/components/hall/MuseumFrame.vue`：
  - 封装双层鎏金细框 + 四角西兰卡普几何回纹 SVG 装饰 + 顶部柔和聚光灯晕，供后续所有弹窗、3D 展台、卡片复用。

### 4. 升级纯离线双轨声景引擎（`src/engine/soundEngine.js`）
- 保留 `src/engine/bgmEngine.js` 对外兼容，在其基础上新增或升级 `src/engine/soundEngine.js`（纯 Web Audio API，零外部音频文件也能 100% 离线发声）：
  - **氛围 BGM**：舒缓五声音阶古筝泛音 + 温暖低频 Pad（受 `settings.music` 控制，首次交互柔和淡入）。
  - **微交互 SFX 方法集合**（受静音开关控制，音量克制高级不刺耳）：
    - `playHover()`：极轻丝弦拨动气音
    - `playOpen()`：温润展柜滑开/玉磬轻音
    - `playClose()`：柔和收合气音
    - `playShuttle()`：木质织机梭子滑过声
    - `playUnbox()`：锦匣开启 + 金光泛音和弦
    - `playStitch()`：针线穿布短促轻响
    - `playSuccess()`：清越编钟/古筝琶音

### 5. 补齐程序化 3D 织物法线贴图工具
- 新建 `src/engine/weaveTexture.js`：
  - 使用离屏 `<canvas>` 纯本地程序化生成无缝平铺的 **织锦经纬凹凸法线图（Normal/Bump Texture）** 与 **粗糙度贴图**，返回可复用的 `THREE.CanvasTexture`（零外部图片依赖，秒开）。

---

## ✅ 本阶段验收标准

1. `npm run check:style` 与 `npm run build` 全部通过，无报错。
2. 打开 `/admin` 后台和 `/studio` 页面，视觉样式完全未受影响。
3. 打开 `/portal` 页面，控制台无报错，音频引擎各方法可在控制台/交互中正常发声且可静音。
4. 明确列出本阶段新建/修改的文件清单后停止，等待进入 Phase 2。
