---
name: ui-restoration-github-references
description: 厂长 2026-11-27 问「如何还原游戏 UI、从 GitHub 找 skill 和项目」的调研结果：7
  个候选的星数/许可/可借之处与不引理由，外加本地库现成的两份界面设计资料；策略建议已呈、未动手
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_7c89d986-165c-4ace-8383-4612ae684d61
---

厂长 2026-11-27（分叉会话）：「如何还原游戏 UI……从 GitHub 上找 skill 和项目……先给建议，不要做」。以下星数读自仓库页（当日），正文只读到 README 一层——GitHub 原始文件与 CDN 镜像当时都连不上。

**发单输入实情**：四格=原型（游戏名/项目路径/@lib，可贴图）、画面（可贴图）、玩法（仅文字）、想法（仅文字）+ 偏好（操作/手感/画风/局长/音效/平台）。**界面没有自己的格子**：界面「显示什么」由玩法格决定、「长什么样」由画面格决定，玩法格不能贴图。

**GitHub 候选与结论**
- [SillyToolValley/Game-UI-Reference-Cli](https://github.com/SillyToolValley/Game-UI-Reference-Cli)（2★·MIT·Python 标准库）——思路最对口：「以一张已上线游戏截图为锚，做、比、再改」。一屏一主锚、最多两张辅图且写明借什么；解剖单 ANATOMY.md（比例/字号/颜色角色/取舍）；带标注 SVG 线框（.uiwire：元素编号+位置尺寸+标签+旁注）；指纹清单与批准账（改了源文件批准即失效）；并排/眯眼/灰度/叠加/闪视对比 + 九视角批评，最多三轮；按平台（tv/desktop/handheld/mobile）底线审计（字号/对比度/安全区/触摸/裁切/初始焦点）。导出面向 Unity/Godot/Cocos。**借方法自己写，不直接接**；它的 6 份参考（锚定流程/找锚/外行迹象/平台数值/手感与状态/规格流水线）入库前要先读。
- [albertirgi/replica](https://github.com/albertirgi/replica)（135★·MIT·Node+Playwright）——借评分法：版面/样式/像素/动感四维，默认及格线 95/95/85/90；报告写「下一步先修哪条、修了涨几分」；确定性截取（固定随机种子与时钟）；canvas 画面只能评像素与动感。不接代码。
- [pbakaus/impeccable](https://github.com/pbakaus/impeccable)（117,815★·Apache 2.0）——由 Anthropic frontend-design 技能发展来的 24 条设计词汇（shape 动手前规划/critique 带打分评审/animate 交互反馈/harden 溢出与极端情况）。**`distill` 是「删掉页面不需要的东西」，不是从截图提炼设计语言**（我之前记错了）。
- 不引：[microsoft/OmniParser](https://github.com/microsoft/OmniParser)（25,650★，截图转结构化元素，重模型重依赖；现役大脑能读图够用）、[LumioGames/LGUI](https://github.com/LumioGames/LGUI) 本体（175★，许可含竞品限制）、[sevzq/screenshot-to-html](https://github.com/sevzq/screenshot-to-html)（18★）与 [Ixe1/ui-from-image](https://github.com/Ixe1/ui-from-image)（13★，网页界面方向）。
- 参考图来源：App Store 公开搜索接口（本机实测 Survivor.io 返回 5 张 iPhone + 5 张 iPad 官方截图）；[Game UI Database](https://www.gameuidatabase.com)（1300+ 游戏、5.5 万张界面截图，无公开接口，人来挑）；[Interface In Game](https://interfaceingame.com)。

**本地库现成、此前没人用的界面设计资料**：`开发角色/ccgs-roles/Snapshot/.claude/skills/ux-design`（逐屏写体验规格，含 HUD；三档：每屏/核心屏/不写）与同库 `.claude/docs/templates/guidance/hud-design-guide.md`（380 行 13 节：理念/信息架构/版面分区/元素规格/随战况变化的状态/层级/视觉预算/反馈/平台适配/无障碍/调参/验收标准）；`开发技能/anthropic-skills/.../frontend-design`；`game-ui-ux`（策划官常备技能，例子里是 Godot 4.7）。

**我建议的策略（已呈过一版，被厂长四点纠偏，现行口径见下）**：界面拆三件事——结构跟玩法参考、皮肤跟画面参考、反馈必须齐；六步=定锚→解剖→SVG 图纸→实现→并排比改最多三轮→机器守底线（字号/对比度/安全区/热区/溢出）。

**厂长四点定调（2026-11-27 晚，覆盖我上一版建议的三处；已复述确认待执行词）**：
1. **输入够了，靠挖掘**——不加「界面」格（我的提议作废）；界面参考藏在现有输入里：想法格一句「界面参考弹壳的升级面板」、原型/画面格贴的图；intake/scout 任务书写死「挖界面」。
2. **还原度是硬要求不是「学个意思」**——我上一版「商业游戏界面只学结构、不抄样子」按他的口径改掉；有界面参考就对齐六维：画风/风格/比例/动画/节奏/布局，各写成带数字条目（像素/毫秒/拍数），检查逐维比对打分。
3. **资源优先级**：参考项目自带界面素材（图集/九宫格/图标/字体）能拷就拷（许可允许时拷贝=第一档位）→ 方向一致（画风色板气质对得上）素材：本地库→网络。
4. **找料强行规则，「一定找到」是义务**——现行「找不到如实写没找到」不够：逐槽必查清单（UI 槽必查参考工程 UI 目录/图集/字体/本地库/图库站，逐项留痕）＋板载帮手兜底（AI 大脑无搜索工具已实测，上网抓图由板载脚本做，App Store 接口已通）＋验收不留空手（每槽要有素材路径+预览，或完整尝试记录，一句话「没找到」不过闸）＋真没有才标缺口进下轮清单。

**skill 问题结论（答厂长「需要找专业 skill 保证吗」，2026-11-27 晚）**：保证不靠装包，靠三件套=强行规则（挖界面/六维定位/三路必查，写死进任务书）＋板载机器闸（六维打分+底线审计，复用长眼睛零依赖底子自己写）＋专业知识源。**值得外找的只有两样**：① Game-UI-Reference-Cli 的 6 份参考文档（找锚/外行迹象/平台数值/手感与状态/规格流水线/锚定流程——浓缩经验，GitHub 恢复后读正文再提炼入库 candidate）② replica 评分法（版面/样式/像素/动感+及格线 95/95/85/90+「修哪条涨几分」报告——抄方法不引代码）。不引 impeccable（anthropic 原件在库）/OmniParser（大脑能读图）。找资源那半无现成 skill——保证=素材源必查清单（GameUIDatabase 5.5 万张、Interface In Game、Kenney CC0 UI 包、game-icons.net、App Store 接口已实测）＋板载抓取脚本＋验收不留空手。

**执行词落地（2026-11-27 晚「好的，请执行」→「请执行完毕它」）**：**一~三期全部落地，产线 v1.3.1→v1.4.0（33 步 19 岗）**——一期素材对账闸（pack 拦 018 副本 0/19 实测）+试玩员对照图/量数偏差/404 带名/AI 对照问答；二期 spec.json（软观察）+**界面设计师岗+ui-design 步**（uicheck 机检+ui.json 板载汇出+scene-map 骨架兜底实测过检）+找料强行规则（_fetchres 实抓弹壳特攻队 15 张官方图+必查清单+scout 知识档）+程序契约四条+play.mjs 录像试玩（take.mp4+最活片段）+发布「与参考差异.md」；三期 _study 进场体检（坏快照 14 断链点名/可启动夹具 3 帧实测）。快照 diff 只多该多的；preflight 11 条契约全 ✓。细节=DevLog《2026-11-27-画面真值线与界面专项-执行-v1.4.0》。遗留：画面校对自动轮（flow 回环）、spec/find 硬闸（攒真数据）、界面逐页六维打分、发起向导找游戏资料页、Game-UI-Reference-Cli 文档提炼。

**读图三步+_refmeasure（2026-11-27 深夜厂长批「可以」，答「要不要根据图片找元素规格的 skill」）**：不装包（OmniParser 重依赖违零依赖）——`bots/_refmeasure.mjs`（~55 行纯标准库：色板带占比/亮度/饱和/边缘/十条横带亮度带；非 PNG 经 ffmpeg 转）+读图三步进 knowledge/ui.md 与 ui-design 任务书（①整图机器量、色值引输出②逐元素 x/y/w/h+主色+出处，量不准写「估 ±」③量数直抄 SVG data-* 与 anatomy 六维）。实测商店截图与原游戏实拍（luma 130±43 与实验同数）。

**首单实战：019 终止→020（2026-11-27 深夜厂长拍板路线 B）**：019（箭头2/原型 `/Users/dongchunguang/DCG/Work/Escape 2`/想法格「完全还原」）是旧 v1.3.1 快照单（发起于改造前，跑到 code 步）——按控制台 abort 同款状态机终止（SIGTERM+7 步 cancelled+events 留痕+产物保留）；走 8830 `/api/flow-start` 同题重发=**RUN-1127-020（首张 v1.4.0 单）**。020 实战抓两真 bug：①**路径含空格雷**——`Escape 2` 被 protoRootOf 按空白截断成 `…/Escape` 误判「无参考件」，修=整串优先+存在即认；②Unity 工程（.sln/Assets 无 index.html/package.json）被正确判「起不来（不修）」出静态五类指针 ✓。**时序差教训：brief.md 在步骤开跑时装配、study.json 在 runner 主循环最前落——中间夹着的步骤吃不到现场发现段**（020 的 research 撞上，已把 Unity 静态矿指引人工补进在跑的任务书；后续 Run 自然无此问题）。020 研究真按静态矿挖（39 个 C#/关卡配置/预制体，判用户自制原型许可干净），spec.json 已交。019 已废勿再引用；020 进展看 Runtime/tasks/minigame-develop-flow-RUN-1127-020。

**第二轮定向调研（同日深夜厂长令「从网上找 AI×游戏UI 的文章和项目，看有没有专业办法」；已归档项目雷达/方案-参考件拆解线.md 追记）**：
- **GameUIAgent（arXiv 2603.14724，2026-03，github.com/zengwei-code/GameUIAgent 仅 7★ 刚建不入库只观察）**——第一个直接对口的学术框架：NL→可编辑游戏 UI（Figma），六段=提示工程→LLM 生成 Design Spec JSON→**确定性后处理**（修形状/归一色/补状态条）→渲染→VLM 五维打分→**反思控制器（非回退保证：只接受变好的）**。可借：spec JSON→渲染=我们 ui.json→SVG 同思想的学界背书；后处理独立段（uicheck 可加「板载自动修」）；反思环=「画面校对自动轮」的实现口径+「质量天花板效应」（r=-0.96）给「最多 3 轮」理论依据。**不可借**：Figma 依赖；「渲染-评估保真原则」（半成品截图放大结构缺陷误判）=**对照环打分前必须整页渲染**。
- **threejs-game-ui-designer（tessl 注册表/majidmanzarpour/threejs-game-skills，许可未标——只抄方法不搬文件）**：与我们界面设计师岗同工种。可借：**状态七清单**（gameplay/pause/settings/fail-retry/win/loading/touch 一页不能少——uicheck 可加页面级状态清单机检）；层级「生存状态→目标→反馈→风味」；「UI 接游戏状态不抄规则进 UI」；触控必须真发意图（与 LGUI 教训同源）；交付证据=双视口截图+**文字按最长值查溢出**+安全区热区证据。
- 文章层（lacnova 小屏触控/gameprostudio Unity 安全区/Game-Ace 规范）=底线数值喂 uicheck 阈值。
- **行动建议三条已呈待批**：①uicheck+两项机检（状态清单/最长值溢出，约 40 行）②对照环自动化按反思控制器口径（改一轮→板载打分→只接受变好→最多 3 轮）③GameUIAgent 入雷达观察。

关联 [[user-ui-style-preference]] [[video-to-game-reference]] [[changes-need-professional-reference]] [[reference-research-standard-data-direction]] [[no-repair-harvest-instead]]。
