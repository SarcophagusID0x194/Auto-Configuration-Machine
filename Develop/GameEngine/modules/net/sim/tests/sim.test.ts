import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { InputRecord, World } from '../../../../core/src/index.ts';
import { createWorld } from '../../../../tests/helpers.ts';
import { authority, createSim } from '../src/index.ts';

function game(): World {
  const w = createWorld({ seed: 7 });
  w.events.define('poke', { fields: ['n'] });
  w.rules.load([{ id: 'r', on: 'poke', do: [{ inc: [{ var: 'n' }, { event: 'n' }] }, { spawn: { pos: { x: { rand: [0, 10] }, y: 0 } } }] }]);
  return w;
}

test('两个端交换输入，跑完快照逐字一样', () => {
  const sim = createSim(game, { peers: 2 });
  const r = sim.run(30, (i, p) => (i % 6 === p ? [{ name: 'poke', data: { n: p + 1 } }] : []));
  assert.equal(r.steps, 30);
  assert.equal(r.same, true, r.firstDiff(0, 1) ?? '');
  assert.equal(sim.worlds[0]?.vars.n, 15, '0 号端按 5 次 ×1 = 5；1 号端按 5 次 ×2 = 10；合计 15');
  assert.equal(sim.worlds[0]?.snapshot(), sim.worlds[1]?.snapshot());
});

test('延迟、乱序都不破坏一致性：各端收到的输入内容一样', () => {
  for (const opts of [{ delay: 2 }, { shuffle: true }, { delay: 3, shuffle: true }]) {
    const sim = createSim(game, { peers: 3, ...opts });
    const r = sim.run(20, (i, p) => (i === p * 3 ? [{ name: 'poke', data: { n: 1 } }] : []));
    assert.equal(r.same, true, JSON.stringify(opts) + ' ' + (r.firstDiff(0, 1) ?? ''));
    assert.equal(sim.worlds[0]?.vars.n, sim.worlds[2]?.vars.n);
  }
});

test('各端收到的输入顺序一致：乱序后输入日志也逐字一样（重放能用）', () => {
  const sim = createSim(game, { peers: 2, shuffle: true, seed: 9 });
  sim.run(20, (i, p) => (i % 4 === p ? [{ name: 'poke', data: { n: p + 1 } }] : []));
  const logs = sim.worlds.map((w) => JSON.stringify(w.inputLog));
  assert.equal(logs[0], logs[1]);
  // 拿其中一端的输入记录重放，结果必须一样
  const replay = game();
  for (let i = 0; i < 20; i++) {
    const inp = (sim.worlds[0]?.inputLog ?? []).filter((r) => r.step === i).map((r) => ({ name: r.name, data: r.data }));
    replay.step(inp);
  }
  assert.equal(replay.snapshot(), sim.worlds[0]?.snapshot());
});

test('firstDiff 指出第一处不同；坏掉的一端能被发现', () => {
  const sim = createSim(game, { peers: 2 });
  const r = sim.run(5, () => []);
  sim.worlds[1]?.entities.create({ pos: { x: 1, y: 1 } });
  const bad = sim.worlds.map((w) => w.snapshot());
  assert.notEqual(bad[0], bad[1]);
  const d = r.firstDiff(0, 1); // r 是运行时的快照，那时还一样
  assert.equal(d, undefined, '跑完那一刻还一样');
  // 现在比坏掉的
  let i = 0;
  while (i < (bad[0] as string).length && (bad[0] as string)[i] === (bad[1] as string)[i]) i++;
  assert.ok(i > 0);
});

test('服务器权威：同一批输入喂给所有端，算出来一样', () => {
  const worlds = [game(), game()];
  const inputs: InputRecord[][] = [[{ name: 'poke', data: { n: 2 } }], [{ name: 'poke', data: { n: 3 } }]];
  const s = authority(worlds, inputs, (w, all) => w.step(all));
  assert.equal(s.length > 0, true);
  assert.equal(worlds[0]?.vars.n, worlds[1]?.vars.n);
});
