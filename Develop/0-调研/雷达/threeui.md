# 雷达 · ThreeUI Community（MengTo/threeui，Three.js 网页视觉组件库）

- 状态：登记不下载（**想收，走取料线挖单件**）。定位=**游戏外围网页+游戏内视觉镶件的现成料库**——不是游戏 UI 框架（那是 LGUI 的位），是给网站做 3D 视觉的组件目录；我们做游戏时用它做**落地页、炫光按钮、背景特效、加载器**。
- 2026-12-19 核实：github.com/MengTo/threeui · **7,831★** · MIT · HTML/TS · 2026-08-21 建、2026-11-17 仍在推；作者 Meng To（Design+Code 主理人，设计工具圈头部 KOL）；官网 threeui.com（日均访问约 9 万，自报口径）；npm 包 `@designcodeio/threeui`（Community 部分 MIT 全开源，Pro/Beta 付费走 OAuth CLI 不公开）。

## 它是什么（README+目录核实）

React 组件目录应用 + npm 包：**50 个 Community 父组件、141 个免费变体、23 个单件**，每个组件=一个可调参的实时 Three.js/WebGL/Canvas2D 场景，目录页带 live 渲染器、变体/控件选择器、源码 tab。**源码全部公开**（`src/shaders/<分类>/<组件>`）。

| 类别 | 数量（含变体） | 典型件 |
|---|---|---|
| Backgrounds | 29 | 星门 star-portal、传送门 portal-field、warp-field、能量球、粒子场、CRT/终端/蓝屏、halftone 流、constellation-field |
| Buttons | 20 | ignition/plasma/tactile/thinking 按钮、liquid-metal-button、generative-tree、水火雷元素按钮 |
| Three.js | 20 | 日式塔 japanese-tower、锦鲤 koi-studies、temple-night、globe、orbital-sphere、织布 woven-cloth、character-carousel |
| Text Animation | 14 | 文字涡旋、粒子 wordmark、元素系文字动效 |
| UI Elements / Sections / CSS | 16 | uplink-loader 加载器、spark-badge 徽章、dot-matrix、拟物开关 skeuomorphic-toggle、CTA 段 |
| Hero / Landing Pages | 5 | **整页成品**：Kage 日式庭园夜游（14 层 WebP+Three.js+导航滚动叙事）、Sylva 苔藓活世界、书架/畅销书橱窗 |

## 做游戏可以用它做什么（四条用法）

1. **游戏外围网页（最对口）**：上线宣传落地页/试玩页/下载页——Kage、Sylva 这类整页件就是现成模板（滚动叙事+3D 场景+响应式），改文案换皮即用；比从零写落地页省一个岗位的活。
2. **游戏内 UI 镶件**：炫光按钮（ignition/plasma/liquid-metal）、加载转场（uplink-loader）、成就徽章（spark-badge）、点阵计分牌（dot-matrix）、拟物开关——挖出 WebGL/Canvas2D 内核，剥掉 React 壳接进我们 vanilla Three.js 游戏。
3. **场景装饰与特效素材**：背景 shader（星门/传送门/warp/粒子）改造成游戏背景层、过场动画、技能特效；koi/日式塔/temple-night 拆出场景件做法。
4. **Shader 学习库**：141 变体 × 每件带可调 controls（颜色/字号/字重/字体），等于一份带交互调参的实时 shader 教科书，源码可 diff。

## 与产线的关系

- **取料线正靶**：登记不下载，真要做落地页/某颗按钮时从 repo 挖单件源码（MIT 可商用），「同图同参=可复现」同向。
- **与 LGUI 互补不重叠**：LGUI=游戏 HUD 布局框架（AI 拼界面+截图验收）；ThreeUI=网页 3D 视觉件（血条/背包/对话框它没有）。
- **边界**：React 壳要剥（我们是 Vite+TS vanilla Three.js）；组件散用 r128–r165 多版本 Three.js，抄 shader 核心不搬版本；Pro/Beta 件不在开源范围，Community 50 件已是全部可收面。

## 冷水/边界

- 它是**网站视觉库**不是游戏框架：没有游戏 HUD、没有游戏循环集成，一切件都要二次改造才能进游戏。
- 整页件（Kage 等）内嵌自有导航/滚动叙事结构，直接嵌游戏页反而重，适合当**落地页模板**而非游戏内页。
- 商业模式=freemium（Community 开源 + Pro 订阅 + 赞助位），维护方是商业团队，开源部分更新节奏跟随其商业主线。

## 若厂长点头要收

登记即可，不接壳不 npm install。一步动作：等某单真需要落地页或某类特效时，走取料线从 `src/shaders/` 挖对应单件（连同其 controls 参数表），剥 React 壳出 vanilla 版，把用法写半页卡入 游戏技能库——那才是入库形态。优先候选：ignition-button（游戏开始按钮）、uplink-loader（加载转场）、Kage（上线落地页模板）。
