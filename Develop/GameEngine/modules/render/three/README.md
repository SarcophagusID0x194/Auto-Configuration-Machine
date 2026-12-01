# three · 3D 后端包壳

不内嵌 three.js（仓库零依赖），只做与骨架渲染接口对接的壳和数学。真要画的时候，游戏侧把 three.js 的场景通过 `createThreeBackend({ begin, draw, end })` 交给这个壳；换引擎只换适配器。

里面有什么：相机三轴（forward/right/up）、屏幕 ↔ 世界射线换算、射线打包围盒、屏幕拾取、相机绕目标转、PBR 和 matcap 两条管线的资源配置单。

约定：地面是 x-y 平面，高度是 z；相机 `eye` 看向 `(x, y, 0)`。

```ts
import { createThreeBackend, PIPELINES } from '<引擎根>/modules/render/three/src/index.ts';
world.backend = createThreeBackend({
  begin: (cam) => { /* three.js: 清屏、摆相机 */ },
  draw: (items, cam) => { /* three.js: 按清单画网格 */ },
  end: () => {},
});
world.camera = { x: 0, y: 0, zoom: 1, w: 480, h: 640, mode: 'persp', eye: { x: 0, y: -10, z: 8 }, fov: 60 };
```

`PIPELINES.pbr`、`PIPELINES.matcap` 是给 AI 做资源时读的配置单：几何要求、贴图通道、材质参数、禁止项、预算。
