---
name: resource-linkage
description: 资源使用登记扫描·升级联动——扫各消费方 uses.yaml 出全景/反查/未用清单与版本差异（🔵待联动）。只读，凡问「谁在用某资源/哪些资源没人用/升级查联动」就用本技能。
---

# resource-linkage · 使用登记扫描 + 升级联动

单份原则下使用=拷贝；消费方（OS/App/*、OS/Engine/*）拷贝使用份时登记 `uses.yaml`（id + version 锚点 + copied + into + note），活读型消费方（如网络资源库，经 console 实时读全库）写 `uses: all`。**登记制约定见 [resource-ops](../../Flows/resource-ops/SKILL.md)**。

## 用法

```bash
# 1. 全景：消费方 × 资源 × 版本差异（🔵待联动）
node Develop/Resource/Skills/Tools/resource-linkage/scripts/linkage.mjs

# 2. 反查：谁在用该资源（含活读方）
node Develop/Resource/Skills/Tools/resource-linkage/scripts/linkage.mjs --who <id>

# 3. 未用清单：从未被任何消费方登记的资源
node Develop/Resource/Skills/Tools/resource-linkage/scripts/linkage.mjs --unused
```

## 联动流程（无自动化）

资源 bump version（如上游回访升级）→ 跑全景出 🔵待联动清单 → **用户拍板** → agent 逐个执行：重拷使用份 + bump 消费方 uses.yaml version + 台账记一行。引擎管家（openmausbot-source）升级走其既有 SOP（engine.yaml 防误删），本脚本只负责把它列进清单。

## 行为细则

- 只读不写：脚本永不改任何文件。
- item 版本取 AssetLib 各包 meta.yaml 的 `version:`（日期制）；uses.yaml 锚点=拷贝时快照的该值；字符串不等即报待联动。
- 消费方根固定扫描 `OS/App/*` 与 `OS/Engine/*` 下带 uses.yaml 的目录；`uses: all` 视为活读全库。
- Run/WorkSpace 临时拷贝不登记（Run 级 refs 已有记录）。

## 产出判据

全景输出三段（消费方分组的登记明细 + 待联动计数）；`--who` 输出消费方与锚点一致性；`--unused` 输出未登记资源清单。
