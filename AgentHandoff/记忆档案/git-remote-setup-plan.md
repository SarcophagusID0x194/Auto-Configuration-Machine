---
name: git-remote-setup-plan
description: 项目接入 git 管理：内网远端仓库已建（空），2026-11-24 全量入库方案已呈待拍板（Snapshot 与 OpenMausBot 两决策点）
metadata:
  node_type: memory
  type: project
  originSessionId: sess_dbab0852-e2d2-4120-a9bf-dcbefeca716d
---

2026-11-24 用户要求把项目 git 管理起来让别人能用，方案已呈、**先不改待拍板**。

**远端**：`http://172.31.2.246:49300/dongchunguang/XX-MiniGame2`（内网 Git 平台）——已核实可通且是**空仓库**（无分支，可直接首推）。本地 XX_MiniGame2 尚未 git init。

**摸底硬事实（已验证）**：
- 总 ~860M；Runtime/ 585M=每单 Run 工作区/checkpoint/日志/node_modules → 不入库；.zcode/（个人插件配置）、.DS_Store → 忽略
- 入库范围 ~272M/14584 文件：Shell/ 0.5M + OS/ 119M（OpenMausBot vendored 118M，LICENSE/NOTICE 齐全）+ Develop/ 152M（AssetLib 151M≈30+ 第三方 Snapshot）
- **无硬编码密钥、无硬编码本机路径、零 npm 依赖**（无 package.json，Node≥18 即跑）——启动.command 已覆盖 mac/Linux/Windows WSL，分发条件现成
- **隐患**：AssetLib/角色库/ccgs-roles/Snapshot/ 内嵌上游 .git——git 会当空 submodule 内容全丢，首推前须物理删除该 .git

**方案要点**：单 main+语义化 tag（对齐 v1.2.x）；commit 引用 DevLog 标题；README 三行上手。两个决策点待拍板（均推荐「全入库」）：
1. AssetLib Snapshot 151M 全入库（符合卡=直粘源码/单份原则；将来开源再剥离无 LICENSE 项 pixelcafe-openskills）
2. OpenMausBot 118M vendored 入库（内网用户未必通外网；入库保证开箱即用）

执行序列：删嵌套 .git → 写 .gitignore+README → init -b main → 全量 add 首提交 → remote add+push（http 首推需内网凭据，包大可调 http.postBuffer）→ tag → 网页端配可见性/成员。见 [[project-v2-state]]。
