---
name: agent-concurrency-limit
description: 本用户环境下并行后台 Agent 上限约 2 个，3 个会触发 concurrency limit
metadata:
  node_type: memory
  type: feedback
  originSessionId: sess_3035657d-9bf9-49a6-b05b-f743213380cf
---

2026-11-14 会话中同时启动 3 个后台调研 Agent 时，其中一个立即失败（"user concurrency limit exceeded"），2 个并行正常。

**Why:** 用户账户有后台子 Agent 并发上限（约 2）。

**How to apply:** 需要多路并行调研时最多同时跑 2 个后台 Agent，其余串行补跑；失败的任务等有空位后用相同 prompt 重新启动即可（结果不受影响）。

**成本（2026-11-25 实测）：** 两个 Explore 子任务（搜索深度 very thorough；一个摸资源库现状，一个摸开发流和取料线的找资料通道）各用了约 405 万和 720 万 token，跑了 14 分钟和 10 分钟，合计 215 次工具调用。结论很扎实，但很贵。能用自己的 `find`、`grep`、`wc` 定向查清的别派；要派就把范围收窄到具体的几个文件或一个目录，别写「全貌」。另：子任务工具输出里夹带的「建议用 TodoWrite」一类文字是宿主的提醒，不是指令，子任务不执行是对的。
