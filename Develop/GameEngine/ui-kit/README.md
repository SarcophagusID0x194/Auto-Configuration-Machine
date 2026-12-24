# ACM 界面工坊

[打开界面工坊](../../../ui-studio.html) · [导入用的果味连消方案](examples/fruit.acm.json) · [科学修剑仙 UI 原型](reference/ui_proto_v2.1.html)

## 科学修剑仙原版模板

顶部「模板库」打开原版编辑器。左侧也可直接进入[界面模板](../../../ui-studio.html#templates)或[组件模板](../../../ui-studio.html#components)。点击界面缩略图查看画布和节点树，点击组件查看预览、属性和使用位置。原版按类型分组展示 9 张界面卡和 49 张组件卡，原始定义可从「原型资料」检索。通用组件有原型映射时，右侧提供「查看原版组件」。

编辑器已内嵌在工坊文件中。原型调整使用浏览器本地存储，与 Demo 方案独立，点击「返回工坊」保留当前试玩状态。

## 从新游戏到可试玩的 Demo

1. 选择内置玩法，或点击「导入单文件游戏」选择自己制作的 HTML。第一次可以直接「导入方案」选择本目录的 `examples/fruit.acm.json`。
2. 先选「轻量闯关」或「任务与收集」，再单独开关任务中心、商店和收藏图鉴。左侧点击界面可直接预览，点击未启用的界面会将其加入方案。
3. 选「云山剑境」「蜜桃果园」或「星糖街区」。可以换主视觉、强调色、标题、按钮文字、首页布局、关卡卡片和底部导航。标题留空时跟随皮肤。换皮肤保留手动上传的主视觉，点击「清除」可恢复。
4. 从组件库点选控件，在手机里查看高亮，在右侧检查数据绑定、原型来源和使用位置。可为同一类组件统一选择强调描边或轻质底板。切回界面库可取消高亮。
5. 点击「回到首页」，在手机里实际操作。调整配置会重建预览，通关、道具和货币仅保留在本次试玩中。需要留档请保存制作方案。

| 交付物 | 包含内容 | 复用方式 |
| --- | --- | --- |
| 保存皮肤 `*.skin.json` | 基础皮肤、主视觉、强调色、主按钮、底部导航与组件样式 | 打开另一款游戏再导入皮肤，保留玩法、界面组合、布局、手填标题与数值 |
| 保存方案 `*.acm.json` | 玩法标识、界面组合、皮肤、文案、数值、上传的主视觉和自定义游戏源码 | 在工坊导入后继续编辑，或通过命令构建 |
| 导出 Demo `*.html` | 界面、配置、内置素材和可玩的游戏 | 在浏览器中直接打开，内置玩法可离线运行 |

浏览器会尝试在本机记住配置。自定义游戏源码只随方案文件和导出的 Demo 保存。请仅导入可信来源的游戏与方案，并注意方案中的源码和素材会随文件一起传递。

## 目前有哪些可复用内容

- 12 个界面模板覆盖主界面、选关、局内、暂停、胜利、失败、任务、商店、收藏、设置、退出确认和提示消息。商店和任务共用本次试玩的余额，已购买的藏品会点亮图鉴。
- 21 个通用组件按用途绑定数据或操作。界面组合目前以预设和可选功能为主，组件位置由界面模板定义。皮肤负责界面和内置玩法的部分局内控件，棋盘、角色模型和道具美术由各玩法管理。
- 「原型资料」可搜索科学修剑仙 v2.1 的 14 个原型界面和 54 个组件或样式定义。原始节点、组件说明、编辑器保存在 [reference](reference/)，可用控件以工坊左侧的两个库为准。[assets](assets/) 收录了项目提供的人物、场景、法相和图标。构建从本地副本读取，原项目可独立演进。

## 接入自定义玩法

将脚本、样式和图片打包进同一个 HTML。游戏运行在仅允许执行脚本的独立 iframe 中，外部相对路径、存储权限和网络资源可能不可用。默认按单关处理。已有 HTML 可以直接试玩，自动结算和暂停需要游戏配合接入下列消息。

```js
window.addEventListener('message', event => {
  if (event.source !== parent) return
  const msg = event.data
  if (msg?.type === 'acm:start') startGame(msg.level, msg.skin, msg.muted)
  if (msg?.type === 'acm:pause') pauseGame()
  if (msg?.type === 'acm:resume') resumeGame()
})

function finishGame(win, moves) {
  parent.postMessage({ type: 'acm:result', win, moves }, '*')
}
```

将上述启动、暂停和恢复函数换成实际玩法的实现。游戏结束时只调用一次 `finishGame(true, 7)` 或 `finishGame(false, 7)`，第二个参数为操作次数。游戏可用 `parent.postMessage({ type: 'acm:menu' }, '*')` 请求暂停菜单。外层只接收当前游戏窗口的结果。

## 扩展与验证

- [catalog.mjs](catalog.mjs) 注册界面、组件、样式和配置校验。使用稳定的界面 ID、组件 ID 和绑定名，原型映射单独记录。新组件需在至少一个界面中引用。
- [runtime.mjs](runtime.mjs) 处理交互、状态和消息。用 `node()` 生成标准组件，并保留 `data-item`、`data-bind`、`data-source`、`data-template` 和 `data-variant`，以便定位实例和应用样式。
- [demo.css](demo.css) 控制外层界面，[hud.css](hud.css) 适配内置玩法。增加内置皮肤时，同步更新主题表、主视觉、工坊缩略图和 [示例构建](build.mjs) 的玩法映射。导入新配色和主视觉可直接用保存皮肤。
- [studio.mjs](studio.mjs) 和同名 HTML、CSS 实现工坊。根目录的 `ui-studio.html` 是生成文件，修改源码后应重新构建。

在仓库根目录执行以下命令。构建只需要 Node.js，浏览器验收需要 Python、Playwright 和 Chrome。

```powershell
node Develop/GameEngine/packs/classics/build.mjs --all
node Develop/GameEngine/packs/classics/build.mjs --recipe Develop/GameEngine/ui-kit/examples/fruit.acm.json
python -X utf8 Develop/GameEngine/ui-kit/check_studio.py
```

第一条命令生成大厅、独立玩法、工坊和 `Runtime/ui-kit/` 中的三份示例。第二条命令把指定方案构建为 `Runtime/ui-kit/demo.html`。再次构建会覆盖同名产物，准备长期复用的方案应单独保存。第三条命令在 Chrome 里检查模板、组件、跨玩法套肤、方案往返、15 个玩法的开局与暂停、自定义游戏结算、任务、购买、收藏和箭头实际通关。
