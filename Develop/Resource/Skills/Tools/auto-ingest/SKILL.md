---
name: auto-ingest
description: 自动入库执行体（2026-11-26 取消入库拍板）——产线总结阶段把提炼件写进 AssetLib 与经验库：一律 candidate、同名不覆盖、不碰黄页/词表/台账、不经控制台 8830。被 minigame-develop-flow 与 minigame-feed-flow 的存档/发布环节调用。
---

# auto-ingest · 自动入库执行体

2026-11-26 厂长定令「资源库完全自动入，取消拍板；两条线都接」的执行体。读提炼件目录（本单 `WorkSpace/docs/items/` 或发布环节包的资源对象/模块），放对 AssetLib 类型目录，并在经验库留痕。

## 三条护栏

1. **一律 candidate**：卡真源里发现 `status: verified` 改回 candidate 并计数——verified 只由真实 Run 触发，自动不预支。
2. **同名不覆盖**：目标位置已存在就跳过并记 `skipped`，防重跑/多单撞车。
3. **只写资产库 + 经验库留痕**：不碰黄页/词表/台账，不经控制台 8830 写接口（8830 对资源库仍只读、不重启）。

## 用法

```
node Develop/Resource/Skills/Tools/auto-ingest/scripts/ingest.mjs \
  --from <件目录的父目录> [--run <RUN名>] [--root <仓库根>] \
  [--exp <经验库根>] [--as-type <类型目录前缀>] [--dry]
```

- `--from` 下每个带 `meta.yaml` 的子目录算一件。
- 落点优先级：`--as-type` 显式指定 > meta 的「建议落库位置/落库位置/location/dest」> type 猜（project-snapshot→`游戏/网络范本集`，standard-piece→`游戏/游戏代码框架库`）> `暂时存储/` 兜底。
- `--exp` 给了就把同一批件拷一份到 `<exp>/<RUN>/自动入库/`（经验库留痕）。
- `--dry` 只出 JSON 回报不落盘。
- 回报 JSON：`count / written / skipped / items[{name,to,skipped,demoted}] / exp`。

## 谁调它

- **取料线** `minigame-feed-flow/bots/stash.mjs`：存档员体检后，`docs/items/` 自动入库 + 候选包拷经验库。
- **开发线** `minigame-develop-flow/bots/_stash.mjs`（发布官调）：资源对象（`assets/` 下一对象一夹，`--as-type 游戏`）与模块（`src/modules/*.js`，`--as-type 引擎与管家`）自动入库。

## 自测记录（2026-11-26）

临时 root 下：两件（一件建议位置+verified 卡、一件 type 分流）→ dry 正确报 `demoted:1`；真实写入落对两个类型目录、verified 降级为 candidate；重跑两次全 `skipped`；`--exp` 经验库留痕正确。开发线 wrapUp 用临时 root 跑通，资源对象与模块各落对目录。
