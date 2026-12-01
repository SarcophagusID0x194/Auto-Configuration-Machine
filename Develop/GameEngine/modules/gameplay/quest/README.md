# quest · 任务与对话

任务阶段推进、对话分支。做成可选模块，挂上才带上。全部数据驱动，状态是纯数据组件，自己进快照、重开一局跟着清。

```ts
import { createUquest } from '<引擎根>/modules/gameplay/quest/src/index.ts';
world.use(create...());
```

做法和限制见 `src/index.ts` 的头注与 `tests/` 里的自测。模块档案在 `module.yaml`。
