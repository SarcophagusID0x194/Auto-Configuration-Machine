# XX_MiniGame2 · AI 小游戏工厂

一句话：发起一单需求，全自动产线（策划 → 程序 ∥ 美术 → 整合 → 人工验收 → 发布/返工）产出一个单文件可玩小游戏 `game.html`。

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
