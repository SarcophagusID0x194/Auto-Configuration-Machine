---
name: craft-anything-reference
description: craft-anything（两周半34.8k★
  MIT/Apache）＝清洁室复刻引擎：Study→Build→Check→Ready 闭环+320 工具三面一体，game-autoflow 方法参照
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

storytold/craft-anything（2026-10-31 建，两周半 34,841★/7,030 forks，MIT OR Apache-2.0，early alpha 极活跃）。纯 Rust 清洁室复刻引擎：指任意网站/App/游戏 → **Study（检查工具带证据）→ Build（编码 Agent 按指定栈）→ Check（列不匹配项）→ Ready（试玩/继续改）**；"决定权属于你的事用大白话问你"（审批卡≈needs-human）。320 工具（300 引擎）**桌面 App+CLI+MCP 三面一体**，覆盖 native/.NET/游戏文件等，自带反汇编/反编译，Deep 模式可挂 Ghidra；证据记录带 **confidence/coverage/limitations**，大结果摘要先行分页取证；`rebuild --rounds N` 多轮精修；BYO 本机 coding agent。

**Why**：它是"复刻一切"的通用版，game-autoflow 是垂直版——闭环段序可直接校准产线六段。桌面 App+BYO 代理形态与自托管控制台不同，**不是管家替换候选，是方法参照**。

**体量与形态（2026-11-17 实测）**：源码仓库 19.1MB；v0.6.1（2026-11-12）签名安装包 macOS dmg 129MB / Win msi 56MB（下载 9.2 万次）/ Linux 60–70MB / 独立 CLI 27MB / web 版 zip 仅 2.5MB（WASM）。纯本地无云服务：源码（Rust 1.97+ cargo）与安装包两条路都通；Build 步需本机已登录 coding agent（BYO），可选 fal.ai Key。

**视频不是研究对象**（README 全文核实）：320 工具全是反汇编/解码/反编译/抓包/数据库/游戏文件，Study 靶子必须是可检查的 URL/文件/已装应用，不是视频像素。给 URL/游戏文件+点名引擎→画面效果可研究+对照复刻；只给视频→帮不上，那是多模态描述+coding agent 的活（恰是自家 game-autoflow 发起向导的路子：抽帧截图+描述进 refs/）。

**How to apply**：可抄四件——①检查输出=逐项差异清单+相似度（检查器呈现范式）；②证据记录带置信度/覆盖面/局限（研究产物=可引用真源）；③工具三面一体（bot 工具面组织）；④clean-room 姿势（参考游戏=学玩法不抄资产的合规说法）。early alpha，月度回访。档案见 Develop/0-调研/craft-anything/。关联 [[image-blaster-reference]] [[project-v2-state]]
