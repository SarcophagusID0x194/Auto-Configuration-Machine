---
name: role-library-references
description: CCGS 与 agency-agents 两个角色库参考项目的调研结论（角色 schema、协作协议、编队、编译分发）
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_ab93ff48-6bde-40d4-843d-0d06ebcb17a6
---

2026-11-14 调研的两个"角色库"参考项目，已克隆到 `Develop/调研/参考项目/`：

**CCGS（claude-code-game-studios，MIT，3.9 万星）**：单运行时角色折叠方案，重协作协议。可抄：① 角色强 frontmatter（tools 白名单/model/maxTurns/memory/skills）+ 正文 Must NOT Do/升级对象；② 门控裁定协议（每 gate 专属词表、verdict token 独占第一行、NOT ASSESSED 排序 APPROVE<NA<CONCERNS<REJECT、并行取最严）；③ 返回契约（返回=写入路径+≤5要点+BLOCKED，点名路径=写授权）；④ Trigger 0 先验 artifact 再信响应；⑤ artifact check（glob+pattern）从文件推导进度；⑥ rigor 三轴（门控深度/文档密度/团队规模）且收缩必须宣告；⑦ studio-tests 技能自测试先例。

**agency-agents（msitarzewski，MIT，16.8 万星）**：跨 17 工具的角色数据资产+编译分发管线，零流程框架。可抄：① 单一数据源→tools.json"安装合同"（format/installKind per-agent|roster|plugin/detect/dest）→convert/install，ZCode 也在支持列表；② divisions.json+CI 三方一致性校验；③ runbooks.json 编队 schema（分组 roster + activation 条件 always/week3+/as needed，startup-mvp 18 agents 等 4 个场景编队）；④ lint-agents.sh（必填 frontmatter ERROR/推荐章节 WARN/颜色映射从转换器读防漂移）；⑤ OpenCode 有 ~119 agent 注册上限→目标工具 roster 上限要进能力位；⑥ 200+ persona 的量化 Mission/Deliverables/Success Metrics 是角色正文素材库；⑦ i18n agent-names-zh.json 中文化。

**互补定位**：agency-agents 供"角色数据"，CCGS 供"协作协议"；XX_MiniGame2 角色库建议 frontmatter 学 CCGS、正文素材学 agency-agents，编队抄 runbooks，分发管线抄 tools.json 模式。关联：[[v2-research-conclusions]] [[project-v2-state]]

**2026-11-17 已入 XX_MiniGame2 资源库并登记为角色库备选（用户拍板"app 用到的角色可以参考他们，他们做我们的角色库备选"）**：两资源挂「角色库」标签（标签真源=各资源 Icon/tags.yaml，meta.yaml tags 同步；资料库标签云「Agent 与协议」组 #角色库 2 一键筛出）——agency-agents-personas（326 份 persona 实测，game-development/ 有 game-designer/level-designer/narrative-designer/technical-artist/game-audio-engineer/economy-designer + blender/unity/unreal/roblox 目录）与 ccgs-roles（verdict 协议 + 74 份产物模板）。meta.yaml used_by 已登记 game-autoflow 产线岗位映射：策划官→game-designer、首席程序→engineering、美术官→technical-artist、修正手→code-reviewer、厂长验收→testing（按需摘录改写，不作 Runtime）。角色→管家链路：persona 摘录改写 → writing-for-agents 规范写任务书 → openmausbot-team-format 编译 team 导入 → gamedev-agent-skills 技能挂载。

**2026-11-20 复核实测（为「产线能提供专业角色吗」分析）**：CCGS 上游已 **40,229★**（MIT，push 2026-11-09）；实体在 `AssetLib/角色库/ccgs-roles/Snapshot/`（仓库文件平铺顶层）——**.claude/agents/ 49 份角色定义**（creative-director/producer/art-director/audio-director/game-designer/systems-designer/level-designer/economy-designer/narrative-director/ux-designer/qa-lead/technical-artist/release-manager/live-ops…+17 个引擎专项）+ **.claude/skills/ 77 个工序技能**（gate-check/bug-triage/scope-check/playtest-report/vertical-slice/retrospective/team-* 组合技…）+ **.claude/docs/templates/ 70 份产物模板**（GDD/game-brief/art-bible/difficulty-curve/economy-model/认证清单 steam·itch·console/ADR）＋ genres/engines/rules/hooks/project.yaml。**对产线 15 编制的增量岗位候选**：producer（校准优化策划的总裁决定义）、economy-designer 数值经济、level-designer 关卡、narrative-director 叙事、release-manager 发布（可摘 5-8 份改写）；**不摘**：17 个引擎专项角色（unity/unreal/godot，非纯 JS）与 sprint/milestone 项目管理层（单 Run 产线无冲刺概念）。另有 **pixel-cellar/Claude-Code-Game-Studios**（387★）＝CCGS 官方中文本地化版（48 协同代理），中文角色改写直接素材。CCGS /prototype 流程（一轮问题含默认答案→一页 brief 原话保留→首建→无头浏览器按键验收）与产线 intake→GDD→code→deliverCheck 逐字同构＝行业收敛佐证。2026-11-19 注意：AssetLib「游戏」类型目录已改名「游戏APP」。

**2026-11-28 复核（厂长发抖音帖「15 万星 AI 代理团队」问此工具）**：agency-agents 上游已 **171k★**（27,883 fork·MIT·push 11-09）——帖子数据基本属实。性质核实=**提示词人格库**（每 agent=一个 md：name/description/vibe/mission/personality/deliverables），非可执行 agent；现出原生桌面 App（agencyagents.app，brew cask）一键装进 Claude Code/Cursor/Codex/Gemini/OpenCode/Qwen/Osaurus 等 22 宿主并自动更新。**我们库内已有两份**（资源库扁平化后家=AssetLib/开发角色/）：`agency-agents-personas`（5.5M，meta url 正确指上游）+ `agency-agents`（40K，**meta url=「待补 ⚠️」**——正主 github.com/msitarzewski/agency-agents 待补记）。可摘增量：game-development/ 四岗（game-designer/technical-artist/level-designer/game-audio-engineer）的**交付标准段**（deliverable-focused）补岗位知识档「什么叫完成」定义。与我们的分工不变：它解决「角色人格怎么写」，我们 skills.yaml+岗位 soul 解决「用什么技能干活」——互补不重叠。
