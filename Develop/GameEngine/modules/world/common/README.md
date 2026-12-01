# common · 通用帧处理小库

移动、跟随、限制范围、寿命、周期、冷却。每款游戏都要写的连续规律，做成现成的，AI 不用每单重写。

## 怎么用

```ts
import { createCommon } from '<引擎根>/modules/world/common/src/index.ts';

const common = createCommon({ velComp: 'vel' });
world.use(common);
common.move(world, id, 10, 0);       // 设速度：pos += vel × dt
common.life(world, id, 3);           // 3 秒后发 expired 并销毁
common.cooldown(world, id, 'dash', 2); // 进冷却；返回 false 表示还在冷却中
```

规则里：`{ move: [对象, vx, vy] }`、`{ life: [对象, 秒] }`、`{ period: [对象, 名字, 秒, 次数] }`。

## 组件

| 组件 | 字段 | 管什么 |
|---|---|---|
| `vel`（可配） | `vx`、`vy` | 每步按它挪 `pos` |
| `follow` | `id`（目标编号）、`gap`（保持距离） | 朝目标走，每秒最多 60 |
| `limit` | `r` | 离中心（`var` 里的 `centerX/centerY`，没有就原点）超过 r 就拉回 |
| `life` | `left`、`span` | 到点发 `expired` 并销毁 |
| `periods` | 名字 → `{ left, span, times }` | 每 span 秒发一次 `period_done`（带名字和 id），times 次用完 |
| `cooldowns` | 名字 → 剩余秒数 | 每步递减，到 0 才能再来 |

所有组件都是纯数据，自己进快照、重开一局跟着清。顺序固定：移动 → 跟随 → 限制 → 寿命 → 周期 → 冷却。

## 没做的

碰撞响应（挡住、弹开）在骨架 `collision` 里，这里是「自己走」的规律。更复杂的 AI 行为第 6 批做行为树。
