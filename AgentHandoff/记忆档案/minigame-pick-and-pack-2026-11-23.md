---
name: minigame-pick-and-pack-2026-11-23
description: 小游戏开发流 2026-11-23 调改台/打包器地基——拾取契约 v3（判定归钩子·游戏只交解析器·不包装所有对象·three r187 批网格实例号=batchId）、对象扩展槽（独立模块·拾取名字可改·挂「这一类」）、资源台页面、调试版/发布版两种构建、资源寻址层独立脚本（贴图从未加载=「画面不一致」主因）；含调试记录落盘与写码教训
metadata:
  node_type: memory
  type: project
  originSessionId: sess_e7a81fc8-7fe4-4674-99d0-c7e2341ef585
---

两份 DevLog 是事实真源：`Develop/App/minigame-develop-flow/DevLog/2026-11-23-拾取花瓣化与打包资源寻址.md`、`…/2026-11-23-对象扩展槽与资源台与发布开关.md`。

**拾取契约 v3**（厂长「拾取要准确，点击画面后作出花瓣形的选择项」）——`bots/_playground.mjs`（钩子）+ `Shell/console/web/console.js`（`openPetals`）+ 游戏 `src/game/pickDebug.js`（解析器）；契约文本在 `runner/brief.mjs`「拾取契约 v3」与两份 coder.md。
- 分工：**判定归钩子**（所有游戏通用）：DOM 界面 → 三维射线逐命中；`hit.instanceId ?? hit.batchId`；贴图透明像素穿透；遇不透明面截断。**游戏侧只交** `__PICK3D__={scene,camera,raycaster,v2, resolve, kinds}`。
- 原则：**不包装所有对象**；**谁生成的东西谁来翻译**（原型冻结模块不改，只调它对外只读接口）。
- 花瓣菜单：花心钉死在点击点；贴边=朝空处开的扇形；顶层在前；末瓣「🤖 AI 看图」；悬停高亮对象；选中后标记钉在对象上。
- 选取态=游戏界面整体不吃鼠标（`.pg-edit *{pointer-events:none}`，游戏画布打标 `pg-gamecanvas`）+ 输入静默含鼠标移动；点击落在画面区域内就处理（厂长实录：点可点击的界面不弹候选、界面跟着鼠标反应）。界面候选按「界面单元」收，嵌套只留最里层。
- DOM 识别排除：钩子自己的 `.pg-editcur` 子树、空盒子、打过 `data-pick-id` 的内层；命名用 id / 非状态类 / 文字。
- three r187：`BatchedMesh.raycast` 命中带 `batchId`；`Sprite` 命中带 `uv`、`point` 是世界坐标。

**对象扩展槽**（厂长「每个运行对象提供可编辑的拾取名字」+「内部增加扩展链接，逻辑要独立」）——`bots/_ext.mjs`（`window.__PG_EXT__`）：只管「对象键 → 各系统链接」的登记/合并/读写；系统各自 `E.use()` 登记（现有 `pick`：拾取名字、可否拾取；`res`：资源对象、取自素材卡）。对象键=「这一类」（`part:松树`/`enemy:bat`/`ui:hud_hearts`），解析器给 `kind` 与 `label`（改名保留部件后缀）。存档 `<Run>/playground/ext.json`，接口 `/api/playground-ext`。改名入口=调改台标注条 ✎ 与资源台对象表。`kinds()` 让对象表开场列全（016=83 类）。

**资源台页面**（厂长「游戏运行时的资源库需要专门的页面」）：调改台头部「🗄 资源台」+ 结果视图入口；三张账=运行时资源（打包进游戏的每份资源，打包器出 `output/resources.json`，缩略图走 `/api/playground-resthumb`）/ 资源对象（v1.2.0 的 `assets/<对象名>/`）/ 对象表。

**打包器**（`bots/packer.mjs`）：
- 资源两层=字面量内联 + 运行时寻址表 `window.__PG_RT`；**寻址层是独立脚本 `bots/_pgaddr.mjs`，调试版和发布版都注入**（它曾放在钩子里：发布版不注入钩子→贴图全丢、画面变回素纸，靠截图抓到）。016 的清单贴图此前从未加载=「画面和原游戏不一致」主因。
- 两种构建：调试版（默认，注入钩子+扩展槽）/ 发布版（`--release --out`，只有游戏本体；vite 带 `PG_RELEASE=1`，游戏里调试模块入口写 `if (__PG_DEBUG_BUILD__)`）。发布官归档时另出 `final/game.html`。
- 发布版验收要有画面判据：截图暖色像素占比（素纸≈0，印刷图集生效≈8%）。

**调试记录**：改单收尾写一行到 `WorkSpace/debug-log.md`，任务书带尾部 5 条，只记事实（完成/打包失败/未成）。

**Why**：都是「App 层地基」（厂长「我们应该主要修改 app」）；拾取准确是调改台能用下去的前提，贴图加载是「用原型游戏的所有」的前提。
**How to apply / 写码教训**：
1. 注入脚本（钩子/寻址层/扩展槽）源码在模板字符串里——**正则不能带反斜杠**（`\s` 静默变 `s`）；`new Function(src)` 查不出，要断言反斜杠数为 0。
2. 压缩器会把字符串字面量改成反引号模板串——按引号匹配要算上反引号。
3. 「已上线」必须真端点/真运行验证；**发布版必须单独截图验画面**。
4. IAB 不出帧：涉及帧/悬停/真点击的验证用无头 Chrome + CDP（做法同 `bots/_eyes.mjs`），测试工具勿入库。
5. 重启 console server 前先看：有没有 runner 在跑、并行会话在不在重启管家（撞上会掉线一次）。改共享文件前重读，只在自己的区块加。
6. 暂停期间画布一遇 resize 被清空——钩子已加「暂停中补两帧」。

关联：[[iab-runtime-testing-workflow]]、[[minigame-flow-audit-2026-11-23]]（同日另一会话：flow v1.2.0 配料/资源对象/长眼睛）、[[project-v2-state]]、[[papertrails-reference]]。
