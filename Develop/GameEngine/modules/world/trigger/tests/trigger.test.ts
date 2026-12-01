import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Data } from '../../../../core/src/index.ts';
import { createWorld } from '../../../../tests/helpers.ts';
import { createTrigger } from '../src/index.ts';

test('区域触发：进区发 zone_in，出区发 zone_out，只发一次；按组件过滤', () => {
  const w = createWorld();
  const tr = createTrigger();
  w.use(tr);
  const ins: Data[] = [];
  const outs: Data[] = [];
  w.on('zone_in', (e) => void ins.push(e.data));
  w.on('zone_out', (e) => void outs.push(e.data));
  tr.add(w, { id: 'gate', shape: { r: 5 }, x: 0, y: 0, with: ['hero'] });
  const hero = w.entities.create({ pos: { x: 100, y: 0 }, hero: {}, vel: { vx: 0, vy: 0 } });
  const mob = w.entities.create({ pos: { x: 0, y: 0 } });
  w.step();
  assert.deepEqual(ins, [], '英雄在区外；怪在区内但没有 hero 组件，不算');
  w.entities.get(hero, 'pos')!.x = 0;
  w.step();
  assert.deepEqual(ins, [{ id: 'gate', who: hero }]);
  w.step();
  assert.equal(ins.length, 1, '待在里面不重复发');
  w.entities.get(hero, 'pos')!.x = 100;
  w.step();
  assert.deepEqual(outs, [{ id: 'gate', who: hero }]);
  tr.remove(w, 'gate');
  assert.equal((w.vars.zones as Data | undefined)?.gate, undefined);
  void mob;
});

test('矩形区域；区域进快照；没带 pos 的对象不算', () => {
  const w = createWorld();
  const tr = createTrigger();
  w.use(tr);
  tr.add(w, { id: 'box', shape: { w: 10, h: 10 }, x: 10, y: 10 });
  assert.ok(w.snapshot().includes('"zones"'));
  const a = w.entities.create({ pos: { x: 14, y: 10 } });
  const b = w.entities.create({});
  const ins: Data[] = [];
  w.on('zone_in', (e) => void ins.push(e.data));
  w.step();
  assert.ok(ins.some((d) => d.who === a), '在矩形里');
  assert.ok(!ins.some((d) => d.who === b), '没有 pos 的不算');
});
