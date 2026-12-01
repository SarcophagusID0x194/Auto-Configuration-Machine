# 雷达 · OpenGame（nexu-io/opengame，开源超级游戏 agent）

- 状态：范式参照，本体不接（我们有自己的产线）；**可抄四件**（见下）。未拍板入库。
- 2026-11-30 API 实测：github.com/nexu-io/opengame · 3,970★ · 602 fork · Apache-2.0 · TypeScript · **2026-11-25 建（5 天新仓）、11-30 仍在推** · 文章源：mp.weixin.qq.com/s/3Dc3Sngq23yA19ZM9wnMsA（布鲁斯AI，2026-11-29 前后）
- 背后是 nexu-io 产品族：open-design 110k★（AI 设计工作台）· openmotion 17.7k★（参考视频→剪辑）· html-video 4,954★（HTML→视频）——OpenGame=其游戏分支，非周末项目；生态有付费入口（OpenDesign Go 模型订阅）
- 仓库描述比文章更猛：「Unity & Unreal for 20+ coding agents（Claude Code/Codex/DeepSeek）with **100+ viral games to remix**. Publish 3D & mini-games to **TapTap, WeChat, Douyin**, Telegram & itch.io, and **playable ads to 9 networks**（AppLovin/Meta/TikTok…）」；根目录有 **README.REVERSE-ENGINEERING.md**（逆向拆解方法论公开！与我们箭头2 复刻线直接相关）

## 它是什么（文章要点核实）

三层：本地 Game Studio（React19+Node+Puppeteer）· MCP 工具面 12 个（openmotion_game_* stdio）· 1 入口技能+**18 本手册**（按域：设计结构/3C 手感/表现听觉/试玩广告与验收）。BYOA+BYOK——22 个本地 agent 都能接，模型 key 是你的。

**核心判断=改比从零写靠谱**：把游戏拆成机制与皮。Remix=一键 fork（操控/调参旋钮/测试钩子预接好）；Re-style=换皮不动物理与胜负。25 个可玩模板全带源码与四份设计文档（玩法计划/美术方向/资源清单/验收记录）；Three.js 随包自带不走 CDN（离线+CDN 白名单写进校验）；9:16 竖版是独立产品线（试玩广告：首帧可玩/手势教学/25 秒关卡/末帧商店跳转/单 HTML 投 9 网络）。

**五道自动验收**（它和「生成器」的分水岭）：①逻辑校验（入口/CDN 白名单/必导出确定性接口+50 tick 冒烟每 tick<5ms）②**三层平衡模拟**（无浏览器直跑逻辑 2500 tick：强路线真赢/弱路线吃力/挂机必输——机器验证难度曲线存在）③无头试玩（1-4 客户端真按键/手感/390×844/资源加载/console）④截封面（1280×720 干净 PNG）⑤自动预告片（3×5s 真画面 FFmpeg 拼 19 秒 MP4）。

**零 key 回退清单**（每类素材都有程序化兜底）：Canvas/SVG 程序化精灵·Web Audio 实时合成·字幕式对白·引擎内动态镜头·代码合成音效·程序化几何 shader——一分钱不花也能出完整游戏。

## 与我们产线的对照（v1.4.1 实况）

| 维度 | OpenGame | 我们 | 判定 |
|---|---|---|---|
| 核心判断 | 改>写（Remix/Re-style） | 原型工程直用模式（v1.3.1）+意图判定 复制/换皮/换玩法 | **同构，互相印证** |
| 岗位手册 | 18 本按域 | knowledge/*.md 按岗+交接稿 | 同构；它的「质量闸门/评审量表」可读 |
| 验收 | 五道（含平衡模拟/封面/预告） | 动态三闸+autoplay+uicheck+对照图 | **它多一层平衡模拟+两个发布产物** |
| 逻辑确定性 | logic.js 可无浏览器直跑 2500 tick | __GAME__ 契约+seed（但平衡模拟没有） | 它的分离更彻底——引擎底座「规律分两类」的第三方印证 |
| 素材 | 多模态网关+零 key 回退清单 | 程序化优先+godogen 分级+sfx-8bit | 同构 |
| 组织 | 单 agent+工具面 | **19 岗产线+素材卡+调改台+经验库** | 我们的差异优势 |
| 发布 | 本地货架+云分享+9 网络试玩广告 | 发布闸（产物=游戏） | 它多商业化产物线 |

## 可抄四件（按价值排序）

1. **三层平衡模拟**（最大缺口）：「强路线能赢/弱路线吃力/挂机必输」机器验证难度曲线——我们的动态三闸查「敌人出生/倒计时走」，没查「该输的时候会输」。挂在动态三闸旁，需要确定性逻辑可 headless 跑（__GAME__+seed 是基础）
2. **发布产物升级**：封面抓帧（1280×720）+FFmpeg 自动预告（19 秒 MP4）——发布闸产物从「游戏」升级为「游戏+封面+预告」，商业化完成度直接涨
3. **逆读 README.REVERSE-ENGINEERING.md**：他们公开「逆向拆名游戏做模板」的方法论——与 021/022 箭头2 完全复刻线直接相关，值得单独研读
4. **模板契约形状**：fork 即预接操控/调参旋钮/测试钩子+四份文档——给 GameEngine templates/ 参考（转告引擎组即可，不动我们代码）

## 冷水/边界（文章六条+我的补充）

①装起来重（Node22+Git LFS+build Studio+Puppeteer）②3D/着色器要强模型，Remix 才够便宜模型 ③微信/抖音发布仍「导出+手工包一层」——**连它都没自动化，我们对小游戏一键发布的预期要有数** ④模板是起点非商业成品 ⑤素材版权自判 ⑥生态有付费订阅推。补充：5 天新仓数据待沉淀；「100+ viral games to remix」未核；我们**本体不接**——装它=引一整套 Studio+MCP 栈，与我们 19 岗产线重复，且「只改引擎」边界下不该引。

## 建议

①三层平衡模拟判词进试玩员/autoplay 契约（零成本，写纪律即可）②发布闸加封面+预告产物（P1 产线迭代）③REVERSE-ENGINEERING 文档研读（与复刻线相关，值得）④引擎组转告模板契约形状。本体不入库不接栈，雷达记线索即可。

## 机制篇（2026-11-30 深挖原文补充：每个环节怎么做到生产游戏）

**六环节流水线**：①create 草稿（2D/3D/playableAd 三模式，从模板 Remix 或从零，**工具返回完整 agent 指令=工具即流程**）→②工程生成（write_files 批量写 100 文件/8MiB；契约=index.html+确定性 logic.js+内置 Three.js+design/ 四文档 plan/style/assets.csv/verification）→③素材（Model Gateway BYOK：图 GPT Image2.6/Seedream/NanoBanana2/FLUX·乐 ElevenLabs/Suno·配音 ElevenLabs v3/BytePlus/Kokoro·视频 Wan2.7/Seedance2.5；**每层零 key 降级**=Canvas/SVG 程序化/WebAudio 合成/字幕对白/引擎运镜/程序化几何；key 留本地不进源码）→④验收五道闸（validate 静态规范+50tick 冒烟<5ms/帧→**simulate 三档无头仿真 2500tick 标准赢/弱挫/挂机败**→playtest 1-4 无头 Chrome 真键鼠+390×844+console 零报错→capture_cover 1280×720 PNG→trailer 3×5s 合成 19s MP4 可编辑工程）→⑤set_status 状态机（building/ready/failed）→⑥publish 本地市场（重新校验+游玩计数/收藏/Remix）+分发（web_publish 云链接/TapTap 官方 CLI agent 上架[自动装 CLI→用户授权→打包预检 64MiB→上传+自动图标]/微信小游戏 3 步向导含扫码上传/抖音互动空间自动打包/9 广告网络单文件导出 MRAID/AppLovin/Google/Unity/Meta/TikTok/Mintegral/Moloco/Liftoff）。

**模板库真况**：templates/games/ 实有 **277 目录**（多数=cover.webp+game.json 元数据卡；README 称 25 款完整工程——含 Cocos 引擎跑的模板）；名字全是名游戏重实现（archero-bow-legend/battle-cats-clash/backpack-hero/base-defense-battle…）；3D kit 来自 GameFactory-3A（VfxKit/CollisionProbe/GameFeel/VisualKit 四件，固定 commit 引入）；角色包 KayKit CC0。**它自己也收外来件带 NOTICE 记账**＝与我们「外来模块记采纳台账」同一规矩。

**18 手册全清单（公开可读，Apache-2.0）**：game-brief 需求简报标准·game-genres 类型与核心循环·game-design-system 设计体系·game-lookup 参考拆解与盲区排查·game-3c-modules·game-feel-craft 手感打磨·game-flow 制作流·game-stylization 风格化·game-textures 贴图规范·game-2d/3d-animation·game-procedural-animation 程序化动效·game-audio·game-playable-ad 试玩广告规范·**game-gates 分级质量门禁**·**review-rubric 验收评分标准**。部分手册移植自 Higgsfield AI Skills（MIT，带 PROVENANCE.md）；Studio 前端底座=HeyGen Hyperframes（Apache-2.0）；启发自 DSH Game Studio。

**文章之后的变化**：微信小游戏已有「3 步上架向导（扫码预览+上传）」、TapTap 有 agent 驱动 CLI 上架、抖音互动空间可自动打包预检——仅抖音小游戏/QQ 小游戏仍是 DevTools 手动引导。

**我们欠缺（按此对齐）**：①三档数值仿真（机器验证难度曲线）②确定性核心无浏览器整局可跑的模板契约 ③发布商业化产物线（封面/预告/上架向导/广告导出）④手册公开度（18 本 vs 我们按岗散件）。**我们不欠**：组织层（19 岗/素材卡/调改台/经验库它没有）、需求拆解（意图判定+参考件拆解）、状态机细度（19 步 vs 3 态）。

## 机制篇二（2026-11-30 补：UI/风格/画风/节奏/打击怎么保持一致）

**画风（style.md 五角色段）**：独立模型调用没有记忆——一致性靠把**同一段英文风格钉进每一次资产生成 prompt**+引擎灯光对齐同一段。五角色=渲染介质（禁混入实拍照片）/剪影语言（玩法相机距离下可读）/调色板按可读性分级（muted 环境<中对比障碍<高对比主角<**1 个保留信号色**给危险与拾取）/光与情绪/透视语法；风格未指定时**显式拒绝品类最老套的视觉**。fresh-eyes 对照 style.md 评审——never grade from memory。

**打击感（三档数值表+三细则）**：比例反馈按事件层级驱动单一 `feedback(tier,pos)`——Small：camera trauma 0.08-0.18/无 hit-stop/粒子 0-4/脆瞬态音；Medium：0.25-0.45/45-70ms/6-12/闪光+定向火花+音高阶梯；Heavy：0.55-0.85/80-120ms/14-24/径向脉冲+慢动作。三细则：①**per-actor hit-stop** 只冻攻受双方 45-110ms、受方必须有姿态反应（禁单方粒子僵立）、周围世界照常动、相机震动衰减走真实时间 ②hit-stop 冻结帧**输入缓冲**（连打不丢）③音频分层 WebAudio（滤噪+共振衰减+瞬态，禁裸方波）+ ducking（Boss 预警时环境与普通命中 -3~-6dB）。feel 常量（hit-stop/震动/粒子/音量）全进 config 一处可调。3D 用标准件 GameFeel.js（FeedbackController/CameraRig）+VfxKit.js（单 draw call 池化 VFX）。

**UI（3C 分 profile 不变量）**：按操作类型三节各给功能-视觉契约，翻译成 3~5 条进 plan.md+runSelfTests()。discrete-ui：交互件浮出桌面/被遮格可扫（错位露边+压暗而非黑块）/主约束（能量/容量/敌人意图=图标+粗值+倒计时）**锚定一格同步读**/触控 48-56px/390×844 峰值 HUD 零溢出。realtime-2d：受击盒略小于视觉精灵/coyote time 80-120ms/jump buffer 100ms/固定步长防穿墙/危险前置预警/失焦清 held 键。

**节奏（三层验证+关卡弧线公式）**：核心循环=30 秒动词→反馈→奖励；体验目标句式「玩家感觉___因为游戏持续___」；playable-ad 关卡弧线=3~8 关（L1 必赢→高压关→转折关）且 simulate 验证 reference 赢+idle 输；每核心动词 ≥3 条成比例反馈通道（运动/顿帧/震动/粒子/音频）记进 verification.md。

**可借六条（精确精简）**：①style.md 五角色段纪律（palette 分级+1 信号色+每资产 prompt 拼接+引擎灯光对齐+拒品类老套）→spec.yaml 画风段补 ②打击感三档数值表→打击感标准件方案（我们只有结构无数值）③per-actor hit-stop+输入缓冲+ducking 三细则→game-feel 配方补 ④3C 分 profile 不变量模板（3~5 条→runSelfTests）→引擎底座契约 ⑤gaze-zone 一格锚定→uicheck ⑥关卡弧线公式（L1 必赢/高压/转折）→预演协议。
