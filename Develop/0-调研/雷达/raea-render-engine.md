# 雷达 · Raea（Render Anything Engine）

- 状态：观察（不进系统；框架阶段 3 的设计参照）
- 一句话：Rust+Bevy 本地 GPU 渲染引擎——用 React/TS 写视频、动效、3D、游戏，"告诉你的 AI 想要什么"，agent 渲一帧→看→改，无人闭环。
- 关键事实（2026-11-25 官方仓库查证）：
  - 技术栈：Rust + Bevy 0.20；核心内核语言 K（CPU 解释+编译成 WGSL）；JS 引擎缝 = macOS JavaScriptCore / 其他 QuickJS；React reconciler 直接架在 Bevy 上；TS 进程内打包。
  - 一份代码三用：`raea render`（mp4，Apple Silicon 90 帧约 1s）· `raea play`（现场玩）· `-o frame.png --frame 45`（渲单帧给 agent 看）· `raea export-game`（导独立游戏程序）。
  - `raea check` 质量底线自动验收：截字/低对比/出安全区/画面冻结/响度——"给 agent 看"。
  - Agent-first：一切画面皆可查询为数据；引擎自带 agent skills（安装器直接写 ~/.claude/skills，`raea skills install --agent NAME` 分发给其他 agent）；Claude Code 插件市场可装。
  - 离线：默认零遥测零联网，RAEA_OFFLINE=1 全拒；引擎免费无账号；12GB 显存级 GPU 本地渲 1080p/4K。
  - ⚠️ **许可：FSL-1.1-ALv2（Functional Source License）——不是 OSI 开源**：禁"与 raea 竞争的产品"，每版发布两年后自动转 Apache-2.0。中文报道说"开源"是宽松说法，按宪法记 ⚠️ 不进 Work/Pack。
  - ⚠️ **canary 状态**："raea changes daily"，破坏性变更是常态，Windows 最不成熟。
- 对本项目（阶段 3 框架参照，2026-11-25）：
  - 不进系统：①产物是 mp4/独立程序，**出不了小游戏 html**——与我们 game.html/微信靶不匹配 ②FSL 未核 ③canary 日变，引擎层要的是稳。
  - 可抄四点：①raea check 质量底线=自动验收闸（对照试玩员五档/canvas 证据闸，把"截字、低对比、冻结"做成可机检项）②渲单帧给 agent 自检=画面=带刻度标尺的引擎级实现③**引擎自带 skills 分发**=我们的 Develop/Skill/+App skillLibs 同款范式，佐证"底座写一次、AI 每单接"④一切画面皆可查询=资源对象/调改台拾取的引擎侧理想态。
  - 反面参照：它选 React 代码当场景语言，我们已拍板规则即数据（YAML 编辑/JSON 运行）——不动。
- 复访条件：要做宣传片/过场动画（视频赛道）再评；或两年后首批版本转 Apache-2.0。
- 来源：github.com/shinyobjectz/raea · raea.io · blog.mushroom.cv/blog/raea-native-gpu-react-video-game-engine-guide（2026-11-25 调研）
