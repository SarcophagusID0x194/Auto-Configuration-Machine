# 雷达 · Meshy MCP（官方 meshy-dev/meshy-mcp-server）

- 状态：观察（不接；SaaS 云端，运行时红线）
- 一句话：云端 AI 3D 生成平台 Meshy 的官方 MCP server（MIT）——把文生 3D/图生 3D/自动绑定动画等 29 个工具暴露给 agent，背后是 Meshy 云 API。
- 关键事实（2026-11-25 查证）：
  - 29 工具五组：生成（text_to_3d/image_to_3d/multi_image/精修）· 贴图与后处理（retexture/UV/转换）· 绑定动画（rig/animate/text_to_motion）· 图像生成（text_to_image/image_to_image）· 任务与账户（状态/取消/下载/余额）。
  - stdio 默认，可切 HTTP（TRANSPORT=http）；`npx -y @meshy-ai/meshy-mcp-server` + `MESHY_API_KEY`（msy_ 前缀，**需 Pro 计划以上**）；Node ≥18；server MIT 但纯桥接，算力在云端。
  - 价格：免费档 100 积分/月 ≈ 3 个带纹理模型，单任务排队；API 预付积分制。
- 对本项目：
  - 运行时红线：云 SaaS + 积分付费 → 不进自动流程（同 Grok Bot 处理）；管家虽支持挂自定义 MCP，接了就是运行期外部依赖。
  - 赛道对口度低：我们是像素 2D；Meshy 是 3D。除非做 3D 小游戏或"3D 建模→渲染出 2D 帧"工艺才用得上。
  - 与 Polyfork（已入库）互补：Polyfork=现成模型矿·代码双交付·本地；Meshy=按需云生成·付费积分。
  - 可用位置：仅开发期人工外脑（浏览器手工用），或单件素材 needs-human 人工触发。
- 复访条件：立项 3D 小游戏 / 美术工艺引入 3D 转 2D 帧 baking 再评。
- 来源：github.com/meshy-dev/meshy-mcp-server · meshy.ai/pricing · docs.meshy.ai/api/pricing（2026-11-25 调研）
