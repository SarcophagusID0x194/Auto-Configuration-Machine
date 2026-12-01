import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../../../../tests/helpers.ts';
import { createQuest } from '../src/index.ts';

test('任务：听事件计数，满足需要进下一阶段，全做完发 quest_done', () => {
  const w = createWorld();
  const q = createQuest();
  w.events.define('kill', { fields: ['who'] });
  q.registerQuest({ id: 'q1', stages: [{ id: 'a', on: 'kill', need: 2 }, { id: 'b', on: 'kill', need: 1 }] });
  w.use(q);
  const done: unknown[] = [];
  w.on('quest_done', (e) => void done.push(e.data));
  q.start(w, 'q1');
  assert.equal(q.progress(w, 'q1')?.stage, 0);
  // 事件在下一步开头处理：发两次 kill，再补一步让最后一次送达
  w.step([{ name: 'kill', data: { who: 0 } }]);
  w.step([{ name: 'kill', data: { who: 1 } }]);
  w.step();
  assert.equal(q.progress(w, 'q1')?.stage, 1, '两次击杀：进第二阶段');
  assert.deepEqual(done, [], '还没全做完');
  w.step([{ name: 'kill', data: { who: 9 } }]);
  w.step();
  assert.deepEqual(done, [{ id: 'q1' }], '第二阶段一次击杀就完成');
});

test('对话：say 读当前行；choose 发事件、按 next 跳行；没登记的报', () => {
  const w = createWorld();
  const q = createQuest();
  w.events.define('open', { fields: [] });
  q.registerDialogue({ id: 'd1', lines: [
    { text: '你好', choices: [{ text: '开门', event: 'open', next: '谢谢' }, { text: '走开' }] },
    { text: '谢谢' },
  ] });
  w.use(q);
  q.start(w, 'd1');
  assert.equal(q.say(w, 'd1'), '你好');
  let opened = 0;
  w.on('open', () => void opened++);
  assert.equal(q.choose(w, 'd1', 0), true);
  w.step();
  assert.equal(opened, 1);
  assert.equal(q.say(w, 'd1'), '谢谢', '按 next 跳到那行');
  assert.equal(q.choose(w, 'd1', 5), false, '没这个选项');
  assert.equal(q.say(w, 'nope'), undefined);
  q.start(w, 'missing');
  assert.ok(w.log.recent().some((e) => e.level === 'error' && e.msg.includes('missing')));
});
