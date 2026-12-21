# 雷达 · Unrender（chingswy/unrender，照片→Blender 代码的成品 Agent 技能）

- 状态：登记不下载（**想收**）。定位=**正对 Blender 链试点**——别人还在用神经网络把照片「变」成 3D，它让 AI 用代码把场景「写」出来；无神经重建、无模型导入，网格/材质/灯光全部是 Blender Python。与素材化优先完全同向：**场景代码=唯一真源，.blend 只是输出**，产物可读/可改/可复现。
- 2026-12-12 核实：github.com/chingswy/unrender · **209★** 14 fork · MIT · Python · **2026-12-06 建仓（6 天新）**、12-09 仍在推；作者 Shuai, Qing（单人）；官方描述「Agent skill that turns a photo into Blender Python code, then renders it photorealistically in Cycles」。抖音评测卡（潇洒明月1cS）推荐 4/5，扣分点=环境门槛与迭代慢。

## 它是什么（README 核实）

输入一张或几张照片（物体/街道/室内），输出 Blender Python 代码重建的场景：在照片机位渲染照片级 Cycles 静帧，还能渲染照片没拍过的视角（转台、环绕、沿路开车）。

**分层重建，每层过闸才进下一层**：

| 层 | 固定什么 |
|---|---|
| L0 相机 | 镜头与位姿，从照片里的线条和已知尺寸反解 |
| L1 布局 | 每个物件站哪，先用盒子摆 |
| L2 几何 | 白模，逐部件真实构造（四边面拓扑、缝合软装、真实接触） |
| L3–L4 材质与光 | 表面、太阳、天空、灯具 |
| L5 相机效果 | 手机的曝光/色调/虚化/噪点 |

**验收闸**：每层都在照片机位渲染并与照片并排对比，**再加照片没拍过的视角**——专门揭穿错误深度和缺背面。几何判定以非照片视角为准；照片没拍到的一面用生成图补，并记录分歧；贴图用 CC0（Poly Haven）或照片裁块，不许拿来遮错误几何。

**纪律（Don't）**：禁重建/深度/法线/分割网络；禁导入模型；禁打开或补丁旧的 .blend；禁止公开参考照片。

**Agent 编排**：主 agent 规划与审查，**每个阶段一个 Codex 会话**改代码→渲染→对比→迭代（配 tmux-agent-team 跑会话）——与 Alice Garden 子会话制、产线岗位分工同构。

## 落地门槛（本机盘点 2026-12-12）

| 要求 | 本机状态 |
|---|---|
| Blender 5.1（示例验证于 5.1.2） | ✅ 已装（`/opt/homebrew/bin/blender` + Blender.app，**版本待核**） |
| Python 3.12 + requirements | ✅ 3.12.13 |
| FFmpeg + FFprobe | ✅ |
| tmux | ❌ 缺（brew 一条装上） |
| Codex CLI | ❌ 缺（需 ChatGPT 订阅登录） |
| 技能目录 | ✅ `~/.agents/skills` 现成（安装脚本自动装+链接） |

安装一行：`curl -fsSL https://raw.githubusercontent.com/chingswy/unrender/main/scripts/install.sh | sh`（同时克隆 tmux-agent-team；`--claude` 可只装 Claude Code 宿主——**能否换成 ZCode/其他宿主待实测**）。

官方成品示例四个（含场景代码+贴图+重建命令）：bedroom（6 组家具+行走+42 秒剪辑展示片）、bridge（挡风玻璃看悬索桥+开车视频）、gull（海鸥+水面循环+影棚转台）、tunnel（隧道行车）。

## 与产线的关系（四条印证）

1. **对照验收第三例独立印证**：照片机位并排对比 + 照片外视角揭穿暗病 = img2threejs「一张并排图判 pass/fail」与产线画面真值线的同款结论——已是三个独立项目的公共模式，可定为硬纪律。
2. **素材化优先同向**：代码是唯一真源、.blend 只输出、CC0 贴图、可复现可改动——「最终留的是数据」。
3. **分层+子会话**与产线拆段/岗位汇报同构；「scenes/checks 脚本化检查+期望值」正是我们自测契约的形态。
4. **Blender 薄操典的现成参考件**：待办里的「Blender 链试点（薄操典+一单跑通）」可以直接拿它的 stages/methods 文档当骨架对照。

## 冷水/边界

- **迭代慢**：Cycles 照片级渲染每层都出图验收，一轮迭代以分钟计（评测卡扣分点即此）。
- **门槛高**：Blender+Py3.12+FFmpeg+tmux+Codex CLI 五件套，且 Codex CLI 绑 ChatGPT 订阅（成本项）。
- **6 天新仓、单人维护**，209★ 未经验证规模；skill 文档全英文；效果上限依赖所用模型（GPT-6.x 档）。
- **场景以静态为主**：相机运动/转台/行车有，角色绑定动画不在能力内——与我们「模型材质归 Blender、绑定动画也归 Blender」的分工正交。
- 示例照片按纪律不公开，官方示例只能跑代码看渲染，不能逐像素对原片。

## 若厂长点头要收

不急收本体（登记即可）。一步动作：等 **Blender 链试点**启动时拉出来——`brew install tmux` + 装 Codex CLI（或先试 `--claude` 宿主路线），跑通官方 bedroom 一例，然后把「L0–L5 分层 + 每层照片机位并排闸 + 照片外视角」抄成一页进 Blender 薄操典，那才是入库形态。届时顺带实测 tmux-agent-team 与 ZCode 的兼容性。
