---
name: gamedev-resource-recommendations
description: 2026-11-18 给小游戏开发流推荐的 GitHub/文章/站点资源清单（13 张推荐卡已全部起草上架 AssetCards/Game 货架 candidate；统一素材卡库已落地——用户自建货架、App 已接线，runner 模块化后货架索引注入验证 25+ 卡）
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_81f262d3-3e9f-4059-bea3-9fe84b82c483
---

2026-11-18 应用户问「有没有 GitHub 好项目/文章让我们更专业」给出的清单（均真实知名，按小游戏开发流六要素对号）：

**手艺/文章**
- GDC《Juice it or lose it》（Jonasson & Purho）+《The Art of Screenshake》（Vlambeer）——手感两篇神作，与 game-feel.md 同源；建议抓文字摘要进 knowledge 必读
- 《Game Programming Patterns》Bob Nystrom（免费在线+GitHub）——状态机/对象池/游戏循环，canvas-craft 理论后盾
- MDN Game Dev 中心——canvas 2D 游戏教学权威基线

**素材库（真素材层候选）**
- **Kenney.nl**：数千套 CC0（公有领域）2D/贴图/UI 包/粒子/音效——许可零风险、风格统一，真素材层首选；CC0 内联单文件不违零外链宪法
- game-icons.net：4000+ CC-BY 游戏图标（我们禁 emoji 当图标，作轮廓参考）
- Lospec.com：像素调色板库（带 hex），直接喂 art-canvas 调色板配方
- Game UI Database（gameuidatabase.com）：按类型/风格检索真实游戏 UI 截图，ui-hud 选型眼
- jsfxr（sfxr 的 JS 移植，参数化程序音效）——可浓缩进 audio-recipe

**类型配方矿**
- **js13kGames**：年度 JS 游戏赛，获奖作品全开源——与我们形态完全同构（单文件 JS、玩法浓缩），genres/ 首批矿最佳来源
- Phaser Labs Examples：几百个可跑样例——不用引擎但机制参数可抄进类型配方

**已有档案复用**
- gamedev-agent-skills（5.1k★ 76 技能 Apache-2.0）：Resource Origin 已空需重收（disciplines 留全：game-ui-ux/procedural-gen/create-game-assets）
- ohmygame、claude-code-game-studios：流程/工作室级参考（已有档案）

**使用纪律**：素材文件进 Develop/Resource 走用户三库漏斗（App 永不写 Resource）；推荐优先级=参考配方层（抽配方，零许可零体积）＞真素材层（CC0 可选内联，体积预算待拍板）。

**2026-11-18 演进（用户四点回应后）**：本清单拟落成两个新载体——①**App references/mines/ 矿源卡库**：本清单每项=一张指针卡（类型/位置 URL 或 Resource id/特性/许可/抽取状态），首批 12 张已列；与 Resource 卡片墙分工=墙收资产本体、mines 是 App 抽取工作清单。②**Resource 收录规划**：P0=gamedev-agent-skills 重收；P1=js13k 精选 5~10+GDC 两讲摘要+GPP；P2=Kenney/game-icons/Lospec/jsfxr 真素材（缓）。配套 references/genlib/ 生成技法卡库（扁平+demo/，scan→coder；mines scan→planner）并行推进，目录全景与拍板四问见 [[project-v2-state]]；Resource 侧新 AssetLib/Cards 结构见 [[curation-library]]。关联 [[radar-batch-webgame-guardrails]] [[project-v2-state]]

**2026-11-18 载体再演进（用户统一素材化提案，方案已呈报待拍板三问）**：用户提出一切（玩法/代码框架/图片/UI/布局/模型/材质/生图代码/生音效代码/配方…）统一为素材、建统一素材库提供素材卡、App 引用库地址运行挑选、配方内化 App 再精炼——**mines//genlib App 内建提案被取代**：本清单 12 项改为落统一素材库的素材卡（矿源卡=type 文献/范本 的指针卡；GDC/GPP/MDN=文献卡；Kenney/game-icons/Lospec=真素材卡；jsfxr/js13k/Phaser=范本卡），App 产卡先落 references/staging/ 工作集待用户升格。schema 细节（12 主题×5 形态两轴、字段表、asset_lib 引用、四步落地）见 [[project-v2-state]] 同日条目。

**2026-11-18 落地终态（同日稍晚，用户已自建货架+我方接线完成）**：用户自行建 `Develop/Resource/AssetCards/Game/` 货架——类型目录+README 协议（唯一登记处）+_卡模板.md（下划线前缀扫描器跳过）+frontmatter schema（id/type/dim/style/tech/source/status: candidate|verified/captured；卡=轻件，实体在 AssetLib item 的 Snapshot 按 source 定点快照；上架/挑选/沉淀全人工）+两张真实卡（abyssal-whalesong/abyssal-quality-ladder）。**App 已接线**：APP.yaml `assetCards` 字段 + runner parseCardFront/scanAssetCards + brief「素材卡货架」索引注入 planner/coder 两岗（运行期只读、挑选记录暂不记账）；「配方」类型目录=产线验证回沉出口（verified=复利闭环）。server 已被用户适配 AssetLib 新布局（黄页 19 条实测正常）。

**2026-11-18 推荐清单全部上架（本会话执行完毕）**：13 张 candidate 卡已落货架对应类型目录——玩法×5（js13kgames/gdc-juice-it-or-lose-it/gdc-art-of-screenshake/phaser-examples/webgame-archive-8）、代码框架×3（game-programming-patterns/mdn-gamedev/gamedev-agent-skills）、图片×2（kenney-assets/lospec-palettes）、UI×2（game-icons-net/game-ui-database）、生音效代码×1（jsfxr）；全部方向级配方点、captured 2026-11-18、库内矿 source 指 AssetLib 相对路径（如 `AssetLib/游戏/JS范本/网页游戏-8-链接源码存档`）。**并行资源会话已做机械格式校正**：type 词表对齐（玩法→玩法机制 等迁目录）、source 去 AssetLib 前缀、**屏震演讲实为 INDIGO 2013 Dutch Game Garden（AJdEqssNZ-U）非 2015 GDC**——以资源会话的校正版为准。货架现存 25+ 卡（用户并行增持中），plan 任务书货架索引注入实测 25 卡全量出。后续 verified 晋升只能由真实产线 Run 触发（复利闭环，asset-carding 技能管体检）。

**2026-11-18 端到端甄别验证（RUN-1118-005 霓虹弹幕，全 AI，已测完即清）**：真单实测货架全链路——plan+coder 任务书货架段 25 卡注入 ✓；GDD/产物消化 ✓（73KB 零外链零 DOM）。**卡甄别深度的基准判据**：本单仅轻度引卡（juice×1）被判定为正确行为——弹幕玩法被 App 内配方（game-feel/ui-hud）充分覆盖时卡按需挑取即可；**深度消费预期在订单意图命中库卡特长时**（伪 3D/专用音效/特定色板）。本单同时验证了向导单框化五类混写输入（玩法/画风/描述/想法/约束逐条分轨进 GDD 输入整理表）与「无设定」模板/主题默认（GDD 自由设计无模板偏置，主题按参考画风定）。
