# replay · 快照恢复

存快照、比快照、回到那一刻。做成可选模块，挂上才带上。全部数据驱动，状态是纯数据组件，自己进快照、重开一局跟着清。

```ts
import { createUreplay } from '<引擎根>/modules/save/replay/src/index.ts';
world.use(create...());
```

做法和限制见 `src/index.ts` 的头注与 `tests/` 里的自测。模块档案在 `module.yaml`。
