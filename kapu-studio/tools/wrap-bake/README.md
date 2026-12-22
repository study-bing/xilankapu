# 贴合套件烘焙脚本（wrap-bake）

把「一张器物照片 + 哪一块能缝」烘焙成前台要用的**贴合套件**，输出到
`public/assets/products/wrap/<套件名>/`。前台 `src/engine/wrapKit.js` 读这套图，
把织片按 UV 场裹到器物表面，再乘回明暗、盖上配件叠层。

## 依赖

Python 3 + `numpy`、`scipy`、`Pillow`，仅制作素材时需要。`collection.py` 按项目根目录读取 `资料/拼接/图片1.png` 至 `图片9.png`，以及 `public/assets/game` 下的旧物照片和 `public/assets/products/云纹铃铛配件.png`。

## 怎么跑

```bash
cd kapu-studio/tools/wrap-bake
python collection.py
```

一次生成四款商品和五件旧物共用的八套图（小土豆戴帽和摘帽各一套）。重启或刷新本机网页后检查 2D、3D 和导出。旧版 `products.py` 和 `fix_alpha.py` 是旧图流程，不要接着运行，否则会覆盖新套件。更换构图时必须按新图重新标定，不能只替换底图。

## 输出文件

| 文件 | 作用 |
|---|---|
| `base.jpg` | 带原背景的产品照，包裹模式以它为坐标基准 |
| `paint.png` | 可缝区域遮罩：白 = 能缝，黑 = 不能缝 |
| `shade.png` | 明暗乘层（存的是 value / 1.25），把器物原有的光影乘回织片 |
| `depth.png` | 局部厚度，四款商品据此生成正反曲面和连接侧边 |
| `uv-u.png` / `uv-v.png` | 256² 粗网格的弧长 UV 场，R = 高字节、G = 低字节的 16 位值 |
| `alpha.png` | 主体轮廓，2D 画布和 3D 预览用它把白底裁掉 |
| `overlay.png` / `accessory.png` | 小羊的眼睛嘴绣线、可选围兜 |
| `reverse.png` / `finish.png` | 小土豆背面绒布 / 首饰分区材质（绿通道粗糙度、蓝通道金属度） |
| `meta.json` | 宽高、UV 范围、缝线轮廓、模型厚度、可选叠层与配件编号 |

## 前台怎么接

在 `src/data/platformSeed.js` 里给底板 / 模板加两个字段：

```js
wrapKit: 'sheep',                                  // 套件目录名
wrap: { center: { x, y }, extent: { width, height }, aspect }   // 可缝区域中心 / 外接框 / 图片宽高比（百分比）
```

没配 `wrapKit` 的底板照旧按方框工作，不会坏。

## 已知的坑

- 素材里那些「RGBA」PNG 的 alpha 几乎全不透明，背景其实是纯白，**必须自己做背景判定**，
  不能指望读 alpha。
- 小羊的毛簇、羊角和身体需分区；发簪和项链保留银托、镂空与配饰，不要把它们加入 `paint.png`。
- 前端画布使用百分比坐标，烘焙脚本中的轮廓使用参考图尺寸。小土豆的上下两片布共享纹样，缝线沿下方围兜走。
