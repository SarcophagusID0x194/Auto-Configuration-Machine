import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNav } from '../src/index.ts';

/** 5×5 空地，中间竖一道墙（x=2），只在 y=4 留口 */
const map = () => {
  const cells: number[] = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) cells.push(x === 2 && y < 4 ? 1 : 0);
  return { w: 5, h: 5, cells };
};

test('空地：直线路径；同格给一格；走不通返回空', () => {
  const n = createNav();
  n.grid(map());
  assert.equal(n.walkable(0, 0), true);
  assert.equal(n.walkable(2, 0), false, '墙');
  assert.equal(n.walkable(-1, 0), false, '地图外');
  const p = n.path([0, 0], [3, 0]);
  assert.deepEqual(p[0], [0, 0]);
  assert.deepEqual(p[p.length - 1], [3, 0]);
  assert.ok(p.length > 4, '绕墙走');
  assert.deepEqual(n.path([1, 1], [1, 1]), [[1, 1]]);
  assert.deepEqual(n.path([0, 0], [2, 0]), [], '终点在墙里');
  // 封死：四周全挡
  n.grid({ w: 3, h: 3, cells: [0, 1, 1, 1, 1, 1, 1, 1, 1] });
  assert.deepEqual(n.path([0, 0], [2, 2]), []);
  assert.deepEqual(n.path([0, 0], [1, 1]), [], '斜着也过不去');
});

test('八方向：走得比四方向短；不穿墙角；同输入同路径', () => {
  const n = createNav();
  n.grid({ w: 6, h: 6, cells: Array(36).fill(0) });
  const a = n.path([0, 0], [5, 5]);
  assert.equal(a.length, 6, '斜着走 6 步');
  assert.deepEqual(a, n.path([0, 0], [5, 5]), '同输入同路径');
  // 墙角：两个邻格都挡，斜着不能穿
  n.grid({ w: 3, h: 3, cells: [0, 1, 0, 1, 1, 0, 0, 0, 0] });
  assert.deepEqual(n.path([0, 0], [1, 1]), [], '不能从两个挡住的格子中间穿过去');
  // 没设地图：空
  const empty = createNav();
  assert.deepEqual(empty.path([0, 0], [1, 1]), []);
});
