import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Data, World } from '../core/src/index.ts';
import { createWorld, errors, tap } from './helpers.ts';

function field(step = 0.1): World {
  return createWorld({ step });
}
const run = (w: World, steps: number): void => {
  for (let i = 0; i < steps; i++) w.step();
};

test('对象自己的节拍：到点发的事件带 owner（这是谁的）；对象没了，计时自动取消', () => {
  const w = field(); // 每步 0.1 秒
  const shoot = tap(w, 'shoot');
  const a = w.entities.create({ tags: ['豌豆'] });
  const b = w.entities.create({});
  w.timers.everyOn(a, 0.5, 'shoot');
  w.timers.everyOn(b, 0.5, 'shoot');
  run(w, 4);
  assert.deepEqual(shoot, [], '0.4 秒（4 步）：还没到');
  run(w, 2); // 计时器在第 5 步到期发事件，事件下一步开头才送到
  assert.deepEqual(
    shoot.map((d) => d.owner),
    [a, b],
    '0.5 秒：各发一次，带的是谁的',
  );
  assert.deepEqual(Object.keys(shoot[0] as Data).sort(), ['owner', 'timer'], '另带计时器编号');
  w.entities.destroy(a); // 射手没了
  assert.equal(w.entities.alive(a), false);
  shoot.length = 0;
  run(w, 5);
  assert.deepEqual(shoot.map((d) => d.owner), [b], '死掉的射手不再开火：不用谁记得去取消');
  run(w, 15);
  assert.equal(shoot.length, 4, '活着的照常');
});

test('带的数据和系统字段摊在一起；timer、owner 盖不掉', () => {
  const w = field();
  const got = tap(w, 'hit');
  const a = w.entities.create({});
  w.timers.afterOn(a, 0.2, 'hit', { damage: 3, timer: 999, owner: 999 });
  run(w, 3); // 0.2 秒 = 2 步到期，第 3 步开头才送到
  assert.deepEqual(got, [{ damage: 3, timer: 1, owner: a }], '数据在前，系统字段在后');
});

test('cancelOf：一次取消一个对象名下的全部；按编号取消照旧', () => {
  const w = field();
  const boom = tap(w, 'boom');
  const pop = tap(w, 'pop');
  const a = w.entities.create({});
  const b = w.entities.create({});
  w.timers.afterOn(a, 0.3, 'boom');
  w.timers.everyOn(a, 0.2, 'pop');
  w.timers.afterOn(b, 0.3, 'boom');
  assert.equal(w.timers.cancelOf(a), 2, '取消了两个');
  assert.equal(w.timers.cancelOf(a), 0, '再取消：没有了');
  run(w, 5);
  assert.deepEqual(boom.map((d) => d.owner), [b]);
  assert.deepEqual(pop, []);
  w.timers.cancel(boom[0]?.timer as number); // 这个已经发过了。取消一个还没发的
  const t = w.timers.after(0.2, 'pop');
  w.timers.cancel(t);
  run(w, 3);
  assert.equal(pop.length, 0);
});

test('规则里给对象上计时：按名字写 owner；豌豆射手约半秒一发', () => {
  const w = field();
  w.events.define('plant', { fields: ['id'] });
  w.events.define('shoot', { fields: ['timer', 'owner'] });
  w.rules.load([
    { id: 'plant_arms', on: 'plant', scope: 'id', do: [{ every: { seconds: 0.5, name: 'shoot', owner: { self: [] } } }] },
    { id: 'shoot_costs', on: 'shoot', scope: 'owner', do: [{ inc: [{ self: ['shots'] }, 1] }] },
  ]);
  const shots: Data[] = [];
  w.on('shoot', (e) => void shots.push(e.data));
  const a = w.entities.create({ shots: 0 });
  const b = w.entities.create({ shots: 0 });
  w.step([{ name: 'plant', data: { id: a } }]);
  run(w, 6);
  assert.equal(w.entities.get(a, 'shots'), 1, '组件本身就是个计数值');
  assert.equal(w.entities.get(b, 'shots'), 0, '别人的计时器不管它');
  assert.deepEqual(shots[0], { timer: 1, owner: a }, '事件数据自带是谁的，规则写 scope: owner 就行');
  void a;
  w.entities.destroy(a);
  run(w, 10);
  assert.equal(shots.length, 1);
  // 带数据、带 owner：按位置写
  w.rules.load([{ id: 'plant_b', on: 'plant', scope: 'id', do: [{ after: [0.3, 'shoot', { power: 2 }, { self: [] }] }] }]);
  w.step([{ name: 'plant', data: { id: b } }]);
  run(w, 4);
  assert.equal(shots.length, 2, 'b 的那次到了');
  assert.deepEqual(shots[1], { power: 2, timer: 3, owner: b });
});

test('挂在对象上的计时进快照；重开一局清空；没挂对象的老格式不变', () => {
  const w = field();
  const a = w.entities.create({});
  w.timers.after(1, 'x');
  w.timers.afterOn(a, 1, 'y');
  assert.ok(w.snapshot().includes('"timers":[[1,10,0],[2,10,0,1]]'), '老的三项，挂在对象上的多一项');
  w.reset();
  assert.ok(w.snapshot().includes('"timers":[]'));
  assert.deepEqual(errors(w), []);
});
