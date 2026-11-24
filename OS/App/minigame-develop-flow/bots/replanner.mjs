#!/usr/bin/env node
/** 优化策划（replanner）· 板载兜底 worker：读最新驳回记录 → 产出 rework-order.json 返工工单。
 *  板载无大脑，兜底裁决=保守路线：参数微调 + 全量 redo（精细范围裁决走管家侧优化策划）。
 *  runner 按工单执行：params 回灌、只重置 redo 点名岗位（+整合/验收必重走）。 */
import fs from 'node:fs';
import path from 'node:path';
import { reviseParams, writeFiles } from './_lib.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const stageDir = path.resolve(arg('stage') || '.');
const runDir = path.resolve(arg('run') || stageDir + '/../..');
const meta = parseFlatYaml(path.join(runDir, 'run.yaml'));

/* 最新驳回记录：review/<轮>-reject.json（{round, verdict, reason, at}） */
const reviewDir = path.join(runDir, 'review');
const rejects = fs.readdirSync(reviewDir).filter((f) => f.endsWith('-reject.json')).sort();
if (!rejects.length) { console.error('[replanner] 没有驳回记录，无事可做'); process.exit(2); }
const last = JSON.parse(fs.readFileSync(path.join(reviewDir, rejects[rejects.length - 1]), 'utf8'));

const params = { title: meta.title, genre: meta.genre, difficulty: meta.difficulty, theme: meta.theme, grid: Number(meta.grid || 0) || undefined };
const revised = reviseParams(params, last.reason || '');
const order = { redo: ['code', 'art'], params: revised, note: revised.revision_note + '（板载兜底裁决：范围无法精细判断，全量重做）' };
writeFiles(process.cwd(), {
  'rework-order.json': JSON.stringify(order, null, 2) + '\n',
  'patch.md': ['## 优化策划 · 返工裁决（第 ' + last.round + ' 轮驳回）', '', '- 驳回原因：' + (last.reason || '（未填写）'), '- 裁决：' + order.note, '- 分配：重做 ' + order.redo.join(' + ') + ' → 整合 → 再提验收', ''].join('\n'),
});
console.log('[replanner] 返工工单就绪：' + order.note);

function parseFlatYaml(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m && !line.startsWith('#')) out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}
