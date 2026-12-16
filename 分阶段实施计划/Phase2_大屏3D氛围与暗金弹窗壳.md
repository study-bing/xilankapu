# Phase 2：大屏 3D 氛围增强与全套暗金弹窗外壳重构

> **建议运行模型**：`GLM 5.4 (0.80x)` 或 `Kimi K3.1 Pro (0.95x)`
> **前置条件**：Phase 1 已完成并构建通过。
> **工作目录**：`/Users/a1234/Desktop/展厅/西兰卡普/kapu-studio`

---

## ⚠️ 严格执行纪律（必读）

1. **本轮只改造大屏氛围层 + 全局顶栏/底栏/迎宾门 + 全局弹窗外壳**。
2. **严禁修改** 五大展区内部业务视图（`HistoryView` / `CraftView` / `PatternGalleryView` / `ProductShowcaseView` / `InteractiveHubView`）、DIY 工坊和重生挑战页（留给 Phase 3~5）。
3. **保留现有 5 张大屏底图**（`public/assets/halls/*.png`），不得替换底图路径或破坏后台配置的 `hotspots` 坐标数据。
4. 完成后必须执行 `npm run check:style` 和 `npm run build`，确认无误后停止并汇报。

---

## 本阶段目标与任务清单

### 1. 迎宾序幕重做（`src/components/hall/WelcomeGate.vue`）
- 暗墨幕布上使用轻量 Canvas / WebGL 绘制 **流动的鎏金与朱砂丝线经纬网**，中央呈现博物馆鎏金印章、后台配置的展厅主副标题。
- 主按钮「推开织锦之门」：点击播放 `soundEngine.playUnbox()` + `playShuttle()`，触发 **丝绸帷幕向两侧拉开**（`1.1s`）的平滑转场后进入大屏。
- 右上角提供「直接入馆」极速跳过按钮。

### 2. 大屏 3D 氛围层与热点重做（`src/components/hall/HallStage.vue` + 新建 `src/components/hall/HallParticles3D.vue`）
- **保留底图与拖拽/视差基础**，升级为三层沉浸式体验：
  1. **微 3D 透视视差**：鼠标移动时（非触屏），舞台产生轻微 `perspective(1400px)` 立体倾斜（限制 `±1.5°` 内防眩晕）。
  2. **Three.js 透明粒子层（`HallParticles3D.vue`）**：按当前 `hallKey` 呈现差异化氛围粒子（历史区暖金浮尘、技艺区彩丝微光、纹样区旋转星芒、产品区柔光、互动区朱砂金粉）；**当有弹窗打开或开启 `liteFx` 时自动暂停 `requestAnimationFrame`，关闭弹窗恢复，组件卸载彻底 `dispose()`**。
  3. **3D 光柱 + 悬浮黑曜石铭牌热点**：替代原有普通热点按钮，包含地面呼吸光环、垂直淡金光柱、悬停上浮的黑曜石金边标签（悬停触发 `soundEngine.playHover()`）。
  4. **镜头推近联动**：当某个热点被点击打开弹窗时，大屏舞台平滑执行 `scale(1.06)` 镜头微推近 + 柔和暗角虚化，关闭弹窗丝滑回弹。

### 3. 顶栏与底部导航坞重构（`HallTopBar.vue`、`HallDock.vue`、`HallView.vue`、`src/styles/portal/hall.css`）
- **极简悬浮顶栏**：左侧馆徽 + 展厅编号与名称（如 `HALL 01 · 历史文化`）；右侧黑曜石玻璃胶囊按钮组（全馆导览图、礼遇券匣、BGM/音效开关、性能降级开关、定制工坊直达、后台管理）。
- **底部悬浮药丸 Dock**：黑曜石毛玻璃 + 鎏金激活光条，展示后台启用的五大展区，切换展厅时触发 `playShuttle()` 与 **经纬光幕丝绸扫屏转场**（`550ms`）。
- 同步优化 `DocentGuide.vue`（AI 导览浮窗）以及展厅态下的 `ChatWidget.vue`（`src/styles/portal/chat.css` 的 `.cw-root.is-guide`）为暗金博物馆黑曜石磨砂质感，确保右下角所有浮窗与大屏完全统一、无浅白底残留。

### 4. 重构全局暗金弹窗外壳与附属浮层
- **`HallArchiveModal.vue`（全屏沉浸展柜弹窗）**：
  - 占据 `92vw × 88vh`（最大 `1560×920`），黑曜石深透毛玻璃 + `MuseumFrame` 鎏金回纹四角 + 顶部暖金聚光灯晕 + 优雅关闭键（支持 `ESC` 和遮罩关闭），打开/关闭触发 `playOpen()` / `playClose()`。
- **`HallMapModal.vue`（全馆暗金全息导览图）**：
  - 黑曜石弹窗内展示 `hall-map.png` 配合发光路径点位、当前所在展厅脉冲光环、各馆简介与一键传送。
- **`MyCouponsModal.vue`（暗金礼遇券匣）**：
  - 将已领取的演示优惠券重做为 **烫金黑卡 / 朱砂锦笺** 票面样式（含半圆撕口、清晰标注“演示礼遇券”、门槛与有效期），空状态引导去互动区。
- **30 秒定时活动弹窗（检查 `PortalShell.vue` 或 `HallView.vue` 中的活动弹窗实现）**：
  - 统一改造为暗金仪式浮层，严格保留后台配置的延迟秒数、防游戏打断和单会话不重复弹出逻辑。

---

## ✅ 本阶段验收标准

1. `npm run check:style` 与 `npm run build` 通过。
2. 在 `1920×1080` 与 `1440×900` 下：迎宾门、5 个大屏的 3D 粒子/光柱热点、切换转场、顶栏/底栏、全馆地图、礼遇券匣与展柜弹窗外壳视觉高度统一，无浅白底违和感。
3. 打开弹窗时底层 3D 粒子循环正确暂停，关闭后恢复，无控制台报错或内存泄漏。
4. 汇报本阶段修改清单后停止，等待进入 Phase 3。
