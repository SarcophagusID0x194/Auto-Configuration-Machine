import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { World } from '../../../../core/src/index.ts';
import { createWorld, errors, tap } from '../../../../tests/helpers.ts';
import { createAnim } from '../src/index.ts';

const CLIPS = {
  walk: { fps: 4, frames: 3, loop: true }, // 每帧 0.25 秒 = 5 步；15 步一圈
  jump: { fps: 4, frames: 2, next: 'stand' },
  stand: { fps: 1, frames: 1 },
  wave: { fps: 20, frames: 2 }, // 没写 next：放完钉住
  bad: { fps: 0, frames: 2 },
};

function game(): { w: World; ends: unknown[] } {
  const w = createWorld({ step: 0.05 });
  const anim = createAnim({ clips: CLIPS });
  assert.equal(w.use(anim), true);
  const ends = tap(w, 'anim_end');
  return { w, ends };
}

const frameAfter = (w: World, id: number, steps: number): unknown => {
  for (let i = 0; i < steps; i++) w.step();
  return w.entities.get(id, 'anim')?.frame;
};

test('循环的片段：一帧一帧走，到头回到第 0 帧', () => {
  const { w } = game();
  const anim = createAnim({ clips: CLIPS });
  const id = w.entities.create({});
  anim.play(w, id, 'walk');
  assert.equal(frameAfter(w, id, 1), 0);
  assert.equal(frameAfter(w, id, 4), 1, '走满 0.25 秒换下一帧');
  assert.equal(frameAfter(w, id, 5), 2);
  assert.equal(frameAfter(w, id, 5), 0, '三帧放完从头来');
  assert.ok(Number(w.entities.get(id, 'anim')?.t) < 0.05, '回绕后计时也从头数，不会越积越大');
});

test('不循环、带 next：放完发一次事件，接着放下一个片段', () => {
  const { w, ends } = game();
  const anim = createAnim({ clips: CLIPS });
  const id = w.entities.create({});
  anim.play(w, id, 'jump');
  assert.equal(frameAfter(w, id, 9), 1);
  assert.deepEqual(ends, []);
  frameAfter(w, id, 1);
  assert.deepEqual(ends, [{ id, clip: 'jump' }], '放到头发一次');
  assert.equal(w.entities.get(id, 'anim')?.clip, 'stand');
  assert.deepEqual(w.entities.get(id, 'anim'), { clip: 'stand', frame: 0, t: 0 }, '接上的片段从头放');
  frameAfter(w, id, 19);
  assert.equal(ends.length, 1, 'stand 每秒一帧、只有一帧：一秒走满才算放完');
  frameAfter(w, id, 1);
  assert.deepEqual(ends, [{ id, clip: 'jump' }, { id, clip: 'stand' }], '每个不循环的片段放完都发一次，而且只发一次');
  frameAfter(w, id, 30);
  assert.equal(ends.length, 2);
});

test('不循环、没有 next：放完钉在最后一帧，事件只发一次', () => {
  const { w, ends } = game();
  const anim = createAnim({ clips: CLIPS });
  const id = w.entities.create({});
  anim.play(w, id, 'wave');
  assert.equal(frameAfter(w, id, 1), 1, '第一步就进最后一帧');
  assert.deepEqual(ends, [], '进了最后一帧但时长没走满：还不算放完');
  assert.equal(frameAfter(w, id, 1), 1);
  for (let i = 0; i < 40; i++) w.step();
  assert.equal(w.entities.get(id, 'anim')?.frame, 1, '钉住不动');
  assert.equal(ends.length, 1);
});

test('play：已经在放的不重播；restart 才重播；换片段发表现提示', () => {
  const { w } = game();
  const anim = createAnim({ clips: CLIPS });
  const fx = tap(w, 'fx_anim', undefined, true);
  const id = w.entities.create({});
  assert.equal(anim.play(w, id, 'walk'), true);
  frameAfter(w, id, 6);
  assert.equal(anim.play(w, id, 'walk'), false, '同一个片段：不动');
  assert.equal(w.entities.get(id, 'anim')?.frame, 1, '没有被拉回第 0 帧');
  assert.equal(anim.play(w, id, 'walk', true), true);
  assert.equal(w.entities.get(id, 'anim')?.frame, 0, '重播');
  w.step(); // 表现提示是排队处理的：走一步才送到
  assert.deepEqual(fx, [{ id, clip: 'walk' }, { id, clip: 'walk' }]);
});

test('写错了当场拦住：没有的片段、不在的对象、配错的片段', () => {
  const { w } = game();
  const anim = createAnim({ clips: CLIPS });
  const id = w.entities.create({});
  assert.equal(anim.play(w, id, 'fly'), false);
  assert.ok(errors(w)[0]?.includes('没有「fly」这个片段'));
  assert.equal(anim.play(w, id + 100, 'walk'), false);
  assert.equal(w.log.errorCount(), 2);
  w.entities.add(id, 'anim', { clip: 'bad', frame: 0, t: 0 });
  w.step();
  w.step();
  assert.equal(w.log.errorCount(), 3, '配错的片段只报一次');
  assert.equal(w.entities.has(id, 'anim'), false, '报完就摘掉，不让它每步都报');
});

test('规则里换片段；动画进快照，同种子走到同一步一样', () => {
  const { w } = game();
  w.events.define('go', { fields: ['id'] });
  w.rules.load([{ id: 'r', on: 'go', do: [{ clip: [{ event: 'id' }, 'jump'] }] }]);
  const id = w.entities.create({});
  w.step([{ name: 'go', data: { id } }]);
  assert.equal(w.entities.get(id, 'anim')?.clip, 'jump');
  assert.ok(w.snapshot().includes('"anim":{"clip":"jump"'), '组件是纯数据，自己进快照');
  const a = w.snapshot();
  const other = game();
  other.w.entities.create({}); // 和这边一样是 1 号对象
  other.w.events.define('go', { fields: ['id'] });
  other.w.rules.load([{ id: 'r', on: 'go', do: [{ clip: [{ event: 'id' }, 'jump'] }] }]);
  other.w.step([{ name: 'go', data: { id } }]);
  for (let i = 0; i < 50; i++) {
    w.step();
    other.w.step();
  }
  assert.equal(w.snapshot(), other.w.snapshot());
  assert.notEqual(w.snapshot(), a);
});
