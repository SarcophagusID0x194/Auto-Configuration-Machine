# 雷达 · ThreeRT（meshy-dev/ThreeRT，three.js 原生运行时）

- 状态：登记不下载（**新**）。定位=**封面/预告渲染器 + 桌面/移动试玩包工具**，不是小游戏提速件——先说清边界：**它不会让我们的微信小游戏变快**（我们交付靶是浏览器/小游戏容器，它替换的恰恰是浏览器那层）；它的真价值在三个外围口（见下）。
- 2026-12-19 核实：github.com/meshy-dev/ThreeRT · **926★** 74 fork · MIT · TS+Rust · 2026-11-10 建、**当天（12-19）仍在推**（维护极活跃）；官网 threert.dev；出品方 **Meshy AI 官方组织**（meshy.ai，即 video-to-game 上游那家图生3D 付费 API 商，TRELLIS.2 的对照对象——付费 API 商转头开源渲染运行时，姿态值得记一笔）。

## 它是什么（README 核实）

跨平台 three.js 原生运行时，口号「Three.js at full power, native everywhere」。三档，每档保留 three.js 的不同部分：

| 档 | 保留什么 | 换掉什么 | 底座 |
|---|---|---|---|
| **path** | 原版 three.js 场景图+loader/addons（经 `@threert/three/path` 的 `PathTracedRenderer`） | three.js 光栅渲染器 → **硬件路径追踪器** | JS 跑 JavaScriptCore；Rust/wgpu compute 路径追踪（硬件 ray query + OIDN 降噪 + DLSS/MetalFX）；Apple M 系/RTX/RDNA2+ 上 **60fps 实时光追** |
| **webgpu** | three.js r187 + `WebGPURenderer` + TSL **原封不动** | 浏览器 → 原生 runtime（JSCore + 原生 wgpu 同进程） | 桌面 app **9.9MB 装 / 4.5MB 下载（vs Electron 445/170MB）**；可做桌宠/壁纸（0% CPU 遮挡时）；实验性 hybrid 光追：硬件 ray query 给 WebGPURenderer 加软阴影/AO/GI/反射，无硬件自动回退 |
| **console**（实验） | three.js 场景图（QuickJS，无 JIT） | three.js 渲染器 → 主机原生渲染器 | PS3 RSX / PS Vita GXM / 3DS PICA200，共享展示 demo 16–42fps |

**基准（Bistro 夜景 720p，同场景同机同 Mac，对照离线无偏参考 ΔE）**：
- ThreeRT 实时：**15.5ms（60fps），ΔE 3.4**
- three.js WebGPU+SSGI+SSR+TRAA：34.7ms（29fps），ΔE 10.1
- three.js WebGL 调优：15.9ms（60fps），ΔE 12.1
→ **同帧耗下画质接近离线参考**；文档也诚实标注 three.js 反超处（小场景 ~1ms）。方法/场景全在 `docs/COMPARE.md`。

**端**：macOS / iOS / Steam Deck / Android 客户端；`threert` CLI 把一个 three.js r187 项目打成原生 app（自有名字/图标/id，Vulkan/Metal 绘制），`threert dev android` 存盘即重载。

## 做游戏可以用它做什么（三个真实用途）

1. **封面/预告渲染器（最对口）**：产线缺口「封面+预告产物」（opengame 抄来的课，尚未实现）——PathTracedRenderer 吃**未改动的 three.js 场景**，我们的游戏场景直接在 Mac（M 系自带 RT 硬件）本地路径追踪，出照片级封面图/预告帧/转台视频。免费、本地、MIT。
2. **桌面试玩包**：webgpu 档把 three.js 页面变 9.9MB 桌面 app——出「可下载试玩版」/参展 demo 时的壳，比 Electron 轻 45 倍。
3. **Android 原生包**：小游戏若要出海到 App 商店，threert CLI 一条路：同一份 three.js 代码 → Android 原生 app，热重载开发。

## 边界/冷水

- **微信小游戏提速=不适用**：平台容器自带 WebGL，ThreeRT 进不去；hybrid 光追要 `navigator.gpu`（微信容器没有）。
- r187 版本锚定：我们的游戏 three 版本需对齐才有「原封不动」的好处。
- console 档与我们无关（不碰主机端）。
- 5 周新仓、公司方项目（Meshy 主业是 AI-3D 付费 API），开源优先级随其商业主线波动；926★ 尚属早期。

## 若厂长点头要收

登记即可。触发条件两条，到点再动手：
- 某单需要封面/预告 → 本地装 ThreeRT（`node tools/build.ts --renderer path`），拿我们的场景渲染一轮，验证「场景零改动直接出图」再定入技能库配方卡；
- 出桌面/Android 试玩包 → 走 webgpu 档 / threert CLI。
顺带一提：该组织还有 meshy-mcp-server（★109）、meshy-cli、meshy-3d-agent（图生3D 付费 API 全家桶）——与 雷达/trellis2.md 的「开源平替付费 API」判断互为参照，暂不登记。
