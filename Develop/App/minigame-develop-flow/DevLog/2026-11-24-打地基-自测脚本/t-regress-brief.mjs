// 严格回归：git 基线版 brief.mjs 与现版，在同一份 017 数据上逐字对比（17 个步骤全比）
import fs from 'node:fs';
import path from 'node:path';
const REAL = '/Users/dongchunguang/DCG/Work/XX_MiniGame2', APP = REAL + '/OS/App/minigame-develop-flow';
const { parseFlow, parseFlat } = await import(APP + '/runner/yamlmini.mjs');
const NEW = (await import(APP + '/runner/brief.mjs')).briefFor;
const OLD = (await import(APP + '/runner/.brief-head.tmp.mjs')).briefFor;
const runDir = REAL + '/Runtime/tasks/minigame-develop-flow-RUN-1123-017';
const mkCtx = (ROOT) => {
  const S = (p) => path.join(runDir, p), WS = S('WorkSpace');
  const flow = parseFlow(fs.readFileSync(S('flow.yaml'), 'utf8'));
  const state = JSON.parse(fs.readFileSync(S('state.json'), 'utf8'));
  try { state.expand = JSON.parse(fs.readFileSync(path.join(WS, 'docs/expand.json'), 'utf8')); } catch { state.expand = state.expand || {}; }
  const ay = parseFlat(path.join(APP, 'APP.yaml'));
  return { runDir, APP, ROOT, S, WS, wsOf: (p) => path.join(WS, p), flow, meta: parseFlat(S('run.yaml')), state, bindings: JSON.parse(fs.readFileSync(S('bindings.json'), 'utf8')),
    BOT: Object.fromEntries(flow.bots.map((b) => [b.id, b])), STEP: Object.fromEntries(flow.steps.map((s) => [s.id, s])), assetCards: ay.assetCards || '', skillLibs: ay.skillLibs || '' };
};
let same = 0, diff = 0;
const c0 = mkCtx(REAL);
console.log('【真实经验库（0 份总结）：新旧版应逐字相同】');
for (const s of c0.flow.steps) {
  let a = '', b = ''; try { a = OLD(c0, s); } catch (e) { a = 'ERR ' + e.message; } try { b = NEW(c0, s); } catch (e) { b = 'ERR ' + e.message; }
  if (a === b) same++; else { diff++; console.log('  ✗ ' + s.id + ' 不同：' + a.length + ' vs ' + b.length); }
}
console.log('  相同 ' + same + ' / 不同 ' + diff);
console.log('【临时经验库（放了一份 016 总结）：新版只多出回灌节，其余逐字相同】');
const c1 = mkCtx('/tmp/pg-cdp/e2e-root'); let ok = 0, bad = 0;
for (const s of c1.flow.steps) {
  const a = OLD(c1, s), b = NEW(c1, s);
  if (a === b) { if (['intake', 'plan', 'code', 'art', 'art-tool', 'rework', 'triage'].includes(s.id)) { bad++; console.log('  ✗ ' + s.id + ' 应带回灌却没有'); } else ok++; continue; }
  const i = b.indexOf('## 同类游戏的踩坑记录'); const j = b.indexOf('\n## ', i + 10);
  const stripped = b.slice(0, i) + b.slice(j + 1);      // 摘掉回灌节后应与旧版完全一致
  if (stripped === a) { ok++; console.log('  ✓ ' + s.id + ' 多出 ' + (b.length - a.length) + ' 字的回灌节，其余不变'); } else { bad++; console.log('  ✗ ' + s.id + ' 除回灌节外还有别的不同'); }
}
console.log('  通过 ' + ok + ' / 失败 ' + bad); process.exit(diff || bad ? 1 : 0);
