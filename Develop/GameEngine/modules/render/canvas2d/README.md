# canvas2d · Canvas 2D 后端

2D 的默认后端：浏览器自带的画布，零依赖。只管画，不碰状态——这里出什么错，世界都不会算得不一样。

## 怎么用

```ts
import { createCanvasBackend } from '<引擎根>/modules/render/canvas2d/src/index.ts';

const backend = createCanvasBackend(canvas, { background: '#1b2430', onWarn: (m) => void world.log.warn('画面', m) });
backend.add('hero', { img });                       // 单图
backend.add('blob', { img, cols: 4, rows: 2 });     // 图集：帧从左到右、从上到下数
world.backend = backend;
```

之后每帧 `world.render()`：画面函数收清单 → 后端画。场景画一次，叠层（界面）用屏幕坐标再画一次。

## 画得了什么

| 清单里写什么 | 画出来 |
|---|---|
| `rect` | 方框。`fill` 填、`stroke` 描、`r` 是圆角 |
| `circle` | 圆，`r` 是半径 |
| `line` | 从 (x, y) 到 (x2, y2) 的线，`w` 是线宽 |
| `text` | 文字。`size` 字号、`align` 对齐、`fill` 颜色。竖直方向总以 y 为中心 |
| `sprite` | `asset` 是登记的图名，`frame` 是图集第几格；`flip` 翻转、`alpha` 透明、`scale` 缩放 |
| `mesh` | 画不了（3D）：画一个带对角线的方块占位，并出一条警告 |

## 限制

- 透视相机画不了，会出一条警告、这一帧不画。3D 要挂 3D 的后端。
- 没登记的图：画一个洋红色的占位方块，一张图只警告一次。
- 精灵上千个会吃力（一般 2D 小游戏够用）。要更快、要着色器效果，得另写 WebGL 后端。
- 只认「画布的 2D 环境」这一个接口，浏览器的和微信小游戏的一样用；触摸事件在微信里要换成它自己的事件（平台适配还没做）。

## 改哪里

全在 `src/index.ts`。画法变了就补一条测试到 `tests/`：假画布记下每一次调用，断言调用的顺序和参数。
