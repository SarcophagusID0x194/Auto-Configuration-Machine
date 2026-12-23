# Auto-Configuration Machine (ACM) · AI 小游戏工厂

本项目以 XX_MiniGame2 为基础，整合可复用的玩法、素材和制作经验。

一句话：发起一单需求，全自动产线（策划 → 程序 ∥ 美术 → 整合 → 人工验收 → 发布/返工）产出一个单文件可玩小游戏 `game.html`。

## 界面工坊

直接打开 [界面工坊](ui-studio.html)，选择玩法、界面组合和皮肤，在手机预览里试玩，再导出单文件 Demo。内置 15 种玩法、12 个界面模板、21 个组件和 3 套皮肤。可分别保存完整方案和皮肤，也可导入自己的单文件游戏。

[工坊使用说明与新游戏接入](Develop/GameEngine/ui-kit/README.md) · [可导入的三消方案](Develop/GameEngine/ui-kit/examples/fruit.acm.json)

## 本地玩法乐园

15 款游戏均可在大厅和局内切换 2D / 3D。默认使用 3D，浏览器无法启动 WebGL 2 时自动切回 2D。切换视图保留本局，雪橇会暂停。运行 `node Develop/GameEngine/packs/classics/build.mjs --all` 可同时重建大厅和 15 个独立试玩页。

直接打开 [index.html](index.html) 可离线试玩冰柜大作战、彩虹倒水、花园串串、猫咪领地、竹林对对碰、暖屋收纳、雪山冲刺、巴士停车场、毛线绕绕、方块拼消、彩块出逃、果园二合、缤纷三消、叠叠果篮和箭头出逃，每种五关。点击游戏标题可选关。大厅另有像素冲冲队经典版和立体版，需保留仓库内的资源快照。控制台右上方也有「玩法乐园」入口。

运行 `node Shell/console/server/src/index.mjs --no-butler` 可单独启动本地控制台，打开 [玩法乐园](http://127.0.0.1:8830/classics)。原有启动器仍按默认方式启动管家。

[玩法包说明](Develop/GameEngine/packs/classics/README.md) 包括按名称打包、接口、素材与经验来源、验证命令。

## 快速上手

1. 安装 [Node.js](https://nodejs.org) ≥ 18（零 npm 依赖，装完即用）
2. 克隆本仓库
3. 启动：
   - macOS：双击 `启动.command`
   - Linux：`./启动.command`
   - Windows：双击 `Shell/启动/start-windows.bat`，或 WSL / Git Bash 跑 `./启动.command`

## 目录导读

| 目录 | 是什么 |
|---|---|
| `Shell/` | 控制台壳（启动入口 boot.mjs、console 服务端与网页） |
| `OS/Platform/` | 平台内核：kernel / protocol / proxy |
| `OS/Engine/OpenMausBot/` | 管家引擎（bot 宿主，vendored 源码，保留上游 LICENSE/NOTICE） |
| `OS/App/` | 应用层：小游戏开发流、像素级复刻等 |
| `Develop/` | 设计文档、DevLog、资源库 AssetLib（卡片 + 第三方 Snapshot）、经验库 |
| `Runtime/` | 运行时产物（每单 Run 的工作区/检查点/日志），**不入库**，本地自动生成 |

## 协作约定

- 单 `main` 分支 + 语义化 tag（当前基线 `v1.2.0`）
- 改动照旧走 DevLog（`Develop/App/<app>/DevLog/`，只增不改），commit message 引用对应 DevLog 标题
- 资源库改动遵守 AssetLib 卡片协议；`**/Snapshot/` 只留文件不留 git 历史
