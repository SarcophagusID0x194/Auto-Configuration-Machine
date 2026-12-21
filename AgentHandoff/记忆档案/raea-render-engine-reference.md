---
name: raea-render-engine-reference
description: Raea（Render Anything Engine）调研结论：Rust+Bevy 本地 GPU 渲染引擎 React/TS
  写视频/3D/游戏——FSL 许可非真开源+canary 日变+出不了小游戏 html，不进系统；四设计点（check 质量闸/渲单帧自检/引擎自带
  skills/画面皆可查询）可佐阶段 3 框架
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_ab93ff48-6bde-40d4-843d-0d06ebcb17a6
---

Raea（github.com/shinyobjectz/raea，2026-11 canary 期，~2k★）：Rust+Bevy 本地 GPU 渲染引擎——React/TS 写视频、动效、3D、游戏，渲自己 GPU（Apple Silicon 90 帧 1s，12GB 显存级）；一份代码 = render mp4 / play 现场玩 / 单帧 PNG 给 agent 看 / export-game；`raea check` 自动验收（截字/低对比/安全区/冻结/响度）；零遥测，RAEA_OFFLINE=1 全拒；引擎自带 agent skills 直接写 ~/.claude/skills。

**2026-11-25 结论：不进系统**。①产物 mp4/独立程序，**出不了小游戏 html**（我们靶=game.html/微信）；②⚠️ 许可 **FSL-1.1-ALv2 非 OSI 开源**（禁竞品、两年后逐版转 Apache-2.0，中文"开源"报道是宽松说法）；③canary 日变破坏性变更加寻常。

**阶段 3 框架可抄四点**：①raea check 质量底线=自动验收闸（试玩员五档/canvas 证据闸的可机检项清单）②渲单帧给 agent 自检（"画面=带刻度标尺"引擎级实现）③引擎自带 skills 分发=佐证"底座写一次、AI 每单接"（[[game-framework-layers-2026-11-25]]）④一切画面皆可查询为数据（资源对象/调改台拾取理想态）。反面参照：它 React 代码当场景语言，我们已拍板规则即数据不动。

雷达 Develop/0-调研/雷达/raea-render-engine.md。复访：做宣传片/过场动画时；或首批版本两年后转 Apache。
