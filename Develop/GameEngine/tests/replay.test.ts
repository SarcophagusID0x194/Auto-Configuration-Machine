// 回放对比（健壮十一道关里的第二道）：固定种子加一串输入，走到底的结果存成快照。
// 以后每次自测都重跑一遍，结果必须和快照一样。不一样只有两种可能：改坏了，或者行为是有意改的。
// 有意改的：跑 `node tests/run.mjs --update` 重新存档，并在开发记录里写明为什么。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { replayInputs, sameSnapshot } from './helpers.ts';
import { buildScenario, inputAt, runScenario } from './scenario.ts';

const file = decodeURIComponent(import.meta.url.replace(/^file:\/\//, '').replace(/replay\.test\.ts$/, 'fixtures/replay-001.json'));

test('回放对比：走 400 步的结果和存档一样', () => {
  const r = runScenario(400);
  if (process.env.GE_UPDATE === '1' || process.argv.includes('--update')) {
    mkdirSync(file.replace(/\/[^/]+$/, ''), { recursive: true });
    writeFileSync(file, JSON.stringify({ core: r.core, note: 'tests/scenario.ts 那一局，走 400 步', snapshot: r.snapshot, trace: r.trace }, null, 1) + '\n');
  }
  const saved = JSON.parse(readFileSync(file, 'utf8')) as { core: string; snapshot: string; trace: string[] };
  assert.equal(r.core, saved.core, '骨架版本变了：跑 `node tests/run.mjs --update` 重新存档，并在开发记录里写明行为为什么变');
  sameSnapshot(r.snapshot, saved.snapshot, '走 400 步');
  assert.deepEqual(r.trace, saved.trace);
});

test('回放对比：走到一半停下，也和从头只走这么多步一样', () => {
  const full = buildScenario();
  for (let i = 0; i < 400; i++) full.step(inputAt(full, i));
  const half = buildScenario();
  replayInputs(half, full.inputLog, 137);
  const direct = buildScenario();
  for (let i = 0; i < 137; i++) direct.step(inputAt(direct, i));
  sameSnapshot(half.snapshot(), direct.snapshot(), '第 137 步');
  assert.notEqual(half.snapshot(), full.snapshot(), '确实不是同一刻');
});
