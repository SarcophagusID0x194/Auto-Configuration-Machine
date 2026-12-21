---
name: ohmygame-reference
description: OhMyGame（WhiteTowerAI，Apache-2.0）同赛道产品：插件贡献模型/双向Agent集成/试玩验证协议可直接参考
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_ab93ff48-6bde-40d4-843d-0d06ebcb17a6
---

OhMyGame（github.com/WhiteTowerAI/ohmygame，Apache-2.0，2196 星，2026-08 建，TypeScript/Electron/Bun）：开源"一人游戏工作室"桌面应用——Agent 出设计/生成素材/写代码/试玩修 bug/发布成链接。与 XX_MiniGame2 同赛道（小游戏 + Agent），头条博主"架构即人生"2026-11-13 推荐。本体免费、BYOK、不抽成。

核心可参考设计（2026-11-14 深读 docs/ 与 plugins/）：
1. **插件贡献模型**（.ohmygame-plugin/plugin.json schema v2，VSCode 式）：contributes = projectTypes（recognize 文件识别 + template + preview/playtest 模式）+ skills（插件带 SKILL.md 教 Agent）+ tools（JSON schema 输入输出）+ mcpServers + commands/slots + settings；capabilities 声明权限（"project.files":"write"、processes 白名单）；engines pin API 版本；appliesTo 做作用域匹配；%key% + locales 双语。
2. **双向 Agent 集成**：inbound 把 Claude Code/Codex/OpenCode 做成 Native Runtime（driver: stream-json/JSON-RPC/HTTP+SSE，ToolBridge 复用 daemon 服务，共享 transcript，账号 profile 切 CLAUDE_CONFIG_DIR/CODEX_HOME，发现探测+版本缓存）；outbound 把 OhMyGame 作为 MCP server（ohmygame-studio）：stdio launcher→HTTP，token 每次 daemon 启动随机、0600、关机删除，固定公开工具表 tools.json（应用关闭也能答 tools/list），首次调用冷启动≤30s，"三层一合同"（server=能力、skill=教工作流），明确不做清单（不嵌套 agent 循环/不做 HTTP 入口/不做进度通知）。
3. **试玩验证协议**：game_use 状态机（open/act/capture/close）+ gameState 调试记录（当前节点/信号/状态变更/错误）；"a successful build is not a playtest"；验证步骤 open→reset→玩到改动节点→交互→gameState 确认信号→截图；外部引擎降级 captureFrame。
4. **Job 异步模式**：生成 >45s 转 job ID（wait_job/get_job/cancel_job），禁止重复启动同一生成。
5. **文件即接口**："Files are the interface"，Agent 直接改普通项目文件，公共合同 = runtime.md + 项目 AGENTS.md + schemas/；playable_check 校验；editor-context 隐藏注入（元素拾取+截图）；编辑器词/引擎词双词表。
6. **douyin-minigame 技能**（22 行）：tt API、tt-minigame-ide-cli@2.1.1（tmg 命令）、上传边界"build/preview 请求不授权 upload"、凭证不进工作区——小游戏平台适配技能范本。

对 XX_MiniGame2：插件贡献模型≈技能库+适配层先例；outbound MCP 设计≈协议面直接参考；试玩协议填补"游戏类任务验收"空白。参考项目目录已入库：`Develop/调研/参考项目/ohmygame`（2026-11-14 经 codeload ZIP，git 协议当日不稳）。关联：[[v2-research-conclusions]] [[project-v2-state]] [[role-library-references]]

**2026-11-20 复核实测（为「产线能提供方法论吗」分析）**：上游 **2,446★**·Apache-2.0·当日仍在推·beta；本体定位="开源 AI 游戏工作室"产品（左聊天右实时预览+素材画布）。**12 个引擎/平台插件**：aseprite/blender/cocos-creator/**douyin-minigame**/game-studio（foundations·qa·studio）/godot/taptap-maker/tiled/unity/unreal-engine/web-game-studio/**wechat-minigame**——后两者正是产线「微信适配资料全库为零」缺口的现成补丁（douyin-minigame 技能=tt API+IDE-CLI+上传边界，22 行范本）。web-game-studio 插件 9 技能：web-game-foundations/three-webgl-game/phaser-2d-game/react-three-fiber-game/web-3d-asset-pipeline/**sprite-pipeline**（图集管线=blender-to-spritesheet 缺口参考）/game-tuning/game-ui-frontend/**game-playtest**。**game-playtest 五档试玩协议＝试玩员岗位（产线常驻体检岗）的现成操作手册**：smoke/feature/bug 回归/visual/performance 分级选档；铁律 "a successful build is not a playtest"；**canvas 必须截图验证（DOM 检查无法证明画面非空白/构图正确/无遮挡）**；game_use 工具 open/inspect/act/capture/close+recordStart/Stop 录视频（≤60s）；桥接确定性测试 snapshot/reset/setSeed/step（桥不替代玩家视角验证）；结果按构建/运行时/交互/视觉/响应式分记录+未验证项如实列出（=宪法缺口上报同款）。实体现路径：`AssetLib/游戏APP/工程结构范本/ohmygame/Snapshot/快照/`（AssetLib 游戏→游戏APP 改名+快照套娃，注意路径）。产线对接建议已呈待点名：game-playtest→试玩员 soul/knowledge 改写素材（Apache-2.0 署名）。
