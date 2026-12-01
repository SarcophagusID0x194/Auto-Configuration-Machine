import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DrawItem, World } from '../../../../core/src/index.ts';
import { createWorld } from '../../../../tests/helpers.ts';
import { createCanvasBackend, frameSize } from '../src/index.ts';

/** 假画布：记下每一次调用和每一次赋值，不真的画。 */
function fakeCanvas(w = 480, h = 640): { canvas: CanvasLike; ops: string[]; state: Record<string, unknown> } {
  const ops: string[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_t, key: string | symbol) => {
      const k = String(key);
      if (k in state) return state[k];
      return (...args: unknown[]) => void ops.push(`${k}(${args.map((a) => (typeof a === 'object' && a !== null ? 'IMG' : String(a))).join(',')})`);
    },
    set: (_t, key: string | symbol, v: unknown) => {
      state[String(key)] = v;
      return true;
    },
  }) as unknown as Canvas2D;
  const canvas = {
    width: w,
    height: h,
    getContext: () => ctx,
    addEventListener: () => {},
    removeEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
  } as unknown as CanvasLike;
  return { canvas, ops, state };
}

const R = (x: number, y: number, w: number, h: number): DrawItem => ({ id: 0, kind: 'rect', layer: 0, x, y, w, h });

test('每画一样东西都另起一条路径：填色、描边只会填到自己', () => {
  // 画布上画过的路径会一直留着。不另起一条，红色的条一填，会把之前整屏的背景一起填红（样例截图里真出过这事）
  const { canvas, ops } = fakeCanvas();
  const b = createCanvasBackend(canvas);
  const cam = { x: 0, y: 0, zoom: 1, w: 480, h: 640 };
  b.begin(cam);
  b.draw(
    [R(240, 320, 480, 640), { id: 0, kind: 'circle', layer: 1, x: 10, y: 10, r: 5, fill: '#f00' }, { id: 0, kind: 'circle', layer: 1, x: 30, y: 10, r: 5, fill: '#0f0', stroke: '#00f' }] as DrawItem[],
    cam,
  );
  // 按新路径切段：每一段里最多一次填色、一次描边。多出来的就是把别人的路径也填了
  const segs = ops.join(' ').split('beginPath() ').slice(1);
  assert.equal(segs.length, 3, '三样东西三条路径');
  for (const seg of segs) {
    assert.ok(seg.indexOf('fill()') === seg.lastIndexOf('fill()'), '一段路径只填一次');
    assert.ok(seg.indexOf('stroke()') === seg.lastIndexOf('stroke()'), '一段路径只描一次');
  }
  const arc = ops.indexOf('arc(0,0,5,0,6.283185307179586)');
  assert.equal(ops[arc - 1], 'moveTo(5,0)', '画圆之前先把笔移到圆上，不然会从上一点连一条线过来');
});

test('一帧：先清屏，再按相机摆好坐标画，最后复位', () => {
  const { canvas, ops, state } = fakeCanvas();
  const b = createCanvasBackend(canvas, { background: '#123' });
  const cam = { x: 100, y: 0, zoom: 2, w: 480, h: 640 };
  b.begin(cam);
  b.draw([R(10, 20, 30, 40)], cam);
  b.end();
  const i = ops.indexOf('setTransform(2,0,0,2,40,320)');
  assert.ok(i > 0, '相机：放大 2 倍，中心对着世界 (100, 0)。和骨架的 worldToScreen 是同一个算法');
  assert.deepEqual(ops.slice(0, 4), ['setTransform(1,0,0,1,0,0)', 'clearRect(0,0,480,640)', 'fillRect(0,0,480,640)', 'setTransform(2,0,0,2,40,320)']);
  assert.ok(ops.includes('translate(10,20)'), '东西画在自己的中心点');
  assert.ok(ops.includes('rect(-15,-20,30,40)'), '以中心点为原点画');
  assert.equal(ops.at(-1), 'setTransform(1,0,0,1,0,0)', '收尾复位');
  assert.equal(state.fillStyle, '#000', '没写颜色：填黑');
});

test('形状：圆、圆角、线、字；填色和描边', () => {
  const { canvas, ops, state } = fakeCanvas();
  const b = createCanvasBackend(canvas);
  const cam = { x: 0, y: 0, zoom: 1, w: 480, h: 640 };
  b.begin(cam);
  b.draw(
    [
      { id: 0, kind: 'circle', layer: 0, x: 5, y: 5, r: 3, stroke: '#f00' },
      { id: 0, kind: 'rect', layer: 0, x: 0, y: 0, w: 10, h: 10, r: 3, fill: '#0f0', stroke: '#00f' },
      { id: 0, kind: 'line', layer: 0, x: 1, y: 2, x2: 7, y2: 9, stroke: '#abc', w: 2 },
      { id: 0, kind: 'text', layer: 0, x: 30, y: 40, text: '得分 3', size: 20, align: 'left', fill: '#333' },
      { id: 0, kind: 'text', layer: 0, x: 30, y: 80, text: '居中' },
    ] as DrawItem[],
    cam,
  );
  const str = ops.join(' ');
  assert.ok(str.includes('arc(0,0,3,0,6.283185307179586)'), '圆：以中心点为圆心');
  assert.equal(ops.filter((o) => o.startsWith('arcTo(')).length, 4, '圆角：四条边各一个圆弧');
  assert.equal(ops.filter((o) => o === 'fill()').length, 1, '圆只描边不填；圆角方框填一次');
  assert.equal(ops.filter((o) => o === 'stroke()').length, 3, '圆、圆角方框、线各描一次');
  assert.ok(str.includes('moveTo(1,2) lineTo(7,9)'), '线：按两个端点画，不经过中心点的平移');
  assert.equal(state.font, '16px sans-serif', '没写字号：16');
  assert.equal(state.textAlign, 'center', '没写对齐：居中');
  assert.ok(str.includes('fillText(得分 3,0,0)'), '字画在中心点，靠 textAlign 对齐');
  assert.equal(state.textBaseline, 'middle', '竖直方向总以 y 为中心');
  assert.equal(state.fillStyle, '#000', '后一个字没写颜色：填黑');
});

test('精灵和图集：第几帧取哪一格；翻转、透明度、缩放；没登记的图占位并只警告一次', () => {
  const { canvas, ops, state } = fakeCanvas();
  const warns: string[] = [];
  const b = createCanvasBackend(canvas, { onWarn: (m) => void warns.push(m), pixel: true });
  b.add('blob', { img: { width: 64, height: 32 }, cols: 4, rows: 2 });
  assert.deepEqual(frameSize({ img: { width: 64, height: 32 }, cols: 4, rows: 2 }), { w: 16, h: 16 });
  assert.deepEqual(b.names(), ['blob']);
  const cam = { x: 0, y: 0, zoom: 1, w: 480, h: 640 };
  b.begin(cam);
  assert.equal(state.imageSmoothingEnabled, false, '像素风：不插值');
  const sprite = (x: number, extra: Partial<DrawItem>): DrawItem => ({ id: 0, kind: 'sprite', layer: 0, x, y: 0, asset: 'blob', ...extra } as DrawItem);
  b.draw([sprite(0, { frame: 0 }), sprite(10, { frame: 5 }), sprite(20, { frame: 3, flip: 'x', alpha: 0.5, scale: 2 }), sprite(30, { asset: 'ghost' }), sprite(40, { asset: 'ghost' })], cam);
  const draws = ops.filter((o) => o.startsWith('drawImage('));
  assert.equal(draws[0], 'drawImage(IMG,0,0,16,16,-8,-8,16,16)', '第 0 帧：左上角一格，原尺寸');
  assert.equal(draws[1], 'drawImage(IMG,16,16,16,16,-8,-8,16,16)', '4 列的图集，第 5 帧在第二行第二格');
  assert.equal(draws[2], 'drawImage(IMG,48,0,16,16,-16,-16,32,32)', '放大 2 倍');
  const flipped = ops.indexOf('translate(20,0)');
  assert.equal(ops[flipped + 1], 'scale(-1,1)', '左右翻转');
  assert.equal(warns.length, 1, '同一张没登记的图只警告一次');
  assert.ok(warns[0]?.includes('ghost'));
  assert.equal(ops.filter((o) => o === 'fillRect(-8,-8,16,16)').length, 2, '没登记的图：画占位方块');
});

test('透视相机：画不了，这一帧不画，只警告一次；回到正交就好了', () => {
  const { canvas, ops } = fakeCanvas();
  const warns: string[] = [];
  const b = createCanvasBackend(canvas, { onWarn: (m) => void warns.push(m) });
  const persp = { x: 0, y: 0, zoom: 1, w: 480, h: 640, mode: 'persp' as const };
  b.begin(persp);
  b.draw([R(0, 0, 1, 1)], persp);
  assert.equal(ops.length, 0);
  b.begin(persp);
  assert.equal(warns.length, 1);
  const flat = { x: 0, y: 0, zoom: 1, w: 480, h: 640 };
  b.begin(flat);
  b.draw([R(0, 0, 1, 1)], flat);
  assert.ok(ops.includes('rect(-0.5,-0.5,1,1)'));
});

test('接在世界后面：场景画一次，叠层（界面）用屏幕坐标再画一次', () => {
  const w: World = createWorld();
  const { canvas, ops } = fakeCanvas();
  w.backend = createCanvasBackend(canvas);
  w.camera.x = 50;
  w.view = () => [R(0, 0, 10, 10)];
  w.overlay = () => [R(240, 320, 100, 20)];
  w.render();
  assert.deepEqual(ops.slice(0, 3), ['setTransform(1,0,0,1,0,0)', 'clearRect(0,0,480,640)', 'setTransform(1,0,0,1,190,320)'], '场景：相机对着 (50, 0)');
  assert.ok(ops.indexOf('translate(240,320)') > ops.indexOf('translate(0,0)'), '叠层画在场景之后');
  assert.deepEqual(
    ops.filter((o) => o.startsWith('setTransform')),
    ['setTransform(1,0,0,1,0,0)', 'setTransform(1,0,0,1,190,320)', 'setTransform(1,0,0,1,0,0)', 'setTransform(1,0,0,1,0,0)'],
    '四次：开头复位、场景相机、叠层恒等相机（单位变换，不跟世界相机走）、收尾复位',
  );
  ops.length = 0;
  w.overlay = null;
  w.render();
  assert.equal(ops.filter((o) => o.startsWith('setTransform')).length, 3, '没有叠层：和以前一样，只画场景');
  assert.equal(ops.filter((o) => o === 'save()').length, ops.filter((o) => o === 'restore()').length, '存取成对');
  w.overlay = () => {
    throw new Error('界面炸了');
  };
  ops.length = 0;
  w.render();
  assert.ok(ops.includes('rect(-5,-5,10,10)'), '叠层出错：场景照画');
  assert.equal(w.log.errorCount(), 1);
  w.view = null;
  w.overlay = () => [R(240, 320, 100, 20)];
  ops.length = 0;
  w.render();
  assert.ok(ops.includes('translate(240,320)'), '只有界面没有场景：也画');
  assert.equal(ops.filter((o) => o === 'save()').length, 1, '场景是空的，只画了界面那一个');
  assert.equal(w.log.errorCount(), 1, '没有多出错');
  assert.equal(w.log.errorCount(), 1);
});
