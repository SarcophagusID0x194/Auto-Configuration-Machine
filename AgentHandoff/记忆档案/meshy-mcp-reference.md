---
name: meshy-mcp-reference
description: Meshy MCP（官方 3D 生成 MCP server，MIT/29 工具）调研结论：云端 SaaS
  不进运行时，像素赛道对口度低，与 Polyfork 互补；仅开发期人工外脑
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_ab93ff48-6bde-40d4-843d-0d06ebcb17a6
---

Meshy MCP（github.com/meshy-dev/meshy-mcp-server，MIT）：Meshy 云端 AI 3D 生成平台的官方 MCP server——29 工具（文生 3D/图生 3D/精修/retexture/rig/animate/text_to_motion/text_to_image/任务余额管理），stdio 默认可切 HTTP，npx 安装，`MESHY_API_KEY` 需 **Pro 计划以上**；server 本身 MIT 但纯桥接，算力在 Meshy 云。免费档 100 积分/月≈3 个带纹理模型。

**2026-11-25 结论：不接，不进运行时**。①云 SaaS+积分付费 → 违反运行时本地独立红线（同 [[grok-bot]] 类处理，管家挂自定义 MCP 也不行——运行期外部依赖）；②像素 2D 赛道对口度低，除非 3D 小游戏或 3D→2D 帧 baking 工艺；③与 [[polyfork-reference]] 互补：Polyfork=现成矿·本地·免费，Meshy=按需云生成·付费。

可用位置仅两个：开发期人工外脑（浏览器手工）；单件素材 needs-human 人工触发。雷达 Develop/0-调研/雷达/meshy-mcp.md。复访条件：立项 3D 小游戏。
