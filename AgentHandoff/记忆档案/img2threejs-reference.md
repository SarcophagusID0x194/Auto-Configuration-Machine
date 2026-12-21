---
name: img2threejs-reference
description: img2threejs（22k★ Apache-2.0）图片→代码化 Three.js 模型调研——省 token 五招；厂长
  11-28 批执行方案，A 层四条已落交接稿/方案稿，B 层三脚本摘取待办
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

img2threejs（img2threejs/img2threejs）调研（2026-11-28，厂长发抖音帖「为什么它这么省 token」）。22,032★·Apache-2.0·Python 3.10 stdlib **零依赖**（PNG 读写用 struct+zlib，无 pip/numpy/PIL/Playwright）·v2.0.1 活跃·演示 img2threejs.io。一张参考图→TS `THREE.Group` 工厂（primitives/程序化 shader/生成几何，带 pivot/socket/collider 可动画）——**输出 TS+JSON 可 diff=「最终留数据」同向**；诚实边界=单图看不到背面（镜像推断+低置信标注），「这张图达不到保真度」是合法输出。生态：plugin-pixi2d（45★，PixiJS 2D 重建）对 2D 赛道值得单独看。

**省 token 五招**：①脚本强制模型只判断（校验/门禁/打包/状态全脚本，模型 token 只花在看一张「参考 vs 渲染」并排图判 pass/fail）②零依赖零安装噪音 ③八段 pass-gated 管线一次解锁一段 ④strict-quality 前置门禁（浅 spec 不写代码不生资产）⑤detailInventory（身份级细节清单，**每项必须映射到真实资产条目**，映射不齐门禁不放行）。

**厂长 11-28 批「可以，给出执行方案」→ A 层四处已落地**（交接稿 OS/App/minigame-develop-flow/references/video-to-game.md §4 补「一次评审一张图+脚本强制」、§9 补 detailInventory 映射+strict-quality——该稿 bind: always 进 planner/artist/toolman 任务书；方案稿 §八纪律 11-28 补五条）。**B 层待办**（spec.yaml 定稿后摘 forge/ 三脚本当底子：validate_sculpt_spec→spec_check、make_comparison_sheet→对照图工具、build_detail_inventory→细节清单）。**不碰**：code-only 重建链（与 Blender 资产路线冲突）、领域插件、GLB 外绑定材质模块。细节=Develop/0-调研/雷达/img2threejs.md。

关联 [[video-to-game-reference]] [[opengame-reference]] [[archive-to-project-not-agent]]
