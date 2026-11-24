# Shell 启动与 App 交互流程（用户向）

> 2026-11-14 用户口述拍板。本流程定义 Shell/console 的 MVP 交互与启动链路。
> **原则：Shell 界面面向用户（使用者），不面向开发**——开发向内容在 Develop/ 画像与需求。

## 一、启动方式（二选一）

1. 用户在自己 agent 的对话中发起（agent 经协议面 MCP 驱动）
2. 双击根目录启动脚本（模式参考旧项目 `XX_MiniGame/启动.command`：入口只做转发；本项目 = 查运行环境 → 起 Shell/console server → 自动开浏览器）

## 二、交互流程（八步，用户原话整理；2026-11-14 修订：去掉用户名设定）

1. 启动我们的 **Shell 页面**
2. 界面**左侧显示一列现在存在的 App**（分 TOOL / AGENT 两组）
3. **点击 App** → 中间显示「查看 + 启动」按钮
4. **启动 App**
5. **弹出它独有的操作界面**
6. **有执行进度**
7. **检测启动环境**
8. 环境检测没问题 →
   - **tool 类 App：直接弹出操作界面**
   - **需要 agent 的 App：弹出 bot 安装设置引导界面**

## 三、与架构的映射（每一步落在哪）

| 流程步 | 架构落点 | 层 |
|---|---|---|
| 启动脚本 | 根目录唯一 `启动.command`（通用薄壳）→ `Shell/启动/boot.mjs`：查环境 → 复用/--restart → 挑端口 8830 → 派生 server → 健康检查（/api/ping 含 "app":"xx-minigame2"）→ 开浏览器 | Shell/L1 |
| App 列表 | 扫描 `OS/App/*/APP.yaml`（工作区，Shell 扫描入口） | OS/App |
| 查看/启动按钮 | Shell/console web 页面（L1）→ 调度器接口 | Shell→L3 |
| 弹出操作界面 | tool 型 = 打开 `OS/App/<id>/app/ui.html`（server 式）；flow 型 = 会话视图 | Shell |
| 执行进度 | Runtime/tasks/ events.ndjson → SSE → 页面实时 | L4→L1 |
| 环境检测 | proxy 在线探测（Node 版本/管家在线/依赖） | L6 |
| 后台拉管家 | server 就绪后 proxy/lifecycle 后台自动拉起唯一管家（serve --no-open；项目提供、幂等复用、失败不影响控制台，后台页如实显示） | L6→引擎层 |
| bot 安装设置引导 | proxy 配对三件套（一次性码→token→健康检查）→ OS/Engine 宿主 | L6→引擎层 |

## 四、App 两类型的不同启动表现

| | tool 型（如 PixelPerfect） | agent 型（需 bot 外设） |
|---|---|---|
| 流程真源 | 无 flow.yaml（操作界面即交互） | flow.yaml 必需 |
| 环境检测通过后 | **直接弹出操作界面** | **弹出 bot 安装设置引导界面**（配对宿主→建 bot→建频道→绑定） |
| 执行 | 调度器原生执行（本地 Node） | 派发到 AI 外设（mention/唤醒） |
| 进度 | 本地事件流 | 宿主事件归一化 + 本地事件流 |

## 五、参考实现

- 旧项目启动入口：`XX_MiniGame/启动.command`（转发 App/Start/start-macos.command，支持 `--restart`）——本项目的 Shell/启动/ 已复刻该模式（boot.mjs 核心 + 三平台薄壳）并加**项目标识握手**（/api/ping 返回 "app":"xx-minigame2"），防跨项目复用/误杀（同机旧项目 8787 也有 /api/ping）
- 独立工具包启动：`XX_MiniGame/Temp/像素图完美化/启动.command`（查 Node≥18 → 起 server 127.0.0.1:8790 起自动 +1 → 自动开浏览器）——PixelPerfect 的 `OS/App/pixel-perfect/app/server.mjs` 已内置同款逻辑
