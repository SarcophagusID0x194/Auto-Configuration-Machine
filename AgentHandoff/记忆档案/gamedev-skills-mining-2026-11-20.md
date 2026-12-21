---
name: gamedev-skills-mining-2026-11-20
description: 2026-11-20 GitHub 游戏开发角色/方法论/技能找矿——godogen/effekseer/EL4CTEO
  blender/中文版 CCGS 等；已全部入库（5 item+v3 卡 4 张，用户拍板入库+抽取+入卡），软链未做（npx skills add 即标准做法）
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

2026-11-20 应用户「找高质量游戏开发角色/方法论/技能」的找矿结果（GitHub API 实测当日数据）。**当前状态：已入库完成（2026-11-20 用户拍板「可以考虑入库，并抽取，入卡」）——5 item 落地（godogen/effekseer-vfx-skill/blender-skills-53/ccgs-roles-zh/agent-skills-nav 纯记录）+v3 卡 4 张；四个待定点按建议执行=blender-skills-53 命名/独立 item/合档/软链未做（npx skills add 即可）；详见 curation-library**：

**呈报的入库方案（预览，4 个待定点）**
| 项 | 目标库 | 待定点 |
|---|---|---|
| godogen | AssetLib/技能库/godogen | Codex 软链要不要（可选项逐项定） |
| effekseer-vfx-skill | AssetLib/技能库/effekseer-vfx-skill | 同上 |
| EL4CTEO/blender-skills | AssetLib/技能库/ | **id 命名冲突**：arjun988 已占 blender-skills，建议 blender-skills-53 |
| pixel-cellar 中文版 CCGS | AssetLib/角色库/ccgs-roles-zh（建议独立 item，不同上游） | 独立 item or 只在 ccgs-roles Source 加指针（建议前者） |
| 4 个汇总索引（sickn33 50k/VoltAgent 37.4k/awesome-claude-code 58.4k/travisvn 15.9k） | AssetLib/网站记录 | 合一个汇总 item（建议，按汇总类三问）or 四条分立 |
| 统一说明 | 入库=骨架+Snapshot+Source 结论，不自动出卡不自动提炼（入库边界纪律）；全部 ≤3M、MIT（pixel-cellar 待核） | |

**⭐⭐⭐ 推荐两项**
1. **htdt/godogen**（7,370★·MIT·当日活跃）：只有两技能——engine-guide（五引擎选择 Godot/Bevy/Babylon.js/three.js/HTML + 无头截图/视频捕获配方 + "不报错的坑"清单）+ asset-gen（**分级花费策略**：免费本地 GPU〔godogen_assets〕→Blender 精确 3D→付费 API〔GPT-Image-2.6 精灵/XAI/GOOGLE/TRIPO〕，brief 定预算；参考图锚定美术方向）。**最值钱的是演进史**：v1 曾有 PLAN.md 分解器/STRUCTURE.md 架构师/每任务 fork 子代理+十步工作流/Gemini 给截图对照参考图评分——**全删了**，作者结论「模型变强后编排脚手架收益递减，只留积木然后让开」＝对 16 步产线**防过度脚手架化的镜子**。
2. **kanaworksai-hue/effekseer-vfx-skill**（178★·MIT）：实时游戏 VFX 技能（程序化 Effekseer 特效 + 视频模型生成翻书帧 flipbooks）＝**特效师工位（产线可选工位 when:expand.*）目前零素材，这是第一个对口备料**。

**⭐⭐ 次推**
3. **EL4CTEO/blender-skills**（2,460★·MIT·活跃）：28 技能全 3D 管线（建模/UV/烘焙/绑定/布料/头发/环境/风格化/优化/导出/渲染/视频/QA），Blender 5.2 LTS+/5.3 验证、**每个脚本在真实 Blender 里测过**、插件市场直装——与库内 arjun988（94 技能分类学+director 路由）**互补可并档**：一家强分类学、一家强"脚本真测过"。
4. **pixel-cellar/Claude-Code-Game-Studios**（387★）：CCGS 官方**中文本地化版**（48 协同代理）＝中文角色改写的直接素材。

**记录备查**
5. MRCalderon3D/everything-game-dev-code（110★·MIT·活跃）：通用脚手架 43 agents/67 commands/**109 skills**/115 rules/5 宿主，多引擎含 HTML。
6. Raheel2774/agency-agents（64★）：200+ persona——**与库内 agency-agents 同名不同仓**，认准别混。

**矿脉图（汇总类纪律=只记网址不存实体）**：sickn33/agentic-awesome-skills 50.0k★（3000+ 技能）｜VoltAgent/awesome-agent-skills 37.4k★（1000+ 官方团队精选）｜hesreallyhim/awesome-claude-code 58.4k★｜travisvn/awesome-claude-skills 15.9k★。

**基建情报**：[vercel-labs/skills](https://github.com/vercel-labs/skills) CLI（`npx skills add <repo>`）＝跨 agent 技能安装标准正在成形——项目级 `.agents/skills/`（**Codex 直接读**）+ `.claude/skills/` 链接 + `-g` 全局 + `npx skills update`；将来 blender-skills 等 Codex 接线可从手工软链换用此标准。

不匹配已过滤：roblox 向 2 项、godot/unity/unreal 专项、CCGS 引擎专项 17 角色与 sprint/milestone 系（前者非纯 JS 主靶、后者无冲刺概念）。

**How to apply**：用户确认四个待定点（②命名/③独立 or 指针/④合档 or 分立/软链选项）后按入库纪律建档（AssetLib 技能库/角色库/网站记录，体积都极小）；godogen 的反脚手架教训与 asset-gen 分级花费→可进配方/防膨胀讨论。关联 [[gamedev-resource-recommendations]] [[blender-skills-reference]] [[role-library-references]] [[curation-library]]

**2026-11-23 续：papercraft 已入库（新 item，见 [[papercraft-reference]]）**——xikhar/papertrails 作者的方法论 Skill（gold pass 蒸馏：8 条量化风格规范+measure.py 验收尺+积木+gallery 5 世界），item=AssetLib/游戏APP/papercraft+Codex 软链；游戏本体↔方法论上下篇。

**Skill 对待战略（用户问「未来怎么对待 skill」的定案答案）**：循环=找（矿脉图+缺口驱动定向找）→装（实体家+Codex 软链）→用（角色/任务书注入，用才 verified）→沉（verified 出卡/方法论回沉配方/不适用记负知识）。两条纪律：①**Skill 是积木和配方，不是流程**——godogen 删脚手架教训：风格规范/验收尺/积木保值，流程脚手架贬值；外部 Skill 只进配方和积木，产线流程/验收闸/尺度策略必须自家 ②用才价值：装 100 个不用=负资产；找矿节奏跟缺口走不囤积。

**find-skill 元技能（2026-11-23 核）**：[vercel-labs/skills](https://github.com/vercel-labs/skills) **40.5k★**＝事实标准 CLI，除 add 外带 **`npx skills find`**（搜索注册表，零成本先用）；[wheelry/deep-skill-finder](https://github.com/wheelry/deep-skill-finder) 604★＝「真装真测真评」质量过滤型 finder（与"用才 verified"同哲学，不够用再装）；davepoon/buildwithclaude 3.8k★＝目录 Hub。


**2026-11-23 迁移**：godogen、effekseer-vfx-skill 已自 AssetLib/技能库 迁入 `AssetLib/游戏技能库`（厂长定调「运行期选的技能只限与游戏内容相关的」），现与 papercraft 同库（3 项）；黄页两行已挪到 4·游戏技能库。

**2026-11-24 讹传帖核实（用户发微信截图问「libai/AIGameDevKit」）**：该地址不存在（libai 是 2013 年老号无游戏仓），真身=**gamedev-skills/awesome-gamedev-agent-skills**（10.6k★·Apache-2.0·v2.0.0 2026-11-11 发布，帖子三卖点全对得上：12 引擎 79 技能+router 自动匹配+create-game-assets 美术统一规范；「cloud code codex」=Claude Code/Codex）——**即库内 AssetLib/技能库/gamedev-agent-skills，11-20 已收 v2.0.0 快照（上游最后 push 11-12，快照 11-20 取=就是最新，无需重收）**；★4 天 5.1k→10.6k 是推广波（该帖即推广）。可抄三点备查：①router 的路由算法（引擎指纹→任务分类→最小技能集→**§3 ownership 仲裁**——两技能都认领时归属规则）＝素材管理员配料参照 ②create-game-assets 的 art-direction-brief/asset-manifest.json 模板（与我们 tool-manifest 契约同族，互校）③web-engines 7 技能（phaser×2/pixijs/three×3）＝框架库 M2 备料。用户指示「先不处理」。
