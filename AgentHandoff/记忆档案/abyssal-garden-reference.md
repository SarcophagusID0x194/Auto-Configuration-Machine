---
name: abyssal-garden-reference
description: abyssal-garden（5天1.7k★ MIT）＝96KB 单文件海底世界：WebGPU
  零资产+程序化音景+画质阶梯崩溃降级，game.html 技法库
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

Noniv/abyssal-garden（2026-11-12 建，5 天 1,731★/262 forks，MIT，在线 noniv.github.io/abyssal-garden）。一个 96KB index.html：WebGPU 纯代码生成海带森林/沉船/蝠鲼/鱼群/光柱焦散，**零图片、零模型、零音频文件——鲸鸣/气泡等音景全部代码现场合成**。画质三档按设备内存自动选，崩溃自动降一档重启；碰撞分级（地形实心滑行、植物可穿）；1-6 视点跳转。

**Why**：①与 [[radar-batch-webgame-guardrails]] 网页游戏井喷互证——单文件容量带 96KB~862KB 很宽；②直接技法菜单：程序化音频（bots 不产音频资产也有声）、画质阶梯+崩溃降级（低配兜底）、碰撞分级、视点引导；③96KB≈数千行源码在 bots 生成能力内=可行性证据。
**How to apply**：game-autoflow 默认靶格式保守（WebGL2/canvas2D），WebGPU 作高档可选——三档画质正是兼容方案。档案见 Develop/0-调研/abyssal-garden/。关联 [[project-v2-state]]
