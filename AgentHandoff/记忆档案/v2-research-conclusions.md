---
name: v2-research-conclusions
description: 2026-11-14 三路 GitHub 选型调研的关键结论（引擎/技术栈/平台/许可陷阱）
metadata:
  node_type: memory
  type: project
  originSessionId: sess_3035657d-9bf9-49a6-b05b-f743213380cf
---

2026-11-14 三路调研定稿（详见 `Develop/调研/开源模块与Agent平台选型-专项.md`）：

- **任务引擎无现成品**：11 个编排引擎真源全是数据库，与"文件为状态真源"冲突 → 自写轻量调度器（千行内）；存储=文件真源 + 二期 better-sqlite3 派生索引；schema 用 TypeBox（首选）/Zod v4
- **控制台技术栈**：Fastify 5 + eemeli/yaml（保注释回写）+ chokidar/execa/pino/zod；React 19 + Tailwind v4 + shadcn + TanStack 三件套 + @xyflow/react（DAG，只读与未来可编辑同栈）+ @rjsf/core v6（JSON Schema 直出表单）+ CodeMirror 6
- **SKILL.md 已成事实标准**（开放规范 + LF/AAIF 治理 + 70+ 平台采用）→ 建议基础层兼容 + 项目扩展层
- **"open bot" 最可能指 OpenClaw**（MIT，39 万星，自托管个人 Agent 网关；待用户确认）
- 适配首发：Local CLI（execa/ACP 底座）→ OpenMausBot（milind-soni/OpenMausBot，22k★，Apache-2.0，MCP 控制面已验证）→ Dify/Langflow 二批；聚合体暂缓（届时 A2A + LangGraph/CrewAI）
- **许可陷阱**：Flowise 已终止（2026-08 归档）；Formily 停更 1.5 年；Claude Agent SDK TS 版是商业条款（Python 版才 MIT）；MCP 处于 MIT→Apache-2.0 过渡（NOASSERTION）；n8n 是 fair-code 非开源；LobeHub Community License 不改源可商用

关联：[[project-v2-state]]
