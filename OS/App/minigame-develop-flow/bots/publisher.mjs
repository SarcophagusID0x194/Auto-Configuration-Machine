#!/usr/bin/env node
/** 发布官（publisher）· 板载 worker：终验归档 → output/final/（manifest + 归档包 + 报告发布段） */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sha256 } from './_lib.mjs';
import { wrapUp } from './_stash.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const stageDir = path.resolve(arg('stage') || '.');
const runDir = path.resolve(arg('run') || stageDir + '/../..');
const meta = parseFlatYaml(path.join(runDir, 'run.yaml'));
const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
/* 工作空间双布局（2026-11-17）：新=output 在 WorkSpace/ 内；旧=Run 根 output/ */
const outDir = fs.existsSync(path.join(runDir, 'WorkSpace', 'output')) ? path.join(runDir, 'WorkSpace', 'output') : path.join(runDir, 'output');
const finalDir = path.join(outDir, 'final');

/* 终验：上游交付必须齐（game.html / build.zip / report.md） */
for (const f of ['game.html', 'build.zip', 'report.md']) {
  if (!fs.existsSync(path.join(outDir, f))) { console.error('[publisher] 缺终验件：output/' + f); process.exit(2); }
}
fs.mkdirSync(finalDir, { recursive: true });
/* 发布版（2026-11-23 厂长拍板「辅助系统发布的时候可以关闭」）：验收用的是调试版（带调改台钩子 + 对象扩展槽）；
   归档的成品重新出一遍干净版 final/game.html——调试层整段不注入，游戏代码里的调试模块随构建开关甩掉。出不来=本步不通过（不拿调试版凑数） */
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = spawnSync(process.execPath, [path.join(appDir, 'bots', 'packer.mjs'), '--stage', stageDir, '--run', runDir, '--release', '--out', path.join(finalDir, 'game.html')], { encoding: 'utf8', timeout: 300000 });
if (rel.status !== 0 || !fs.existsSync(path.join(finalDir, 'game.html'))) { console.error('[publisher] 发布版打包失败：' + String(rel.stderr || rel.stdout || rel.error).split('\n').slice(-4).join(' | ')); process.exit(2); }
const zip = fs.readFileSync(path.join(outDir, 'build.zip'));
const zipName = (meta.id || 'run') + '.zip';
fs.writeFileSync(path.join(finalDir, zipName), zip);

const manifest = {
  run: meta.id, title: meta.title, template: meta.template_name, genre: meta.genre,
  difficulty: state.params?.difficulty || meta.difficulty, theme: state.params?.theme || meta.theme,
  published_at: new Date().toISOString(), rounds: state.round || 1,
  bots: Object.values(state.bots || {}).length,
  artifacts: ['game.html', 'build.zip', 'report.md'].map((f) => { const b = fs.readFileSync(path.join(outDir, f)); return { name: f, bytes: b.length, sha256: sha256(b) }; }),
  release: { name: 'final/game.html', note: '发布版=不带调试层（调改台钩子/对象扩展槽）的干净成品', bytes: fs.statSync(path.join(finalDir, 'game.html')).size, sha256: sha256(fs.readFileSync(path.join(finalDir, 'game.html'))) },
};
fs.writeFileSync(path.join(finalDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
/* 与参考差异清单（2026-11-27 二期 §十E · 画面真值线）：确定性汇编——素材对账/量数偏差/对照图/spec 缺口。
   禁写「与参考一致」（video-to-game 硬规则：交付说明必须诚实列差异） */
try {
  const wsDocs = path.join(outDir, '..', 'docs');
  const cmpDir = path.join(wsDocs, 'compare');
  const pairs = fs.existsSync(cmpDir) ? fs.readdirSync(cmpDir).filter((f) => /\.(jpg|png)$/.test(f)) : [];
  const rep = (() => { try { return fs.readFileSync(path.join(wsDocs, 'autoplay-report.md'), 'utf8'); } catch { return ''; } })();
  const grab = (re2) => (rep.match(re2) || [])[1] || '';
  const reconLine = grab(/^\| 素材对账 \| (.+) \|$/m) || '（体检报告无此行）';
  const deltaLine = grab(/^\| 量数偏差（参考→成品） \| (.+) \|$/m) || '';
  let gaps = 0;
  try { gaps = (JSON.stringify(JSON.parse(fs.readFileSync(path.join(wsDocs, 'spec.json'), 'utf8'))).match(/"gap"/g) || []).length; } catch { /* 无 spec.json */ }
  const diff = ['# 与参考差异清单 · ' + meta.id, '',
    '> 板载确定性汇编。**本清单不许出现「与参考一致」**——像不像，看图与数说话。', '',
    '## 素材对账', '', '- ' + reconLine, '',
    ...(deltaLine ? ['## 量数偏差（参考→成品）', '', '- ' + deltaLine, ''] : []),
    '## 对照图与录像', '',
    ...(pairs.length ? pairs.map((f) => '- docs/compare/' + f) : ['- （无对照图——参考帧缺；三期进场体检接上后自动生成）']),
    ...(gaps ? ['', '## 参数表缺口', '', '- spec.json 有 ' + gaps + ' 处 "gap"（如实未读出——验收时人工补判）'] : []), ''].join('\n');
  fs.writeFileSync(path.join(finalDir, '与参考差异.md'), diff);
} catch (e) { console.error('[publisher] 差异清单汇编失败（不影响发布）：' + (e && e.message ? e.message : e)); }
fs.appendFileSync(path.join(outDir, 'report.md'), [
  '## 发布（第 ' + (state.round || 1) + ' 轮验收通过）', '',
  '- 归档：`final/' + zipName + '` ' + (zip.length / 1024).toFixed(1) + ' KB · sha256 ' + sha256(zip), '- 清单：`final/manifest.json`（产物三件 + 校验和 + 编制）',
  '- 发布版：`final/game.html`（不带调试层的干净成品，' + (fs.statSync(path.join(finalDir, 'game.html')).size / 1024).toFixed(1) + ' KB）', ''].join('\n'));
/* 收档（2026-11-25 厂长当晚认的）：入库候选清单 + 转正核算。只核算、只写本单 output/；出错不影响发布 */
try {
  const w = wrapUp({ runDir, outDir, round: state.round || 1, runId: meta.id || 'run', root: path.resolve(appDir, '..', '..', '..') });
  fs.appendFileSync(path.join(outDir, 'report.md'), w.report + '\n');
  console.log('[publisher] ' + w.line);
} catch (err) { console.error('[publisher] 收档出错（不影响发布）：' + (err && err.message ? err.message : err)); }
fs.writeFileSync(path.join(stageDir, 'result.md'), '## 发布官 · 交付说明\n\n- output/final/{manifest.json, ' + zipName + '}\n- report.md 追加发布段\n- 收档两份：入库候选.md、转正核算.md（只核算，不改库）\n');
console.log('[publisher] 发布完成：final/' + zipName + ' + final/game.html 发布版（rounds=' + manifest.rounds + '）');

function parseFlatYaml(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m && !line.startsWith('#')) out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}
