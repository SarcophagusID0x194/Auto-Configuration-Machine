---
name: inkwave-reference
description: INKWAVE（js-splatoon item，MIT fork 唯一本体）浏览器 Splatoon
  涂地复刻：涂地判定/手感数值/程序化资产音频全参数级技法库；Splatoon 商标红线
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_3035657d-9bf9-49a6-b05b-f743213380cf
---

INKWAVE（实体=AssetLib/游戏/JS范本/js-splatoon，Snapshot/inkwave/ 16M）——three.js r186 浏览器 4v4 涂地射击复刻（原创化命名）。**许可与红线**：MIT（fork 继承，上游 jaydendavisnc/inkwave 已被作者删，唯一本体 zgjgjgj fork）；**Splatoon=Nintendo 商标——机制可借鉴（机制不受版权保护），名称/鱿鱼 kid 视觉识别性须原创化**；唯二非生成资产=两个 OFL 字体；vendor three r186 已剔除需 `npm i three@^0.186` 回装；联机=Cloudflare Worker+DO 可整体丢弃。src/ 约 8 万行，整搬不现实，按卡粒度抽配方。

2026-11-20 已素材化：特征卡+10 参数级素材卡（卡随项目，dual: Cards/ 带 intent/content）。核心技法速查：
- **涂地判定双侧一致**：GPU 墨渍 quad 画进 4K atlas（RGBA8：R=队伍份额/G=湿度 6s 干燥/B=色调/A=MAX 幂等并集）+ CPU 0.25m Uint8 网格计分；边缘函数 CPU/GPU 同式 `blobWobble=1+0.12sin3a+0.08sin5a+0.05sin7a+0.03sin11a+0.018sin17a+0.17cos⁸+0.12cos³⁶`；8 种墨渍 kind/REACH 表
- **飞溅配方**：kindShape(k)→[rays,satellites,spatter,drips]（shot=[5,7,8,3] 等）；生长 `tb=1-(1-t)^4`
- **三态数值表**：run 6.0/swim 11.8/squidDry 2.9；S 曲线加速（runAccel 70+knee 1.6）；coyote 0.12s/jumpBuffer 0.13s/硬着陆 0.72×0.16s——引擎无关手感范式
- **60 骨程序化 rig**：BODY_BONES 25 rest 表+8×3 头发链（可映射 verlet）；「只增不改名」约定
- **150 命名 SFX 零音频文件**：voices 48 偷最老/距离滤波 `22000·0.5^((d-10)/13)`；分层配乐 setIntensity+终局 60s 换 battle_final
- **三层小地图**（canvas2D 战场标准答案）：base 一次性烘焙/ink 层 ≤6Hz 按 paint.version 脏标记/live 层 20Hz 事件 fx（上限 40）；双色盲安全墨色 #ffd21a/#2a52ff
- 全屏反馈 uniform 协议（uPunch/uDesat/uFlood/uHeart…）=受击/死亡/低速/淹没四类参数表

关联：[[curation-library]]（三卡种定稿+全库入卡）、[[abyssal-garden-reference]]（同零资产程序化赛道）
