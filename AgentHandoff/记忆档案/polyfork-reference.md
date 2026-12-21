---
name: polyfork-reference
description: Polyfork（polyfork.dev）三.js 专用低模参数化模型库——模型=代码双交付（GLB 全引擎/.mjs 仅
  three.js），与几猫资产语法同族；许可非 CC0 勿碰镜像；生态独一家，策略=主库+配方矿+CC0 补位；2026-11-23 已入库 网站记录/polyfork；许可 2026-11-05 起双许可（.mjs 不留副本不内联）
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_3035657d-9bf9-49a6-b05b-f743213380cf
---

# Polyfork（https://polyfork.dev）· 代码生成模型素材库（2026-11-21 调研，未入库待拍板）

## 定位

**为 AI 代码生成而建**的低模 3D 素材库，模型本体就是代码：与「图片音乐默认代码生成」拍板同构。与 [[jimao 相关卡]]「资产语法（模块+参数+种子）」同族——是它的工业级商业实现。

## 关键事实

- 2982+ 已发布资产，**低模全部免费**（2026-10-25 起；目录快速增长——落地页标题已刷到 3605+，**以 /api/assets?free=1 实时为准勿背死数字**）；HD 版（1608 高模+PBR，Pro $15/月）我们用不到。
- 中位 444 三角形 / 49.7KB GLB；全库共享**同一个顶点色材质零贴图**（比几猫还极端）→ 每模型 1 draw call，merge.mjs 整场景并 1 call。
- 许可：**商用免费免署名，但非 CC0**（专有免费条款）；红线=不得转售/镜像分发文件本体、不得用于训练/复刻商用资产生成器、批量自存=分发需 /platform 许可。
- Agent-first：/llms.txt + /prompt.txt（实时指南）+ 自描述 REST /api + MCP（https://polyfork.dev/mcp，12 工具只读，浏览无需 key）+ npx polyfork CLI；API 带 origin_y/mass_kg/collision 凸包/SimReady 元数据；查不到明报 coverage 不硬凑。

## 双交付（引擎可用性）

| 交付 | 本质 | 可用引擎 |
|---|---|---|
| GLB | 传统模型文件 | 全引擎通吃（three.js/Unity/Godot/Unreal/Blender） |
| .mjs | createAsset(params?) 工厂函数=模型源程序，运行期程序化搭几何，与 GLB 渲染一致 | **仅 three.js**（浏览器 JS，依赖 three import map） |

.mjs 不是 AI 生成管线——是确定性程序化构造；旋钮（color/choice/toggle/range+presets）改变体；schema 公开 /cdn/{id}-params.json 专为 agent 写。无参调用=逐字节复现已发布资产。

## 与几猫引擎对比（同族三差异）

同：模型即代码/参数化变体/统一材质/确定性/简单几何高观感/场景合并。
三差异：①烘焙时机——几猫构建期烘焙落盘，Polyfork 运行期程序化；②观感——几猫写实 PBR 夜雨，Polyfork 低模 flat-shaded 卡通；③**角色策略相反**——几猫 code-first 边界把主角/骨骼列为 authored 保留，Polyfork 连 196 人形都是一个引擎从配置批量生成（统一 Mixamo 骨架 22+9 骨）。

## 我方使用路径（三条）

1. **3D 线**：开发期 import map 必须同时给 `three` 和 `three/addons/`（尾斜杠必须否则静默不画）；截图验收须 `preserveDrawingBuffer: true`；成品不热链——**构建期拉 .mjs 源码内联进 game.html**（中位 50KB，符合零外链宪法）。
2. **canvas2D 主靶**：自写 polyfork-to-spritesheet 桥（构建期无头渲染 createAsset→PNG 图集+meta），与 effekseer 翻书帧/blender-to-spritesheet 同模式。
3. **Agent 工作流**：`codex mcp add polyfork --url https://polyfork.dev/mcp`（无 key 纯浏览）或任务书塞"读 /prompt.txt"；选模走 /api/assets?max_triangles=&class= 按预算过滤。

在 godogen 分级花费表里=**第 0 级「现成参数化库」**：先查 Polyfork 拧旋钮（0 成本），没有才 ①本地 GPU 生成→②Blender→③付费 API。

## 合规四红线

①不镜像不批量存（官方明说"用户挑一个取一个"，与我们单份原则重合——库内只存指针+参数+调研文档）；②不抄管线（用 createAsset 产物合规，抽其几何算法当自家资产工厂违规——素材卡只写怎么选用不写怎么仿造）；③运行期零外链（构建期内联）；④HD 版别碰（无 Pro 一律 401/403）。

## 入库建议（已呈 2026-11-21，待厂长拍板）

1. 新 item `网站记录/polyfork` 纯知识档零实体（meta+Source 调研结论+工具卡×2：polyfork-cdn 三行用法 / polyfork-kits-buildKit；spritesheet 桥做成后再补）；
2. 黄页 网站记录 加行；
3. godogen-assetgen 工具卡升级加分級第 0 级；
4. Codex MCP 接线（可选）；
5. 免费账号/key（只有下载 /dl 源码 zip 内联才需要；/cdn 热链验证无需账号）。

## 生态全景（2026-11-21 两轮搜索结论）

**目录级「资产=参数化 ES 模块」站点目前 Polyfork 基本独一家**（作者须同时是程序员+目录运营+许可服务三合一，成本极高故无平替；Kits/MCP/参数 schema 都是围着它长出来的）。四类邻近形态：

| 类别 | 代表 | 用法 |
|---|---|---|
| ① 同思想散装生成器（GitHub 单项目） | THREE.Terrain（npm i three.terrain.js，ESM，r160+）；aekasha-js（generator+params+seed+size=几猫资产语法同构）；threejs-skills（ESM+种子参数模式 agent 向） | 当配方矿挖：挑好的改造成自家工厂函数，与 jimao 资产语法卡同族谱（候选矿未验） |
| ② npm 分发文件资产 | @pmndrs/assets（HDRI/模型/字体）；Khronos glTF-Sample-Assets | 零构建网页直接 import；许可逐个核（多数 CC0/宽松） |
| ③ CC0 低模文件包 | Kenney/Quaternius/KayKit | 非代码无旋钮，但许可最干净，做图集烘焙底料（已在 gamedev-nav） |
| ④ AI 生成 API | Meshy/Tripo/TRELLIS | 出 GLB 一次性非参数化；已在 godogen 分级表 |

**⚠️ 陷阱**：GitHub 有第三方 polyfork-catalog 镜像仓——用它=违反"自存副本=再分发"条款，**不碰镜像一律走官方 /cdn**（这正是与 CC0 仓库的本质区别：CC0 随便存，它只能用一次取一次）。

**素材库策略定型**：主库=Polyfork（运行期旋钮）＋配方矿=GitHub 散装生成器（构建期抄改）＋补位=CC0 文件包（烘焙图集）——正好对应三条来源标签：素材库 / 代码生成·配方 / 改造。

**状态：调研完毕已向厂长呈报理解+用法+红线+建议，等拍板（「1+2 先做，3/4/5 是否跟上」）。未动任何文件。**

## 2026-11-23 已入库（厂长「其他按你的建议走」→ 按我方 11-21 建议 1+2 执行）

- 位置：`AssetLib/网站记录/polyfork`（纯知识档：meta + Source/调研结论 + Snapshot 占位 + 资源总卡 1 + 工具卡 2：polyfork-createAsset 参数化取模 / polyfork-kits-stage 套件与场景搭建），全部 candidate；黄页 网站记录 加行。
- **许可已变（2026-11-05 起双许可；入库时对照实时 llms.txt 复核）**：低模模型文件（GLB/FBX/USD/OBJ）= CC BY 4.0（带该资产 credit 署名）或 Polyfork 许可二选一；`.mjs` 源码与 HD 版仅 Polyfork 许可——不得留存/再分发；运行期直连 /cdn 不算再分发（一次取一件，不批量）；平台级向用户提供需 /platform。**本文上面「构建期把 .mjs 内联进 game.html」已作废**：成品离线单文件改内联 GLB（带 credit），或开发期用 .mjs 拧旋钮后导出网格再内联。
- 实测：`GET /api/assets?free=1&per_page=1` → total 3529；`/llms.txt`（34KB）、`/prompt.txt`（26KB）可直取；MCP 端点 12 个只读工具。
- godogen-assetgen 工具卡已补「第 0 级：先查 Polyfork」；MCP 接线与账号（可选项）未做；canvas2D 的精灵图集桥未做。
