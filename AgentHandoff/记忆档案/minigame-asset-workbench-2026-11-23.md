---
name: minigame-asset-workbench-2026-11-23
description: 小游戏开发流 2026-11-23 资源对象工作台（资源台四栏：清单/渲染/用料/AI 确认环）+
  对象入口闸（美术步收尾自动修已知写法、开浏览器逐件验「自己能画出自己」）+ 资源对象修改单（只许改选中的对象夹，重启控制台后生效）；含诊断 AI
  生成代码与测 AI 接口的教训
metadata:
  node_type: memory
  type: project
  originSessionId: sess_e7a81fc8-7fe4-4674-99d0-c7e2341ef585
---

事实真源：`Develop/App/minigame-develop-flow/DevLog/2026-11-23-资源对象工作台与对象入口闸.md`。

**资源对象工作台**（厂长「资源台还要有一层：游戏中使用的资源对象——左成型物品分组 / 中渲染效果 / 右基础资源 / 最右 AI 修改」）：资源台「资源对象」页签 = 四栏，代码在 `Shell/console/web/console.js` 的 `rsWorkbench` / `rsChat` / `rsShell` / `rsInlinePage`。**不加后端接口**（对象清单 `/api/playground-assets`、文件 `/api/run-file`、截帧 `/api/playground-frame`、理解单与改单走调改台同两个端点）——改静态文件即时生效，不用重启控制台。中间窗口由「画图壳」（独立小窗口里加载一件对象）自己画，判据与入口闸一致；左栏缩略图和「画不出」标记也由它后台逐件产出。

**对象入口三条硬约定**（写在 `runner/brief.mjs` 美术步任务书与 `knowledge/artist.md`）：①单独加载即可用、内联的每段都要真的执行；②`__DRAW__.draw(ctx,x,y,t,{})` 空参数也要画出自己；③交了 `preview/index.html` 就不能空白。

**对象入口闸** `runner/drawcheck.mjs`：`repairEntries`（只修已知写法、可重复跑）+ `drawCheck`（无头 Chrome 逐件验）；`runner/steps.mjs` 的 `artDrawGate` 在美术官每回合结束后跑，结论写 `ctx.state.artDrawErr`，经 `deliverMiss → retry_note.miss` 进重派任务书；派单前的 `deliverCheck` 预验跳过闸。

**资源对象修改单**：`/api/playground-chat` 在选中资源对象（`ctx.sel.type === 'asset'`）时只许改那一个对象文件夹；`/api/playground-assets` 带 `v2` 表示后端已支持，工作台见不到就置灰 AI 栏。**要重启控制台才生效**（2026-11-23 晚写完时 017 还在跑，未重启）。

**Why**：017 实录——14 件资源对象的入口一调就报错、14 张自带预览页全空白、游戏源码 `__ASSETS__ = null` 一件没用上，都是交付后没人打开看过。厂长「加一道验收闸：画不出或空白就打回」「我们应该主要修改 app」。

**How to apply / 教训**：
1. 诊断 AI 生成的代码，先确认「有没有被执行」，再看「写得对不对」（真因是内联库 `(function (root) {…});` 少了实参，语法检查全过）。
2. 「改一行就通」要在目标场景（单独加载）复验——预加载库文件的测试页会盖住问题。
3. 自动修复器：按括号配对定位（`matchDelim`），几步改在同一份文本上，必须幂等。
4. **测会派 AI 的接口先用空消息探针验拦截**（地址带 `?app=…`，通配符结尾要加 `*`）；这次漏拦真派了三次 AI（对象测试载体 012，未改文件，调试记录已订正）。017 在跑时更不要派 AI 占岗位。
5. 改共享文件前重读——并行会话当天刚加了 `deliverMiss`/`retry_note` 回灌通道，接上去比自建省事。
6. 前端「画图壳」在 srcdoc 小窗口里用间接 eval 加载对象脚本；预览页要把本地脚本/样式内联（没有目录级地址）。

关联：[[minigame-pick-and-pack-2026-11-23]]（拾取契约/扩展槽/资源台三页签/打包器）、[[minigame-flow-audit-2026-11-23]]（同日另一会话：资源对象文件夹制、长眼睛、重派提示）、[[iab-runtime-testing-workflow]]。
