#!/usr/bin/env node
/** 首席程序（coder）· 板载 worker：按 GDD 参数从玩法模板生成 src/（自包含可运行的 index.html）
 *  模板即工艺：templates/<genre>/{index.html, game.js}；参数经 __GAME_CONFIG__ 注入，美术资产位留 __ASSETS__。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameConfig, writeFiles } from './_lib.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const stageDir = path.resolve(arg('stage') || '.');
const runDir = path.resolve(arg('run') || stageDir + '/../..');
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const meta = parseFlatYaml(path.join(runDir, 'run.yaml'));

const cfg = gameConfig(meta);
const genre = meta.genre || 'snake';
const tplDir = path.join(APP, 'templates', genre);
if (genre === 'none' || !fs.existsSync(tplDir)) {
  console.error('[coder] 模板 ' + genre + ' 不可用——「无设定」仅支持 AI 引擎：请把首席程序绑定到 OpenMausBot（板载保底不含自由玩法）');
  process.exit(2);
}
const html = fs.readFileSync(path.join(tplDir, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(tplDir, 'game.js'), 'utf8');
const final = html
  .replace(/__TITLE__/g, cfg.title)
  .replace('__GAME_CONFIG__', JSON.stringify(cfg))
  .replace('window.__ASSETS__ = __ASSETS__;', 'window.__ASSETS__ = null;')
  .replace('/*__GAME_JS__*/', () => js);

writeFiles(process.cwd(), {
  'src/index.html': final,
  'src/game.js': js,
  'result.md': ['## 首席程序 · 交付说明', '', '- 产物：`src/index.html`（' + (final.length / 1024).toFixed(1) + ' KB 自包含）+ `src/game.js` 源码', '- 模板：' + genre + ' · 配置：speed=' + cfg.speed + 'ms grid=' + cfg.grid + 'px', '- 美术：资产位已预留（`window.__ASSETS__`），整合台负责注入', ''].join('\n'),
});
if (!final.includes('</html>')) { console.error('[coder] 模板注入异常：index.html 不完整'); process.exit(2); }
console.log('[coder] 构建完成：' + genre + ' → src/index.html（' + (final.length / 1024).toFixed(1) + ' KB）');

function parseFlatYaml(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m && !line.startsWith('#')) out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}
