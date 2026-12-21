---
name: opengame-reference
description: OpenGame（nexu-io/opengame，3.9k★ Apache-2.0，11-25 建 5 天新仓）开源超级游戏
  agent 调研——厂长 11-30 批「可以借鉴」，四条判词已落方案稿 §十三
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

OpenGame（nexu-io/opengame）调研（2026-11-30，源=微信文章+API/原文实测）。**本体不接不栈**（装它=引整套 Studio+MCP，与 19 岗产线重复；且「只改引擎」边界），只借判词与参数；细节=Develop/0-调研/雷达/opengame.md（机制篇）。

**基本盘**：3,970★·Apache-2.0·TypeScript·2026-11-25 建（5 天新仓）当日仍推；nexu-io 产品族（open-design 11 万★/openmotion 1.77 万★/html-video 5k★）游戏分支，生态有付费订阅推（OpenDesign Go）。微信文章帖校正两处：模板库实况=templates/games/ **277 目录**（多数 cover+game.json 元数据卡，README 称 25 完整工程，部分跑 Cocos），名游戏重实现命名（archero-bow-legend/battle-cats-clash/backpack-hero）；微信小游戏已有 3 步上架向导（扫码上传）、TapTap 已支持 agent 驱动官方 CLI 上架（自动装 CLI→用户授权→打包预检 64MiB→上传+自动图标）——仅抖音/QQ 小游戏仍手动引导。根目录 README.REVERSE-ENGINEERING.md=公开逆向拆解方法论（与箭头2 复刻线相关，未读）。

**六环节流水线**：create 草稿（工具返回完整 agent 指令=**工具即流程**）→write_files（100 文件/8MiB）→素材 Model Gateway BYOK（**每层零 key 降级**=Canvas/SVG 程序化/WebAudio 合成/字幕对白/引擎运镜/程序化几何）→**五道验收闸**（validate 50tick 冒烟<5ms/帧→**simulate 三档无头仿真**→playtest 1-4 Chrome 390×844→cover 1280×720→trailer 19s MP4）→set_status 三态→publish+分发（本地市场/TapTap agent CLI/微信向导/9 广告网络单文件导出）。**simulate 精确参数**：固定种子 `'game-simulation'`、脚本输入≤10 万、`reference` 真赢/`degraded` 数组化降级受挫/`idle` <2500 tick 必败（回合制 config.idleLossTicks 1200–2200）；本地 20–50 种子快扫不循环调 MCP；**红线=不许假 logic 桩凑绿灯、不许放宽阈值**。模板契约=index.html+确定性 logic.js（可无浏览器整局跑）+design/ 四文档+旋钮/测试钩子预接。

**厂长 11-30 批「可以借鉴，要精确精简」→ 方案稿 §十三 四条已落**（Develop/App/minigame-develop-flow/DevLog/2026-11-27-画面真值线与界面专项-方案稿.md）：①三档仿真判词→autoplay 旁挂新闸（P1）②runSelfTests() 自检契约→__GAME__ 扩展（P1）③止损=P1 修复≤3 轮、核心循环 P0 2 轮复发=换玩法动词、报告=3~5 旋钮+≤5 条 P2+一句问语 ④手册对照六条零成本（开局残留零 TODO/lorem/空 src·100dvh 入场·图底分离+主角零保真悬崖·音频三件+reduced-motion+触控≥48px+390×844 零横溢·GDD 三标记 [locked]/[target]/[assumption]+品类真实锚三行+1 招牌扭曲+1 巅峰时刻·Fast/Full 双轨）。**不借**：__omGame 命名（我们用 __GAME__）、playable-ad 六维评分表（记档备查）、Studio/MCP 栈。其 18 本公开手册中 game-gates/review-rubric/game-brief 三篇已全文读过并提炼；它外来 kit 带 NOTICE 记账=与我们「采纳台账」同规矩。

关联 [[video-to-game-reference]] [[img2threejs-reference]] [[game-engine-build-state]]
