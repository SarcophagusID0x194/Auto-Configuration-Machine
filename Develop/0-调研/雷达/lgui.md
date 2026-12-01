# 雷达 · LGUI（LumioGames/LGUI，AI Agent 用的游戏 UI 框架）

- 状态：范式参照（不入库实体；不进我们的赛道，但三条可抄）
- 2026-11-26 调研（厂长发小红书帖）。github.com/LumioGames/LGUI · 167★ · v0.6.0 · JS/TS · Node≥24 · 2026-10-16 建、11-19 仍在推 · 演示 lumiogames.github.io/LGUI
- 一句话：**在浏览器里做游戏界面，不装引擎**——界面用 FairyGUI 格式放 `ui/`，代码 TypeScript 按 MVC 只调 `lgui` 接口，`lgui check` 查规范（报错带文件行号错误码改法）、`lgui verify` 浏览器截图验收；上线 `lgui unity export` 同一份界面导 Unity，引擎差异走后端适配层（现=网页+Unity 两后端）。横竖屏同一份 ui/ 自动换版。
- 许可：PolyForm Shield 1.0.0 + Additional Permission（source-available 非 OSI，禁竞品条款）——仅记事实不作闸。
- 分发形态：Claude Code/Codex 插件 + Agent Plugins 1.0.0，README 里直接写一段「给 AI Agent」的安装指令——与我们技能随岗位走、任务书写给岗位看同构。

## 与我们产线的同构点（为什么值得看）

| LGUI | 我们 |
|---|---|
| 浏览器先行、Agent 自做自验（check/verify 截图） | 产线验收闸/autoplay 同思想 |
| 代码只认 lgui 接口，引擎=后端适配层 | 「渲染层唯一三方且必须可替换」同款 |
| 界面=数据格式（FairyGUI XML） | 「规则全是数据」同款 |

## 可抄三条

1. **验收闭环形态**：`lgui check`（错误码+行号+改法）与 `lgui verify`（截图判收）两条命令的反馈格式——我们 UI 闸/对象入口闸的报错文案与截图判收可以照这个标准补
2. **界面层格式选型参考**：框架附录 C 定了「界面单独一层」；FairyGUI 格式（组件/适配器生态成熟）是界面描述格式的候选参照
3. **评论区教训（最值钱）**：小红书用户实测原型图 vs Unity 实机差很多——选中高光、边缘高光、角装饰、背景图全丢，「跳过切图光写 DOM」；高赞回复：**选中高光/角装饰不是美术洁癖，是点下去有没有反应，省了这个玩家先骂手感**。→ AI 拼 UI 的典型缺陷=丢交互反馈件，应进我们 UI 验收清单作硬项：**按下/选中/禁用三态 + 边角装饰件 + 背景件齐全才算过**（autoplay/试玩员协议补一条）

## 不对口处

- 导出靶=Unity/网页 DOM；我们靶=js/ts 游戏工程+Canvas 内绘 UI，不走 DOM
- 我们不接它本体，只取范式与教训
