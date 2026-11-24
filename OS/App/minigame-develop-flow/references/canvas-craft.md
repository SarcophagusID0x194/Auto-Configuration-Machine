# 单文件 canvas 工艺注记 · App 独有素材

> minigame-develop-flow 专属。写 src/index.html 前先读——结构、常量、稳健性三件事的既定做法。

## 文件骨架（既定结构，照此组织）

```
<!DOCTYPE html><html><head><meta charset>… <style>body{margin:0;background:#…;display:grid;place-items:center}canvas{image-rendering:pixelated}</style></head>
<body><canvas id=cv width=480 height=560></canvas><script>
const GAME_CONFIG = {…全部可调数值…};        ← 字样 GAME_CONFIG 必须存在（整合台校验点）
window.__ASSETS__ = null;                    ← 原样占位行必须保留（整合台替换点）；取图一律 __ASSETS__['apple.png']
…状态机 + 主循环 + 渲染…
</script></body></html>
```

## 状态机（单局生命周期固定三态）

`state ∈ {ready, playing, over}`：ready=标题+按键开始；playing=主循环；over=结算页（SCORE/BEST/重开键）。
- 状态切换只由事件驱动（keydown/点击），update 内不跨态。
- over 页展示本局得分 + localStorage 最高分（一个键，如 `xxx_best`）+ 「按任意键重开」。

## 主循环（帧率无关）

```js
let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05); last = now;   // dt 上限 50ms 防切页跳变
  update(dt); draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
```
- 失焦自动暂停：`document.addEventListener('visibilitychange', …)` + `blur` → state 保持但冻结 update，回焦显示「按 P 继续」。

## 分辨率与缩放

- 画布固定内部分辨率（蛇 480×480、接宝 480×560），CSS 缩放适配窗口（`max-width:min(96vw, …)` 保持整数倍优先）。
- 像素风开 `image-rendering:pixelated`；逻辑坐标一律用画布内部坐标。

## 输入

- 键盘：`keys` Set（keydown add / keyup delete），update 每帧读集合——支持按住；防默认滚动（方向键/空格 preventDefault）。
- 鼠标/触屏：mousemove 直接映射目标 x；触屏 touchmove 同理；开始/重开支持点击。

## 稳健性

- update 外层 try/catch（异常冻结在当前帧，不刷屏不黑屏）；所有可调数值只进 GAME_CONFIG，不在逻辑里散落魔法数。
- 绘制 <200 图元/帧；粒子池上限 64。

## 平台前向兼容（浏览器现在 · 微信小游戏未来，2026-11-17 拍板）

- 语言只 JavaScript，运行目标浏览器；写法上**默认只依赖 canvas 2D + WebAudio**，为将来搬进微信小游戏容器留门。
- 三条纪律：不碰 DOM 布局（HUD 画进 canvas，见 ui-hud.md）；存储经 `save/load` 两个小函数收口（微信换 `wx.setStorageSync` 只改这两处）；不 import 外部模块（单文件内联）。
- 图片与音乐一律代码生成（art-canvas.md / audio-recipe 配方）——零资产文件本身就是最好的可移植性。
