---
name: minigame-flow-audit-2026-11-23
description: 2026-11-23 对着代码梳理小游戏开发流（flow.yaml v1.1.1）：岗位任务书四条注入通道、素材卡其实已连（全量清单+词面排序）、四个弱点（不看画面/美术官自量/卡使用无记录/全量清单）、已呈三条精进方向待厂长拍板；同日续=厂长自述哲学链条+调改台审查；**续 4=v1.2.0 已落地**（配料节点/资源对象/调教台接库/经验库/长眼睛；管家不报 token、任务书 58% 是技能清单、IAB 不出帧）；另含资源库 App 介绍显示标记的疑点与「游戏技能库」建库的操作经验；**续 5=v1.2.1 技能两层制 + 首个完整真实 Run 验证单**（续跑含工具师工位首跑、故障裁决首跑、重派提示/_kit 约定/工具师契约修正）
metadata:
  node_type: memory
  type: project
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

**背景**：厂长问「游戏 App 现在的流程梳理一下，定一下未来精进方向；你说它没很好连接素材卡吗」。以下全部是对着 `OS/App/minigame-develop-flow/` 的代码读出来的，不是凭印象。

**流程（flow.yaml v1.1.1）**：15 编制、16 步、28 线、6 泳道。主线＝需求理解师(契约：原话逐条解读/档位/最终素材特征表/校准刻度+扩编单)→策划官(GDD)→制作并行(首席程序+美术官；特效/音频/模块工×3/工具师 7 个可选工位点名才开)→整合台(game.html)→试玩员(体检报告)→厂长验收→发布官 或 优化策划返工工单回制作。故障裁决 triage 收 code/art/pack 失败出修复工单，每 Run 上限 2 次。

**任务书四条注入通道（runner/brief.mjs）**：
1. 岗位知识 `knowledge/<bot>.md`（前 4000 字，所有 AI 岗）
2. App 内置参考资料 `references/assets.yaml` + design/ 目录（写明优先于通用技能库）
3. **素材卡清单**：给 planner/coder/artist/fx/audio；`scanProjectCards` 扫 AssetLib 全树 Cards，跳过工具技能类卡和资源总卡；**全量注入不裁剪**（现 109 张），按「卡的 intent 词在需求契约里出现 +2、content 词 +1」排序
4. **技能清单**：给 artist/coder/fx/audio/toolman；`scanSkillIndex` 扫 `APP.yaml skillLibs` 各根下含 SKILL.md 的目录，全量（现 172 项），每项只带 name+描述前 90 字符，名字或描述命中岗位关键词才标 ⭐

**素材卡「没连接」是我说错了**：素材卡连着且连得实。真正没接的只是 papercraft（当时不在 skillLibs 根内，已修，见 [[papercraft-reference]]）；工具卡按设计不进素材甄选。另一处也说错了：我曾称「目标图先量」没有——其实有：`knowledge/analyst.md` 有参考时出「校准刻度」（人物占屏比/主色板数/灯影比/相机俯角），`knowledge/artist.md` 有 gold pass 画风校准轮并把「旧值→新值」写进 manifest 的 calibration 字段。

**四个弱点**：
1. 产线里没有一步打开游戏看画面——`bots/autoplay.mjs` 只做文件级检查（零外链/配置/结构/manifest 对账），头注释写「真无头试玩需浏览器依赖，留 M2 决策」；runner 里无截图/浏览器代码。
2. 刻度由美术官自己量自己报，没有第二方或脚本复核 manifest 的数字（与「裁判不能兼运动员」同题）。
3. 卡用了没人知道——runner/bots 里没找到记录「这一单用了哪张卡」的代码，manifest 来源只到 参考/素材库/衍生/配方/全新 一级；全库 127 张卡 verified 0。
4. 卡清单是全量+字面排序、不按岗过滤；库里建好的 `CardStandard/scripts/search-cards.mjs`（硬过滤→加权评分→verified 加成）没接进 runner；卡索引行不带 status。

**已呈厂长的三条精进方向（均未动代码，待拍板；顺序建议 2→1→3）**：
1. 给产线眼睛：试玩员真开浏览器，固定种子与时钟截图，对照契约刻度量数，不过走故障裁决（解决弱点 1、2；代价=依赖无头浏览器，即 M2 那个决定）。
2. 记「用了哪张卡」：岗位交付写明卡名，runner 记进 Run 账本，验收通过后进 verified 候选仍由厂长点头（改动最小）。
3. 卡清单换按岗过滤+评分：用 search-cards 替换 runner 简单计分——会改掉 2026-11-21「全景不裁剪」的决定，需重新拍板。

**顺带发现（已报未修）**：资源库 App（console 8830 `/api/library`）每条 desc 开头带 `<!-- auto:管理台生成… -->` 标记，console.js 用 `esc(i.desc)` 原样显示且 `.lib-rd` 只留两行——按代码看卡片介绍位显示的是标记而非介绍；未开页面确认。console 显示名规则=`introName`：intro.md 首个非注释行里第一个 `：:（(—` 之前的字（≤40）。

**建「游戏技能库」的操作经验（2026-11-23 已执行）**：AssetLib 新增第十一主类型 `游戏技能库`（定位=做游戏直接用的技能包，带方法/脚本/积木，项目直放）；三处同名＝目录/词表 category/黄页分区（黄页现 11 分区：1 工具类/2 角色库/3 技能库/**4 游戏技能库**/5 工程结构库/6 引擎与管家/7 Agent/8 游戏/9 游戏APP/10 网站记录/11 暂时存储——2026-11-23 之前的台账分区号自此差一位）；resource-ops 认路与硬规则同步「十一类型/十一分类」；console、管理台 server、sync 的目录枚举都是运行时现读，新目录自动可见无需重启。

**管理台（8930）在跑时的接口用法（按库规必须走接口，不直写）**：`GET /api/load`→`{ok,files:{huangye,cibiao,taizhang}}`；`POST /api/save` `{huangye,huangyeHash,cibiaoOps:[{dim,action:add|del,value}],taizhangAppend:[行]}`——huangyeHash＝与 server 同算法的 hash32（djb2 按 UTF-16 码元、toString(36)），不符即拒；`POST /api/taizhang/append` `{row:[日期,事项,决定,执行]}`；`POST /api/sync` `{rows:[单行对象{name,form,uses,techs,value,loc,badges:[],inLib:true,star,cat}],replace:false}`＝只刷新一行且不触发移除（给手工建档的 item 补 Icon 四件套用这个，别全量 --yes）。接口限制：cibiaoOps 的 value 不能带 `#`，词表新行加不了行内注释。注意端口：管理台 8930、资源库 App console 8830。

**Why**：厂长要的是「流程现状+精进方向」，判断必须基于代码；且我在这轮之前因没读源码就落笔，在库里写错过三处（measure.py 用法与阈值、篇数、黄页分区），并误报过「产线链路走完」「目标图先量没有」。
**How to apply**：①任何写进库或报给厂长的数字/用法/「已接通」结论，先读对应源码或用真实模块实测；②手工建 item 后要走 resource-ops 第 5 步（刷新生成 Icon 四件套），否则资源库 App 里缺图标和介绍；③一句话价值以名字开头（console 取名规则）；④★ 是厂长的评分，agent 不手填 meta.star（刷新会按黄页行覆写）；⑤改主类型时同步三处同名+resource-ops 认路+黄页头注计数，并在台账写明分区号顺延。关联 [[curation-library]] [[papercraft-reference]] [[project-v2-state]] [[card-workflow-direction]]

**续（2026-11-23 第二轮：厂长自述 App 哲学+调教台审查，只分析未改）**
- 厂长原话链条：用户输入→分解（游戏素材类倾向）→从游戏素材卡找到合理素材→制定需求→定下所有清单→分给 bot→合成→人工调教；过程中有「资源调教台」（代码名调改台）=查看每份资源（可编辑）+AI 调试窗（随时让 AI 帮调、可交互、可随时拾取游戏画面）。厂长自评「不知道对不对、缺什么」，问「如何用好网上的 skill/角色/游戏项目资源、如何提升 App」。
- 我方裁决：链条形状对、七环与产线一一对应；补三处——①「素材卡」实为四路配料（用户参考/内置/素材卡/代码生成；契约档位①–⑤本就如此，卡多为做法+参数非现成文件）②分解与找卡之间要有写下来的需求单并带「取自哪张卡」列③末尾加回头箭头（调教成果回存成卡）。**空着的「取自」格=下一张该做的卡（采购单）**——答厂长「要不要不断搜 skill」：不主动海量搜，按空格补。
- 调改台代码事实：`Shell/console/server/src/index.mjs` 的 `/api/playground-understand`（理解单，只读）与 `/api/playground-chat`（改单：checkpoint→调改工改 src/index.html 等→repack）任务书只带指令/标注/历史 8 条/ctx（场景树前 60 节点 1600 字+改动账 900 字+当前选中）/debug-log 尾 5 条；**不带素材卡、GDD、契约、技能清单**；禁改 docs/ assets/（图和音不能经 AI 改）。截帧只有兜底 `pick.snap`（`bots/_playground.mjs`）：点到场景树未注册处才截，160×160 局部+240 宽全帧缩略，存 `Run/playground/picks/`；命中节点的点击不给图。`asset.swap` 钩子里有、console 无调用方（换装无界面）。`debug-log.md` 在各 Run 的 WorkSpace，无回库路径。
- 另三处新缺口：需求理解师写扩编单 `tool.card`（点名工具卡/SKILL.md 路径，brief.mjs:368）却既不在卡清单接收名单（brief.mjs:86）也不在技能清单名单（:126）——点将的人看不见工具箱；GDD 美术清单=条目分配表六列无「取自」列（knowledge/planner.md:17），manifest 仅 source=recipe 时 origin=卡 id；技能索引行无 status；八份岗位知识合计 9598 字（单份 622–2479，上限 4000）且未点名任何新收技能。
- 已呈建议（全部待拍板）：调改台四件=「截当前帧」按钮（应在 rAF 包裹里游戏画完那帧截；WebGL 画布事后截可能黑屏，现有兜底是否真截到图待拿三维 Run 实测）/调改工任务书带 GDD 画风节·条目分配表·按词筛的前 N 张卡/资产节点显示出处/验收通过一键存回卡（candidate）。五步顺序=①找卡留字据（条目表加「取自」列+需求理解师看得见卡与技能清单+Run 账本记卡名）②调改台接库 ③回头箭头 ④产线长眼睛 ⑤每岗 5–10 条「遇到X→读Y」路由表+技能行带 status；先不做=大批收 skill/角色、按岗裁剪全量卡、加岗位。收新东西三门槛=教手艺不指挥流程/带尺子或积木优先/对得上现有岗位。未验证=bot 实跑是否真读 SKILL.md、调改工读图工具是否真读到图。

**续 2（2026-11-23 第三轮：厂长六点定调+我方建议，均未执行）**
- 厂长定调：①链条里「素材卡」改称「配料」，素材卡概念留库，另有「配方类素材卡」；②资源对象模型=我方游戏资源是一个对象，内部保留参考资源/改进资源/代码生成，默认按序降级，可 AI 编辑；直接用的与代码生成的只是获取方式不同；可收集代码生成类卡（举例 3D 模型与材质）；③要两个新岗：素材卡管理员、开发总结师（带问号，征询）；④每单总结存 `Develop/Experience/GameDevAPP`（厂长已建空目录 14:27）；⑤长眼睛担心 token，要在启动配置加选项。
- 我方建议（待拍板）：**素材卡管理员=板载工位**（mode: tool，脚本调 search-cards）置于 intake 与 plan 之间，职责「管出库」五件（配料单/配发卡全文/记账/报缺口/verified 候选），库侧已有 resource-ops+asset-carding 不另设，最终取舍仍由策划官填「取自」列；**开发总结师=按钮触发、两层**（事实层脚本自动零 token+认知层 AI 按模板五节：事实/结果/调教要点/建议回存/缺口），「管入库提名」；术语四词=配料（产线一步）/素材卡（库）/资源对象（带三级链）；**术语已被厂长第四轮更正（以此为准）**：**代码生素材卡**=存的是代码的素材卡（来源标签「代码生成·配方/自创」+生成类四键）；**配方素材卡**=方法论/技巧类素材卡——某方面怎么做才好、带参数（范本=App `references/game-feel.md`「打击感配方」：事件/视觉/数值参数三列表；库里同类的有「后处理--jimao-视觉配方」「粒子--inkwave-墨渍飞溅配方」）；两者不互斥可同打；「配方」≠来源标签「代码生成·配方」（后者说游戏素材怎么来的，不说卡的种类——我曾混淆）。现状=配方卡没有正式标记，只靠名字带「配方」，两张均为 card: 游戏素材类；词表标签轴无「配方」一词（仅历史 cardType 有同名词）→建议词表登记标签；资源对象设计已有八成（analyst.md:35 拷贝>衍生>生成+五档+来源标签+生成类四键+模型主类型 B1 点名 Polyfork），差三处=manifest 只记最终一级无整条链、模型类卡 0 张、降级顺序应随档位而非固定；长眼睛三档=关/量数（脚本算指标零 token，默认开）/看图（每单≤3 张，默认关），放 APP.yaml 默认+向导「绑定」折叠覆盖→run.yaml，不进 prefs（prefs=口味进 GDD）；Experience 规矩四条=一单一档（文件头写 Run 档案路径）/模板五节/三去向（原文留此·可复用回库出卡·产线问题进 DevLog）/登记 Develop/_meta.yaml+自建 _meta.yaml；子目录倾向用 app id。顺序=①管理员板载工位+取自列+intake 见工具箱 ②Run 账本记 token 与卡名 ③调改台三件 ④总结师+Experience 规矩 ⑤长眼睛 ⑥收 Polyfork 出配方类卡。
- 新查事实：`Develop/Experience/GameDevAPP` 已存在为空、未登记 `Develop/_meta.yaml`（其 entries 仍有已不存在的 `2-资料整理`）；OpenMausBot 有 usage-ledger.ts 用量账本，但 runner/dispatch/console 均不读=Run 无 token 记录；卡分布=素材 95（代码框架 28/玩法 20/画面资产 16/特效 11/音频 11/UI 7/世界内容 2）+特征 5+工具 18+总卡 8+案例 1；Polyfork 未入库（AssetLib/黄页均无）；生成类四键与模型细则真源=`Develop/1-项目开发/游戏素材化/00-游戏素材特征标准.md`（:266 四键、:269 B1）；flow 步骤 mode=ai 12/tool 3/human 1；packer `__ASSETS__`=文件名→Image 平表（bots/packer.mjs:160）；Run 档案两种布局并存（tasks/minigame-develop-flow-RUN-* 与 tasks/minigame-develop-flow/runs/*）；图片 token 数按公开公式粗估，未核当日价格。

**续 3（2026-11-23 第四轮：厂长三点定调+简明计划已呈待看，未执行）**
- 厂长定调：①资源对象=游戏项目里每个对象一个文件夹，游戏层引用即可，可任意编辑；②Experience 子目录用 App 名，内部每个实例一个子文件夹；③要简明计划先看——**执行前须经厂长点头**。
- 我方呈报的形状：`WorkSpace/assets/<对象名>/{meta.yaml, reference/, derived/, codegen/, out/}`；句柄 `__ASSETS__['<对象名>']` 指 out/，打包只认 out/（成品仍单文件），manifest.json 改由各对象 meta 汇总（试玩员对账照旧），旧散文件仍认；代码生成默认打包时跑出文件，仅运行时参数化 3D 现生成；与库内卡文件夹同构，便于提成卡。Experience=`Develop/Experience/minigame-develop-flow/RUN-xxx/{事实单.yaml（脚本）, 总结.md（总结师）}`；GameDevAPP 空目录待改名；需登记 Develop/_meta.yaml 并自建 _meta.yaml。
- 四阶段九步：一·配料留字据（①词表登记「配方」标签并给现有配方卡补上 ②素材卡管理员板载工位+「取自」列+需求理解师见工具卡清单 ③Run 账本记卡名/技能名/token）｜二·资源对象与调教台（④资源对象文件夹，改 artist.md/packer/autoplay ⑤调教台三件）｜三·回头箭头（⑥Experience 规矩 ⑦开发总结师 ⑧验收后提成卡）｜四·长眼睛（⑨量数默认开、看图做启动配置项）。待厂长定：Experience 用 app id 还是中文名、开工顺序、Polyfork 入库。

**续 4（2026-11-23 第五轮：厂长「请执行」→ 四阶段九步已落地 = flow v1.2.0；全记录在 `Develop/App/minigame-develop-flow/DevLog/2026-11-23-配料留字据与资源对象与长眼睛.md`）**
- 落地件：flow v1.2.0（16 编制/17 步/29 线；`pick` 节点=`bots/pickman.mjs` 板载零 token，在 intake 与 plan 之间；**flow.yaml 是每个 Run 的快照，新节点只对新发起的 Run 生效**）；`runner/pick.mjs`（GDD「取自」列解析 + 四岗配发卡全文，单份 ≤7000 字）；`runner/usage.mjs`（用法账 self/evidence/gaps/brief_chars/tokens）；`runner/assets.mjs`（资源对象文件夹 `assets/<名>/{meta.yaml,reference,derived,codegen,out}`，句柄 `__ASSETS__['<名>']`，代码生成默认打包时跑）；`runner/facts.mjs`（事实单 → `Develop/Experience/<app>/<RUN>/事实单.yaml`，到验收闸/发布自动写，现存 7 单已补）；`bots/_eyes.mjs`（长眼睛：本机 Chrome 无头 + CDP + Node22 内置 WebSocket + 手写 PNG 解码）；调教台（console server `pgLib` 本单基准、`playground-frame/assets/stash/summary` 接口、`dry:true` 预览任务书；钩子 `frame.snap` + WebGL `preserveDrawingBuffer` + ready 带 `feat`）；发起向导「👁 长眼睛」下拉（`prefs.json` 的 `run.eyes`）。DevLog 里的「坑」「未做」两节是现状真源。
- **查到的事实**：①管家账本对本机大脑（deepseek-official/deepseek-v4-flash，deepseekAgent 驱动）**不报 token**（月账本 118 行 0 行有数，usageStatus=unavailable）——能拿到的是按 Run 号认领的痕迹：回合/模型步数/工具调用/工时（`GET http://127.0.0.1:8799/api/usage/traces?from=YYYY-MM-DD&to=YYYY-MM-DD&limit=≤100&offset=`，trace.title 含「Run：RUN-xxx」与「任务书 · <步骤名>」）；RUN-1121-016 = 17 回合/2023 步/2044 工具调用/1037 分钟。②制作岗任务书约 5.7–6.5 万字：技能库清单 3.3 万（58%）+ 素材卡索引 1.8 万（32%）——**token 大头是这两份清单**。③调改工用当前大脑能真读图（带帧理解单 5.6s，会对照 GDD 画风节评价）。④开发总结师 54s 出五节总结，质量高且只认证据。
- **测试经验**：ZCode 内嵌浏览器（IAB）两次调用之间不出帧（rAF 不触发、截图会超时）——依赖动画帧的功能（截帧、游戏画面）别在 IAB 里测，改用无头 Chrome + CDP 直接加载成品页（做法同 `bots/_eyes.mjs`；顶层页 parent=自身，postMessage 给自己即可）；AI 通道：供应商偶发 DeepSeek stream error；客户端超时后管家侧任务继续占着 bot（后续派单进忙等）——测 AI 功能前先看 `/api/butler/overview` 忙闲、别连发；控制台重启 = kill 8830 的 pid → 等 ≥1.6s → `cd Shell/console && nohup node server/src/index.mjs >> /tmp/console-server.log 2>&1 &`（动之前确认没有 runner 在跑）；并行会话在改 `bots/_playground.mjs`（拾取准确化）并在真实 Run 016 上试调改台——只在自己的区块加代码、改前重读。
- **自己的三个 bug（实测抓到）**：整句查询被检索稀释（22 槽只配出 2 槽→改逐词+稀有度加权后 21 槽）；回落配发没按岗过滤；表格分隔行重置了表头（读不到取自列）。
- **待厂长定**：新流程跑一单完整真实 Run（目前只有分段实测）；vision 档实测；技能清单按岗裁剪（会推翻 11-21「全景不裁剪」）；Run 完结后的「写总结」入口；旧账 godogen/effekseer 迁入游戏技能库、papercraft ★、Polyfork 入库、console 介绍位标记。改前备份在 `/tmp/minigame-backup-20261123-152221`（重启会丢）。

## 原索引行全文（2026-11-23 索引瘦身时迁入，保留备查）

对着代码梳的 flow v1.1.1：任务书四条注入通道（岗位知识/内置参考/素材卡全量清单 109 张词面排序/技能清单 172 项）；**素材卡其实已连、产线已有校准刻度+gold pass**（此前我说错了）；四弱点=不看画面/美术官自量自报/卡使用无记录（verified 0）/全量清单且 search-cards 未接 runner；**三条精进方向已呈待拍板**（记卡使用→试玩员真开浏览器量数→按岗过滤+评分）；console 介绍位显示 auto 标记的疑点；**管理台 8930 接口用法（save 带 hash32/单行 sync replace:false 补 Icon 四件套）**与「先读源码再落笔」教训；**同日续：厂长自述哲学链条（输入→分解→找卡→需求→清单→分bot→合成→调教）+调教台审查**（调改工任务书不带卡/GDD/技能清单、截帧仅兜底、asset.swap 无界面、需求理解师点名工具却看不到卡与技能清单、条目分配表无「取自」列、debug-log 不出 Run）→五步提升顺序已呈待拍板；**三轮：厂长定调术语（配料/素材卡/配方类素材卡）+资源对象模型（参考›改进›代码生成）+要两个新岗**→我方建议=素材卡管理员做板载工位管出库、开发总结师按钮触发管入库提名、总结存 Develop/Experience（已建空目录待登记）、长眼睛分「量数零 token/看图限张」两档做启动配置；管家有 usage-ledger 但产线不读=Run 无 token 记录；均待拍板；**四轮厂长更正（以此为准）**：配方素材卡=方法论/技巧类（范本 App references/game-feel.md 打击感配方），代码生素材卡=存代码的素材卡，两者不互斥、≠来源标签；资源对象=每对象一个文件夹（meta/reference/derived/codegen/out），游戏层只用句柄引用；Experience=Develop/Experience/<App名>/<实例>/；四阶段九步简明计划已呈待看；**五轮厂长「请执行」已落地=flow v1.2.0**（pickman 配料节点/取自列/用法账/资源对象文件夹/调教台接库+截当前帧+回存候选/经验库事实单+开发总结师/长眼睛 eyes 三档；详见条目续 4 与 DevLog 2026-11-23-配料留字据与资源对象与长眼睛）——关键事实：**管家账本对本机大脑不报 token**、**制作岗任务书 58% 是技能清单**、IAB 不出帧要用无头 Chrome 测、新流程尚未跑完整真实 Run

**续 5（2026-11-23 晚：厂长三点定调 → v1.2.1 技能装备两层制 + 首个完整真实 Run 验证单）**
- 厂长定调见 [[role-skills-preselected-runtime-content]]、[[project-vs-runtime-optimization]]；「其他按你的建议走」→ 已做：godogen/effekseer 迁入游戏技能库（现 3 项）、Polyfork 入库（见 [[polyfork-reference]]）、vision 档实测通过（168s，AI read_image×2，默认仍关）、console 介绍位剥 auto 标记（已重启生效）。
- **技能装备表** `OS/App/minigame-develop-flow/skills.yaml`：`standing`（11 岗共 28 人次：analyst=game-docs+router；planner=game-docs/level-design/game-ui-ux/game-feel；coder+modular=input-systems/save-systems/performance-optimization（coder 多 camera-systems）；artist=create-game-assets；fx=game-feel；audio=audio-design；toolman=asset-gen/blender-core/create-game-assets；replanner=game-docs/game-feel/diagnosing-bugs）+ `runtime` 池 50 项（玩法类型 9/引擎三维 6/内容学科 6/画风资产 4/Blender 25），每项 roles/kw/gate。`runner/skills.mjs`：loadRoster/runtimePool/skillEquip；`bots/pickman.mjs` 配料时按契约选运行期技能→`pick.json.skills`；`brief.mjs`「技能装备」节=常备+运行期；需求理解师「工具箱」=工具卡+运行期池（Blender 并一行）。任务书体积：code 62.7K→32.5K、art 57–60K→26K、fx/audio 53K→20–21K、intake 12.5K→17K；剩余大头=素材卡全量索引 18K（「全景不裁剪」未动）。
- **验证单 RUN-1123-017**（纸艺 2D 单键跳跃，无原型，我发起）：intake 5.5 分/pick 0 秒/plan 3.6 分/code 31 分/art 60 分（到时限）/pack 0 秒/autoplay 8 秒 → 验收闸。实证：需求理解师点名了真实工具卡路径（papercraft-kit）；策划官「取自」列填的全是真卡名并自写口径「内置/参考/自创」、指出库里缺「纸艺 2D 剪影角色」等卡；三岗报了用法行；长眼睛量出主色板 10 色＝契约刻度 10 色；管家账本 4 回合/648 步/653 工具调用/100 分；事实单已落经验库。
- **验证单抓出并已修**：①**调度器老 bug**——开单时 `state.expand={}`（真值），首轮把全部可选工位判 skipped 永不复判；历史单 013/016 点名的 9 个工位次**一个都没跑过**，016 被驳回理由正是「四个战斗模块缺失」。修=`schedule.mjs` intake 未收工不判门、收工后以 expand.json 为准；续跑里工具师工位首次真跑证实。②**素材卡管理员精度**——纯 2D 单被选进 three.js/Blender：线索词撞词（「立体」撞「纸艺立体书」、「FPS」撞「60 FPS」、「合成」撞「8-bit 合成」）+ 否定语境当证据。修=三维类用命名先决 `gate: 3D`（只看契约技术栈几行的正面表述）+ 命中词前后否定窗 + 收窄线索词；候选卡噪声=**跨类型卡要更相关才列**。**走错又撤回**：碎片词降权（中文长句靠碎片词匹配短词卡，降权后 22 槽只剩 7 槽）。③**代码形态的资源对象**——纯代码画的游戏，美术官的对象 out/ 是 draw.js；整合台原只认图片。修=代码形态包进独立 `<script>`、把 `window.__DRAW__` 接口收进 `__ASSETS__['<对象名>']`；**只有程序岗源码按名引用才内联**；语法预检+`deliverOk(art)` 要求脚本可解析；`readMeta` 容错行内注释。约定已写进 artist/coder 契约。④**板载步骤失败被吞**——试玩员硬门 exit 2 因报告文件在而被当「断线恢复直通」放行到验收闸（老毛病）。修=断线直通只给管家通道。⑤程序岗源码里第二处 `window.__ASSETS__ = null`（清空句柄表）→ 整合台接管为只读并报告；⑥试玩员对账只按工作区根找文件，美术官清单按 assets/ 相对写→误报缺件 14，修=两种路径都认。
- **验证单暴露、未解的结构性缺口**：程序岗与美术岗**并行**，程序岗不知道美术岗代码素材的句柄怎么调→自绘了一整套（质量不错），美术官同期做的 14 个带参数与校准留痕的代码资源对象全部用不上；那 14 个 draw.js 当时全部解析不过（花括号不配平）、各自带整套绘制库重复约 600KB。图片形态没有这个问题。方案待厂长定：A 代码画的游戏让 code 依赖 art / B 策划官在 GDD 条目表定死绘制接口（签名+状态枚举），两边并行照接口做 / C 维持现状。其余：美术岗 60 分到时限没报用法行；manifest 在旧 runner 下有重复行（新 runner 已修）。
- DevLog=`Develop/App/minigame-develop-flow/DevLog/2026-11-23-技能装备两层制与Polyfork入库.md`。续跑最终结果见 DevLog「追记」。
- **续跑追记（2026-11-23 晚 21:10 后）**：工具师第二次到时限→产线自动移交故障裁决（优化策划首次在新流程真跑：读日志定位到一行截断语法错+清单位置，retry+六条修复提示，判得准）。**根因=任务书模板毛病**：需求理解师派的两条「提炼」活交付物是 JS 片段/参数表，而工具师契约只写 png、产线只认 `assets/tool-manifest.json`（工具师写在 `assets/tool/snippets/manifest.json`）→ 活做完两次判没交；第二次任务书与第一次一字不差。已修五处（`deliverMiss` 缺件清单+任务书「上次没过的原因」节 / 工具师契约认非图片+清单固定路径形状+先写清单 / 清单两处路径都认 / analyst 派活定量 ≤2 条一个交付物 / 整合台归档 assets/tool 非图片）；另立 **`assets/_kit/*.js` 共享绘制库约定**（14 个 draw.js 两两只差 29 行；整合台先装库再装对象，装前清 `window.__DRAW__`）；「写总结」入口补到 Run 操作栏（needs-human/done/failed/cancelled）。教训：**派活前先看岗位契约认什么形态——契约与派活类型对不上，岗位干得再好也白做**。详见 DevLog 追记二~五。
- **续跑再追记（22:20 后）**：第三次「重派」其实没派出去——exit=125「岗位忙 3601s」。**我方判 60 分钟超时≠管家那边停**：第二轮从 20:14 跑到 22:26（2h12m）没交清单=僵尸单，重派排队等它等满时限放弃。处置=`POST /api/bots/<id>/interrupt`（=Stop，body `{threadId}`，threadId 取 `GET /api/bots` 或 MCP `list_bots` 的 activeTaskId/tasks）叫停，岗位一空排队重派立刻发出。已修=dispatch 可选项 `interruptOnTimeout`（时限从送达起算+到点 `interrupt_conversation` 叫停；产线 steps.mjs 选用，控制台其它调用方不变），真机实测通过。第二次故障裁决同样判得准并点名通道层根因。**并行会话同晚在做「资源对象工作台（四栏）+对象入口闸 v1.2.2」**（DevLog `2026-11-23-资源对象工作台与对象入口闸.md`），同改 steps/brief/artist.md——Edit 的冲突保护拦过一次；衔接=入口闸验前先装 `_kit`（我改的 drawcheck.mjs）、美术官任务书「库要么内联要么放 _kit，除此之外不依赖别的文件」；flow.yaml 版本仍 1.2.1 待后收尾方统一提。D1（特效/音效/模块工验证单）没发，等 017 收尾+控制台重启。
- **23:24 第四次派单失败停线（三因）**：①派单会话寿命=时限+1 分从派单起算，排队 3 分钟后岗位只拿到 57 分钟→会话被掐 exit=125（已被 interruptOnTimeout 的 jobT0/会话寿命覆盖）；②**`applyRepair` 把修复提示截到 300 字**（优化策划写 1230 字，要岗位做的事全在后半）→ 改 3000；③岗位拿半截提示自己找路：59 分钟 598 条终端命令、零交付。随后用新 runner 重派（补全修复提示全文）做真单验证，结果见 DevLog「续记补」。教训：**AI 裁决写得再好，注入通道截一刀就全白费——查「提示没生效」先量注入长度**。
- **验证单 RUN-1123-017 最终结果（2026-11-24 00:28）**：用新 runner 重派工具师——第 1 次报「完成」但没交付（清单不在产线认的位置）→ 自动带「上次没过的原因」重派 → 第 2 次 43 分钟交齐（`assets/tool-manifest.json` 11 件+用法行）→ 打包（工具产出 11 件归档进 build）→ 体检硬门全过 → **停在验收闸**。新流程第一次连工具师工位整单走通；「重派提示」首次在真单起作用。整单账：管家 11 回合/2710 步/2710 工具调用/479 分；岗位会话结束上下文 20~38 万 token（管家不报 token 时最接近的数字）。**未查明**：重派后第 1 次里岗位称 Run 目录「整轮只读 Operation not permitted」、把交付物放进 `~/.openmausbot/task-workspaces/<岗位>/<任务>/`（附 APPLY.md）——审批设置/目录权限/沙箱均正常，下次出现先留现场。
