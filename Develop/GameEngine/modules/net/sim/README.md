# sim · 模拟联网

本地几个端，同一套逻辑，交换输入，跑完比快照。分法照虚幻：服务器权威、一套代码单机联网通用；通道先用交换输入（骨架回放的单机版）。

```ts
import { createSim } from '<引擎根>/modules/net/sim/src/index.ts';
const sim = createSim((seed) => createWorld({ seed }), { peers: 2, delay: 2, shuffle: true, seed: 1 });
const result = sim.run(60, (step, peer) => step % 10 === peer ? [{ name: 'move', data: { dir: 1 } }] : []);
console.log(result.same, result.firstDiff?.(0, 1)); // 各端快照逐字一样吗；不一样指出第一处
```

- **延迟**：`delay` 是几步后送到。
- **乱序**：`shuffle` 用固定种子打乱同一帧各端输入的顺序；各端收到的内容一样，只是顺序不同。
- **重放**：各端的 `inputLog` 逐字一样，拿其中一端的记录喂给新世界，能走到同一刻。
- **服务器权威**：`authority()` 给一个最小裁决口——同一批输入喂给所有端，算出来必须一样。

代价：各端必须算得完全一样。随机数、运算顺序骨架已经管住；模拟器把延迟和乱序也验了。真联网（服务器、平台通道）不在这一版。微信 `wx.connectSocket`、抖音 `tt.connectSocket` 的接入留平台适配。
