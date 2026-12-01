import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, errors, num } from './helpers.ts';
import type { Data } from '../core/src/index.ts';

test('对象：生成、查询，结果按编号从小到大', () => {
  const w = createWorld();
  const first = w.entities.create({ pos: { x: 1, y: 2 }, hp: { cur: 5 } });
  const second = w.entities.create({ pos: { x: 3, y: 4 } });
  const third = w.entities.create({ pos: { x: 5, y: 6 }, hp: { cur: 9 } });
  assert.deepEqual([first, second, third], [1, 2, 3], '编号从 1 往上');
  assert.deepEqual(w.entities.query('pos'), [1, 2, 3]);
  assert.deepEqual(w.entities.query('pos', 'hp'), [1, 3]);
  assert.deepEqual(w.entities.query('没有的组件'), []);
  assert.deepEqual(w.entities.query(), []);
  assert.equal(w.entities.count(), 3);
  // 给老对象后加组件，顺序还是按编号
  w.entities.add(second, 'hp', { cur: 1 });
  assert.deepEqual(w.entities.query('hp'), [1, 2, 3]);
  assert.equal(w.entities.has(second, 'hp'), true);
  w.entities.remove(second, 'hp');
  assert.deepEqual(w.entities.query('hp'), [1, 3]);
  assert.equal(w.entities.has(second, 'hp'), false);
  assert.deepEqual(w.entities.list(third), ['hp', 'pos'], '身上的组件按名字排');
  assert.deepEqual(w.entities.get(third, 'pos'), { x: 5, y: 6 });
});

test('组件的数据可以直接改，改了就是改了状态', () => {
  const w = createWorld();
  const a = w.entities.create({ pos: { x: 1, y: 2 } });
  const p = w.entities.get(a, 'pos') as Data;
  p.x = 100;
  assert.deepEqual(w.entities.get(a, 'pos'), { x: 100, y: 2 });
});

test('销毁：当步就算死、查不到；数据留到这一步结束；重复销毁不重复发事件', () => {
  const w = createWorld();
  const a = w.entities.create({ pos: { x: 0, y: 0 } });
  const gone: number[] = [];
  w.events.on('destroy', (e) => {
    const id = num(e.data.id);
    gone.push(id);
    assert.deepEqual(w.entities.get(id, 'pos'), { x: 0, y: 0 }, '收到死亡事件的时候，数据还读得到');
  });
  w.entities.destroy(a);
  assert.equal(w.entities.alive(a), false, '当步就算死');
  assert.equal(w.entities.known(a), true, '但还读得到');
  assert.deepEqual(w.entities.query('pos'), [], '查不到它了');
  assert.deepEqual(w.entities.get(a, 'pos'), { x: 0, y: 0 }, '数据留到这一步结束');
  w.entities.destroy(a);
  w.entities.add(a, 'later', {});
  w.step();
  assert.deepEqual(gone, [1], '重复销毁不重复发事件');
  assert.equal(w.entities.get(a, 'pos'), undefined, '这一步结束：清掉');
  assert.equal(w.entities.known(a), false);
  assert.equal(w.entities.count(), 0);
  assert.ok(errors(w).some((e) => e.includes('不能再加组件')));
});

test('生成和销毁都发事件，带编号', () => {
  const w = createWorld();
  const spawned: number[] = [];
  const gone: number[] = [];
  w.events.on('spawn', (e) => void spawned.push(num(e.data.id)));
  w.events.on('destroy', (e) => void gone.push(num(e.data.id)));
  const a = w.entities.create({});
  w.entities.destroy(a);
  w.step();
  assert.deepEqual(spawned, [1]);
  assert.deepEqual(gone, [1]);
});

test('组件登记：字段不对，调试版记错，对象照建；发布版不查', () => {
  const w = createWorld();
  w.entities.define('pos', { x: 'number', y: 'number' });
  assert.ok(w.entities.create({ pos: { x: 1, y: 2 } }));
  assert.ok(w.entities.create({ pos: { x: '一', y: 2, z: 3 } }));
  const msgs = errors(w).map((e) => e.replace(/^对象:\d+ /, ''));
  assert.deepEqual(msgs, ['组件 pos 的「x」该是 number', '组件 pos 多了一个没登记的字段「z」。登记的字段：x、y']);
  // 不是纯数据：不收
  const bad = w.entities.create({ fn: { f: (() => 1) as unknown as number } });
  assert.equal(w.entities.has(bad, 'fn'), false);
  const rel = createWorld({ debug: false });
  const id = rel.entities.create({ pos: { x: '一', z: 3 } });
  assert.equal(rel.entities.has(id, 'pos'), true, '发布版不查');
  assert.equal(rel.log.recent().length, 0);
});

test('随机数：同种子同数列；不同的路互不影响', () => {
  const a = createWorld({ seed: 7 });
  const b = createWorld({ seed: 7 });
  const c = createWorld({ seed: 8 });
  const draw = (w: ReturnType<typeof createWorld>): unknown[] => [w.rng('combat').next(), w.rng('combat').next(), w.rng('spawn').next()];
  const da = draw(a);
  const db = draw(b);
  const dc = draw(c);
  assert.deepEqual(da, db);
  assert.notDeepEqual(da, dc);
  // combat 多抽十次，不影响 spawn 这一路
  for (let i = 0; i < 10; i++) a.rng('combat').next();
  assert.equal(a.rng('spawn').next(), b.rng('spawn').next());
  // 范围和存取
  const r = a.rng('x');
  for (let i = 0; i < 300; i++) {
    const n = r.int(6);
    assert.ok(n >= 0 && n < 6 && Number.isInteger(n));
    const f = r.range(2, 5);
    assert.ok(f >= 2 && f < 5);
    assert.equal(r.chance(0), false);
    assert.equal(r.chance(1), true);
  }
  const saved = r.state();
  const next = r.next();
  r.setState(saved);
  assert.equal(r.next(), next, '存了状态再取回来，下一个数一样');
  assert.equal([1, 2, 3].includes(a.rng('x').pick([1, 2, 3])), true);
});
