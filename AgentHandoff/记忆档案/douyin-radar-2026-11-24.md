---
name: douyin-radar-2026-11-24
description: 2026-11-24
  抖音/微信推广波三连调研未入库——threejs-game-skills（9技能director，与产线同构）+paperclip（11.6万★agent公司管理面，控制台对标）+Slotbound（老虎机×自走棋玩法范本）
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

2026-11-24 厂长连发抖音/微信推广截图三件，先「调研下，先不入库」，同日**三拍板落地**：①**源工程接受 Vite+TS；11-25 再改口径：交付形态=js/ts 游戏工程（组织结构按合理方向），不再追求纯单 html，素材同样不受打包形态约束**（产线可走 Vite+TS 通道；packer/autoplay/交付契约的 game.html 硬编码属产线后续改造项）②threejs-game-skills 作参考不整库收（摘编时机绑 D2 准备）③Slotbound 入库并复刻其玩法——**已入库：AssetLib/游戏/玩法范本/slotbound（玩法范本子目录首件）**：meta+Source/玩法拆解.md（〔官〕〔屏〕〔推〕逐处标注来源；核心循环/要素表/复刻配方表/待试玩清单五项/版权红线=只复刻机制零资产复用）+配方卡 slotbound--老虎机自走棋玩法配方（candidate，带提炼证据/可复用方式两节，lint 错 0）+Icon 四件套；黄页 §8 加行、台账记账（管理台未起黄页直写，起来后建议刷库预演核对）。均为推广期热货，API 实测当日数据：

**1. majidmanzarpour/threejs-game-skills（2.9k★·MIT·2026-06 建·最后 push 2026-09-28）**——Codex/Claude Code 双宿主 9 技能包，`threejs-game-director` 入口路由 8 兄弟技能（gameplay-systems/aaa-graphics-builder/game-ui-designer/debug-profiler/qa-release + 3d/image/audio 三个资产生成器）；交付 Vite+TS+Three 脚手架、确定性测试钩子、seeded RNG、Playwright 冒烟/视觉回归/bot 试玩模板。**与我们产线同一思想的单赛道版**，可抄四点：①premium 十类视觉记分卡带实测数字门槛（每类≥2 且均分≥2.3）＝尺度模型+验收闸参照 ②qa-release 的 canvas 像素检查器（evidence.json 清单声明视口/状态对→一条命令逐对 PASS/FAIL+GPU+像素指标+超支行，空画布/报错非零退出）＝比我们 autoplay 闸成熟的同款 ③director 的「lead+最多2 worker、文件所有权+IO 契约+验收标准」与 IAB 后台并发上限 2 一致 ④资产凭据探测脚本（probe_asset_credentials.sh 先探 KEY 再谈外部生成）＝toolman 契约的钥匙版。注意它走 Vite 构建≠我们 game.html 单文件靶。

**2. paperclipai/paperclip（11.65 万★·MIT·TS·Node+React，paperclip.ing）**——「OpenClaw 是员工，Paperclip 是公司」：AI agent 组织管理面（任务/组织图/培训/基建四支柱），BYOA 十家 agent 宿主心跳即雇。与控制台+管家同构的横向对标件，机制可抄：原子任务认领（单认领人+执行锁防抢单）、心跳唤醒（指派/跟进/定时）、运行期技能注入、治理带回滚（审批闸+配置修订）、预算与成本看板、公司模板可携出（导出组织/agent/技能+密钥擦除）、goal 祖先链（任务带「为什么」）。是横向产品非游戏厂，验证了我们的组织图+审批闸+预算方向；其 Skill Studio+evals+agent 绩效评＝调教台远期参照。

**3. Slotbound《转运军团》（Steam app 4459590·2026-11-12 发·单人 8 个月首作）**——3×3 老虎机拉杆召单位+吸收升级转职的自走棋/塔防杂糅，像素风。玩法范本：随机性引擎（老虎机）×组合策略（吞并转职）＝小游戏库玩法配方候选；截图里豆包答对游戏名（AI 评论识别可用）。

三件均未入库；如收，threejs-game-skills 走技能库（同 papercraft 路径：实体家+软链+给岗位），paperclip 只记网址做对标，Slotbound 入玩法范本。关联 [[minigame-flow-audit-2026-11-23]] [[openmausbot-reference]] [[papercraft-reference]]
