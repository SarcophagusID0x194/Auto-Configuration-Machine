---
name: v2-worker-flow-recommendations
description: 用户 V2 工人流（Skill→Task→工人绑定→实时交互→资源观测）与 2026-11-14
  给出的设计建议（配对协议/降级链/Worker 一等对象），待拍板
metadata:
  node_type: memory
  type: project
  originSessionId: sess_ab93ff48-6bde-40d4-843d-0d06ebcb17a6
---

用户 2026-11-14 提出任务执行流程（待拍板）：1) 选 Skill "app" 运行，运行时即 Task；2) 任务启动后弹窗做**工人选择与绑定**（联系平台 agent 建立对应关系）；3) 任务走流程，工人与任务实时交互，bot 类平台 agent 天然合适；4) 流程协议/流程进度/工人进度/中间资源/结果资源均可实时获取。

同日基于 Pachat.ai 调研 + 项目已有拍板给出的建议（用户尚未确认是否回写文档）：

- **工人配对生命周期**：discover → match（能力位）→ pair（一次性码 24h 换 token）→ probe → bind → reclaim；借鉴 Pachat 三件套（配对码/token 托管/reclaim 找回）
- **数据分层**：task.yaml 只存 agentRef+角色+能力位快照；凭证/连接配置放 Config/AgentRuntimes/（账号级连接池，跨任务复用、任务结束只解绑），凭证绝不进 Runtime/tasks/；支持弹窗（有头）与 task.yaml 预绑定（无人值守）双路径
- **工人按唤醒能力三分类 + 降级链**：Push（bot/webhook）→ Pull（MCP/本地 CLI execa 流式）→ Schedule（远程 check-in，降级）；降级链：push 失败 → 长轮询 wait_feedback(cursor) → 定时 check-in → 未读超时升级 needs-human；平台限流（如 Pachat 唤醒 30 次/天）进能力位
- **核心杠杆**：把"成为工人"定义为"会说项目 MCP 工具面"（task_bind/step_assign/progress_report/artifact_put/needs_human），MCP-capable agent 零特适接入
- **Worker 升为一等运行时对象**（agent 实例+角色+能力位绑定，进 task.yaml），与 Task/Step 术语对齐；派发带 opKey 幂等、WIP 上限防冲突；工人 prompt 规范写明"只认 Runtime 签发指令"+ 文件沙箱
- **分期**：一期 Local CLI 工人 → 二期 MCP bot 工人（OpenMausBot）→ 三期远程平台工人（webhook/pairing 类，Pachat 归"个人网关"类候补，不进核心）

关联：[[project-v2-state]]、[[v2-research-conclusions]]、[[pachat-ai-reference]]
