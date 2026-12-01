import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { World } from '../../../../core/src/index.ts';
import { createWorld, tap } from '../../../../tests/helpers.ts';
import { createCommon } from '../src/index.ts';

function boot(): World {
  const w = createWorld({ step: 0.5 });
  w.use(createCommon());
  return w;
}
const run = (w: World, steps: number): void => {
  for (let i = 0; i < steps; i++) w.step();
};

test('移动：pos += vel × dt，按世界时钟', () => {
  const w = boot();
  const a = w.entities.create({ pos: { x: 0, y: 0 }, vel: { vx: 10, vy: -4 } });
  run(w, 2); // 1 秒
  assert.deepEqual(w.entities.get(a, 'pos'), { x: 10, y: -4 });
  assert.deepEqual(w.entities.get(a, 'vel'), { vx: 10, vy: -4 }, '速度不变');
  // 倍速由 world.tick 决定走几步，单步的 dt 不变：这里只验固定步长
  assert.equal(w.time.dt, 0.5);
});

test('跟随：朝目标走，保持距离；每秒最多 60', () => {
  const w = boot();
  const target = w.entities.create({ pos: { x: 100, y: 0 } });
  const a = w.entities.create({ pos: { x: 0, y: 0 }, follow: { id: target, gap: 20 } });
  run(w, 2); // 1 秒，走 60
  assert.equal(w.entities.get(a, 'pos')?.x, 60);
  run(w, 1); // 还差 20 到 gap：一步走 20
  assert.equal(w.entities.get(a, 'pos')?.x, 80);
  run(w, 2);
  assert.equal(w.entities.get(a, 'pos')?.x, 80, '到了保持距离就不动了');
  w.entities.destroy(target);
  w.step();
  assert.equal(w.entities.get(a, 'pos')?.x, 80, '目标没了：不动，不报错');
});

test('限制范围：离中心太远拉回边界', () => {
  const w = boot();
  w.vars.centerX = 0;
  w.vars.centerY = 0;
  const a = w.entities.create({ pos: { x: 0, y: 0 }, limit: { r: 10 } });
  w.entities.add(a, 'vel', { vx: 100, vy: 0 });
  run(w, 1);
  assert.equal(w.entities.get(a, 'pos')?.x, 10, '跑到 50，拉回半径 10');
  w.vars.centerX = 100;
  w.step();
  assert.equal(w.entities.get(a, 'pos')?.x, 90, '中心变了：离它 10，在左边');
});

test('寿命：到点发 expired 并销毁；快照里有剩余时间', () => {
  const w = boot();
  const expired = tap(w, 'expired');
  const a = w.entities.create({ pos: { x: 0, y: 0 }, life: { left: 1, span: 1 } });
  assert.ok(w.snapshot().includes('"life"'));
  run(w, 1);
  assert.equal(w.entities.alive(a), true);
  assert.deepEqual(expired, []);
  run(w, 1);
  assert.equal(w.entities.alive(a), false);
  assert.deepEqual(expired, [{ id: a }], '只发一次');
});

test('周期：每 n 秒发一次带名字的事件，次数用完停', () => {
  const w = boot();
  const ticks = tap(w, 'period_done');
  const a = w.entities.create({});
  w.step([{ name: '__noop' }]); // 让世界跑一步，登记好
  const common = w;
  common.entities.add(a, 'periods', { tick: { left: 1, span: 1, times: 3 } });
  run(w, 2);
  assert.deepEqual(ticks, [{ id: a, name: 'tick' }]);
  run(w, 4);
  assert.equal(ticks.length, 3);
  run(w, 6);
  assert.equal(ticks.length, 3, '三次用完就不再发');
  assert.deepEqual(w.entities.get(a, 'periods'), {});
});

test('冷却：cooldown 查和设；每步递减到 0 才能再来', () => {
  const w = createWorld({ step: 0.5 });
  const common = createCommon();
  w.use(common);
  const a = w.entities.create({});
  assert.equal(common.cooldown(w, a, 'dash', 1), true);
  assert.equal(common.cooldown(w, a, 'dash', 1), false, '冷却中');
  run(w, 1);
  assert.equal(common.cooldown(w, a, 'dash', 1), false, '0.5 秒还没好');
  run(w, 1);
  assert.equal(common.cooldown(w, a, 'dash', 1), true, '1 秒好了');
  assert.deepEqual(w.entities.get(a, 'cooldowns'), { dash: 1 }, '又进了冷却');
});

test('规则里用 move / life / period；写错当场拦住', () => {
  const w = boot();
  w.events.define('go', { fields: ['id'] });
  const issues = w.rules.load([
    { id: 'r1', on: 'go', do: [{ move: [{ event: 'id' }, 5, 0] }, { life: [{ event: 'id' }, 2] }, { period: [{ event: 'id' }, 'tick', 1, 2] }] },
  ]);
  assert.deepEqual(issues, []);
  const a = w.entities.create({ pos: { x: 0, y: 0 } });
  w.step([{ name: 'go', data: { id: a } }]);
  assert.equal(w.entities.get(a, 'life')?.left, 1.5, '输入在帧处理之前：2 秒的寿命当步就减了 0.5');
  assert.deepEqual(w.entities.get(a, 'periods'), { tick: { left: 0.5, span: 1, times: 2 } }, '周期也是当步就减了 0.5');
  run(w, 2);
  assert.equal(w.entities.get(a, 'pos')?.x, 7.5, '当步就走 2.5，再走 2 步共 5，合计 7.5');
  assert.ok(w.rules.check([{ id: 'x', on: 'go', do: [{ life: [{ event: 'id' }] }] }]).length > 0, '少写参数：拦住');
});
