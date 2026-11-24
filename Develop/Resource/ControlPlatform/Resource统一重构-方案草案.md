# Resource 统一重构 · 方案草案 V0.2

日期：2026-11-18（V0.2 增补：来源档/资源卡/定点快照——采纳 2026-11-18 案例库建议）  
状态：**待用户拍板**（拍板前不动任何文件）  
来源：用户 2026-11-18 提案——三库统一为 Resource，内分 ControlPlatform + AssetLib，Item 四目录（Origin/Source/Icon/Core）  
现状：Resource 19 包｜0-调研 残余 12 项目档 + 报告/雷达｜2-资料整理 7 项｜console 直读 Develop/Resource（index.mjs:24）

## 1. 评审意见

**这个方案解决的是真问题**：

1. **一次讲解成本**：现在要讲"三库漏斗"（0-调研→2-资料整理→Resource）才能让人找到东西；统一后只有一个 Resource 根，ControlPlatform=治理面、AssetLib=资产面，一眼分明。
2. **Core 层切中要害**：与产线已定的七维制作维度（玩法/节奏/手感/画风/音效/UI/代码框架）完全同构——Core 就是"每个资源的配方提取层"，App 的养料从此有了标准接口，不再散在 Study 笔记里。
3. **Source 独立成目录**：来源（url/抓取时间/原始线索）从 meta.yaml 三行字升级为一等公民，溯源和重抓都有了落点。
4. **类型目录物理化**：现在分类只是 meta 里的字符串，找"角色库"要靠筛选；物理目录后天然可导航。

**三个风险点（方案里已内置对策）**：

| 风险 | 对策 |
|---|---|
| 迁移动 30 包 + 12 调研档，量大易错 | 分 4 步走，每步验收；全程脚本化 MOVE+改 meta，不复制实体（单份原则） |
| 替换语义会误删"未进黄页"的新类型目录（如暂时存储） | 替换范围排除 暂时存储/；黄页未跟踪的目录不参与替换 |
| console/管理台/skill 三处消费点要同步改 | 列入迁移第 3 步，一次改完 + 验收脚本 |

## 2. 目标结构

```text
Develop/Resource/                # 唯一资源根（对外统一接口）
  ControlPlatform/               # 治理面（人 & agent 管资源用的）
    黄页.md  词表.yaml  台账.md  README.md  _meta.yaml
    管理台/                      # 管理网页
    报告/                        # ← 0-调研/报告
    雷达/                        # ← 0-调研/雷达
    执行流程.md                  # 总纲（现 资源库执行流程-草案.md）
  AssetLib/                      # 资产面（类型 = 物理目录）
    工具类/
    角色库/
    技能库/
    工程结构库/
    引擎与管家/
    游戏/
      JS范本/
      微信范本/
      网络范本集/   # 来源档+资源卡（例 threejs-cc）
      其他范本/
    网站记录/                    # 来源档的家（站点调研 + 案例提炼卡）
      <站点>/                   # 例：threejs-cc/（外部案例库一档）
        README.md               #   站点调研结论（分类/站长/活跃度；雷达行升级）
        Source/                 #   站点来源信息（url/抓取时间）
        卡片/                   #   案例提炼卡，一案例一文件（七维 frontmatter）
    暂时存储/                    # 新收录未分拣暂存（分拣后归位；不参与替换语义）
    _meta.yaml
  manifest.json                  # （可选）对外发现入口
```

## 3. Item 四目录规范（AssetLib 内每个资源）

```text
<item>/
  meta.yaml        # 档案：id/type/category/star/used_by/focus + source 摘要 + upgrade
  Snapshot/        # 原始实体快照（pristine；单份原则唯一份；原 Origin）
  Source/          # 来源：url、抓取时间、原始线索/转录、调研结论
  Cards/           # 资源卡（案例提炼卡）
  Icon/            # 前台展示：icon.svg + tags.yaml + intro.md + page.html
  Core/            # 提炼精华 = App 养料（核心增量！）
    recipes.yaml   #   配方索引：按七维（玩法/节奏/手感/画风/音效/UI/代码框架）+ 配置/打击感/生成配方
    notes/         #   原 Study 内容迁入（只增不改）
    assets/        #   提炼素材切片：图片 / 音效 / ui-svg / 代码框架模板
```

- **Study 溶解进 Core**：notes=原 Study（只增不改不变），recipes/assets 是新增的"可被 App 直接吃"的层。
- **Core 与 App 的关系**（对齐产线既定设计）：App 内置配方=板载保底；item Core=可选养料库；`focus: true` 的 item 由 App 装配逻辑默认关注（推荐显式字段而非星标推断，可被刷新同步）；其他资源=AI 按需选材。
- **配方可反向入库**：App 内置配方拷入 AssetLib 成为一个 item（如 工具类/配方集），纳入同一治理。

## 4. 新旧映射（30 包 + 0-调研 残余）

### 4.1 类型映射（词表 11 分类 → 8 资产目录）

| 新目录 | 吸收旧分类 | 迁入条目 |
|---|---|---|
| 工具类 | 工具与采集、美术与音景(工具)、前端(工具) | pixel-perfect-kit、code-viz-tools、img2threejs、awesome-selfhosted? |
| 角色库 | 角色库 | ccgs-roles、agency-agents、agency-agents-personas |
| 技能库 | 技能库 | anthropic-skills、mattpocock-skills、mattpocock-writing-for-agents、pixelcafe-openskills、gamedev-agent-skills |
| 工程结构库 | 项目结构化参考(工程)、前端(工作台) | claude-code-game-studios、ohmygame、workstation-BOSS、ekko-studio |
| 引擎与管家 | 引擎与管家、游戏技法(运行时) | openmausbot-source、google-three-live、acp-protocol? |
| 游戏/JS范本 | JS游戏范本 | abyssal-garden、js-splatoon、room-at-dawn、jimao-engine、网页游戏-8-链接源码存档 |
| 游戏/其他范本 | 微信游戏范本(空)、赛道(游戏demo) | lol-demo、lumio-games、ai-iterating-game-agent? |
| 网站记录 | 赛道(资讯/清单)、护栏(线索) | uncharted-waters2-ai、护栏轮子清单(雷达)、后续网页存档 |
| 暂时存储 | （新） | 新收录未分拣暂存 |

### 4.2 0-调研 残余处置（统一的关键一步）

| 现存 | 去向 |
|---|---|
| 报告/ 雷达/ | MOVE → ControlPlatform/（治理面） |
| 各项目 README 调研结论 | → 对应 item 的 `Core/notes/`（只增不改） |
| 各项目 Source 线索（上游/日期） | → 对应 item 的 `Source/` |
| 各项目 快照/ 实体 | → 对应 item `Origin/`（Resource 已有的不重复；单份原则核对后原档删除） |
| 0-调研 目录本体 | 清空后删除——**三库统一完成的标志** |

## 5. 消费链改造（迁移第 3 步，一次改完）

| 消费方 | 改动 |
|---|---|
| console server（index.mjs:24） | RESOURCE_DIR → `Develop/Resource/AssetLib`；listCentralResources 改两层扫描（类型目录/条目）；其余逻辑不变 |
| 管理台 server.mjs | LIB → ControlPlatform；大小/删除原始扫描路径改 item 内（Origin/Source）；syncRow 写 AssetLib 路径 |
| resource-sync skill | 路径同步；替换语义范围 = AssetLib **排除 暂时存储/** |
| 画像/11 规范 | 重写为 Item 四目录版（Origin/Source/Icon/Core）；Core 配方格式定稿 |
| 网络资源库 App | 零改动（直读 Resource 的路径由 server 改） |

## 6. 游戏 tag 建议（新增受控轴，词表 v2.0）

只给 游戏 类条目加两个轴（其余沿用）：

```yaml
dim:   2d | 3d | 2.5d          # 维度（单选）
style: 像素 | 手绘 | 扁平 | 矢量 | 写实 | 低多边形   # 画风（1–2，按需增长）
```

现有游戏条目首标：abyssal-garden=3d/低多边形（WebGPU 程序化）、js-splatoon=3d/卡通、jimao-engine=3d/写实 PBR、网页游戏 8 链接=2d+3d 混合（逐个标）。存量 19 包一次性补标。

## 7. 迁移步骤（拍板后执行）

| 步 | 内容 | 验收 |
|---|---|---|
| 1 | 建骨架：Resource/ControlPlatform + AssetLib 九目录；2-资料整理 七项 MOVE 进 ControlPlatform；0-调研 报告/雷达 MOVE | 治理面文件齐、黄页可读 |
| 2 | 30 包迁移：按 §4.1 MOVE 进类型目录（不复制实体）；meta 注入新 category；Study→Core/notes；Source/ 建档（从 meta.source 展开） | 目录数=30；grep 无旧 category |
| 3 | 消费链改造（§5 五处）+ 全库脚本校验 | console 19 条可见、管理台三页签正常、skill dry 通过 |
| 4 | 0-调研 溶解（§4.2）+ 词表 v2.0（8 分类对齐+游戏双轴）+ 存量补标 + 规范回写 | 0-调研 目录消失；抽查 3 个 item 四目录齐 |

## 7.5 来源档与资源卡（V0.2 增补：外站案例库的打开方式）

> 本质："知识在外站、价值在提炼"的资源——**存卡片，不存实体**（933 例全下载违背体积三档与单份原则）。零新机制：来源档=站点级 item，卡片=档内文件。

- **卡片格式**（六行即够，自带七维 frontmatter，不进词表/不进黄页——黄页只记来源级一行）：

```markdown
---
source: https://threejs.cc/case/xxx
dim: [音效, 画风]        # 七维：玩法/节奏/手感/画风/音效/UI/代码框架
captured: 2026-11-18
---
# 赤龙 · Crimson Loong
一句话：山峰古建间一条赤龙，模型/纹理/音符全代码生成
可提炼配方点：程序化音符生成 → 音效维配方候选
模仿价值：中（要模仿时再定点快照）
```

- **两个动作（不是目录）**：
  1. **定点快照**：真要模仿（清洁室需读实现）或配方必须本地可读时，才把该案例实体抓下来——落 `游戏/JS范本/<案例>/` 成正式 item（Origin=实体）或直接进 Run 工作区；
  2. **毕业**：卡片价值确认后可升级为正式 item。
- **卡片三出口**：共性 → 七维配方候选（item Core / 配方集）；单点专项 → imitations/（产线侧笔记）；高价值要点 → 大脑知识（"类似xxx"兜底）。
- **提炼节奏**：不立 KPI。跟着 Run 走（用了/驳回了某案例→顺手成卡）；开源专题优先（有源码才提炼得动）；纯展示类卡只留画风一行。
- **建档时机**：首个真实用例出现时建（雷达行升级为来源档），卡片格式立刻有真样本。

## 8. 待拍板（回复编号即可）

1. **目录命名**：ControlPlatform / AssetLib 用英文（建议，代码友好）还是中文？
2. **微信范本**：并入 游戏/其他范本（建议），还是并列 游戏/微信范本？
3. **Study→Core/notes**：确认溶解方式（建议 notes 子目录，只增不改不变）？
4. **0-调研 溶解**：按 §4.2 全部归位后删除 0-调研 目录（三库统一的标志动作）——确认？
5. **focus 机制**：显式 `focus: true`（建议，可被刷新同步）还是 星标≥4 自动？
6. **img2threejs / google-three-live / acp-protocol 归属**：工具类 or 工程结构库 or 引擎与管家（§4.1 中标 ? 的三个，给个倾向即可）
