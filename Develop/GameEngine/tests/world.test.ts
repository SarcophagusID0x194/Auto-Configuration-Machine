import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Data, DrawItem } from '../core/src/index.ts';
import { createWorld, num, replayInputs, sameSnapshot } from './helpers.ts';
import { buildScenario, inputAt, runScenario } from './scenario.ts';

test('一步的顺序：输入 → 帧处理 → 计时 → 事件 → 清理', () => {
  const w = createWorld();
  const trace: string[] = [];
  w.events.define('go');
  w.events.on('go', () => void trace.push('事件go'));
  w.events.define('tick');
  w.events.on('tick', () => void trace.push('计时'));
  w.timers.after(1 / 60, 'tick'); // 第 1 步
  w.update((world) => {
    trace.push('帧处理');
    world.events.emit('go');
  });
  w.events.emit('go'); // 步外发的：下一步开头处理
  w.step([{ name: 'go' }]);
  assert.deepEqual(trace, ['事件go', '事件go', '帧处理', '事件go'], '先处理输入（步外发的、这一步带的），再帧处理；帧处理里发的最后');
  w.step();
  assert.deepEqual(trace.slice(4), ['帧处理', '事件go', '计时'], '计时器在帧处理之后发，排在帧处理发的事件后面');
  assert.deepEqual(w.inputLog, [{ step: 0, name: 'go', data: {} }], '每个输入记在第几步');
});

test('输入记录：照着它重放，走到哪一步都一样', () => {
  const first = buildScenario(3);
  for (let i = 0; i < 200; i++) first.step(inputAt(first, i));
  const want = first.snapshot();
  assert.ok(first.inputLog.length > 10, '输入确实记下来了');
  assert.ok(first.inputLog.every((r, i) => i === 0 || r.step >= (first.inputLog[i - 1]?.step ?? 0)), '按步号排');
  const again = buildScenario(3);
  replayInputs(again, first.inputLog, 200);
  sameSnapshot(again.snapshot(), want, '照输入记录重放');
});

test('快照：同种子同输入一样；换种子不一样；重开一局和从头开一样', () => {
  const a = runScenario(300);
  const b = runScenario(300);
  sameSnapshot(a.snapshot, b.snapshot, '同种子同输入');
  assert.notEqual(a.snapshot, runScenario(300, 8).snapshot, '换种子');
  const w = buildScenario(5);
  for (let i = 0; i < 120; i++) w.step(inputAt(w, i));
  w.reset();
  assert.equal(w.entities.count(), 0);
  assert.equal(w.time.stepNo, 0);
  assert.deepEqual(w.vars, {});
  assert.deepEqual(w.inputLog, []);
  assert.equal(w.rules.count(), 5, '规则留着');
  assert.deepEqual(w.modules(), ['mover', 'spawner'], '模块留着');
  for (let i = 0; i < 120; i++) w.step(inputAt(w, i));
  sameSnapshot(w.snapshot(), runScenario(120, 5).snapshot, '重开一局');
  w.reset(9);
  for (let i = 0; i < 120; i++) w.step(inputAt(w, i));
  sameSnapshot(w.snapshot(), runScenario(120, 9).snapshot, '重开一局换种子');
});

test('模块存在外面的状态想进快照：登记一下', () => {
  const w = createWorld();
  w.use({
    name: 'm',
    setup: (world) => void world.onSnapshot('m', () => ({ 心里的话: '好' }) as Data),
  });
  assert.ok(w.snapshot().includes('"m":{"心里的话":"好"}'));
});

test('日志：调试版全留、能往外送；发布版只留警告和出错', () => {
  const sent: string[] = [];
  const w = createWorld({ logSink: (e) => void sent.push(e.msg) });
  w.log.debug('a', 'd');
  w.log.info('a', 'i');
  w.log.warn('a', 'w');
  w.log.error('a', 'e');
  assert.deepEqual(w.log.recent().map((e) => e.level), ['debug', 'info', 'warn', 'error']);
  assert.deepEqual(sent, ['d', 'i', 'w', 'e']);
  assert.equal(w.log.errorCount(), 1);
  const rel = createWorld({ debug: false });
  rel.log.debug('a', 'd');
  rel.log.info('a', 'i');
  rel.log.warn('a', 'w');
  rel.log.error('a', 'e');
  assert.deepEqual(rel.log.recent().map((e) => e.level), ['warn', 'error']);
});

test('渲染接口：一帧 begin、draw、end 各一次，清单按层级排；点得到对象', () => {
  const w = createWorld();
  const calls: string[] = [];
  w.backend = {
    name: 'recorder',
    begin: () => void calls.push('begin'),
    draw: (items) => void calls.push(`draw:${items.map((i) => i.id).join(',')}`),
    end: () => void calls.push('end'),
  };
  w.render();
  assert.deepEqual(calls, [], '没有画面函数：不画');
  w.view = () =>
    [
      { id: 3, kind: 'rect', layer: 0, x: 0, y: 0, w: 10, h: 10 },
      { id: 1, kind: 'circle', layer: 1, x: 20, y: 0, r: 5 },
      { id: 2, kind: 'rect', layer: 0, x: 0, y: 0, w: 10, h: 10 },
      { id: 0, kind: 'rect', layer: 9, x: 0, y: 0, w: 100, h: 100 },
    ] as DrawItem[];
  w.render();
  assert.deepEqual(calls, ['begin', 'draw:2,3,1,0', 'end'], '层级小的先画；同层按编号；背景排最后');
  assert.equal(w.pick(0, 0), 3, '同一块地方，后画的在上，先点到');
  assert.equal(w.pick(21, 1), 1);
  assert.equal(w.pick(50, 50), 0, '背景不是对象，点不到；没东西的地方是 0');
  w.backend = null;
  w.render();
  assert.equal(calls.length, 3, '没有后端：不画（重放可以跳过画面）');
});

test('画面函数出错：这一帧不画，记日志', () => {
  const w = createWorld();
  let drawn = 0;
  w.backend = { name: 'b', begin: () => {}, draw: () => void drawn++, end: () => {} };
  w.view = () => {
    throw new Error('画面炸了');
  };
  w.render();
  assert.equal(drawn, 0);
  assert.equal(w.log.errorCount(), 1);
});

test('相机：世界坐标和屏幕坐标互换', () => {
  const w = createWorld();
  w.camera.x = 100;
  w.camera.zoom = 2;
  assert.deepEqual(w.worldToScreen(100, 0), { x: 240, y: 320 });
  assert.deepEqual(w.screenToWorld(240, 320), { x: 100, y: 0 });
  assert.deepEqual(w.screenToWorld(240 + 20, 320), { x: 110, y: 0 }, '两倍缩放：屏幕 20 像素是世界 10');
});

test('渲染接口装得下 3D：透视相机、网格、帧动画的字段原样交给后端', () => {
  const w = createWorld();
  let seenCam: unknown;
  let seen: DrawItem[] = [];
  w.backend = {
    name: 'fake3d',
    begin: (cam) => void (seenCam = cam),
    draw: (items) => void (seen = [...items]),
    end: () => {},
  };
  w.camera.mode = 'persp';
  w.camera.eye = { x: 0, y: -10, z: 8 };
  w.camera.fov = 40;
  w.view = () =>
    [
      { id: 7, kind: 'mesh', layer: 0, x: 1, y: 2, z: 3, rot: 0.5, rotX: 0.1, scale: 2, asset: 'box', material: 'matcap-卡通', alpha: 0.5 },
      { id: 0, kind: 'sprite', layer: 1, x: 0, y: 0, asset: 'hero', frame: 3, flip: 'x' },
    ] as DrawItem[];
  w.render();
  assert.deepEqual(seenCam, w.camera, '相机带着透视字段原样给后端');
  assert.equal(seen[0].kind, 'mesh');
  assert.equal(seen[0].material, 'matcap-卡通');
  assert.equal(seen[0].z, 3);
  assert.equal(seen[0].frame, undefined, '网格没有帧动画字段，骨架不添');
  assert.equal(seen[1].frame, 3);
  assert.equal(seen[1].flip, 'x');
  assert.equal(seen[0].alpha, 0.5);
});

test('透视相机：拾取和坐标换算问后端；后端没有就记错并回落', () => {
  const w = createWorld();
  w.view = () =>
    [
      { id: 5, kind: 'mesh', layer: 0, x: 10, y: 20, z: 0 },
      { id: 9, kind: 'rect', layer: 1, x: 100, y: 100, w: 10, h: 10, scale: 2 },
    ] as DrawItem[];
  w.backend = { name: 'no3d', begin: () => {}, draw: () => {}, end: () => {} };
  w.camera.mode = 'persp';
  w.render();
  assert.equal(w.pickScreen(100, 100), 0);
  assert.deepEqual(w.screenToWorld(1, 2), { x: 0, y: 0 }, '换算不了：给看向的点');
  assert.deepEqual(w.worldToScreen(10, 20), { x: 240, y: 320 }, '换算不了：给画面中心');
  assert.equal(w.pick(10, 20), 0, '透视下 pick 不工作，要用 pickScreen');
  assert.equal(w.log.errorCount(), 4, '每次都记一条错');
  w.backend = {
    name: 'yes3d',
    begin: () => {},
    draw: () => {},
    end: () => {},
    pickAt: (sx, _sy, items) => (sx < 50 && items.length ? 5 : 0),
    unproject: (sx, sy) => ({ x: sx / 2, y: sy / 3, z: 0 }),
    project: (wx) => ({ x: wx * 2, y: 0 }),
  };
  w.render();
  assert.equal(w.pickScreen(10, 999), 5, '问后端的 pickAt');
  assert.deepEqual(w.screenToWorld(8, 9), { x: 4, y: 3 }, '问后端的 unproject');
  assert.deepEqual(w.worldToScreen(10, 20), { x: 20, y: 0 }, '问后端的 project');
  delete w.camera.mode; // 回到正交
  w.render();
  assert.equal(w.pickScreen(250, 340), 5, '正交下 pickScreen 就是换算一下再点');
  assert.equal(w.pick(10, 20), 5);
  assert.equal(w.pick(109, 109), 9, '等比放大 2 倍的东西，点击范围也放大');
  assert.equal(w.pick(0, 0), 0);
});

test('远近算子：默认只比平面；第四个参数为真时带上高度', () => {
  const w = createWorld();
  w.events.define('hit', { fields: ['src', 'dst'] });
  w.events.define('flat');
  w.events.define('tall');
  const got: string[] = [];
  w.on('flat', () => void got.push('flat'));
  w.on('tall', () => void got.push('tall'));
  assert.deepEqual(
    w.rules.load([
      { id: 'f', on: 'hit', scope: 'dst', if: { near: [{ event: 'src' }, { self: [] }, 5] }, do: [{ emit: ['flat'] }] },
      { id: 't', on: 'hit', scope: 'dst', if: { near: [{ event: 'src' }, { self: [] }, 5, true] }, do: [{ emit: ['tall'] }] },
    ]),
    [],
  );
  const src = w.entities.create({ pos: { x: 0, y: 0, z: 0 } });
  w.events.emit('hit', { src, dst: w.entities.create({ pos: { x: 0, y: 0, z: 4 } }) });
  w.step();
  assert.deepEqual(got, ['flat', 'tall'], '正上方 4：平面距离 0，三维距离 4，都算近');
  w.events.emit('hit', { src, dst: w.entities.create({ pos: { x: 0, y: 0, z: 6 } }) });
  w.step();
  assert.deepEqual(got, ['flat', 'tall', 'flat'], '正上方 6：只比平面算近，带上高度就远了');
  w.events.emit('hit', { src, dst: w.entities.create({ pos: { x: 3, y: 4 } }) });
  w.step();
  assert.deepEqual(got, ['flat', 'tall', 'flat', 'flat', 'tall'], '没写高度就是贴地：离 5 刚好算近');
  w.events.emit('hit', { src, dst: w.entities.create({ pos: { x: 6, y: 0 } }) });
  w.step();
  assert.equal(got.length, 5, '平面上就远了');
});

test('收摊：卸掉全部模块，之后世界是空的', () => {
  const w = createWorld();
  let torn = 0;
  w.use({ name: 'a', setup: () => {}, teardown: () => void torn++ });
  w.entities.create({});
  w.dispose();
  assert.equal(torn, 1);
  assert.deepEqual(w.modules(), []);
  assert.equal(w.entities.count(), 0);
});
