# DevLog · 2026-11-17 改名 minigame-develop-flow + WorkSpace 目录重构（含验证记录）

> 本档案随 App 改名自 Develop/App/GameAutoflow/ 迁入（历史 DevLog 一并迁来，只增不改继续）。

## 改了什么

1. **改名**：`game-autoflow`（小游戏全自动流程）→ **`minigame-develop-flow`（小游戏开发流）**。
   - 文本层：APP.yaml（id/name/meaning 同步新布局与管家通道）、flow.yaml（id/name，version 1.0.0→1.0.1）、icon/name.txt、console/rules.yaml 头注、build/openmausbot/team.yaml 头注、两份资源 meta.yaml used_by。
   - 目录层：OS/App/、Develop/App/GameAutoflow→MinigameDevelopFlow、Runtime/tasks/ 三处 mv。
   - **runner 自定位**（改名免改代码的根治）：APP=runner 自身所在目录（fileURLToPath dirname），ROOT=APP 上三级。
2. **WorkSpace 目录重构（Task 两种形态拍板的落地）**：flow 任务目录 = **`Runtime/tasks/<app>-RUN-<MMDD>-<NNN>`**（app-id 加任务 id，可识别），内建 **WorkSpace/** 工作空间——做游戏的所有东西都在这（refs/ 原始输入 + 各步骤交付 docs/src/assets/output/），每个 bot 都在这里操作；账本（run.yaml/state.json/events.ndjson/bindings/bots 卡）与步骤记录（stages/<step>/brief+log）留任务根。**WorkSpace 内部布局 = App 特定**（由本 App flow.yaml out 契约自然定义，词典已记，非通用规范）。
   - server/index.mjs：resolveRunDir 双布局（新优先/旧兜底）、nextRunId 双扫、flow-start 建新布局（refs→WorkSpace/refs）、listRuns/flowDetail/inputs/rename/action/run-file 全换 resolver、run-file `refs/` 前缀映射、产物清单走真实相对路径。
   - runner.mjs：work 统一=WorkSpace（本地 bot cwd、deliverOk 一律相对 WS、管家任务书「执行环境」段=WS 绝对路径、上游内联、返工参数双读）。
   - bots：planner refs 双布局；packer `up(p, step)` 显式步骤名双布局 + outDir=WS/output；publisher outDir 双布局（coder/artist/reworker 写 cwd 天然适配）。
   - console.js：GDD 双路径（WorkSpace 优先回退旧）；结果视图 disp() 剥 WorkSpace/ 前缀显示、链接用真名。
3. **管家装载自动化（上一批，本轮一并验证）**：runner 派单前 ensureTeam（team.yaml 存在即子进程 `openmausbot team apply`，幂等/每进程一次/失败降级不阻断）；dispatch 加 waitBotIdle（list_bots busy 位，占用串行等待）。

## 验证（全绿）

- `node --check` × 9 文件过。
- 旧 Run 兼容：RUN-1115-002（needs-human）/003（done）归入新 App 名下，flow-detail 12 产物正常。
- 端到端 RUN-1117-004（已清）：flow-start 建 `minigame-develop-flow-RUN-1117-004/WorkSpace/`；**管家策划 43s 交 211 行 GDD 进 WorkSpace/docs/**（真消化了自定义提示「苹果闪烁时吃下得双倍分」进玩法）→ 板载 程序/美术/整合（交付全落 WorkSpace）→ needs-human → accept → publish → done；产物清单 12 件带 WorkSpace/ 真实路径，GDD 视图新路径读取正常。
- **ensureTeam 自动装载实证**：dispatch 后手动 `team apply` 答 `No changes.`——soul/团队铁律确已由 runner 自动装入管家，零感知。

## 坑（本轮新增）

1. **runner ROOT 层级**：自定位第一版把 OS/App/<app> 当两层（少算一级）→ `OS/OS/Platform` 模块找不到；OS/App/<app> 离根 **3 层**。已改 `path.resolve(APP, '..', '..', '..')`。
2. **packer 旧布局映射**：产物首段 ≠ 步骤名（src/ 属 code、docs/ 属 plan、assets/ 属 art），regex 推不出来——`up(p, step)` 显式传步骤名。

## 遗留

- 规约 §3 状态已更新（走通记录 + available≠能干活 + 自动装载语义）；§6 Run 目录结构描述已随词典更新。
- 测试 Run 已清；用户 RUN-1115-002/003 留档未动。
