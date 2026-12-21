---
name: papertrails-reference
description: papertrails（49★/1天，1 commit=AI 一次成型实锤，MIT 已核）无尽纸艺立体书——2026-11-18 已入正式 item AssetLib/游戏/JS范本/papertrails（六件套齐全，console 可见）
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

xikhar/papertrails（2026-11-17 建仓当日 49★/14 forks，MIT，全仓仅 1 commit＝一次成型 AI 生成实锤；每文件头注释 `OWNER: xx agent`+契约引用 docs/ARCHITECTURE.md＝**多 agent 分工+强架构约束下 AI 代码的质量上限样本**）。Three.js 0.187+Vite 零其他依赖，15,547 行/66 文件，bundle 1.05MB，GitHub Pages 直玩。

**已入正式 item（2026-11-18 用户拍板"0-调研/papertrails 入库→papertrails"）**：`AssetLib/游戏/JS范本/papertrails/` 六件套齐全——Snapshot=20M 清洗快照（剔 screenshots/social-card；Vite 工程）、Source=调研结论（原 0-调研 README 迁入）、meta 按 MIT 已核/1 commit 实锤重写、Icon 四件套 sync 生成；Resource=21 包=勾选集、console 21 条可见。**单份原则实例：threejs-cc 开源池（#4 Papertrails）重复克隆已删→`Archive/papertrails_POINTER.txt` 指针+池清单标「已提为正式 item」**；0-调研/papertrails 结项清空。候选卡 4 方向（seed→chunk 无尽世界/fold 弹簧/程序化纸声/tilt-shift 后处理）跟 Run 提炼。

核心机制：①无尽世界＝8×8 chunk 只由 (seed,块坐标) 决定，**边界 socket 先用无状态 hash 场预决定**（河流角点条纹场→接缝偶数穿越不断头；道路每块向北/东一条→全网连通）→块内噪声代价最短路→真 WFC（Shannon 熵最低先坍缩/bitmask 三词≤96 选项/回溯+预算重启+stub 兜底），连接件永不 ban→必可解；②GRID=32+CACHE=64 双环形缓冲流式+池化+行进前偏揭示，可走性=原型预烘焙 41×41 SDF（无碰撞体）；③折页弹簧系统 fold.js（RISE/LOCKED/NESTED/FALL 四机制，固定子步半隐式欧拉+插值＝帧率无关确定性），折页铰链元数据预写在 glb 的 assets_meta.json；④纸声逐事件纯 JS 合成 mono buffer（噪声 brush+纤维爆裂 grain+onset snap），音高=瓦片坐标 hash；⑤环境生命全 2 draw call（位置=state.time 纯函数）；⑥per-seed localStorage 存档+URL 参数全开关（?seed/?quality 即复现）；⑦dt 封顶 1/20s（=Line1 dt 钳同解）；⑧纸美术=WebGL+PCSS patch 进 three 全局+tilt-shift 散景（微缩质感核心）＝three.js 精致路线分支，shader 不可直搬进 canvas2D 项目。

**素材管长相、代码管命运**（向用户讲清的分工）：布局（河/路/树在哪）=代码 seed+WFC 生成；长相（glb 模型/纸纹理图片/形状图集）=资产文件（一次成型项目，大概率也是 AI 生成）；光影=shader 代码；声音=唯一运行时纯代码合成的媒体。
**How to apply**：发起"无尽世界/漫游"类游戏时回读 item Snapshot；可搬清单 9 项见 item 的 Source/调研结论.md。关联 [[abyssal-garden-reference]] [[radar-batch-webgame-guardrails]] [[curation-library]]

**首次实战模仿单（2026-11-18 RUN-1118-006 PaperTrails-Fighting，全 AI 绑定）**：用户以它为原型发起（注意：输入里的旧路径 /0-调研/papertrails 已失效——入库后须用新路径 AssetLib/游戏/JS范本/papertrails）；策划官实地读 Snapshot 源码产出 274 行 GDD＝**Canvas 2D 纸艺立体书清洁室改写**（three.js 3D/WebGL/650KB CDN 全不采用；14 色纸面调色板、8-bit 合成音效 10 条、window.DEBUG 验收钩子、§7 模块分节 CONFIG/pools 预分配/事件总线 onHit…onEnd/固定步长主循环/draw 顺序）＝素材卡+配方+参考源分流三路供给的首个完整实证。首席程序在高负载机器上写码超 1h（deepseek 慢调用 2~4 分钟一次，freeMem 188MB）——断线恢复哨兵值守见 [[project-v2-state]]。

**工程形态核实（2026-11-21 RUN-1121-013 原型直用诊断）**：Snapshot=**vite + three.js 的 ESM 多文件工程**（package.json `type:module`+vite scripts；src/ 十模块分层，main.js=composition root 一次 import 16 个 create* 工厂（config/events/state/loop/assets loader/wfc/world/traveller/controls/follow camera/renderer/lights/post/materials/paper audio/music/daynight），`import * as THREE from 'three'` 贯穿全模块；20MB 含 public 纹理模型）——**产线「单文件 index.html 自包含」交付契约与它根本不兼容**，直用它需 vite build→dist 内联的装配线（方案已呈 [[project-v2-state]] 待拍板）。

**制作流程复原报告（2026-11-19 考古，已归档 item Source/制作流程复原.md）**：仓库只发布成品（2 commits），过程完整「化石化」在代码里——**155 处迭代注释+7 个 agent 署名**（orchestrator 总装/world 瓦片流/wfc 世界生成/fold 折页弹簧/render 材质灯光/audio 纸声/water 水面）+2 份资产说明书；契约 docs/ARCHITECTURE.md 被引 11 次却未随仓库发布，docs/LOG.md 同样缺失。**流程六步**：契约先行→七工位并行→Blender 资产管线（tiles.glb+traveller.glb+折页元数据 assets_meta.json+11 张纸纹理各带 usage 说明书：色彩空间/重复方式/给谁用）→**gold pass 对参考图量化校准**（35 次：相机俯角 46→42、距离 14.8→12.6→10.8、"人物占画面高度 15% 游戏本体 9.7%"——参考图=带刻度的标尺非氛围道具）→缺口轮 shortfall（39 次：3125 格 397 物件→450）与疏化 thinning（7 次）→一次性发布。轮次命名全部留痕：gold pass 35/fixer 51（旧值→新值+理由）/integrator 23（跨模块数值统一）/shortfall 39/thinning 7。**对本厂产线的可抄五条**（已进 v3 方案讨论）：①契约+OWNER+专属调参文件=工位定界模板；②gold pass 量化校准→art 岗「画风校准轮」纪律+deliverOk 校验（直应「生成效果与原作有差别」根因）；③调参留痕轮次命名→rework/triage 工单格式；④资产 usage 说明书→manifest 逐件 usage 字段；⑤docs/LOG.md→Run 内 WorkSpace 日志制（断线恢复/triage 免考古）。诚实边界：7 agent 分工系高置信推断，提示词本体与所用工具无直接证据——复原/考古归档应标置信度。融合讨论与拍板状态见 [[project-v2-state]]。
