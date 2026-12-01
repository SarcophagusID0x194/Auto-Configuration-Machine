import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, createGrid, overlap, segmentHit, shapeOf } from '../core/src/index.ts';
import type { Grid } from '../core/src/index.ts';

test('形状：从 pos + shape 组件读出圆和矩形', () => {
  const w = createWorld();
  const a = w.entities.create({ pos: { x: 10, y: 20 }, shape: { r: 5 } });
  const b = w.entities.create({ pos: { x: 30, y: 40 }, shape: { kind: 'rect', w: 8, h: 6 } });
  const c = w.entities.create({ pos: { x: 1, y: 2 } });
  assert.deepEqual(shapeOf(w, a), { kind: 'circle', x: 10, y: 20, r: 5 });
  assert.deepEqual(shapeOf(w, b), { kind: 'rect', x: 30, y: 40, w: 8, h: 6 });
  assert.equal(shapeOf(w, c), undefined, '没有形状组件：不算');
  assert.equal(shapeOf(w, 999), undefined);
});

test('碰不碰：圆圆、矩矩、圆矩', () => {
  const circle = (x: number, y: number, r: number) => ({ kind: 'circle' as const, x, y, r });
  const rect = (x: number, y: number, w: number, h: number) => ({ kind: 'rect' as const, x, y, w, h });
  assert.equal(overlap(circle(0, 0, 3), circle(5, 0, 3)), true, '距离 5，半径和 6：碰');
  assert.equal(overlap(circle(0, 0, 3), circle(7, 0, 3)), false, '距离 7：不碰');
  assert.equal(overlap(rect(0, 0, 10, 10), rect(9, 0, 10, 10)), true);
  assert.equal(overlap(rect(0, 0, 10, 10), rect(11, 0, 10, 10)), false);
  assert.equal(overlap(circle(6, 0, 2), rect(0, 0, 10, 10)), true, '圆心在矩形外 1 格，半径 2：碰到边');
  assert.equal(overlap(circle(6, 0, 1), rect(0, 0, 10, 10)), true, '圆心在矩形内，碰到');
  assert.equal(overlap(circle(12, 0, 1), rect(0, 0, 10, 10)), false);
});

test('线段打到形状：弹道、射线', () => {
  const c = { kind: 'circle' as const, x: 10, y: 0, r: 2 };
  assert.equal(segmentHit(c, 0, 0, 20, 0), true, '穿过圆心');
  assert.equal(segmentHit(c, 0, 10, 20, 10), false, '从上面过去');
  assert.equal(segmentHit(c, 0, 6, 8, 6), false, '没走到，也没碰上');
  const r = { kind: 'rect' as const, x: 10, y: 0, w: 6, h: 6 };
  assert.equal(segmentHit(r, 0, 0, 20, 0), true);
});

test('空间格子：附近只查旁边几格，重复归一个，编号从小到大', () => {
  const g: Grid = createGrid(64);
  g.insert(3, 10, 10);
  g.insert(1, 20, 20);
  g.insert(3, 15, 15); // 同一格同一个编号：去重
  g.insert(2, 500, 500); // 远处
  assert.deepEqual(g.near(10, 10, 32), [1, 3], '附近两个，按编号排');
  assert.deepEqual(g.near(500, 500, 1), [2]);
  assert.deepEqual(g.near(-500, -500, 1), []);
  assert.equal(g.cells(), 2);
  g.clear();
  assert.equal(g.cells(), 0);
  assert.deepEqual(g.near(10, 10, 32), []);
});

test('性能底数：一万个对象放进格子，查附近的耗时量级', () => {
  const g = createGrid(32);
  for (let i = 0; i < 10000; i++) g.insert(i + 1, (i % 100) * 32, Math.floor(i / 100) * 32);
  const t0 = performance.now();
  let total = 0;
  for (let i = 0; i < 1000; i++) total += g.near(500, 500, 64).length;
  const ms = performance.now() - t0;
  assert.ok(total > 0);
  assert.ok(ms < 2000, `查 1000 次附近不该超过两秒，实测 ${ms.toFixed(0)} 毫秒`);
});
