# UI·HUD 维配方（App 独有素材）

> minigame-develop-flow 专属。HUD 与菜单归**表现层**（code-framework.md：MVVM——逻辑改状态投影，HUD 订阅呈现）；
> **默认以 canvas2d 兜底后端绘制**（不建 DOM 节点，见 canvas-craft.md）；GPU 后端（gles3/webgpu）下由后端等价绘制。
> 确需复杂排版才用 DOM 层，且必须在交付说明注明「仅浏览器版」。

## Canvas HUD 标准件（按 GDD 挑用）

- 顶栏：分数左上 / 目标或时间中上 / 最高右上；`ctx.font='700 20px monospace'`；文字加 1px 黑描边（strokeText）或 2px 阴影保可读。
- 进度/血条：双层 `fillRect`——底槽（暗色 `roundRect`）+ 值条（宽 = W×progress）；显示值每帧向真值靠拢 15% 做缓动。
- 连击/浮字：数组 `{x, y, text, life}`，上飘 40px + 淡出，寿命 0.8s；字号随 combo 阶梯放大。
- 狂热/能量条：屏幕下沿通栏；满时整条呼吸（alpha = 0.7~1.0 正弦）。
- 结算卡（over 态）：半透明黑底盖全屏（alpha 0.6）+ 居中三行（SCORE / BEST / 提示）；BEST 存 localStorage 单键。

## 文本与数字

- 中文：`ctx.font='14px "PingFang SC","Microsoft YaHei",sans-serif'`；标题字 700 加粗。
- 分数翻滚：显示分每帧向真实分靠拢（差值 ×0.2 向上取整）——数字有跳动感。
- 禁止 emoji 当图标；图标用代码画（圆 + 三角 + 线，15 行内）。

## 竞技类版式（横版/对战/竞速——来源：运输船 CF3D 分析提炼 2026-11-17）

- 四角分工：关键目标（比分/倒计时）中上、地图或雷达左上、事件流（击杀/连击 feed）右上、生命护甲等 vitals 左下——各占一角，不侵入中央玩法区。
- 排版语言：窄体大数字（40px 级，`Arial Narrow/Impact` 栈）+ 斜切面板（canvas 画平行四边形/斜角矩形），关键行 2px 强调描边；己方数据高亮。
- 事件流动效：右滑入 0.18s ease-out，同屏 ≤4 条、最旧淡出；己方事件加边框高亮。

## 布局网格与触屏

- 安全区 8px 边距；HUD 贴四角与顶栏，不侵入中央玩法区。
- 触屏热区 ≥44×44px；虚拟按钮画半透明圆角矩形（常态 alpha 0.25 / 按下 0.5），命中检测映射动作。
- 开始/重开：整屏可点（不只按钮），配「点击或按任意键」提示，0.5s 周期闪烁（alpha = 0.5 + 0.5×sin）。

## DOM 层（可选，浏览器版专用）

- 只在需要复杂排版（表格/长文换行/滚动列表）时用：canvas 上叠 `position:fixed; inset:0; pointer-events:none` 的容器，按钮单独 `pointer-events:auto`。
- 配色一律从 GAME_CONFIG.palette 注入 CSS 变量，不在 CSS 里写死色值。
