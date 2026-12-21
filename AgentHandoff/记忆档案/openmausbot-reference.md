---
name: openmausbot-reference
description: OpenMausBot（22.3k★ Apache-2.0）首发内置 bot 宿主：七问核实结论（MCP 有界面/team
  导入格式/无头 CLI/绿色本地）与控制权三分边界；岗位工具面（deepseekAgent 有 bash、不支持限制原生工具）、team.yaml 字段全集、回执与原始命令记录的位置；多 agent 能力路由框架（接新 agent 不靠升级/Codex 能接豆包千问走 endpoint 或 MCP/MCP 工具化为主+云红线仅人发起回合/Qwen 两路接入）
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_ab93ff48-6bde-40d4-843d-0d06ebcb17a6
---

milind-soni/OpenMausBot（22,299★，Apache-2.0，TypeScript，持续活跃，定位"Open-source Grok Bot alternative with a virtual machine"）= XX_MiniGame2 **首发内置 bot 宿主**（2026-11-14 选品通过，宪法 §5.1 评分卡逐项过）。角色：bot 代理类外设的宿主托管平台；driver-bot 封装其工具面，**封装不 fork**。

**架构**（与本项目 OS 驱动思想同构，等于它替我们做了外设内部的异构归一）：两进程——Electron 应用(5199) + harness server(127.0.0.1:8799，agent 进程属主，各 provider 协议归一化为 NDJSON 事件流)；内部即 driver registry（claude/codex/grok 本地 CLI，stream-JSON/JSON-RPC/ACP）+ 事件总线 + permission broker。

**七问核实（2026-11-14 README 深读）**：
1. 交流三通道：stdio MCP（对外有界控制面）／无头 CLI（`openmausbot run --export`、`serve`、Docker）／内部 HTTP+SSE
2. bot 特性 ✅：MCP 创建/配置 bot；每 bot 独立大脑（Claude/Codex/Grok 并排、**对话中途换模型**）；custom engines = 任意 ACP CLI 或 OpenAI 兼容端点**零代码**接入；可挂自定义 MCP 工具服务器
3. 建组 ✅：频道（独立转录/共享指令/**工作目录**/响应规则/可编辑 roster）→ 直接映射"一 Task 一群 + 工人名单绑定"
4. 控制权三分：**编排权完全**（建 bot/建组/派活/等待/中断/换脑/读转录）／**宿主操作面受控有界**（MCP 刻意不暴露审批授权、删除、凭证、VM 生命周期——审批卡 Allow/Deny 在宿主 UI 点，我们读 needs-user 状态转述到控制台）／**更换权完全**（契约测试兜底）
5. 不同 agent ✅：见 2；OpenRouter/Fireworks/DeepSeek/自有 provider 均可
6. 后台 ✅：无头 CLI、`--no-open`、`npx openmausbot serve`（VPS/常驻）、Docker；触发器 schedule + webhook（本地 127.0.0.1:8800 接收器 + bearer secret）
7. 绿色 ✅：核心全本地（密钥 0600/OS 加密、"this Mac" 本机模式、Node 24+ 运行时）；可选外部服务均可关（Boat 云电脑=第三方收费、Composio 连接应用、ElevenLabs/Fish 语音、匿名统计可关）；Apache-2.0 且 `enterprise/` 目录可删即纯开源版

**关键定性（2026-11-16 向用户讲解定稿）：不提供"大脑"，只提供"宿主"**——内部无任何模型，BYOK：bot 跑在用户机器已登录的 claude/codex/grok CLI 上；它提供进程托管/会话转录/频道建组/审批卡/触发器/协议归一。三主语映射：引擎层=工作平台+bot 型 agent，OpenMausBot 只是工作平台那一半，本机 agent CLI 才是算力外设——两者合一才是完整外设；这对我们是优点（其内部 driver registry+事件总线+permission broker 与 OS 驱动思想同构，替我们做了外设内异构归一）。两库盘点（2026-11-16）：管家本体唯一合格仅它（ekko-studio 偏工作台形态/Pachat 闭源 SaaS/OhMyGame 一体化 IDE，全降 L3 参考）；paperclip-multiagent=控制平面（心跳调度/预算治理）设计参考；前置条件=本机至少一个已登录 agent CLI；端口 8800 留给它的 webhook。

**关键发现：team 导入 .md 格式**（YAML frontmatter + playbook；规范在 github.com/milind-soni/openmausbot-teams 的 FORMAT.md）——一次导入整队（bots+频道+playbook，routines 暂停、不带凭证、连接默认关闭待批）= **bot-profile:openmausbot 编译靶的现成目标格式**，无需自创格式。已登记采纳台账（L3）。

**归位（2026-11-17，单份原则；2026-11-18 现状核对）**：唯一档=`Develop/Resource/AssetLib/引擎与管家/openmausbot-source/`（六件套 Cards/Core/Icon/Snapshot/Source/meta——统一重构后从 Resource 根迁入）；**⚠️ Snapshot 目录现为空**：原 250M 重复快照（含 .git）11-17 入废纸篓→废纸篓当日取消并清空 1.2G，**源码不可在库内取回**；运行实体在 `OS/Engine/OpenMausBot`（uses.yaml 登记的引用方），升级 SOP 见 DevLog。查 bots 吃 SKILL.md 机制时勿再翻此快照——直接看 OS/Engine/OpenMausBot 源码。

**2026-11-16 实跑核实（首次上线，CLI 0.1.161 / Node 22 可跑仅 node:sqlite 实验警告，engines 标称 ≥24）**：
- 无头启动=`openmausbot serve`（**此版本无 --no-open/--no-pair 参数——serve 本身即无提示无头**，旧记法有误），默认 127.0.0.1:8799，`--port/--data-dir/--label` 可选；桌面端连入走 `openmausbot pair` 出配对码
- **GET /api/health 免鉴权且返回 app:"openmausbot"+version+pid+capabilities+box** = 现成身份握手口（proxy/lifecycle 用它防端口撞车）；GET /api/health/engines 返回就绪大脑数
- **MCP stdio（`openmausbot mcp`，JSON-RPC 按行分帧）实测可用**：list_bots 返回 {bots:[…]}（含 chiefOfStaff/modelSelection.instanceId+model/busy/activeTaskId/tasks）；**list_available_models 返回 {instances:[…]}（instanceId/displayName/snapshot.state——0.1.165 起 snapshot 只剩 {state}、models.default 提升到实例顶层）——32 个引擎位（0.1.165 起 opencode→opencodeGo）本机仅 3 available：claude(claude-sonnet-5)/opencodeGo(opencode/beam-free 免费)/deepseek(deepseek-official/deepseek-v4-flash)**；出厂自带 1 只 chiefOfStaff bot「MausBot」接 deepseek；其余 29 位（grok/kimi/droid/cursor/copilot/gemini-Antigravity/mistral/openai/openrouter/qwen…）unavailable=未配钥匙（BYOK 配后即选）

**2026-11-17 升级 0.1.165**（全链：Origin 重拉 tag v0.1.165 剔演示媒体 ≈148M → 工作区重拷 → 全局 CLI → lifecycle 重拉；DevLog=Develop/BotEngine/OpenMausBot/DevLog/2026-11-17-管家升级0.1.165.md）：数据目录 ~/.openmausbot 不在升级路径，bot 存活；dispatch 契约零改动（state==='available' && 顶层 models.default 原样匹配）；ensureTeam/team apply 补验通过；serve 仍无 --no-open 旗。**坑：工作区 engine.yaml 是我方档案、不在上游树，rsync --delete 会误删（ensureButler 兜底串 serve --no-open 意外能跑）——重拷须暂存回放，已写入 engine.yaml 升级 SOP**。

**2026-11-23 升级 0.1.177 全链完成；同日 SOP 规则化=Develop/Skill/butler-upgrade**（用户定调：**项目维护级技能家=Develop/Skill/**，第三家；SKILL.md 运行手册+skill.yaml+scripts/smoke.mjs 契约冒烟[health 身份/engines/MCP 三工具/available 位顶层 models.default 断言/busy WARN 不 FAIL；scripts 上跳 5 级=项目根]；口语指令.md §4「升级管家」一行指回；实测发现 bot 已 16 只[试玩员/开发总结师/工具师入队]）。升级内容：0.1.166–177 十二版：多 bot 稳定性系列/自动 compaction/per-room 并行任务/per-bot 暂停恢复·推理档位；无 MCP·team apply·serve 破坏性变更，14 bot 存活 idle、契约面实测无断裂、team apply 仍 `No changes.` 幂等；DevLog=…/2026-11-23-管家升级0.1.177.md）：**两段式升级经验=npm 通道正常而 GitHub 拥堵（60KB/s）时，运营面（CLI+lifecycle 重拉+冒烟）先行落账、源码树同步后台浅克隆续跑，版本差如实登记**；**engine.yaml 暂存回放 SOP 首次实战成功**（暂存→rsync 剔 enterprise/.git/演示媒体→回放→parseEngineYaml 校验；工作区 118M 与 CLI 同版）；stopButler 杀包装进程后服务子进程成孤儿占 8799，重启序列必须「lsof 查端口→清孤儿→再 ensure」否则误报 reused 旧版本。AssetLib 新家 meta/指针档已重写（Snapshot 空=单份原则定调、实体=OS/Engine 工作区唯一档、how=实际 SOP）。**同日 OpenBot 对比结论：CopilotKit/OpenBot（无 stdio MCP/不吃本机 CLI/Docker+PG 重栈/双许可）与 nightly-labs/openbot（PolyForm 非商业+GUI 优先+全权限免审批）均不构成换管家理由；L3 可借鉴=网关模式（工具调用全过 server：快照→CEL fail-closed 策略→审计行）**。

关联：[[project-v2-state]]、[[v2-architecture-synthesis]]、[[v2-worker-flow-recommendations]]


**岗位的工具面与可限制范围（2026-11-24 查源码实测，更正旧印象）**：产线 AI 岗用的是 `deepseek` 实例（driverKind=`deepseekAgent`，内置 agent 循环）——**有原生 `bash` 命令工具**（参数 `{command}`，文件工具根是用户主目录、要给绝对路径），没有联网搜索工具但技术上能命令行联网。`host-file-tools.ts` 的 list_files/read_file/write_file/make_folder 只是本地文件工具那一组，不是全部。**`shared/tool-scope-support.ts`**：`deepseekAgent`/claudeAgent/codex/geminiAgent… 只支持限制 MCP 工具（`mcp:server:tool`），**不支持限制原生工具**（`native:read|write|bash`）——只有 piAgent/openai-compat/grok 等支持 native-and-mcp；所以无人值守（`approval: full`）的 deepseek 岗关不掉命令执行，对不可信内容的防线只能靠任务书红线 + 文件只读 + 事后对账。team.yaml 岗位字段全集（`server/headless/team-file.ts`）：team/title/description/soul/model/effort/approval(ask|edits|auto|full)/computer(auto|off|browser|local|vm|cloud)/cwd/browser/tools{allow,deny}/skills；`openmausbot team apply` 建团队与岗位幂等、改 soul/tools 会更新。回执摘要里的 `shell ×N` 是归并桶（`shared/tool-name.ts`：名字含空格或斜杠的工具条都算 shell），逐条命令要看 `~/.openmausbot/events/<taskId>.ndjson`（`item.started` 的 `title`/`input`）；用量在 `~/.openmausbot/usage/<年-月>.jsonl`（input/output 记 0，只有 startedAt/endedAt）。

**管家侧叫停与忙闲（2026-11-23 实测）**：`GET /api/bots` 看各岗位 `activity/busy/activeTaskId/tasks`；叫停=`POST /api/bots/<id>/interrupt` body `{threadId}`（=界面的 Stop 按钮，返回 `{ok:true}`，岗位随即 idle）或 MCP 工具 `interrupt_conversation {target_type:'bot', target_id, task_id}`。**客户端不再等 ≠ 管家那边停**：超时的那一轮会继续跑成僵尸单并占住同岗位，下一单只能排队——要真停必须显式叫停（小游戏开发流产线已通过 dispatch 的 `interruptOnTimeout` 自动做）。

**大脑就绪位是瞬态的（2026-11-27 厂长发首句实录）**：派单前 `pickBrains`（`OS/Platform/proxy/dispatch.mjs`）问 `list_available_models`，筛 `snapshot.state==='available'` 且有默认模型且不在停用名单——**任一时刻可能全部不在就绪位**（CLI busy/附着中），此时派单报「管家无可用大脑：就绪位 [] 全被停用或无默认模型——后台·引擎页可恢复勾选」。**处置=等几秒重发**：实测 4 秒后最小自检单就通了（deepseek 回「通道正常」）。当前格局：32 实例就绪 3 个（claude/opencodeGo/deepseek），但 claude+opencodeGo 在停用名单 `OS/Platform/proxy/agents-enabled.json`（后台·引擎页勾选，2026-11-17 起 disabled=["claude","opencodeGo"]）——**实际干活的大脑只有 deepseek**。反复报错才去后台·引擎页看就绪灯；直查实况用 `OS/Platform/proxy/mcp.mjs` 的 mcpSession 调 `list_available_models`。

**多 agent 能力路由框架（2026-11-28 厂长五问讨论，明确「讨论不修改」，未拍板、方案待「写方案」执行词）**：厂长诉求=不同 agent/模型效率不同（千问生模型、豆包生 UI），想在管家层兼容。结论四条：①**不用为接新 agent 升级**——管家 0.1.177 能力契约已含 `per-bot-model` 与 CLI/endpoint/MCP 三形态，接入是配置层事不是版本事；catalog.yaml 已躺 7 大脑档案（claude/codex/grok/gemini/deepseek/opencode/workbuddy 生图）+combos 角色推荐，本就是多脑路由设计。②**Codex 能接**（catalog 已备 codex cli 实例，当备选编码脑）；**豆包/千问走 endpoint（OpenAI 兼容）或 MCP**——但关键认知：「豆包生 UI / 千问生模型」是**产品/平台层能力，不是模型本身带的**（模型本身只出内容），所以接模型端点=接了脑子没接手。③**三路径**：A **MCP 工具化=推荐**（把「千问生模型/豆包生 UI」各包一个 MCP server 挂管家工具面，岗位仍用 deepseek 等大脑，判断归脑、能力归工具——与 blender-skills/_chrome 接入同构）；B endpoint=辅助（只适合文字/结构化活）；C CLI team-import=豆包/千问目前无等价 CLI 不通。④**云红线是决定项**：这些能力大概率是云端 API=Meshy 同款问题（运行时本地零 SaaS），故建议注册 MCP 工具时标 `cloud:true`、默认产线不自动调、仅「人发起的回合」才允许（照搬 catalog.yaml 现有生图规矩「防无人值守烧图费」）。真正要先定的=能否接受「开发期人工用云、自动流程不用」；不能则须本地替代（程序化 3D/Polyfork 代码生成、本地 UI 模板引擎）。

**Qwen 接入（2026-11-28 厂长问「管家能用 Qwen 吗」实查 docs/custom-engines.md）**：可以，两条路——①**`openai-compat` 驱动直连阿里云百炼**（官方文档直接给了 Qwen 例子）：instances 加 `{driver:"openai-compat", environment:{QWEN_API_KEY}, config:{url:"https://dashscope.aliyuncs.com/compatible-mode/v1", apiKeyEnv:"QWEN_API_KEY", model:"qwen3-max"}}`；**key 必须与端点同区域否则 401**（key 有效也报），旧 dashscope 地址仍可用；支持结构化工具+图片输入（模型须两者都支持；纯文本模型 `config.tools:false`）；驱动会拉端点 /models。②**`customAcp` 驱动接 Qwen Code CLI**（`config.cli:"qwen acp"`）——**先在终端跑一次 CLI 完成登录**（该驱动无自带认证），模型在 bot 选择器 Refresh models 加载，外部 provider key 被刻意剥离防串账。**我们现状**：全员 20 岗位 bot 挂 `deepseek` 实例（deepseek-official/deepseek-v4-flash，bots.json modelSelection 实查）；**modelSelection 每 bot 独立→可混合编队**（只换某几岗接 Qwen 不动其他）。操作=管家界面 Settings→Engines 加实例→岗位模型选择器选 Qwen；**建议先拿「通道自检」岗试一轮真任务书派单**再定大面积换。配置在哪未深查（config.json 只有 profile 键，实例大概率在界面管理/服务端另一存档）——真要接时按文档 Settings→Engines 走 UI 即可。

**「为什么只认 deepseek / 本机装了 codex 却不认」实查（2026-11-28，读 /api/butler/overview 的 snapshot.models.data.instances，注意实例在 `snapshot.models.data.instances` 不在顶层）**：①管家其实识别到 **32 个大脑实例**（driver 覆盖 grok/kimi/droid/cursor/copilot/commandCode/kiro/devin/claude/**codex**/chatgpt/**qwen**/antigravity/mistral/cerebras/groq/openaiCompat/deepseek/openrouter/hermes/cline/pi/omp 等），但只有 **3 个 state=available**：claude(claude-sonnet-5)/opencodeGo(opencode/beam-free)/deepseek(deepseek-v4-flash)；且 `agents-enabled.json` 把 claude+opencodeGo 停用 → 后台 UI 只剩 deepseek 一个可选——**「只认 deepseek」真相=32 个里 3 就绪、2 被手动停用，不是管家只支持一个**（与上文瞬态条同结论）。②**codex 不认的根因=PATH 里没有 `codex` 可执行文件**：`which codex` 找不到，`~/.codex/` 只有配置/全局状态（.codex-global-state.json）无二进制；管家 codex 实例 driver=codex、state=unavailable、default=`magpie::zhipu/glm-5.3-flash`（配过兼容端点但底层 CLI 未就位），另有 chatgpt 实例同 driver=codex。让 codex 就绪=`npm i -g @openai/codex` 或 Settings→Engines 绑 CLI 路径，或走 chatgpt 实例配 API。③**豆包无原生 driver**（32 清单里没有 doubao）→走 `openaiCompat`（火山方舟 OpenAI 兼容）配端点；**千问有原生 qwenAgent 实例**（unavailable=未配 key，接法见上条）。④本机 PATH 实测只有 claude(/opt/homebrew/bin/claude) 与 opencode(~/.opencode/bin/opencode)，grok/gemini/deepseek CLI 均无。
