# 打击感配方（canvas 参数级）· App 独有素材

> minigame-develop-flow 专属。浓缩自 Resource/gamedev-agent-skills · game-feel + 产线实测（2026-11-17）。实现玩法反馈前先读。

## 事件反馈三件套（每个关键事件都要有，延迟 ≤3 帧）

| 事件 | 视觉 | 数值参数 |
|---|---|---|
| 得分/接住 | 目标物闪白 2 帧 + 飞出 4~6 个粒子（2px 方块，寿命 300ms） | 粒子速度 80~160px/s 随机方向 |
| 连击升级 | HUD 数字 scale 1.0→1.25→1.0（120ms）+ 变色 | 连击每 +5 换一档色（白→黄→橙） |
| 判负/受击 | **屏震 + 顿帧** + 全屏红晕 150ms | 见下 |

## 屏震（screen shake）

```js
// 震动强度 intensity(px) 递减；在 draw 前平移画布
shake = { t: 0, i: 0 };
function kick(intensity, ms) { shake.i = Math.max(shake.i, intensity); shake.t = Math.max(shake.t, ms); }
// 每帧：shake.t -= dtMs; if (shake.t > 0) ctx.translate((Math.random()*2-1)*shake.i, (Math.random()*2-1)*shake.i);
```
- 接住：kick(2, 90)；判负：kick(7, 260)；狂热启动：kick(4, 150)。
- **克制上限**：位移 ≤8px、时长 ≤300ms，叠 multiple kick 取最大不叠加。

## 顿帧（hit-stop）

- 判负瞬间冻结 90ms（只停 update，不停 render）；狂热启动冻结 60ms。
- 实现：`freezeMs > 0 ? (freezeMs -= dtMs, 跳过 update) : 正常更新`。

## 缓动与挤压拉伸

- 移动/缩放用 easeOutQuad：`1-(1-t)*(1-t)`；HUD 弹跳用 easeOutBack。
- 篮子接住瞬间 squash：scaleY 0.8→1.0（100ms）；蛇吃到：头部 scale 1.15→1.0（120ms）。

## 宽容设计（和手感直接相关）

- 判定框比视觉小 15%（圆碰撞半径 ×0.85）——「明明碰到了却没死」比「明明没碰到却死了」好一万倍。
- 输入无缓冲帧限制：keydown 集合每帧检查，动作在 update 内即刻响应。

## 反馈三档（按事件层级选档，OpenGame 22k★ 实测数值 · 2026-11-30 借鉴）

| 档 | 典型事件 | 震动 trauma | 顿帧 | 粒子 | 音频 |
|---|---|---|---|---|---|
| Small | 选格/悬停/轻步 | 0.08~0.18 | 无 | 0~4 | 脆瞬态 tick |
| Medium | 格挡/消除/普通命中 | 0.25~0.45 | 45~70ms | 6~12 | 闪光+定向火花+音高阶梯 |
| Heavy | Boss 破防/完美闪避/清场 | 0.55~0.85 | 80~120ms | 14~24 | 径向脉冲+短慢动作 |

- 震动 trauma=px 级映射到 kick()；**轻度事件永远不许压过关键瞬间**（用单一 feedback(档,位置) 入口驱动）。
- feel 常量（顿帧/震动/粒子/音量）集中在 config 一处，可一处调。

## hit-stop 三细则（2026-11-30 借鉴）

- **per-actor 顿帧**：只冻攻、受双方 45~110ms，受方必须有姿态反应（踉跄/击退/微抖）——禁止「只有打者冒粒子、挨打者僵立」；周围世界照常更新。
- **冻结帧输入缓冲**：冻结期间记下按键，解冻立即执行——连打不丢（补充上文的「输入无缓冲帧限制」：无限制≠丢弃）。
- **音频 ducking**：Boss 预警/关键提示发声时，环境音与普通命中降 -3~-6dB；音效分层合成（滤噪+共振衰减+瞬态），不用裸方波。

## 禁止

- 不用 setInterval 做动画；不做全屏模糊/大量 shadowBlur（性能陷阱）；屏震不叠加。
