#!/usr/bin/env node
/** 发布官（publisher）· 板载 worker：终验归档 → output/final/（manifest + 归档包 + 报告发布段） */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sha256 } from './_lib.mjs';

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
fs.appendFileSync(path.join(outDir, 'report.md'), [
  '## 发布（第 ' + (state.round || 1) + ' 轮验收通过）', '',
  '- 归档：`final/' + zipName + '` ' + (zip.length / 1024).toFixed(1) + ' KB · sha256 ' + sha256(zip), '- 清单：`final/manifest.json`（产物三件 + 校验和 + 编制）',
  '- 发布版：`final/game.html`（不带调试层的干净成品，' + (fs.statSync(path.join(finalDir, 'game.html')).size / 1024).toFixed(1) + ' KB）', ''].join('\n'));
fs.writeFileSync(path.join(stageDir, 'result.md'), '## 发布官 · 交付说明\n\n- output/final/{manifest.json, ' + zipName + '}\n- report.md 追加发布段\n');
console.log('[publisher] 发布完成：final/' + zipName + ' + final/game.html 发布版（rounds=' + manifest.rounds + '）');

function parseFlatYaml(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m && !line.startsWith('#')) out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}
