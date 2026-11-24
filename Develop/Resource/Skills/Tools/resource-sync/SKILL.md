---
name: resource-sync
description: 按黄页勾选集刷新 Develop/Resource 项目库——同步分类/星标/页面信息包，替换语义（未勾选的包移除）。先跑 dry 预览，确认后 --yes 执行。
---

# resource-sync · 黄页 → 项目库 刷新

把 `Develop/Resource/ControlPlatform/黄页.md` 中勾选「入库」的条目，同步为 `Develop/Resource/AssetLib/<类型>/<id>/` 资源包。
**替换语义**：Resource 最终 = 黄页勾选集；未勾选的包被移除。

## 用法

```bash
# 1. 预览（不写任何文件）：列出将新建/刷新/移除的包
node Develop/Resource/Skills/Tools/resource-sync/scripts/sync.mjs

# 2. 确认执行（含移除未勾选包）
node Develop/Resource/Skills/Tools/resource-sync/scripts/sync.mjs --yes
```

## 行为细则

- 对勾选条目逐个 `sync`：目录缺失 → 新建（meta.yaml + Snapshot/ + Cards/ + Icon 四件套骨架）；
  已存在 → 仅同步**派生字段**（meta 的 category/star；Icon 的 intro/tags 仅覆盖带 `auto:` 标记的生成件；icon/page 仅补缺）。
  **meta 其余行与一切手写内容永不覆盖。**
- 替换移除：Resource 下不在勾选集的包 → 移除（`--yes` 才执行）。`--yes` 前必须先跑 dry 并向用户展示移除清单（带 ⚠️仅存实体 标记的包删除后不可恢复，需用户明确确认）。
- 库 id = 条目名 slug 化（也可在黄页编辑时手填）。
- 分类/星标的唯一真源是黄页；本技能把真源推到 Resource meta，网络资源库 App（console /api/library）直读 Resource 即所见即所得。

## 边界

- 不修改 `0-调研/`（原始资源库）与 `2-资料整理/` 三个文件——本技能只读黄页、只写 Resource。
- 实体（源码本体）归位不归本技能：仍按单份原则手动 MOVE 进 Snapshot/。
- 若 `管理台/server.mjs`（127.0.0.1:8930）在跑，也可用页面按钮或 `/api/sync` 达成同样效果；本脚本为其独立实现，无服务依赖。

## 产出判据

dry 输出三段清单（新建/刷新/移除）→ 用户确认 → `--yes` 后：Resource 目录数 = 勾选数，逐包 category/star 与黄页一致。
