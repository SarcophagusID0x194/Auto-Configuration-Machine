---
name: git-management
description: 2026-11-24 项目已接 git 管理：内网远端首推 main+v1.2.0 基线；排除规则、协作约定与 .gitignore 锚定误杀教训
metadata:
  node_type: memory
  type: project
  originSessionId: sess_dbab0852-e2d2-4120-a9bf-dcbefeca716d
---

2026-11-24 项目 XX_MiniGame2 正式接 git 管理（用户拍板 Snapshot 与 OpenMausBot 均全量入库）。**2026-12-21 本地目录双删定局**：v1+v2 本地目录已删除、launchd 服务 com.minicompy.server（v1 的 8787 服务器+3 个 ACP 适配器，桥接 ZCode/DeepSeek 活跃会话）与 com.xxminigame.console8830（v2 控制台）一并停服清 plist——用户拍板「照删不误，服务一并停」，minicompy 平台就此退役；两远端仓（XX-MiniGame `12f628c`、XX-MiniGame2 `e210ca17`）=唯一正身，要用就重新 clone；恢复 clone 后需重建 8830 launchd 常驻（做法见 v2 仓 DevLog 2026-11-27）与 .zcode/config.json。v1 非git区 2.26G（Runtime/Works/Knowledge/AssetLib）与凭据.md 随删永久丢弃，用户明确放弃归档。

- **远端**：`http://172.31.2.246:49300/dongchunguang/XX-MiniGame2`（内网 Gitea；匿名只可读，写需凭据。本机 push 凭据存 macOS 钥匙串 osxkeychain——账号 dongchunguang，密码不落记忆，查法：`printf "protocol=http\nhost=172.31.2.246:49300\n\n" | git credential fill`）。首推 `main`（root commit 258029f，14587 文件）+ 注解 tag `v1.2.0`（对齐小游戏开发流 v1.2.x）。
- **排除规则**（.gitignore）：`/Runtime/`（运行产物 585M，**必须锚定根目录**）、`/.zcode/`（个人配置）、`.DS_Store`、`**/.git/`。其余全量入库（约 263MiB 文本为主）。
- **协作约定**：单 main + 语义化 tag；改动照旧走 DevLog（只增不改），commit message 引用对应 DevLog 标题。
- **周度提交节奏**：2026-12-01 第二次入库（三刀切分），tag `v1.4.0`；2026-12-21 第三次入库 `e210ca17`（souls build 目录退役/OpenMausBot 临时文件清退/雷达 5 篇/RUN-1128-023）。大变更提交前必做：磁盘核实是真删还是丢失（DevLog/台账对质）+ 磁盘-vs-索引对账。
- **v1（XX_MiniGame）已退役收档**（2026-12-21，`12f628c`）：同 Gitea 独立仓 `dongchunguang/XX-MiniGame`，此前远端有第三方 ai-ops 加的 Git LFS 追踪提交（`d68d235`，.gitattributes 全二进制走 LFS，png/zip 等），收档时 rebase 之上并推平（LFS 26 对象 80MB）。收官期 70 个从未入库代码文件已救回入库。v1 本地目录与 v2 本地目录用户拟删除，远端双仓=唯一正身；v1 非git区 2.26G（Runtime 1.2G/Works 644M/Knowledge 378M/AssetLib 37M）与本地凭据.md 随删除永久消失（用户已拍板口径见当次会话）。
- **删除本地前金标准验收法**：从远端完整克隆到 /tmp → 本地 vs 克隆 `git ls-files` 清单 diff + HEAD hash 对齐 → 关键文件存在 + `node --check` 启动脚本 + LFS 实体抽查（`file x.png` 应为图像头非指针文本）→ 删临时克隆。2026-12-21 双仓全过（v2 14916 文件、v1 991 文件）。
- **删除抗性两连坑与环境教训**：①删 v1 时两波抵抗——先 macOS 旗标（`Operation not permitted`，`chflags -R nouchg,noschg` 解），后目录写位被剥成 `dr-xr-xr-x`（属主本人，`chmod -R u+w` 解，无需 sudo）；②删除本会话工作目录后 Bash/Node 内核全因 cwd 失效起不来（spawn ENOENT），复活法=用 Write 工具在原路径写占位文件恢复 cwd，把「补删+删占位+终验」打包进最后一条命令。
- **ccgs-roles `.gitkeep` 惯性坑**：该快照上游 .gitignore 始终忽略 `production/session-state/`，快照每次换位置（基线在 角色库/、瘦身后在 开发角色/）都要重新 `git add -f` 补 `.gitkeep`，否则对账必差 1。
- **上手**：根 README.md——Node≥18 零 npm 依赖，clone 后 `启动.command`（win 走 Shell/启动/start-windows.bat）。

**Why（教训，验收环节抓回的）**：首版 .gitignore 写 `Runtime/` 未锚定根目录，macOS 大小写不敏感 FS + core.ignorecase 下连快照库内部的 `.../com.vfx-skill.flipbook/Runtime/` 和 OpenMausBot 的 `server/runtime/` 都被误杀（41 个真内容文件静默丢失）；另有快照内上游 .gitignore 导致 `.gitkeep` 被漏、嵌套 `.git` 会让 git 把快照当空 submodule。

**How to apply**：改动入库前用「磁盘 find vs `git ls-files` 对账（开 `core.quotepath=false`，中文路径否则全假阳性）」闭环验收；新增排除规则一律锚定根目录（`/xxx/`）；新收录第三方快照时检查并删嵌套 `.git`、防其自带 .gitignore 漏文件（漏了 `git add -f` 补）。相关：[[project-v2-state]]
