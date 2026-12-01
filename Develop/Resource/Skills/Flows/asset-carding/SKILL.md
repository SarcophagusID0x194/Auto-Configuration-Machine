---
name: asset-carding
description: 资源素材化整理·素材库更新——把 AssetLib 资源 item 按 v3 三级分类（主类型7/分类型/内容标签）盘点素材、提炼成卡（游戏素材卡+工具技能卡）随实体落 Cards/；以及素材库的维护（verified 晋升/类型增删/体检 lint）。凡用户要求「素材化整理」「出素材卡」「做成工具卡」「素材库更新/体检」时使用。
---

# asset-carding · 资源素材化整理 + 素材库更新

把 AssetLib 里的资源逐个「素材化」：按类型盘点素材 → item 留清单 → 高价值素材点提炼成卡。**v3 卡随实体（2026-11-19 定稿）**：卡落实体家的 `Cards/`（游戏项目=项目内 `Cards/<主类型>/`；技能库=库内 `Cards/` 平铺）。卡协议唯一语法书 = [00-游戏素材特征标准](../../../../1-项目开发/游戏素材化/00-游戏素材特征标准.md)（三级分类/两类卡/工具技能类/目录规范/检索优先级）；旧货架已退役（2026-11-20：A5 迁 28 卡回各项目、11 张外卡归 网站记录/gamedev-nav）。纪律继承 [resource-ops](../resource-ops/SKILL.md)（无自动化/拍板/单份原则）。

## 流程 A · 素材化整理 `<item-id>`（用户点名哪个 item 才做）

> 触发一路：用户单独点名（「把 X 素材化整理」）——对**存量 item** 补做。新资源在总结阶段自动入资源库（见 [resource-ops](../resource-ops/SKILL.md)），不再有人工入库环节。

1. **读料**：item 的 `Snapshot/`（源码/文档）+ `Source/` 调研结论 + `Core/recipes.yaml` 已有候选。
2. **盘点**：按 33 类 cardType（词表）扫一遍，产出 item 侧 `Core/素材清单.md`——表列 `类型｜素材点｜参数级（是/方向）｜货架卡`；无素材的类型不列。
3. **成卡落 Cards/**：清单里**别的游戏可能复用**的素材点才成卡（不是搬运全部）：
   - 写 `<项目>/Cards/<主类型>/<slug>.md`（主类型目录 = 00 标准第二节枚举名；v3 三级分类字段 major/sub/intent/content/tags）；
   - 每项目 1 张**游戏特征卡**（根级，gameStyle/atmosphere/gameTypes/theme——整体气质锚点）；
   - **UI 布局卡正文必须内嵌 SVG 布局图**（分区/栅格/尺寸标注，可转 canvas 绘制）；
   - 首卡一律 `status: candidate`；
   - 参数级纪律：有实据就写参数级；没把握写方向级并在首用例时深化——**深提取跟 Run 走（imitations/），不在这步硬编**。
   - 旧货架 33 类 cardType 卡为存量（迁移期双读可检索），新卡一律 v3 卡随项目。
4. **收尾**：item 不留同内容底稿（清单里标"货架卡 id ✓"即指针）；黄页不动（卡片不进黄页）；**台账记一行**（item 名+出卡数+类型清单）。
5. 素材化**永不搬实体**：卡只持指针，实体按需定点快照。

## 流程 B · 素材库更新（用户点名才做）

- **verified 晋升**：某卡经产线 Run 真用且验证有效 → `status: candidate→verified` + 台账——这是配方复利的沉淀出口，只能由真实 Run 触发，不得预支。
- **类型增删**：分类型枚举扩充须按 00 标准评审登记 + 建目录/迁移卡 + 台账。
- **卡废弃/合并**：用户逐卡确认后删改（删除不涉实体，可从 source 重新提炼）。
- **体检**：`node Develop/Resource/Skills/Flows/asset-carding/scripts/cards.mjs --lint`（v3/旧货架双读：frontmatter 缺字段 / 主类型枚举外 / id 重复 / source 指向不存在的 item 都会报）；默认无参=全景索引（App 挑选前先跑一遍看有什么可挑）。

## 流程 C · 工具卡（工具技能类，2026-11-19 厂长拍板增设）

> 完整协议见 00 标准第十二节；这里只记操作纪律。工具卡=造内容的**能力**卡（blender 技能/试玩脚本/转换配方…），回答「什么时候派它上场」。

- **卡随库**：卡落实体家的 `Cards/<技能名--用途>.md` 平铺——AssetLib 技能库 item 内 / `Develop/App/Skills/Cards/`（池根）/ `Develop/App/<app>/Skills/Cards/`（单 App 专属）。不占游戏素材 7 主类型。
- **卡=唯一元数据真源**：不做 skill.yaml 等旁路（两处写必发散）。
- **两级供给**：外来库（如 blender-skills 96 技能）不批量出卡——runner 从 SKILL.md frontmatter 自动提 name+description 出索引行（零人工兜底）；谁好用用户点名才补卡头（先 2~3 张高频候选：图集导出/渲染预设/spritesheet 转换）。一矿别出 98 卡。
- **字段**：`card: 工具技能类` + name/for(工位)/use(一句话)/input/output/deps(Blender·无头浏览器·纯代码)/fits/notFor/source(回指技能目录)/status/tags；甄选匹配 `for > fits/notFor > tags`。
- **verified 纪律同素材卡**：真实 Run 用过一次才晋升。

## 覆盖义务（2026-11-20 拍板）

**每个游戏素材（游戏类 item）都应分析出游戏素材卡**——游戏类 item 入库后逐步素材化，未出卡的 item＝待素材化缺口（cards.mjs 索引可查）。节奏仍由用户点名驱动（无自动化不变），但「这个 item 还没卡」算已知缺口，不算完成态。

**卡种按 item 类型判定**（判定表真源=00 标准第十二节「卡种判定」）：游戏类（含代码框架库/生资源库子类）＝特征卡×1+素材卡 N；技能库/游戏APP＝工具技能类（**平铺** `Cards/<技能名--用途>.md`，不占 7 主类型子目录，字段 name/for/use/input/output/deps/fits/notFor）；角色库＝不出卡（Profile 编译路线）；网站记录/汇总类＝Source 即价值，卡=点名案例卡；引擎与管家/工具类＝视价值点名。

## 硬规则

- 卡协议字段不齐不上架（--lint 必须干净）。
- 未经验证只叫 candidate；verified 只能来自真实产线 Run。
- 卡单份原则：卡随实体——实体家的 `Cards/` 是卡的唯一家；item 侧清单只留指针。
- 拍板：素材化哪些 item、成卡哪些素材点、精修哪些工具卡、晋升哪张卡——全由用户点名。
