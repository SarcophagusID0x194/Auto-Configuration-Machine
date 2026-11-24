# estella 调研档（进行中）

> 调研完成，未拍板入库。实体未下载（C++ 大仓；如需深挖再定点）。

## 一句话

**"编辑器本身就是 MCP server"的 2D/3D 游戏引擎**——AI 经 65 个工具直接驱动真编辑器建场景/写脚本/试玩/截图自查/导出，一套工程发 Web/微信小游戏/试玩广告/桌面/Android/iOS。

## 档案

| | |
|---|---|
| 上游 | GitHub esengine/estella；官网 estellaengine.com（中英双语文档+QQ 群 481923584）；国人 solo 开发者（esengine，10 年引擎功力） |
| 数据 | 1,269★/306 forks · Apache-2.0 · 2026-01-25 建 · 2026-11-21 仍活跃 |
| 架构 | C++/WebAssembly 内核 + TypeScript SDK（ECS 写游戏逻辑）；Spine/DragonBones 内建 |
| 许可 | **引擎全链 Apache-2.0**（runtime/SDK/资产管线/构建 CLI/模板/插件 API）；**视觉编辑器闭源**（独立产品，v0.55.0 起变更，BUSINESS_MODEL.md 零歧义声明；靠赞助+pro 附加费输血） |
| 工程文化 | docs/ 有完整工程文档集：ARCHITECTURE/VERIFICATION（验证纪律）/MUTATION_CONTRACT（变更契约）/GI_LUMEN_DESIGN/WATER_DESIGN/GPU_PERFORMANCE_OPTIONS/ROADMAP_BLOCKED 复盘——严肃工程审美，与 papertrails OWNER 契约同族 |

## 什么效果（README 自证+文档实证）

- **AI 建游戏全流程**：建工程/生成实体（编辑器 Create 目录）/写组件字段/做预制体/画 tilemap/写带类型检查的脚本 → 进 Play 模式**确定性步进**+按名发输入+脚本化试玩 → **截图自查**（视口 PNG/整窗截图/逐帧回放调试器：每个 draw call 及其成因）→ **拿游戏截图与参考图对比审查画面缺什么** → export_game（web/desktop/wechat/playable）→ 驱动连着的真机
- **AI 造资产**：图片/音效/音乐/3D 模型，每件附成品图
- **批量建场景不碎**：`apply_scene_ops` 吃一段"程序"（批量建/挂父/加组件/写字段），**原子执行=一个撤销步**，失败报 op 序号全量回滚；几百节点的大场景用 `write_project_file` 落 ops 文件再引用路径（不塞聊天消息）
- **无代码接线**：`set_event_bindings` 一步绑按钮行为（事件→注册动作 `panel.open`/`fsm.fire`…），一次撤销步替换整组
- 安全设计：**缺 `ESTELLA_MCP_ALLOW_WRITES=1` 时 agent 只能看不能改**（改写工具直接隐藏+拒绝）；每次调用=一个撤销步；Play 模式不弄脏编辑场景；人类随时接管

## 怎么用（本机接法，Node 20+）

```
① 官网 Releases 下载 Estella Editor 安装（编辑器闭源但随包带 MCP server 脚本）
② 接 Claude Code：
   claude mcp add estella --env ESTELLA_MCP_ALLOW_WRITES=1 -- \
     node "/Applications/Estella Editor.app/Contents/Resources/app.asar.unpacked/dist-electron/mcp/editor-mcp.mjs" --editor
   （--editor=拉起新编辑器；--attach=接管已开着的编辑器，须在编辑器
     Settings→AI Agents→Allow AI agents to connect 打开，会写 mcp-endpoint.json 自发现）
③ 编辑器窗口照常用，agent 在里面干活；server 每次 call 解析编辑器，
   编辑器中途重启自动重连；先开 AI 后开编辑器也行
④ 典型 agent 循环：open_project→open_scene→list_entity_templates→apply_scene_ops
   →get_diagnostics→screenshot 自查→save_scene→toggle_play→screenshot→export_game
另：内置 Agent 文档页（Built-in Agent）=不走外部客户端的第二条路，未深挖
```

数字勘误：README 徽章写 MCP **181** tools，MCP 文档页写 **65** tools（"the exact pipelines the UI uses, sixty-five tools in all"）——疑为文档未跟上或计法不同（含内置 agent 工具面），引用时注明口径。

## 对本项目（V2）的价值

1. **微信缺口引擎级解法**：全库此前为零（只有 OhMyGame 插件是技能级）；estella 引擎原生支持微信小游戏发布（WeChatSocket/getWeChatPackOptions/isWeChat 全套 API+热更文档）
2. **AI 美术工位的完成态样本**：与 BlenderMCP 同模式但引擎原生；工具面分类（观察/编辑场景/工程资产/预制体/无代码行为/游戏代码/运行发布）=bot 工具面设计直接参照
3. **试玩员+美术校准内建**：确定性步进+脚本化试玩+参考图对比审查——papertrails gold pass、OhMyGame playtest 在引擎工具层的实现，验证咱们的方向且提供现成词汇
4. **审批纪律同款**：只读默认+显式授权+单步撤销+原子批量——调改台/验收闸可放心沿用这套交互
5. **编译多靶的"未来靶"**：产物形态 WASM+TS 工程（引擎依赖），与单文件 canvas2D 宪法两条路——微信/多端需求成真时的备选靶

## 红线

- 编辑器闭源：AI 能力全住闭源编辑器发行版里（引擎开源≠AI 工作流开源）；未来 pro 收费项可能落在编辑器侧
- 形态是引擎不是产线；solo 开发者 bus factor=1
- 与"单文件零依赖"宪法不同路线，不冲突但需按游戏选靶

## 归位去向（结项时）

候选 item 位=游戏APP/（方法论/AI 流程类）或按"引擎"归引擎与管家；出卡方向：编辑器即 MCP server/五区工具面/确定性试玩步进/参考图对比审查/微信发布链。
