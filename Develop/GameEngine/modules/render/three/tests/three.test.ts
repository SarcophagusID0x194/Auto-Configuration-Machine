import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Camera, DrawItem } from '../../../../core/src/index.ts';
import { createWorld } from '../../../../tests/helpers.ts';
import { axes, createThreeBackend, orbit, PIPELINES, pickRay, project, rayBox, rayFromScreen, rayToPlane } from '../src/index.ts';

const cam: Camera = { x: 0, y: 0, zoom: 1, w: 480, h: 640, mode: 'persp', eye: { x: 0, y: -10, z: 8 }, fov: 60 };

test('相机三轴：正交单位、指向正确', () => {
  const { forward, right, up } = axes(cam);
  const dot = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => a.x * b.x + a.y * b.y + a.z * b.z;
  assert.ok(Math.abs(dot(forward, right)) < 1e-9);
  assert.ok(Math.abs(dot(forward, up)) < 1e-9);
  assert.ok(Math.abs(dot(right, up)) < 1e-9);
  assert.ok(forward.y > 0, '从 y=-10 看向原点：前方是 +y');
  assert.ok(forward.z < 0, '眼睛在上方：前方朝下');
});

test('屏幕 → 世界射线 → 平面，再投影回屏幕：来回对得上', () => {
  const ray = rayFromScreen(240, 320, cam); // 画面正中
  const p = rayToPlane(ray, 0) as { x: number; y: number; z: number };
  assert.ok(Math.abs(p.x) < 1e-6 && Math.abs(p.y) < 1e-6, '正中射线落在原点');
  const back = project(p.x, p.y, 0, cam);
  assert.ok(Math.abs(back.x - 240) < 1e-6 && Math.abs(back.y - 320) < 1e-6, '投影回来还是正中');
  const off = rayFromScreen(300, 320, cam);
  const q = rayToPlane(off, 0) as { x: number; y: number; z: number };
  assert.ok(q.x > 0, '屏幕偏右：世界也偏右');
  assert.equal(rayToPlane({ origin: { x: 0, y: 0, z: 8 }, dir: { x: 1, y: 0, z: 0 } }, 0), undefined, '射线和平面平行：没有交点');
});

test('射线打包围盒：前面的先打到；没打到返回 undefined', () => {
  const ray = { origin: { x: 0, y: -10, z: 0 }, dir: { x: 0, y: 1, z: 0 } };
  assert.equal(rayBox(ray, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }), 9, '盒子近面在 y=-1，距离 9');
  assert.equal(rayBox(ray, { x: 5, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }), undefined, '偏了');
  assert.equal(rayBox(ray, { x: 0, y: -20, z: 0 }, { x: 1, y: 1, z: 1 }), undefined, '在背后');
});

test('3D 拾取：镜头前两个方块，射线先打到近的', () => {
  const items = [
    { id: 2, kind: 'mesh', layer: 0, x: 0, y: -4, z: 0, w: 2, h: 2 },
    { id: 1, kind: 'mesh', layer: 0, x: 0, y: -2, z: 0, w: 2, h: 2 },
    { id: 3, kind: 'mesh', layer: 0, x: 50, y: -2, z: 0, w: 1, h: 1 },
  ] as DrawItem[];
  assert.equal(pickRay(240, 320, items, cam), 1, '画面正中的射线打到 y=-2 的那个（比 y=-4 近）');
  assert.equal(pickRay(400, 320, items, cam), 0, '偏右的地方没东西');
});

test('相机绕目标转；两条管线配置单都在，内容对', () => {
  const c: Camera = { ...cam };
  orbit(c, Math.PI / 2, 10, 8);
  assert.ok(Math.abs(c.eye?.x ?? 0) < 1e-6 && Math.abs((c.eye?.y ?? 0) - 10) < 1e-6, '转 90 度：眼睛在 +y');
  assert.equal(c.eye?.z, 8);
  assert.deepEqual(Object.keys(PIPELINES).sort(), ['matcap', 'pbr']);
  assert.ok(PIPELINES.pbr.forbid.includes('烘光照'));
  assert.ok(PIPELINES.matcap.textures.includes('matcap'));
});

test('后端壳：接上世界后透视拾取和换算都走这套算法；renderer 可选', () => {
  const w = createWorld();
  w.camera = { ...cam };
  const b = createThreeBackend();
  assert.equal(b.name, 'three');
  w.backend = b;
  w.view = () => [{ id: 7, kind: 'mesh', layer: 0, x: 0, y: -2, z: 0, w: 2, h: 2 } as DrawItem];
  w.render();
  assert.equal(w.pickScreen(240, 320), 7, '透视拾取走射线');
  const p = w.screenToWorld(240, 320);
  assert.ok(Math.abs(p.x) < 1e-6 && Math.abs(p.y) < 1e-6, '换算落到地面原点');
  const s = w.worldToScreen(0, 0);
  assert.deepEqual([Math.round(s.x), Math.round(s.y)], [240, 320]);
  let drew = 0;
  const b2 = createThreeBackend({ begin: () => {}, draw: () => void drew++, end: () => {} });
  b2.begin(cam);
  b2.draw([], cam);
  b2.end();
  assert.equal(drew, 1, '有 renderer 就转发给它');
});
