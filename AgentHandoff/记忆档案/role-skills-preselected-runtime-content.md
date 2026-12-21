---
name: role-skills-preselected-runtime-content
description: 厂长定调技能两层——每个岗位的技能提前选定（角色/专家提前升级好）；运行期只选与具体游戏内容相关的技能
metadata:
  node_type: memory
  type: feedback
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

技能分两层：**岗位常备技能**提前选定、随角色走（项目本身的装备）；**运行期选定的技能**只限与具体游戏内容相关联的那一类。厂长原话：「我们的角色、专家都是提前升级好的。」

**Why**：2026-11-23 我报了「任务书 58% 是 172 项全量技能清单」并问要不要按岗裁剪；厂长据此定调——角色装备是项目层面的事，该提前定好；运行期挑技能只该挑和这单游戏内容对口的（玩法类型、引擎/三维、画风、工具链、内容性学科）。随后落地为 App 根 `skills.yaml`（standing 常备表 + runtime 运行期池）与素材卡管理员在配料时选运行期技能。

**How to apply**：给岗位加技能=改 `skills.yaml` 的 standing，并保证名字能在技能库里解析到；要给某类游戏内容配技能=加进 runtime 池并写线索词与先决词；不要再往任务书里塞全量清单。别的引擎（Godot/Unity/Unreal 等）与通用办公、工程流程技能不进表。关联 [[project-vs-runtime-optimization]]、[[minigame-flow-audit-2026-11-23]]。
