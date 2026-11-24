/* 事实单（v1.2.0 · 2026-11-23 厂长拍板「开发总结分两层」）：事实层由脚本自动生成——零 AI、零 token、可复核。
   一单一份：Develop/Experience/<app>/<RUN>/事实单.yaml。Run 到验收闸与发布时各汇总一次；「写总结」前再刷新。
   开发总结师（AI）只负责认知层（总结.md 五节模板），数字一律照抄事实单——裁判不兼运动员。
   被 runner.mjs（验收闸/发布）与控制台「写总结」共用；只读 Run 档案，只写经验库那一个文件。 */
import fs from 'node:fs';
import path from 'node:path';
import { parseFlat, parseFlow } from './yamlmini.mjs';
import { objectsOf } from './assets.mjs';

const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const json = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const kb = (p) => { try { return Math.round(fs.statSync(p).size / 102.4) / 10; } catch { return null; } };
const countFiles = (dir, skip = []) => {
  let n = 0;
  const walk = (d, depth) => {
    if (depth > 6) return;
    let es = [];
    try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name.startsWith('.') || e.name.startsWith('_') || skip.includes(e.name)) continue;
      if (e.isDirectory()) walk(path.join(d, e.name), depth + 1); else n++;
    }
  };
  try { walk(dir, 0); } catch { /* 无目录 */ }
  return n;
};

/** 事实对象（纯读） */
export function buildFacts(runDir) {
  const state = json(path.join(runDir, 'state.json')) || {};
  const meta = read(path.join(runDir, 'run.yaml'));
  const run = {};
  if (meta) for (const line of meta.split(/\r?\n/)) { if (!line.trim() || /^#/.test(line)) continue; const m = line.match(/^([\w-]+)\s*:\s*(.*)$/); if (m) run[m[1]] = m[2].trim(); }
  let flow = null;
  try { flow = parseFlow(read(path.join(runDir, 'flow.yaml')) || ''); } catch { /* 无图纸快照 */ }
  const ws = path.join(runDir, 'WorkSpace');
  const st = state.steps || {};

  /* 事件账：重试 / 裁决 / 轮次 */
  let retries = 0;
  const retryOf = {};
  try {
    for (const l of read(path.join(runDir, 'events.ndjson')).split('\n')) {
      if (!l.trim()) continue;
      let e;
      try { e = JSON.parse(l); } catch { continue; }
      if (e.kind === 'step' && e.to === 'retry') { retries++; retryOf[e.step] = (retryOf[e.step] || 0) + 1; }
    }
  } catch { /* 无事件账 */ }

  /* 调教台（playground/chat.ndjson）+ 调试记录 + 截帧/点选图 */
  const pgDir = path.join(runDir, 'playground');
  const chat = { me: 0, understand: 0, changes: 0, changed_ok: 0 };
  try {
    for (const l of read(path.join(pgDir, 'chat.ndjson')).split('\n')) {
      if (!l.trim()) continue;
      let r;
      try { r = JSON.parse(l); } catch { continue; }
      if (r.role === 'me') chat.me++;
      else if (r.role === 'sys' && 'understand' in r) chat.understand++;
      else if (r.role === 'ai' && 'rebuilt' in r) { chat.changes++; if (r.rebuilt) chat.changed_ok++; }
    }
  } catch { /* 没开过调教台 */ }
  const dbg = read(path.join(ws, 'debug-log.md'));
  const listN = (d) => { try { return fs.readdirSync(d).filter((f) => !f.startsWith('.')).length; } catch { return 0; } };

  /* 验收记录 / 返工与修复工单 */
  const reviews = [];
  try {
    for (const f of fs.readdirSync(path.join(runDir, 'review')).filter((x) => x.endsWith('.json')).sort()) {
      const r = json(path.join(runDir, 'review', f));
      if (r) reviews.push({ round: r.round, verdict: r.verdict, at: r.at, reason: String(r.reason || '').replace(/\s+/g, ' ').slice(0, 160) });
    }
  } catch { /* 无验收记录 */ }
  const rw = json(path.join(ws, 'rework-order.json'));
  const rp = json(path.join(ws, 'repair-order.json'));
  /* 扩编工位（intake 的 expand.json）：开了哪些可选工位 */
  const ex = state.expand || {};
  const expanded = [];
  for (const k of ['fx', 'audio']) if (ex[k]) expanded.push(k);
  if (ex.tool) expanded.push('tool' + (ex.tool.card ? '（' + String(ex.tool.card).slice(-40) + '）' : ''));
  for (const m of ex.mods || []) if (m && m.id) expanded.push(m.id);

  /* 资产与资源对象 */
  let objects = [];
  try { objects = objectsOf(ws); } catch { objects = []; }
  const manifests = {};
  for (const [rel, tag] of [['assets/manifest.json', 'art'], ['assets/fx-manifest.json', 'fx'], ['assets/audio-manifest.json', 'audio'], ['assets/tool-manifest.json', 'tool']]) {
    const m = json(path.join(ws, rel)) || json(path.join(ws, 'assets/tool/manifest.json'));   /* 工具师清单两处都认（同 steps.mjs toolManifestOk） */
    if (m) manifests[tag] = (Array.isArray(m.assets) ? m.assets.length : 0);
  }

  const steps = Object.entries(st).map(([id, s]) => ({
    id, name: ((flow && flow.steps || []).find((x) => x.id === id) || {}).name || id,
    bot: ((flow && flow.bots || []).find((b) => b.id === s.bot) || {}).name || s.bot || '',
    state: s.state || '', attempts: s.attempt || 0, engine: s.engine || '',
    started: s.started_at || '', finished: s.finished_at || '',
    seconds: s.started_at && s.finished_at ? Math.max(0, Math.round((new Date(s.finished_at) - new Date(s.started_at)) / 1000)) : null,
    retries: retryOf[id] || 0, error: s.error ? String(s.error).replace(/\s+/g, ' ').slice(0, 140) : '',
  })).filter((s) => s.state);

  const facts = {
    run: state.run_id || path.basename(runDir), title: state.title || run.title || '', app: state.app || path.basename(path.dirname(runDir)).replace(/-RUN-.*$/, ''),
    archive: path.relative(path.resolve(runDir, '..', '..', '..'), runDir).split(path.sep).join('/'),   /* runDir 上三级=项目根 */
    status: state.status || '', verdict: state.verdict || '', round: state.round || 1,
    started: state.started_at || run.created || '', finished: state.finished_at || '',
    template: run.template_name || run.template || '', difficulty: state.params?.difficulty || run.difficulty || '',
    inputs: { ref_game: run.ref_game || '', ref_art: run.ref_art || '', note: run.note || '' },
    flow: flow ? { version: flow.version || '', steps: (flow.steps || []).length, bots: (flow.bots || []).length } : null,
    steps,
    retries, repairs: state.repair_count || 0, expanded,
    work: state.usage?.tokens ? { traces: state.usage.tokens.total?.traces ?? 0, model_steps: state.usage.tokens.total?.steps ?? 0, tool_calls: state.usage.tokens.total?.tools ?? 0,
      minutes: Math.round((state.usage.tokens.total?.durationMs || 0) / 60000), brief_chars: state.usage.tokens.brief_chars || 0,
      tokens: state.usage.tokens.available ? '有' : '拿不到（管家账本对本机大脑不报数）',
      by_step: Object.fromEntries(Object.entries(state.usage.tokens.by || {}).map(([k, v]) => [k, { traces: v.traces, steps: v.steps, tools: v.tools, minutes: Math.round(v.durationMs / 60000) }])) }
      : null,
    usage: state.usage?.final ? { cards: state.usage.final.cards, skills: state.usage.final.skills, gaps: (state.usage.final.gaps || []).map((g) => g.where + ' ' + (g.entry || '') + ' ' + g.slot).map((s) => s.trim()), gdd_pick_column: !!state.usage.gdd_pick_column }
      : null,
    tuning: { turns_me: chat.me, understand: chat.understand, changes: chat.changes, changed_ok: chat.changed_ok, debug_log_lines: dbg ? dbg.split('\n').filter((l) => l.startsWith('- [')).length : 0,
      frames: listN(path.join(pgDir, 'frames')), picks: listN(path.join(pgDir, 'picks')) },
    reviews,
    rework: rw && (rw.redo || rw.params || rw.gddPatch) ? { redo: rw.redo || [], note: String(rw.note || '').slice(0, 160) } : null,
    repair: rp ? { action: rp.action || '', targets: rp.targets || [], note: String(rp.note || '').slice(0, 160) } : null,
    products: { game_html_kb: kb(path.join(ws, 'output', 'game.html')), asset_files: countFiles(path.join(ws, 'assets')), manifests, resource_objects: objects.map((o) => o.name),
      docs: ['contract', 'gdd', 'pick', 'autoplay-report', 'scene-map.json', 'structure.json'].filter((d) => fs.existsSync(path.join(ws, 'docs', d.endsWith('.json') ? d : d + '.md'))) },
    generated: new Date().toISOString(), note: '脚本自动生成（零 AI）。v1.2.0（2026-11-23）之前的 Run 没有 work/usage 两账。',
  };
  for (const k of ['inputs', 'work', 'usage', 'rework', 'repair', 'flow']) if (facts[k] && typeof facts[k] === 'object' && !Array.isArray(facts[k]) && !Object.keys(facts[k]).length) facts[k] = null;
  return facts;
}

/** 小 YAML 写出（本模块够用）：字符串默认裸写；含冒号/井号/引号/首尾空格/看起来像数字布尔的加引号 */
export function toYaml(obj, indent = 0) {
  const pad = '  '.repeat(indent);
  if (obj === null || obj === undefined) return pad + '""';
  if (Array.isArray(obj)) {
    if (!obj.length) return pad + '[]';
    /* 对象项写成块式（- k: v 换行缩进），标量项一行 */
    return obj.map((v) => {
      if (!(v && typeof v === 'object')) return pad + '- ' + scalar(v);
      const lines = toYaml(v, 0).split('\n');
      return pad + '- ' + lines[0] + (lines.length > 1 ? '\n' + lines.slice(1).map((l) => pad + '  ' + l).join('\n') : '');
    }).join('\n');
  }
  if (typeof obj === 'object') {
    return Object.entries(obj).map(([k, v]) => {
      if (v === null || v === undefined || v === '') return pad + k + ': ""';
      if (Array.isArray(v) || typeof v === 'object') return pad + k + ':\n' + toYaml(v, indent + 1);
      return pad + k + ': ' + scalar(v);
    }).join('\n');
  }
  return pad + scalar(obj);
}
const scalar = (v) => {
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  const s = String(v);
  if (/[:#"'{}\[\]&*!|>%@`]/.test(s) || /^\s|\s$/.test(s) || /^[\d.+-]|^(true|false|null|~)$/i.test(s) || /: /.test(s)) return JSON.stringify(s);
  return s;
};

/** 经验库里的实例夹：Develop/Experience/<app>/<RUN>/ */
export function expDir(root, appId, runId) { return path.join(root, 'Develop/Experience', appId, runId); }

/** 落盘 → 路径（写不出返回 null，不阻塞产线）。appId 可显式指定（旧 Run 档案里的 app 还是改名前的旧名时用它归位） */
export function writeFacts(runDir, root, appId) {
  const f = buildFacts(runDir);
  const dir = expDir(root, appId || f.app || 'minigame-develop-flow', f.run);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, '事实单.yaml');
  fs.writeFileSync(p, '# 事实单 · ' + f.run + '（脚本自动生成 · 零 AI · 可复核；认知层见同夹 总结.md）\n' + toYaml(f) + '\n');
  return p;
}
