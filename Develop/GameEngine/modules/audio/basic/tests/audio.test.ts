import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../../../../tests/helpers.ts';
import { createAudio } from '../src/index.ts';

test('表现提示映射成音频事件；没登记的提示告警；取走就清空', () => {
  const w = createWorld();
  w.events.define('fx_hit', { cue: true, fields: ['id'] });
  w.events.define('fx_win', { cue: true });
  const audio = createAudio({ map: { fx_hit: { name: 'hit.wav', volume: 0.8 }, fx_win: { name: 'win.wav' }, fx_nope: { name: 'x.wav' } } });
  w.use(audio);
  assert.ok(w.log.recent().some((e) => e.msg.includes('fx_nope')), '没登记的提示告警');
  w.events.emit('fx_hit', { id: 3 });
  w.events.emit('fx_win');
  w.step();
  assert.deepEqual(audio.take(), [{ name: 'hit.wav', volume: 0.8 }, { name: 'win.wav', volume: 1 }]);
  assert.deepEqual(audio.take(), []);
});

test('音频不改状态；快照前后一样', () => {
  const w = createWorld();
  w.events.define('boom', { cue: true });
  const audio = createAudio({ map: { boom: { name: 'b.wav' } } });
  w.use(audio);
  w.step(); // 先走一步，定住基线
  const before = w.snapshot();
  w.events.emit('boom');
  audio.take();
  assert.equal(w.snapshot(), before, '取声音不改世界：连步都不走');
});
