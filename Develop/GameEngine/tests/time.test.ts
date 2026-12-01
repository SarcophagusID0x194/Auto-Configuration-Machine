import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, errors, num } from './helpers.ts';

test('固定步长：走几步只看过了多少时间，不看来了几帧', () => {
  const w = createWorld({ step: 0.1 });
  let ran = 0;
  w.update(() => void ran++);
  assert.equal(w.tick(0.05), 0, '不够一步：不走');
  assert.equal(w.tick(0.1), 1, '攒够了：走一步');
  assert.equal(w.tick(1), 8, '一次来一秒：最多补 8 步');
  assert.equal(w.tick(0.1), 1, '追不上的丢掉，从新的一步重新数');
  assert.equal(ran, 10);
  assert.equal(w.time.stepNo, 10);
  assert.equal(w.time.now(), 1);
});

test('帧率怎么变都一样：每帧 1/60 秒走 60 帧，和每帧 1/30 秒走 30 帧，都正好 60 步', () => {
  const a = createWorld({ step: 1 / 60 });
  const b = createWorld({ step: 1 / 60 });
  for (let i = 0; i < 60; i++) a.tick(1 / 60);
  for (let i = 0; i < 30; i++) b.tick(1 / 30);
  assert.equal(a.time.stepNo, 60);
  assert.equal(b.time.stepNo, 60);
});

test('暂停和倍速', () => {
  const w = createWorld({ step: 0.1 });
  w.time.paused = true;
  assert.equal(w.tick(1), 0, '调试暂停：不走');
  w.time.paused = false;
  w.time.scale = 2;
  assert.equal(w.tick(0.1), 2, '两倍速：同样的时间走两步');
  w.time.scale = 0;
  assert.equal(w.tick(1), 0, '倍速 0 等于暂停');
  assert.equal(w.tick(-1), 0, '负数、零都不走');
});

test('计时器：到点发事件，同一步里按登记先后', () => {
  const w = createWorld({ step: 0.1 });
  const got: string[] = [];
  w.events.define('boom');
  w.events.on('boom', (e) => void got.push(`b${e.data.n}`));
  w.events.define('tick');
  w.events.on('tick', (e) => void got.push(`t${e.data.timer}`));
  w.timers.after(0.3, 'boom', { n: 1 }); // 第 3 步
  w.timers.every(0.2, 'tick'); // 第 2、4、6 步
  w.timers.after(0.3, 'boom', { n: 2 }); // 同一步：后登记的后发
  for (let i = 0; i < 7; i++) w.step();
  assert.deepEqual(got, ['t2', 'b1', 'b2', 't2', 't2']);
});

test('计时器：取消、重开一局清空、时长不正会报错', () => {
  const w = createWorld({ step: 0.1 });
  const got: number[] = [];
  w.events.define('boom');
  w.events.on('boom', (e) => void got.push(num(e.data.timer)));
  const one = w.timers.after(0.2, 'boom'); // 第 2 步
  w.timers.after(0.2, 'boom');
  w.timers.cancel(one);
  w.step();
  w.step();
  w.step();
  assert.deepEqual(got, [2]);
  got.length = 0;
  w.timers.every(0.1, 'boom');
  w.reset();
  w.step();
  w.step();
  assert.deepEqual(got, [], '重开一局：计时器清空');
  w.timers.after(0, 'boom');
  assert.ok(errors(w).some((e) => e.includes('时长要是正数')));
});
