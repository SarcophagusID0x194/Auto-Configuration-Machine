# gas · 能力系统薄版

虚幻的 GAS 很重（联网、多人、异步）。这里只取四样，都做成可选模块：挂上才带上，箭头消除用不上就不挂。

## 四样

| 样 | 是什么 | 存在哪 |
|---|---|---|
| 属性 | 对象身上的数：血量、移速、攻击力 | `attrs` 组件：`{ base: {...}, mods: [...] }` |
| 标签 | 带层级的记号：`state.slowed` | `gasTags` 组件（和骨架的 `tag` 算子用的 `tags` 分开，不混） |
| 状态效果 | 持续一段时间的影响：改属性、加标签、周期触发、叠加 | `effects` 组件 |
| 能力 | 能主动发动的一串东西，带代价和冷却 | `cds`、`gasSpent` 组件 |

## 怎么用

```ts
import { createGAS } from '<引擎根>/modules/combat/gas/src/index.ts';

const gas = createGAS({
  attrs: { hp: 100, speed: 10 },
  effects: {
    slow: { duration: 3, mods: [{ attr: 'speed', op: 'mul', value: 0.5, src: 'slow' }], tags: ['state.slowed'] },
    poison: { duration: 4, mods: [{ attr: 'hp', op: 'add', value: -2, src: 'poison' }], period: 1 },
  },
  abilities: {
    dash: { cost: { attr: 'speed', value: 4 }, cooldown: 2, cue: 'fx_dash' },
  },
});
world.use(gas);           // 可选：用不上就不挂
gas.apply(world, id, 'slow');
gas.ability(world, id, 'dash');
gas.attr(world, id, 'speed');  // 当前值
```

规则里：`{ apply: [对象, 效果名] }`、`{ ability: [对象, 能力名] }`、`{ attr: [对象, 属性名, 值] }`。

## 算法和顺序

- 算当前值：**先加、再乘、有覆盖就用覆盖**。多个来源按 `src` 名字排序，所以不管挂的顺序怎样，结果一样。
- 叠加：同名效果最多 `stack.max` 层，每层乘进 mod；`policy: 'refresh'` 刷新时长，`extend` 累加时长。
- 周期效果：每 `period` 秒发一次 `effect_tick`（带 `id`、`effect`）；到期发一次 `effect_end`。
- 能力：先查冷却、再查代价，扣代价、进冷却、发 `ability_done`（带 `id`、`ability`）。代价随冷却结束自动撤销。
- 模块自己**不做具体的事**（冲锋、伤害都是规则的事），只管状态和发事件。

## 状态和确定性

全部是纯数据组件，自己进快照、重开一局跟着清。冷却、效果到期都用世界时钟（固定步长），不用真实时间。

## 没做的

完整的状态复制、异步任务、每个对象各建一套组件、客户端预测。联网的分法见专项方案 §13.9：结算只在「服务器」跑，单机时就是本机。
