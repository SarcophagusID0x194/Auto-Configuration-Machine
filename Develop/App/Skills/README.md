# Develop/App/Skills · App 开发技能池

> 2026-11-18 约定：**技能随域走**——App 开发用技能放这里；单 App 专属的放 `Develop/App/<app-id>/Skills/`；
> Resource 治理技能在 `Develop/Resource/Skills/`（index.yaml 与口语指令.md 也在那边）。

## 现有技能

| 技能 | 干什么 | 入口 |
|---|---|---|
| `find/` | 「找」入口（只读）：动手之前先问本地有没有现成的。一次查资源库的卡（带就绪判定）、引擎、参考档案、经验总结、取料线候选包、雷达 | `find/scripts/find.mjs --need "短语，顿号隔开"` |

改造记录在本目录的 `DevLog/`，只增不改。

## 约定

1. 技能格式沿用 SKILL.md 开放规范（frontmatter name+description + 正文；范本见 AssetLib 技能库 anthropic-skills / mattpocock）。
2. 每技能一目录：SKILL.md（必）+ skill.yaml（档案）+ scripts/（如有）。
3. 新增技能：本目录建目录 + Resource/Skills/口语指令.md 补一行口语触发 + 本目录 `DevLog/` 写一篇（台账已不再编辑，厂长 2026-11-25 定）。
4. 从 AssetLib 技能库存量池选装改写（anthropic-skills 447 / gamedev-agent-skills 295 / mattpocock 双档），清洁室原则。
