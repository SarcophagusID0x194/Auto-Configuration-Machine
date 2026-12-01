#!/usr/bin/env node
/* 任务书快照（brief-snapshot · 2026-11-27 C 组 · 厂长批准）：对固定 Run 数据生成全部任务书——
   「任务书的回归测试」promptfoo 思路极简版（零依赖）：改 brief.mjs 前后各拍一次 + `diff -r 快照A 快照B`，
   生成结果变化一目了然（该变的变、不该变的没变），再上线。
   用法：node brief-snapshot.mjs --run <runDir> --out <snapshotDir> [--steps code,art,...]（默认全部） */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { parseFlow, parseFlat } from './runner/yamlmini.mjs';
import { briefFor } from './runner/brief.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const runDir = path.resolve(arg('run') || '.');
const outDir = path.resolve(arg('out') || path.join(os.tmpdir(), 'brief-snap-' + Date.now()));
const only = (arg('steps') || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!fs.existsSync(runDir + '/state.json')) { console.error('✗ run 目录不对：' + runDir); process.exit(1); }

/* ctx 装配：与 runner.mjs 同源（只读快照，不跑主循环、不写 state） */
const APP = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(APP, '..', '..', '..');
const S = (p) => path.join(runDir, p);
const WS = S('WorkSpace');
const wsOf = (p) => path.join(WS, p);
const flow = parseFlow(fs.readFileSync(S('flow.yaml'), 'utf8'));
const meta = parseFlat(S('run.yaml'));
const state = JSON.parse(fs.readFileSync(S('state.json'), 'utf8'));
const bindings = JSON.parse(fs.readFileSync(S('bindings.json'), 'utf8'));
try { state.expand = JSON.parse(fs.readFileSync(path.join(WS, 'docs/expand.json'), 'utf8')); } catch { state.expand = state.expand || {}; }
const BOT = Object.fromEntries(flow.bots.map((b) => [b.id, b]));
const STEP = Object.fromEntries(flow.steps.map((s) => [s.id, s]));
const assetCards = parseFlat(path.join(APP, 'APP.yaml')).assetCards || '';
const skillLibs = parseFlat(path.join(APP, 'APP.yaml')).skillLibs || '';
const ctx = { runDir, APP, ROOT, S, WS, wsOf, flow, meta, state, bindings, BOT, STEP, assetCards, skillLibs };

fs.mkdirSync(outDir, { recursive: true });
let total = 0, count = 0, failed = [];
for (const step of flow.steps) {
  if (step.mode === 'human') continue;
  if (only.length && !only.includes(step.id)) continue;
  try {
    const brief = briefFor(ctx, step);
    const f = path.join(outDir, step.id + '.md');
    fs.writeFileSync(f, brief);
    total += Buffer.byteLength(brief);
    count++;
    console.log((Buffer.byteLength(brief) / 1024).toFixed(1).padStart(7) + 'KB  ' + step.id);
  } catch (e) { failed.push(step.id + '：' + String(e.message || e).slice(0, 100)); }
}
console.log('── 共 ' + count + ' 份 · ' + (total / 1024).toFixed(1) + 'KB → ' + outDir);
if (failed.length) { console.log('✗ 生成失败 ' + failed.length + ' 份：\n  ' + failed.join('\n  ')); process.exit(1); }
console.log('对比：diff -r <旧快照> ' + outDir);
