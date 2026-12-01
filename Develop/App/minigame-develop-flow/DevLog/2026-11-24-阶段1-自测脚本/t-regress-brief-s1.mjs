// 阶段 1 严格回归：改前版 brief.mjs（阶段 0 收尾时的工作副本）与现版，在同一份 017 数据上逐字对比（17 步全比）。
// 预期：只有画法岗（art）不同，且恰好多出「机读参数表」那一条。
import fs from 'node:fs';
import path from 'node:path';
const REAL = '/Users/dongchunguang/DCG/Work/XX_MiniGame2', APP = REAL + '/OS/App/minigame-develop-flow';
const { parseFlow, parseFlat } = await import(APP + '/runner/yamlmini.mjs');
const NEW = (await import(APP + '/runner/brief.mjs')).briefFor;
const OLD = (await import(APP + '/runner/.brief-base.tmp.mjs')).briefFor;
const runDir = REAL + '/Runtime/tasks/minigame-develop-flow-RUN-1123-017';
const S = (p) => path.join(runDir, p), WS = S('WorkSpace');
const flow = parseFlow(fs.readFileSync(S('flow.yaml'), 'utf8'));
const state = JSON.parse(fs.readFileSync(S('state.json'), 'utf8'));
try { state.expand = JSON.parse(fs.readFileSync(path.join(WS, 'docs/expand.json'), 'utf8')); } catch { state.expand = state.expand || {}; }
const ay = parseFlat(path.join(APP, 'APP.yaml'));
const ctx = { runDir, APP, ROOT: REAL, S, WS, wsOf: (p) => path.join(WS, p), flow, meta: parseFlat(S('run.yaml')), state, bindings: JSON.parse(fs.readFileSync(S('bindings.json'), 'utf8')),
  BOT: Object.fromEntries(flow.bots.map((b) => [b.id, b])), STEP: Object.fromEntries(flow.steps.map((s) => [s.id, s])), assetCards: ay.assetCards || '', skillLibs: ay.skillLibs || '' };
let same = 0; let bad = 0; let artDiff = '';
for (const s of flow.steps) {
  const a = OLD(ctx, s), b = NEW(ctx, s);
  if (a === b) { same++; continue; }
  const al = a.split('\n'), bl = b.split('\n');
  const added = bl.filter((l) => !al.includes(l)), removed = al.filter((l) => !bl.includes(l));
  if (s.id === 'art' && added.length === 1 && removed.length === 0 && /机读参数表（可选，2026-11-24）/.test(added[0]) && bl.length === al.length + 1) artDiff = added[0];
  else { bad++; console.log('  ✗ ' + s.id + ' 出现预期之外的不同：+' + added.length + ' 行 / -' + removed.length + ' 行'); }
}
console.log('  逐字相同 ' + same + ' / ' + flow.steps.length + ' 步；画法岗多出 ' + (artDiff ? 1 : 0) + ' 行：' + (artDiff ? artDiff.slice(0, 70) + '…' : '（没多出来）'));
console.log(bad === 0 && artDiff && same === flow.steps.length - 1 ? '\n回归通过' : '\n回归失败');
process.exit(bad === 0 && artDiff && same === flow.steps.length - 1 ? 0 : 1);
