# ui · 界面套件

画在画布上的小界面，不用网页的界面元素（微信小游戏没有 DOM）。方向只有一个：**状态 → 投影 → 元素树 → 画面清单**。
界面不直接改状态：点一下先变成输入事件，再走规则。

## 怎么用

```ts
import { createUI } from '<引擎根>/modules/ui/kit/src/index.ts';

const ui = createUI({
  design: { w: 480, h: 640 },                               // 按它排，再等比缩放、居中到实际画面
  project: (world) => ({ score: world.vars.score ?? 0 }),   // 投影：从状态里挑要显示的数
  hud: { kids: [{ kind: 'text', x: 20, y: 20, text: '得分 {score}', size: 22, color: '#fff' }] },
  pages: {
    menu: { kids: [{ id: 'start', kind: 'button', anchor: 'cc', x: 240, y: 430, text: '开始' }] },
    result: { kids: [{ kind: 'text', anchor: 'cc', x: 240, y: 230, text: '这一局得了 {score} 分' }] },
  },
});
world.use(ui);          // 挂上就把叠层接好了（world.overlay）
```

- **页面跟着流程走**：阶段名就是页面名。玩的时候没有同名页面，就什么都不盖。要自己控制：`ui.followFlow = false`，再用 `ui.show('菜单名')`、`ui.hide()`。
- **点击**：先问 `ui.hit(屏幕坐标)`，命中就发输入 `{ name: 'ui', data: { el: 元素名, phase: 'down' | 'up' } }`。规则听 `ui` 事件。按着的元素记得写 `ui.pressed = 元素名`（它画得淡一点），松开写回 `null`。输入驱动 `modules/input/browser` 已经这么做了。

## 元素

| kind | 是什么 | 自己写的 |
|---|---|---|
| （不写） | 方框：容器、面板、遮罩。写了颜色才看得见 | `fill`、`stroke`、`r`、`pad` |
| `text` | 一行字。`{名字}` 取投影里的数 | `text`、`size`、`color`、`align` |
| `button` | 一个方框加一行字。**必须有 `id`** | `text`、`size`、`fill`、`color`、`r` |
| `bar` | 条：当前值除以上限画多满 | `of`、`max`、`color`、`w`、`h` |
| `sprite` | 图集的一格 | `asset`、`frame`、`w`、`h` |
| `row` / `col` | 横着排 / 竖着排孩子 | `gap`、`pad`、`align` |

位置和大小：`x`、`y`、`w`、`h`。`anchor` 是「自己的哪个点对在 (x, y)」（`tl` 左上、`cc` 正中、`br` 右下……），不写是左上角。
没写大小的文字和按钮按内容估；估得不准就自己写 `w`。`show: '名字'`：投影里这个数为真才显示。

## 点击的规矩

从最上面往下找：先碰到的**看得见**的元素有名字就点中它；没名字的（遮罩、纯文字）会挡住下面的。看不见的容器不挡。哪里都没碰到，这一下交给场景。

## 限制

一行字、不换行；字宽是估的（汉字一个字号、别的 0.55 个）。投影变了才重排清单，但每帧都会重画一遍（小界面够用）。
