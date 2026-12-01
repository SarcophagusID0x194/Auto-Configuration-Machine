import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../../../../tests/helpers.ts';
import { createReplay } from '../src/index.ts';

test('存快照、比快照：一样就说一样，改过就指出第一处不同', () => {
  const w = createWorld({ seed: 7 });
  const r = createReplay();
  w.use(r);
  for (let i = 0; i < 5; i++) w.step();
  r.mark(w, 'a');
  assert.deepEqual(r.names(), ['a']);
  assert.equal(r.compare(w, 'a'), '一样');
  w.vars.x = 1;
  const d = r.compare(w, 'a') as string;
  assert.ok(d.includes('第') && d.includes('不同'), '指出哪不同');
  assert.equal(r.diff('abc', 'abc'), undefined);
});

test('回快照：同种子重放输入，走到存快照那一步，状态逐字一样', () => {
  const w = createWorld({ seed: 7 });
  w.events.define('poke', { fields: ['x'] });
  w.rules.load([{ id: 'r', on: 'poke', do: [{ inc: [{ var: 'n' }, 1] }] }]);
  const r = createReplay();
  w.use(r);
  for (let i = 0; i < 20; i++) {
    if (i === 3 || i === 10) w.step([{ name: 'poke', data: { x: i } }]);
    else w.step();
  }
  r.mark(w, 'here');
  const snap = w.snapshot();
  const restored: unknown[] = [];
  w.on('restored', (e) => void restored.push(e.data));
  // 再往前走，把状态弄乱
  for (let i = 0; i < 10; i++) w.step([{ name: 'poke', data: { x: 99 } }]);
  assert.notEqual(w.snapshot(), snap);
  assert.equal(r.back(w, 'here'), true);
  assert.equal(w.snapshot(), snap, '回到那一刻，逐字一样（不用多走一步）');
  w.step(); // 这一步只是让 restored 事件送到；它记的是回到那一步，不是现在
  assert.deepEqual(restored, [{ label: 'here', step: 20 }]);
  assert.equal(w.time.stepNo, 21, '送事件多走了一步，这是测试里为了读事件走的');
  assert.equal(r.back(w, 'none'), false);
});
