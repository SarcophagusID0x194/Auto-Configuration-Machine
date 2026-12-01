#!/usr/bin/env node
// CardStandard · 实证核算（verified 晋升的候选与执行）· v1.0（2026-11-24 厂长同意「把 verified 接上用法账」）
// 规矩：verified 只能真实 Run 触发（00-卡片标准总纲 一.5）；账本只出候选，晋升由厂长点头（minigame-develop-flow/runner/usage.mjs 头注）。
// 实证 = 某单「厂长验收通过」且该卡在这一单的用法账里有产物字据（GDD「取自」列 / manifest 来源）——岗位自报的不算。
// 用法: node verify-cards.mjs                            # 只核算（默认）：有实证的卡、可晋级的候选、还在等验收的
//       node verify-cards.mjs --apply [--only=id1,id2]   # 晋级：status→verified +「提炼证据」节记一行实证——厂长点头后才跑；跑完重建名片（render-svg.mjs）
//       选项: --tasks=<Runtime/tasks 目录>  --resource=<Develop/Resource 目录>  --app=<app id>  --json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const arg = (k, d) => { const p = argv.find((a) => a.startsWith('--' + k + '=')); return p ? p.slice(k.length + 3) : d; };
const has = (k) => argv.includes('--' + k);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const RESOURCE = path.resolve(arg('resource', path.resolve(HERE, '..', '..')));
const ROOT = path.resolve(RESOURCE, '..', '..');
const TASKS = path.resolve(arg('tasks', path.join(ROOT, 'Runtime/tasks')));
const APP = arg('app', 'minigame-develop-flow');
const localDate = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const json = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

/* ---------- 卡：与 search-cards.mjs / lint-cards.mjs 同规则（item 有 meta.yaml → Cards/ 下 真源.* 所在目录=卡文件夹） ---------- */
function collectDirs(root, out) {
  let es; try { es = fs.readdirSync(root, { withFileTypes: true }); } catch { return; }
  for (const e of es) {
    if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const p = path.join(root, e.name);
    if (!e.isDirectory()) continue;
    let inner; try { inner = fs.readdirSync(p); } catch { continue; }
    const truth = inner.find((f) => f.startsWith('真源.'));
    if (truth) { out.push(path.join(p, truth)); continue; }
    collectDirs(p, out);
  }
}
function loadCards() {
  const truths = [], lib = path.join(RESOURCE, 'AssetLib');
  /* 递归找到带 meta.yaml 的目录为止（首版只找两层，漏了三层的全部条目；2026-11-26 扁平化后正常两层，递归兜历史三层旧档） */
  const walkItems = (dir) => {
    let es = []; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name.startsWith('.') || e.name.startsWith('_') || !e.isDirectory()) continue;
      const p = path.join(dir, e.name);
      if (fs.existsSync(path.join(p, 'meta.yaml'))) collectDirs(path.join(p, 'Cards'), truths); else walkItems(p);
    }
  };
  walkItems(lib);
  const byKey = new Map();
  for (const truth of truths) {
    const txt = fs.readFileSync(truth, 'utf8');
    const m = txt.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const get = (k) => { const r = m && m[1].match(new RegExp('^' + k + ':\\s*(.*)$', 'm')); return r ? r[1].trim().replace(/^["']|["']$/g, '') : ''; };
    const folder = path.basename(path.dirname(truth));
    const card = { truth, rel: path.relative(RESOURCE, truth), folder, id: get('id') || folder, status: get('status') || 'candidate' };
    byKey.set(card.id, card); if (card.id !== folder) byKey.set(folder, card);
  }
  return byKey;
}

/* ---------- Run：两种档案布局都认（<app>-RUN-* 与 <app>/runs/*） ---------- */
function loadRuns() {
  const dirs = [];
  let es = []; try { es = fs.readdirSync(TASKS, { withFileTypes: true }); } catch { return dirs; }
  for (const e of es) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    if (e.name.startsWith(APP + '-RUN-') && fs.existsSync(path.join(TASKS, e.name, 'state.json'))) dirs.push(path.join(TASKS, e.name));
  }
  const runs2 = path.join(TASKS, APP, 'runs');
  try { for (const e of fs.readdirSync(runs2, { withFileTypes: true })) if (e.isDirectory() && fs.existsSync(path.join(runs2, e.name, 'state.json'))) dirs.push(path.join(runs2, e.name)); } catch { /* 无第二种布局 */ }
  return dirs.map((d) => {
    const st = json(path.join(d, 'state.json')) || {};
    let acceptAt = '';
    try { for (const f of fs.readdirSync(path.join(d, 'review')).filter((x) => x.endsWith('-accept.json')).sort()) acceptAt = (json(path.join(d, 'review', f)) || {}).at || acceptAt; } catch { /* 无验收记录 */ }
    return { run: st.run_id || path.basename(d), dir: d, status: st.status || '', verdict: st.verdict || '', acceptAt,
      evidence: (st.usage && st.usage.evidence && st.usage.evidence.cards) || {}, onlySelf: (st.usage && st.usage.final && st.usage.final.only_self) || [] };
  }).sort((a, b) => (a.run < b.run ? -1 : 1));
}

/* ---------- 核算 ---------- */
const cards = loadCards(), runs = loadRuns();
const proven = new Map(), waiting = new Map();     /* 卡 id → [{ run, where:[…], at }] */
for (const r of runs) {
  for (const [id, where] of Object.entries(r.evidence)) {
    const hit = { run: r.run, where: Array.isArray(where) ? where : [where], at: r.acceptAt, status: r.status };
    if (r.verdict === 'accept') proven.set(id, [...(proven.get(id) || []), hit]);
    else waiting.set(id, [...(waiting.get(id) || []), hit]);
  }
}
const cand = [...proven.keys()].filter((id) => { const c = cards.get(id); return c && c.status !== 'verified'; }).sort();
const unknown = [...proven.keys()].filter((id) => !cards.has(id));

function promote(id, hits) {
  const c = cards.get(id), p = c.truth, txt = fs.readFileSync(p, 'utf8');
  const m = txt.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return '无 frontmatter，未改';
  const nl = txt.includes('\r\n') ? '\r\n' : '\n';
  const done = [], added = [];
  for (const h of hits) {
    const line = '- 实证：' + h.run + ' 厂长验收通过（' + (h.at ? h.at.slice(0, 10) : '日期未记') + '；字据：' + h.where.join('、') + '）';
    if (txt.includes('- 实证：' + h.run + ' ')) { done.push(h.run); continue; }
    added.push(line);
  }
  let out = txt;
  if (added.length) {
    let body = txt.slice(m.index + m[0].length);
    const hm = body.match(/^## 提炼证据[^\n]*$(\r?\n)/m);
    const block = added.join(nl) + nl;
    if (hm) {
      const at = hm.index + hm[0].length, after = body.slice(at), nx = after.search(/^## /m), cut = nx < 0 ? after.length : nx;
      body = body.slice(0, at) + after.slice(0, cut).replace(/(\r?\n)*$/, nl) + block + nl + after.slice(cut);
    } else body = body.replace(/\s*$/, nl) + nl + '## 提炼证据' + nl + nl + block;
    out = txt.slice(0, m.index + m[0].length) + body;
  }
  let fm = m[1];
  if (/^status:\s*candidate\s*$/m.test(fm)) fm = fm.replace(/^status:\s*candidate\s*$/m, 'status: verified');
  else if (!/^status:/m.test(fm)) fm = fm.replace(/\s*$/, nl + 'status: verified');
  out = out.replace(m[0], '---' + nl + fm + nl + '---');
  if (out !== txt) fs.writeFileSync(p, out);
  return 'status→verified；新记实证 ' + added.length + ' 条' + (done.length ? '（' + done.length + ' 条早已有）' : '');
}

if (has('json')) {
  console.log(JSON.stringify({ resource: RESOURCE, tasks: TASKS, app: APP, runs: runs.length, accepted: runs.filter((r) => r.verdict === 'accept').length,
    proven: Object.fromEntries([...proven].map(([id, h]) => [id, { status: cards.get(id)?.status || '卡不存在', runs: h.map((x) => x.run) }])),
    candidates: cand, unknown, waiting: Object.fromEntries([...waiting].map(([id, h]) => [id, h.map((x) => x.run + '(' + x.status + ')')])) }, null, 1));
} else {
  const acc = runs.filter((r) => r.verdict === 'accept'), withLedger = runs.filter((r) => Object.keys(r.evidence).length);
  console.log('实证核算 · ' + runs.length + ' 单（验收通过 ' + acc.length + ' · 用法账里有字据的 ' + withLedger.length + '）· 卡库 ' + cards.size + ' 个键');
  console.log('\n【有实证：验收通过的单里真用过】' + (proven.size ? '' : '  0 张'));
  for (const [id, h] of [...proven].sort()) console.log('  ' + id + '  ' + (cards.get(id)?.status || '卡已不在库') + '  ← ' + h.map((x) => x.run + '（' + x.where.join('、') + '）').join('；'));
  if (unknown.length) console.log('  其中账上有、库里找不到的：' + unknown.join('、'));
  console.log('\n【可晋 verified 的候选】' + (cand.length ? '  ' + cand.length + ' 张（晋级要你点头：node verify-cards.mjs --apply）' : '  0 张——还没有「验收通过且带用法账」的单'));
  for (const id of cand) console.log('  ' + id);
  const pend = [...waiting].filter(([id]) => !proven.has(id));
  console.log('\n【等验收：有字据但这一单还没通过】' + (pend.length ? '' : '  0 张'));
  for (const [id, h] of pend.sort()) console.log('  ' + id + '  ← ' + h.map((x) => x.run + '(' + x.status + ')').join('；'));
  const selfN = runs.reduce((a, r) => a + r.onlySelf.length, 0);
  if (selfN) console.log('\n（另有岗位自报、没有产物字据的用法 ' + selfN + ' 条——不算实证）');
  if (has('apply')) {
    const only = arg('only', '').split(',').map((s) => s.trim()).filter(Boolean);
    const list = cand.filter((id) => !only.length || only.includes(id));
    console.log('\n【晋级 --apply】' + (list.length ? '' : '  没有可晋级的'));
    for (const id of list) console.log('  ' + id + '  ' + promote(id, proven.get(id)));
    if (list.length) console.log('  跑完记得重建名片：node CardStandard/scripts/render-svg.mjs');
  } else if (cand.length) console.log('\n（这一趟只核算、没改任何卡）');
}
