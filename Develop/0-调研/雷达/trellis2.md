# 雷达 · TRELLIS.2（microsoft/TRELLIS.2，图生3D 开源旗舰）

- 状态：登记不下载。**定位=我们资产线「图生3D」一步的候选标准件**，真要用时走 API 一行调用，本体（模型权重 13GB+ 在 HF）不入库——符合素材化优先：收「配方」不收「本体」。
- 2026-12-05 核实：github.com/microsoft/TRELLIS.2 · **13,436★** · MIT · Python · 2025-11-26 建、2026-07 仍在推（维护中）；论文 arxiv 2512.14692；HF：microsoft/TRELLIS.2-4B + 免费 Spaces demo（可手工传图下 GLB）。

## 它是什么（README 核实）

- **4B 参数图生3D 大模型**，新表示 O-Voxel（field-free 稀疏体素）：任意拓扑都能处理——开放曲面（衣服/叶片）、非流形、内部封闭结构，不做有损转换。
- **输出=带全套 PBR 的 GLB**：BaseColor/Roughness/Metallic/Opacity 四通道，贴图最大 4096，导出面数/贴图可配（decimation_target/texture_size）。
- 速度（H100）：512³ ~3s、1024³ ~17s、1536³ ~60s（形状+材质两段）。
- **训练代码全开源**（SC-VAE/DiT 全链，Objaverse-XL 配方）——可微调自有风格。
- 另放出了 **shape-conditioned 贴图生成**（给定已有模型穿 PBR 皮肤）——对应我们「收参考项目 FBX/OBJ→上材质」路径。

## 三条使用通道（本机 Mac 均不可本地跑）

| 通道 | 门槛 | 成本 |
|---|---|---|
| **fal API `fal-ai/trellis-2`**（已核实托管，支持商用） | 一行调用，video-to-game 上游同平台（账本同体系） | $0.25(512)/$0.30(1024)/$0.35(1536) 每次生成 |
| HF Spaces demo | 手工网页传图下载 GLB | 免费 |
| 本地自部署 | **Linux + NVIDIA ≥24GB（A100/H100 验证）+ CUDA 12.4**，Mac/MPS 不可行 | 租 4090 云 GPU 按小时（量大才划算） |

## 与我们的关系

1. **正对 video-to-game 资产管线第 5 步「图生3D」**：上游用的 meshy/tripo/hunyuan 付费 API 的开源平替，质量指标（PBR 全通道/任意拓扑/1536³）超过 meshy，价格同级或更低——图→3D 从此有「开源+可托管」第三条路（此前只有付费 API 或 Blender 手工建模）。
2. **与素材化优先完全同向**：产出=标准 GLB（AI 可懂可改可复现），MIT 许可；「复刻同款资产」=同图+同端点参数即复现，正是「最终留的是数据」。
3. **不做绑定动画**：只出静态资产；run/jump/idle 绑定仍走 Blender 链——与厂长「模型和材质只有 Blender」的决定正交不冲突（它管「生出模型」，Blender 管「绑定与归一化」）。

## 冷水/边界

- GLB 默认 OPAQUE 模式：透明资产需在 Blender 里手动把纹理 alpha 连到 opacity——将来写配方卡的必含步骤。
- fal 响应只有 model_glb 链接，PBR 分通道贴图是否随 GLB 内嵌待实测（官方开源版是内嵌 PBR；fal 页面未展开）。
- 生成质量仍依赖输入图质量（三视图/干净底图纪律不变）；动画类资产（骨骼）不在能力范围。

## 若厂长点头要收

不收本体。一步动作：等某单真需要 3D 资产时（Blender 链试点/D2 复刻单），任务书指 fal trellis-2 端点试一单（$0.25~0.35，成本可忽略），跑通后把「参数→GLB→Blender 后处理（连 alpha/减面/归一化）→GLB 归一化」写成一页配方卡入 游戏技能库——那才是入库的形态。
