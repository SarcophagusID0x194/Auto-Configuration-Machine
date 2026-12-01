import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../../../../tests/helpers.ts';
import { createSave } from '../src/index.ts';

test('存档：存一份快照，列出来；读回来发 loaded；不存在的档报错', () => {
  const w = createWorld({ seed: 7 });
  const save = createSave();
  w.use(save);
  const saved: unknown[] = [];
  w.on('saved', (e) => void saved.push(e.data));
  for (let i = 0; i < 10; i++) w.step();
  assert.equal(save.save(w, 's1', '第一关'), true);
  assert.equal(save.save(w, 's2'), true);
  w.step(); // saved 事件排队，这一步开头才送到
  assert.deepEqual(saved, [{ key: 's1' }, { key: 's2' }]);
  const list = save.list();
  assert.equal(list.length, 2);
  assert.equal(list[0]?.title, '第一关');
  assert.equal(list[0]?.when, 10 * (1 / 60));
  assert.ok(String(save.raw()['s1']).includes('"core"'));
  let loaded: unknown[] = [];
  w.on('loaded', (e) => void loaded.push(e.data));
  assert.equal(save.load(w, 's1'), true);
  w.step(); // loaded 事件也是下一步开头送到
  assert.deepEqual(loaded, [{ key: 's1', step: 10 }]);
  assert.ok(w.time.stepNo <= 1, 'reset 回到开头（这一步只是让 loaded 事件送达）；恢复到那一步靠回放输入');
  assert.equal(save.load(w, 'nope'), false, '不存在的档报错');
  assert.ok(w.log.recent().some((e) => e.level === 'error' && e.msg.includes('nope')));
});
