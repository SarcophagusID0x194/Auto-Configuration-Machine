# anim · 帧动画

图集里一格一格地放：走路循环、眨眼、一次性特效。每个对象身上一个 `anim` 组件；画面函数读它的 `frame`。

## 怎么用

```ts
import { createAnim } from '<引擎根>/modules/fx/anim/src/index.ts';

const anim = createAnim({
  clips: {
    walk: { fps: 8, frames: 6, loop: true },      // 循环
    jump: { fps: 10, frames: 4, next: 'stand' },  // 放完接着放 stand
    stand: { fps: 1, frames: 1 },
  },
});
world.use(anim);
anim.play(world, id, 'walk');                     // 代码里放
```

规则里放：`{ clip: [对象, 片段名] }`；要重播：`{ clip: [对象, 片段名, true] }`。

## 规矩

- 已经在放同一个片段的，不重播（循环的片段不会每帧从头放）。
- 不循环的片段，整段时长走满才算放完：发一次 `anim_end`（带 `id`、`clip`），钉在最后一帧，或者接 `next`。
- 换片段时发一条表现提示 `fx_anim`，给声音和特效用。
- 片段名写错了、片段配得不对：当场记错。

组件 `anim` 是纯数据（`clip`、`frame`、`t`），自己进快照。重开一局跟着实体一起清。
