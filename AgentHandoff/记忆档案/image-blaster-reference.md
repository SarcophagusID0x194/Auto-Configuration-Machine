---
name: image-blaster-reference
description: image-blaster（12.5k★ MIT）＝ Skills/Agents/Hooks 三层编排范本，与 V2 工人流同构；调度后台/执行同步铁律
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

neilsonnn/image-blaster（"An image-to-world skillset for Claude"，12,546★/1,278 forks，MIT；2026-04 建、2026-05-15 后未动）。码小松头条 8 篇拆解（2026-11-14 收官篇讲编排，即 2026-11-16 线索来源）。

三层编排：Hooks 触发层（SessionStart 查 .env/Key、UserPromptSubmit 前置检查）／Skills 决策层（8 个 markdown 技能＝任务契约：参数/命令/输出/边界）／Agents 执行层（`background: true` 把技能包成后台进程）。铁律：**调度用后台 Agent、执行用同步脚本**（对生成脚本禁 run_in_background/tail -f），并行编排与阻塞执行彻底解耦。工程观：磁盘优先开放格式（.glb/.spz/.png/.mp3 + N-slug.ext 索引）、身份与状态分离（object.json 只写身份、状态进请求 JSON、--regenerate 多版本共存）。一键 blast 9 步，每物体各开一个 Agent 扇出＝并行的秘密。

**Why**：与本项目「一句话驱动产线」同构（≈game-autoflow 六段、bot 画像、板载 bots 扇出），12.5k★ 背书的已跑通同类。
**How to apply**：编排骨架可搬（driver-bot 编排层）；生成层不搬（它依赖 World Labs/Meshy/ElevenLabs，本项目靶是单文件 game.html）；上游半年未动，学模式不学源码。档案见 Develop/0-调研/image-blaster/。关联 [[v2-architecture-synthesis]] [[project-v2-state]] [[blender-skills-reference]]
