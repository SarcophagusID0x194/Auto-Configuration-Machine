---
name: resource-auto-ingest-2026-11-26
description: 厂长 2026-11-26 连翻两次资源命令：先「调研→入线索表→入库」（入库=精炼），同日又「资源库完全自动入、取消拍板、两条线都接」——总结阶段 auto-ingest 自动写 AssetLib+Experience，三条护栏 candidate/不覆盖/不走8830；口语指令V1.3、资源规则、SKILL v3、台账与 DevLog 全在项目里
metadata:
  node_type: memory
  type: project
  originSessionId: sess_e7a81fc8-7fe4-4674-99d0-c7e2341ef585
---

厂长 2026-11-26 两次命令翻转资源入库规矩（时间顺序，**后者覆盖前者**）：

**第一步（上午）**：「资源整理的命令变成：调研，入线索表，入库；入库就代表了精炼。请明确这些口语命令并修改对应 skill 和文档。」→ 已执行：修 AssetClue 零宽目录名（`\u200cAssetClue`→`AssetClue`）、建 5 份矿表骨架+README、口语指令 V1.2、resource-ops SKILL/资源规则/skill.yaml/index 三段命令化，旧 `[入库处理]` 标作废。

**第二步（同日，最终态）**：「找料流程中的提炼信息放到 App 实例的运行时下，等到了总结阶段，总结提炼相关信息入资源库和经验库。这些都是自动的，不用人工介入了，已经有一个角色做这个事情。」＋对澄清的回答=「**资源库完全自动入，取消拍板**」「**两条线都接**」。→ 已执行完毕：

- 新链路=调研 → 提炼（落本单 `WorkSpace/docs/`）→ 总结阶段自动入 `AssetLib/` + `Experience/`，**无人工拍板**。
- **执行体** `Develop/Resource/Skills/Tools/auto-ingest/scripts/ingest.mjs`（+SKILL.md/skill.yaml，已登记 index.yaml 与 Resource/_meta.yaml）。三条护栏：①一律 candidate（verified 改回 candidate 并计数）②同名不覆盖（重跑跳过）③只写资产库+经验库留痕，不碰黄页/词表/台账、不经控制台 8830。参数 `--from --run --root --exp --as-type --dry`；落点优先级=`--as-type` > meta 建议位置 > type 猜 > 暂时存储兜底。
- 两条线接入：取料线 `minigame-feed-flow/bots/stash.mjs`（体检后 `docs/items/` 自动入库+候选包拷经验库）；开发线 `minigame-develop-flow/bots/_stash.mjs`（发布官调；资源对象 `--as-type 游戏`、模块 `--as-type 引擎与管家`）、`pg-summary.mjs` 总结模板加自动回存说明、`publisher.mjs` 调用点不变。
- 控制台「存回候选」4 处提示（index.mjs 2 + console.js 2）+ 雷达/find/两库 README/Experience/_meta/专项方案注记全部对齐；**取料线两道人工闸（选深读名单/过目结论）保留**——那是厂长过目权，不是入库拍板。
- 验证：auto-ingest 临时 root 自测分流/降级/重跑跳过/经验库留痕/as-type 全过；开发线 wrapUp 临时 root 实跑 2 件落对目录；8 份脚本 node --check + 6 份 yaml 解析全过；8830 HTTP 200 未重启；git 未提交 HEAD 258029f。
- 存档在项目内：`Develop/Resource/DevLog/2026-11-26-口语命令改三段-线索表与入库即精炼.md`、`2026-11-26-自动入库-取消拍板-两线接入.md`；台账追加决策行。

**仓库里看不出的解读**：这一翻转把 [[curation-library]] 里「两道人工拍板」「[入库处理] 组合指令」彻底作废，旧记忆条目描述的历史流程仍可读但不再是现行规矩；以 `Develop/Resource/资源规则.md`（一页版，2026-11-26 二次更新）为准。相关：[[web-resources-ai-analysis-role-vision]]、[[game-app-production-order-2026-11-25]]、[[scope-engine-only-app-resource-unchanged]]。

**后续注意（11-26 深夜更新——扁平化已执行，此段不再是待办）**：资源库已扁平化，auto-ingest 的 `--as-type` 落点已同步改「游戏素材」（开发线资源对象与模块都落 `AssetLib/游戏素材/`，模块卡 major=代码框架；引擎级模块由厂长点名迁 GameEngine）；type 猜测落点统一 `游戏素材/`（project-snapshot 与 standard-piece 同类）；取料线 stash.mjs 临时体检库形状改 `AssetLib/游戏素材`。sync.mjs 与管理台 server.mjs 有 **CAT_ALIAS 别名映射**兜底黄页旧分区名（游戏→游戏素材等八条），厂长在管理台改完分区即走直连。细节见 [[app-flow-2026-11-26-status-and-plan]]、[[curation-library]]。

**11-26 末再更新（AssetLib 二次精简，三目录去除）**：`暂时存储` 冷区已取消——auto-ingest 的 type 猜测兜底、sync CAT_ALIAS 兜底、管理台 guessType 兜底三处已改 `暂时存储`→`开发结构`；取料线 feed-flow 已彻底删除（其 stash.mjs 不复存在，自动入库现在只有开发线一条接）。AssetLib 终态=**五类**（游戏素材11/游戏技能3/开发角色4/开发技能7/开发结构7），无冷区。细节见 [[curation-library]]。
