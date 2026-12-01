import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, errors, num, tap } from './helpers.ts';

test('订阅顺序就是处理顺序；事件排队，不当场处理', () => {
  const w = createWorld();
  const seen: string[] = [];
  w.events.define('ping');
  w.events.on('ping', () => void seen.push('一'));
  w.events.on('ping', () => void seen.push('二'));
  w.events.emit('ping');
  assert.deepEqual(seen, [], '发出去只是排队');
  w.step();
  assert.deepEqual(seen, ['一', '二']);
  w.events.emit('ping');
  w.events.emit('ping');
  w.step();
  assert.deepEqual(seen, ['一', '二', '一', '二', '一', '二'], '先发的先处理');
});

test('处理途中又发的事件排到后面：先发生的先处理', () => {
  const w = createWorld();
  const seen: string[] = [];
  for (const n of ['a', 'b', 'c']) {
    w.events.define(n);
    w.events.on(n, () => void seen.push(n));
  }
  w.events.on('a', () => w.events.emit('c'));
  w.events.emit('a');
  w.events.emit('b');
  w.step();
  assert.deepEqual(seen, ['a', 'b', 'c'], 'a 的处理者发的 c，排在已经发出去的 b 后面');
});

test('级联上限：绕成圈会停下报错，不会卡死；下一步照常', () => {
  const w = createWorld({ eventLimit: 50 });
  const seen: string[] = [];
  w.events.define('a');
  w.events.define('b');
  w.events.define('once');
  w.events.on('a', () => {
    seen.push('a');
    w.events.emit('b');
  });
  w.events.on('b', () => {
    seen.push('b');
    w.events.emit('a');
  });
  w.events.on('once', () => void seen.push('once'));
  w.events.emit('a');
  w.step();
  assert.equal(seen.length, 50, '到上限就停');
  assert.ok(errors(w).some((e) => e.includes('上限')));
  seen.length = 0;
  w.step([{ name: 'once' }]);
  assert.deepEqual(seen, ['once'], '上一步剩下的事件已丢掉，这一步从新数');
});

test('词表：没登记的事件发不出去；字段多了调试版记错', () => {
  const w = createWorld();
  assert.equal(w.events.emit('没有的'), false);
  assert.ok(errors(w).some((e) => e.includes('词表里没有这个事件')));
  w.events.define('hit', { fields: ['src', 'dst'] });
  assert.equal(w.events.emit('hit', { src: 1, dst: 2, 多余: 3 }), true, '记错，但照发');
  assert.ok(errors(w).some((e) => e.includes('「多余」')));
  const fn = (() => 1) as unknown as number;
  assert.equal(w.events.emit('hit', { src: fn }), false, '带函数的数据不收');
  w.events.define('hit');
  assert.equal(w.events.info('hit')?.fields?.length, 2, '重复登记不改原先的');
  const rel = createWorld({ debug: false });
  assert.equal(rel.events.emit('hit', { src: 1 }), false, '词表的检查发布版也在');
  rel.events.define('hit', { fields: ['src'] });
  assert.equal(rel.events.emit('hit', { src: 1, 多余: 2 }), true, '字段的检查只在调试版');
  assert.ok(!rel.log.recent().some((e) => e.msg.includes('多余')), '发布版不为多余的字段记错');
});

test('处理者出错：只记日志、标明是谁；同一个事件的别的处理者照跑', () => {
  const w = createWorld();
  const seen: string[] = [];
  w.events.define('ping');
  w.use({ name: 'bad', setup: (world) => void world.events.on('ping', () => { throw new Error('炸了'); }) });
  w.events.on('ping', () => void seen.push('好的照跑'));
  w.events.emit('ping');
  w.step();
  assert.deepEqual(seen, ['好的照跑']);
  assert.ok(errors(w).some((e) => e.startsWith('事件:ping 处理者出错：bad')));
});

test('表现提示：订阅的照收，同时攒着给画面取；取一次就清', () => {
  const w = createWorld();
  const heard = tap(w, 'fx_hit', undefined, true);
  w.events.define('hit');
  assert.equal(w.events.emit('fx_hit', { x: 1 }), true);
  w.events.emit('hit');
  w.step();
  assert.deepEqual(heard, [{ x: 1 }]);
  assert.deepEqual(w.cues().map((c) => c.name), ['fx_hit'], '只攒表现提示，不攒逻辑事件');
  assert.deepEqual(w.cues(), []);
  // 同一个名字不能一次是逻辑事件、一次是表现提示
  w.events.define('hit', { cue: true });
  assert.ok(errors(w).some((e) => e.includes('一次登记成逻辑事件')));
});

test('退订之后不再收；处理途中退订，排在后面的照收这一个事件', () => {
  const w = createWorld();
  const seen: string[] = [];
  w.events.define('ping');
  const off1 = w.events.on('ping', () => void seen.push('一'));
  w.events.on('ping', () => {
    seen.push('二');
    off1();
  });
  w.events.on('ping', () => void seen.push('三'));
  w.events.emit('ping');
  w.step();
  assert.deepEqual(seen, ['一', '二', '三']);
  seen.length = 0;
  w.events.emit('ping');
  w.step();
  assert.deepEqual(seen, ['二', '三']);
});
