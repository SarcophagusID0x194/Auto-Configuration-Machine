import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../../../../tests/helpers.ts';
import { createBT } from '../src/index.ts';

const tree = {
  kind: 'selector' as const,
  kids: [
    { kind: 'sequence' as const, kids: [
      { kind: 'condition' as const, check: { comp: 'weapon' } },
      { kind: 'action' as const, emit: 'shoot' },
    ] },
    { kind: 'sequence' as const, kids: [
      { kind: 'condition' as const, check: { tag: '敌' } },
      { kind: 'action' as const, emit: 'chase' },
    ] },
    { kind: 'action' as const, emit: 'idle' },
  ],
};

test('selector 取第一个能成的分支；条件读组件和标签', () => {
  const w = createWorld();
  const bt = createBT();
  bt.register('enemy', tree);
  w.use(bt);
  const shots: unknown[] = [];
  w.events.define('shoot', { fields: ['id'] });
  w.events.define('chase', { fields: ['id'] });
  w.events.define('idle', { fields: ['id'] });
  w.on('shoot', (e) => void shots.push(e.data));
  const a = w.entities.create({ tags: ['敌'] });
  bt.start(w, a, 'enemy');
  w.step();
  w.step();
  assert.deepEqual(shots, [], '没武器：不开火');
  w.entities.add(a, 'weapon', {});
  const before = shots.length;
  w.step();
  w.step();
  assert.ok(shots.length > before, '有武器：走第一个分支开火（每步决策一次）');
});

test('没武器也没敌标签：走兜底 idle；stop 后不跑', () => {
  const w = createWorld();
  const bt = createBT();
  bt.register('e', tree);
  w.use(bt);
  const idle: unknown[] = [];
  for (const n of ['shoot', 'chase', 'idle']) w.events.define(n, { fields: ['id'] });
  w.on('idle', (e) => void idle.push(e.data));
  const a = w.entities.create({});
  bt.start(w, a, 'e');
  w.step();
  w.step();
  assert.ok(idle.length > 0, '兜底分支（每步决策一次）');
  const stopped = idle.length;
  bt.stop(w, a);
  w.step();
  w.step();
  assert.equal(idle.length, stopped, '停了就不跑');
  assert.equal(w.entities.has(a, 'bt'), false);
});

test('挂不存在的树记错；树进快照；未登记的 emit 不炸', () => {
  const w = createWorld();
  const bt = createBT();
  bt.register('x', { kind: 'action', emit: 'nope' }); // 没登记的事件：发不出来，记错但不炸
  w.use(bt);
  const a = w.entities.create({});
  bt.start(w, a, 'missing');
  assert.ok(w.log.recent().some((e) => e.level === 'error' && e.msg.includes('没有「missing」')));
  w.entities.remove(a, 'bt');
  bt.start(w, a, 'x');
  w.step();
  assert.ok(w.snapshot().includes('"bt"'));
  assert.equal(w.log.recent().filter((e) => e.level === 'error').length >= 2, true);
});
