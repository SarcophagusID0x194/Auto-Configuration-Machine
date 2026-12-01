import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DrawItem, InputRecord, World } from '../../../../core/src/index.ts';
import { createWorld } from '../../../../tests/helpers.ts';
import { attachInput, startLoop } from '../src/index.ts';
import type { FrameHost, HitTest, InputOptions } from '../src/index.ts';

type Handler = (e: never) => void;

/** 假的事件目标：记下监听，手动触发 */
function fakeTarget(): { target: { addEventListener(t: string, f: Handler): void; removeEventListener(t: string, f: Handler): void }; fire(type: string, e?: unknown): void; count(): number } {
  const map = new Map<string, Handler[]>();
  const target = {
    addEventListener: (t: string, f: Handler) => void map.set(t, [...(map.get(t) ?? []), f]),
    removeEventListener: (t: string, f: Handler) => void map.set(t, (map.get(t) ?? []).filter((x) => x !== f)),
  };
  return {
    target,
    fire: (type, e) => {
      for (const f of [...(map.get(type) ?? [])]) f((e ?? {}) as never);
    },
    count: () => [...map.values()].reduce((n, l) => n + l.length, 0),
  };
}

/** 画布 480×640，在页面上显示成一半大、偏移 (10, 20) */
function rig(ui?: HitTest, opts: Partial<InputOptions> = {}): {
  w: World;
  driver: ReturnType<typeof attachInput>;
  canvas: ReturnType<typeof fakeTarget>;
  win: ReturnType<typeof fakeTarget>;
  fire(type: string, e?: unknown): void;
} {
  const w = createWorld();
  w.events.define('ui', { fields: ['el', 'phase'] });
  w.backend = { name: 'fake', begin: () => {}, draw: () => {}, end: () => {} }; // 有后端，画面函数才会真的收清单，拾取才有东西可点
  const canvas = fakeTarget();
  const box = canvas.target as unknown as CanvasLike;
  // 显示尺寸是画布的一半：事件里的页面坐标要换算成画布像素
  Object.assign(box, { width: 480, height: 640, getBoundingClientRect: () => ({ left: 10, top: 20, width: 240, height: 320 }) });
  const win = fakeTarget();
  const driver = attachInput(box, w, { ui, keys: win.target as unknown as WindowLike, ...opts });
  return { w, driver, canvas, win, fire: (t, e) => canvas.fire(t, e) };
}

const at = (clientX: number, clientY: number): { clientX: number; clientY: number; button: number; preventDefault(): void } => ({ clientX, clientY, button: 0, preventDefault: () => {} });
const names = (list: InputRecord[]): string[] => list.map((r) => r.name);

test('指针：按下、松开翻译成输入；页面坐标换算成画布坐标，再换算成世界坐标，顺带点到了谁', () => {
  const { w, driver, fire } = rig();
  w.camera.x = 100;
  w.view = () => [{ id: 7, kind: 'rect', layer: 0, x: 100, y: 0, w: 50, h: 50 } as DrawItem];
  w.render(); // 画面函数收过一次，才知道点到了谁
  fire('pointerdown', at(130, 180)); // 页面 (130, 180) → 画布 (240, 320) → 世界 (100, 0)
  fire('pointerup', at(130, 180));
  const got = driver.poll();
  assert.deepEqual(names(got), ['pointer', 'pointer']);
  assert.deepEqual(got[0]?.data, { x: 100, y: 0, phase: 'down', pick: 7 }, '画布中心对着世界 (100, 0)，那里有个 7 号对象');
  assert.equal(got[1]?.data?.phase, 'up');
  assert.deepEqual(driver.poll(), [], '取走就清空');
});

test('移动：默认不收；在场景里按着拖动才收；一帧里只留最后一次', () => {
  const a = rig();
  a.fire('pointermove', at(130, 180));
  assert.deepEqual(a.driver.poll(), [], '没按着：移动不收');
  a.fire('pointerdown', at(130, 180));
  a.fire('pointermove', at(140, 180));
  a.fire('pointermove', at(150, 180));
  a.fire('pointermove', at(160, 180));
  a.fire('pointerup', at(160, 180));
  assert.deepEqual(
    a.driver.poll().map((r) => [r.name, r.data?.phase, r.data?.x]),
    [['pointer', 'down', 0], ['pointer', 'move', 60], ['pointer', 'up', 60]],
    '三次移动（世界 x 20、40、60）只留最后一次',
  );
  const b = rig(undefined, { trackMove: true, throttleMove: false });
  b.fire('pointermove', at(130, 180));
  b.fire('pointermove', at(140, 180));
  b.fire('pointermove', at(150, 180));
  assert.equal(b.driver.poll().length, 3, '开着「收移动」、关掉节流：每次都收');
});

test('界面优先：点中界面元素发 ui 输入，不往场景发；松开总是对按下的那个元素', () => {
  const btn = { x: 240, y: 100 };
  const ui: HitTest & { pressed: string | null } = {
    pressed: null,
    hit: (sx, sy) => (Math.abs(sx - btn.x) < 50 && Math.abs(sy - btn.y) < 20 ? 'start' : undefined),
  };
  const { driver, fire } = rig(ui);
  fire('pointerdown', at(130, 70)); // 画布 (240, 100)：按钮正中
  assert.equal(ui.pressed, 'start', '按着的元素记下，按钮画成按下的样子');
  fire('pointerup', at(250, 250)); // 在按钮外面松开
  assert.deepEqual(driver.poll(), [
    { name: 'ui', data: { el: 'start', phase: 'down' } },
    { name: 'ui', data: { el: 'start', phase: 'up' } },
  ]);
  assert.equal(ui.pressed, null);
  // 反过来：按在场景里，拖到界面上松开：还是场景的指针松开
  fire('pointerdown', at(250, 250));
  fire('pointerup', at(130, 70));
  assert.deepEqual(names(driver.poll()), ['pointer', 'pointer']);
});

test('键盘：按下、松开；按住不放的连发只算一次；窗口失焦时按着的全松开', () => {
  const { driver, win, fire } = rig();
  win.fire('keydown', { code: 'ArrowLeft', repeat: false, preventDefault: () => {} });
  win.fire('keydown', { code: 'ArrowLeft', repeat: true, preventDefault: () => {} });
  win.fire('keydown', { code: 'Space', repeat: false, preventDefault: () => {} });
  win.fire('keyup', { code: 'Space', repeat: false, preventDefault: () => {} });
  assert.deepEqual(driver.poll().map((r) => [r.name, r.data?.code, r.data?.phase]), [
    ['key', 'ArrowLeft', 'down'],
    ['key', 'Space', 'down'],
    ['key', 'Space', 'up'],
  ]);
  // 切窗口：左键还按着，场景里鼠标也按着 → 都补一个松开
  fire('pointerdown', at(130, 180));
  void driver.poll();
  win.fire('blur');
  const got = driver.poll();
  assert.equal(got.length, 2, '键一个松开、指针一个松开');
  assert.deepEqual(got[0], { name: 'key', data: { code: 'ArrowLeft', phase: 'up' } });
  assert.deepEqual(got[1], { name: 'pointer', data: { x: 0, y: 0, phase: 'up', pick: 0 } }, '按着的地方是画布中心：世界 (0, 0)');
  win.fire('blur');
  assert.deepEqual(driver.poll(), [], '没按着的：失焦什么都不发');
});

test('拆掉：不再收任何东西', () => {
  const { driver, canvas, win, fire } = rig();
  assert.ok(canvas.count() >= 4 && win.count() >= 3, '监听挂上了');
  driver.detach();
  assert.equal(canvas.count() + win.count(), 0, '全拆干净');
  fire('pointerdown', at(130, 180));
  win.fire('keydown', { code: 'KeyA', repeat: false, preventDefault: () => {} });
  assert.deepEqual(driver.poll(), []);
});

test('输入记在第几步：照着记录重放，走到哪一步都一样', () => {
  const { w, driver, fire } = rig();
  w.events.define('poke', { fields: ['at'] });
  w.rules.load([{ id: 'r', on: 'pointer', if: { eq: [{ event: 'phase' }, 'down'] }, do: [{ inc: [{ var: 'pokes' }, 1] }] }]);
  for (let i = 0; i < 30; i++) {
    if (i % 7 === 3) fire('pointerdown', at(130 + i, 180));
    if (i % 7 === 5) fire('pointerup', at(130 + i, 180));
    w.step(driver.poll());
  }
  assert.equal(w.vars.pokes, 4);
  assert.equal(w.inputLog.length, 8, '按下和松开各记了 4 次');
  const again = createWorld();
  again.events.define('poke', { fields: ['at'] });
  again.rules.load([{ id: 'r', on: 'pointer', if: { eq: [{ event: 'phase' }, 'down'] }, do: [{ inc: [{ var: 'pokes' }, 1] }] }]);
  for (let i = 0; i < 30; i++) again.step(w.inputLog.filter((r) => r.step === i).map((r) => ({ name: r.name, data: r.data })));
  assert.equal(again.snapshot(), w.snapshot());
});

/** 假的帧宿主：记下「下一帧」的回调，测试里手动走 */
function fakeHost(): FrameHost & { next(): void; advance(ms: number): void; cancelled: number[] } {
  let cb: ((t: number) => void) | null = null;
  let t = 1000;
  const host = {
    now: () => t,
    request: (fn: (time: number) => void) => {
      cb = fn;
      return 1;
    },
    cancel: (id: number) => void host.cancelled.push(id),
    cancelled: [] as number[],
    next: () => void (cb as ((t: number) => void) | null)?.(t),
    advance: (ms: number) => {
      t += ms;
    },
  };
  return host;
}

test('帧循环：一帧走几步只看过了多少时间；卡了一下不狂追；停下来就不再走', () => {
  const w = createWorld();
  const driver = { poll: (): InputRecord[] => [], detach: () => {} };
  const host = fakeHost();
  let drawn = 0;
  const loop = startLoop(w, driver, () => void drawn++, host);
  host.advance(1000 / 60);
  host.next();
  assert.equal(w.time.stepNo, 1, '过了 1/60 秒：走一步');
  host.advance(1000 / 60 / 3);
  host.next();
  assert.equal(w.time.stepNo, 1, '过了 1/180 秒：不够一步，不走');
  host.advance(1000 / 60 / 3);
  host.next();
  assert.equal(w.time.stepNo, 1, '累计 1/90 秒：还是不够');
  host.advance(1000 / 60 / 3);
  host.next();
  assert.equal(w.time.stepNo, 2, '累计 1/60：走一步。走几步看累计时间，不看来了几帧');
  host.advance(60000); // 卡了一分钟
  host.next();
  assert.equal(w.time.stepNo, 2 + 8, '一帧最多当 0.25 秒、最多补 8 步，追不上的丢掉');
  host.advance(1000 / 60);
  host.next();
  assert.equal(w.time.stepNo, 11, '从落后里回来了：正常一步');
  assert.equal(drawn, 6, '每帧画一次');
  assert.equal(loop.frames, 6);
  loop.stop();
  host.advance(1000 / 60);
  host.next();
  assert.equal(w.time.stepNo, 11, '停了就不走');
  assert.deepEqual(host.cancelled, [1]);
  w.time.paused = true;
  const host2 = fakeHost();
  const loop2 = startLoop(w, driver, () => {}, host2);
  host2.advance(1000);
  host2.next();
  assert.equal(w.time.stepNo, 11, '暂停时不走');
});
