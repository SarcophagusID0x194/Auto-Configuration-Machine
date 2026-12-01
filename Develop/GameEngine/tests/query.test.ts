import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { World } from '../core/src/index.ts';
import { createWorld, errors, tap } from './helpers.ts';

/** 建一片场地：几个怪带 pos 和 hp，几个塔，一个英雄 */
function field(): World {
  const w = createWorld();
  const mobs: [number, number, number][] = [
    [10, 0, 30], // 1 号：血 30
    [12, 0, 50], // 2 号：血 50
    [50, 0, 20], // 3 号：远，血 20
    [11, 0, 50], // 4 号：血也是 50，编号大
  ];
  for (const [x, y, hp] of mobs) w.entities.create({ pos: { x, y }, hp, tags: ['阵营.敌人'] });
  w.entities.create({ pos: { x: 10, y: 2 }, tags: ['阵营.玩家'] }); // 5 号英雄
  w.entities.create({ hp: 5 }); // 6 号：没有 pos
  return w;
}

const enemies = { with: ['pos', 'hp'] };

test('选择器：条件里 self 是当前看的那个对象，outer 是规则原来管的那个', () => {
  const v = field();
  v.events.define('ask', { fields: ['id'] });
  v.rules.load([
    {
      id: 'count',
      on: 'ask',
      scope: 'id',
      do: [{ set: [{ var: 'n' }, { count: { with: ['pos', 'hp'], where: { gt: [{ self: 'hp' }, { ent: [{ outer: [] }, 'hp'] }] } } }] }],
    },
  ]);
  const me = v.entities.create({ hp: 30 });
  v.step([{ name: 'ask', data: { id: me } }]);
  assert.equal(v.vars.n, 2, '场上血 30、50、20、50：比原来的我（30）多的两个。self 是正在看的那个，{outer: []} 是原来的对象编号，用 ent 取它的血');
});

test('count、first、best、worst、nearest', () => {
  const w = field();
  w.events.define('ask', { fields: ['who'] });
  w.rules.load([
    {
      id: 'pick',
      on: 'ask',
      do: [
        { set: [{ var: 'n' }, { count: enemies }] },
        { set: [{ var: 'f' }, { first: enemies }] },
        { set: [{ var: 'b' }, { best: [enemies, { self: 'hp' }] }] },
        { set: [{ var: 'w' }, { worst: [enemies, { self: 'hp' }] }] },
        { set: [{ var: 'near' }, { nearest: [enemies, { event: 'who' }] }] },
        { set: [{ var: 'far' }, { nearest: [enemies, { event: 'who' }, 3] }] },
      ],
    },
  ]);
  const who = w.entities.create({ pos: { x: 10, y: 0 } }); // 7 号，没有 hp，不在选择器里
  w.step([{ name: 'ask', data: { who } }]);
  assert.deepEqual(
    { n: w.vars.n, f: w.vars.f, b: w.vars.b, w: w.vars.w, near: w.vars.near, far: w.vars.far },
    { n: 4, f: 1, b: 2, w: 3, near: 1, far: 1 },
    '4 个带 pos 和 hp 的；编号最小 1；血最多 2（打平取编号小）；血最少 3；离 7 号最近是 1；3 格内也有 1（参考点自己不在名单里）',
  );
  // 再测一次：没有范围限制时 nearest 找得到；范围很小且该对象本身不在选择器里
  w.vars.near = 0;
  w.step([{ name: 'ask', data: { who: w.entities.create({ pos: { x: 100, y: 0 } }) } }]);
  assert.equal(w.vars.far, 0, '很远：没有 3 格以内的，给 0');
});

test('对所有满足条件的对象做一遍：规则里写 forall', () => {
  const w = field();
  w.events.define('volley');
  w.events.define('hit_each', { fields: ['id'] });
  w.rules.load([
    {
      id: 'hurt_all',
      on: 'volley',
      do: [
        {
          forall: {
            with: ['pos', 'hp'],
            where: { lt: [{ self: ['pos', 'x'] }, 20] }, // 只打左边的三个
            do: [{ dec: [{ self: 'hp' }, 1] }, { emit: ['hit_each', { id: { self: [] } }] }],
          },
        },
      ],
    },
  ]);
  const hits = tap(w, 'hit_each');
  w.step([{ name: 'volley' }]);
  assert.deepEqual(hits.map((d) => d.id), [1, 2, 4], '按编号从小到大；3 号离得远没打到；6 号没有 pos 不算');
  assert.equal(w.entities.get(1, 'hp'), 29);
  assert.equal(w.entities.get(2, 'hp'), 49);
  assert.equal(w.entities.get(3, 'hp'), 20, '远的没掉血');
  assert.equal(w.entities.get(6, 'hp'), 5, '没位置的没掉血');
});

test('forall：做的途中对象死了，后面的不碰它；limit 限个数；清单先定下来', () => {
  const w = field();
  w.events.define('kill_all');
  w.events.define('touched', { fields: ['id'] });
  w.rules.load([
    {
      id: 'kill',
      on: 'kill_all',
      do: [
        {
          forall: {
            with: ['pos', 'hp'],
            do: [{ destroy: [{ self: [] }] }, { emit: ['touched', { id: { self: [] } }] }],
            limit: 2, // 只处理前两个
          },
        },
      ],
    },
  ]);
  const got = tap(w, 'touched');
  w.step([{ name: 'kill_all' }]);
  assert.deepEqual(got.map((d) => d.id), [1, 2], 'limit 2：只动了 1、2 号');
  assert.equal(w.entities.alive(3), true, '后面的没被波及');
  w.step();
  assert.equal(w.entities.count(), 4, '清掉两个，剩下 4 个');
});

test('写错了当场拦住：选择器没组件、forall 没 do、limit 不是数；打平取编号小', () => {
  const w = field();
  w.events.define('go');
  const bad = w.rules.check([
    { id: 'a', on: 'go', do: [{ set: [{ var: 'x' }, { count: { with: [], where: {} } }] }] },
    { id: 'b', on: 'go', do: [{ forall: { with: ['pos'] } }] },
    { id: 'c', on: 'go', do: [{ forall: { with: ['pos'], do: [{ log: 'x' }], limit: -1 } }] },
  ]);
  assert.equal(bad.length, 3);
  assert.ok(bad[0]?.msg.includes('with 后面要写组件名'));
  assert.ok(bad[1]?.msg.includes('do 里至少写一个动作'));
  assert.ok(bad[2]?.msg.includes('limit'));
  const old = createWorld();
  old.events.define('go');
  assert.deepEqual(old.rules.check([{ id: 'a', on: 'go', do: [{ set: [{ var: 'x' }, { count: { with: ['pos'] } }] }] }]), [], '没写 where 也可以：就是带这些组件的全体');
  assert.deepEqual(errors(old), []);
});
