---
name: radar-batch-webgame-guardrails
description: 2026-11-16 线索包三条雷达线索：网页游戏井喷（赛道证据）、护栏轮子清单（验收轮子池）、Scrapling（工具暴露范式）
metadata:
  node_type: memory
  type: project
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

2026-11-16 三条轻量线索，原录入 Develop/0-调研/雷达/雷达.md（**2026-11-18 雷达/报告目录已退役**，观察类线索改为会话内对话维护+台账记录），此处留要点：

1. **网页游戏井喷**：微信群转发达人汇总 8 款单页 HTML 游戏（QQ飞车/CF运输船/LOL海克斯/黑神话虎先锋/EVENSONG/双人成行大肥鱼/鹈鹕单车），多款挂字节 eden-cn 静态 CDN，"明天可以看到原神.html吗"——AI 生成网页游戏已成大众可见潮流，直接支撑 game-autoflow「单文件可玩 game.html」的赛道判断；EVENSONG 可作画质对标。链接未逐一验证。**2026-11-18 第二证据：threejs.cc 案例库 933 例，其中「Claude Fable 5.2」AI 生成专区 59 例（RTS 8人联机/航母多角色/百万 GPU 粒子/原生 WebGPU），开源专题 80 例带源码链接＝七维配方养料池+imitations/ 模仿对象池；7/8 源码现存 AssetLib/游戏/JS范本/网页游戏-8-链接源码存档/Snapshot/网页游戏源码/（EVENSONG 境外未取得）。**
2. **护栏轮子清单**（方法论）：「把约束写成会自动报错的检查」——ESLint+Prettier+TS / dependency-cruiser（目录边界）/ Playwright·Puppeteer（运行时验证）/ TLA+·Lean（形式化）/ Testing Library+Playwright（界面断言）/ CI 自动修复。对应稳定七机制与 needs-human 验收的轮子选型池；bots 编译完 game.html 后可用无头 Playwright 自动试玩验收。
3. **Scrapling**（D4Vinci，103.4k★ BSD-3，低优先）：主线弱相关，记「MCP server + Agent Skill + CLI 三面一体」的工具暴露范式。

**Why**：第 1 条是项目核心赛道判断的外部证据；第 2 条到验收机制落地（检查器）时直接当轮子池查。
**How to apply**：验收/检查器设计时回读本记忆的轮子清单（雷达.md 已随目录退役）；潮流变化时在资源会话内对话维护+台账记录。关联 [[project-v2-state]] [[image-blaster-reference]] [[curation-library]]
