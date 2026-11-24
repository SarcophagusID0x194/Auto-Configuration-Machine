#!/usr/bin/env node
/** 美术官（artist）· 板载 worker：按 GDD 美术清单确定性生成像素资产（png + manifest）
 *  同参数同图（无随机）：主题调色板驱动，资产名即契约（coder/packer 按名取图）。 */
import fs from 'node:fs';
import path from 'node:path';
import { assetList, makeAssets, sha256, writeFiles } from './_lib.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const stageDir = path.resolve(arg('stage') || '.');
const runDir = path.resolve(arg('run') || stageDir + '/../..');
const meta = parseFlatYaml(path.join(runDir, 'run.yaml'));

/* 「无设定」模板/主题需要 AI 通道（2026-11-18）：板载色板与资产清单按具体模板/主题驱动——明确拒单，不产出坏资产 */
if ((meta.genre || '') === 'none' || (meta.theme || '') === '无设定') {
  console.error('[artist] 板载保底不含「无设定」模板/主题（' + (meta.genre || '?') + ' / ' + (meta.theme || '?') + '）——请把美术官绑定到 OpenMausBot，或改用具体模板与主题');
  process.exit(2);
}

const assets = makeAssets({ genre: meta.genre || 'snake', theme: meta.theme || '墨绿' });
const manifest = {
  theme: meta.theme || '墨绿', genre: meta.genre || 'snake',
  assets: assetList(meta.genre || 'snake').map(([name, w, h]) => ({ name, w, h, sha256: sha256(assets[name]), bytes: assets[name].length })),
};
const files = { 'assets/manifest.json': JSON.stringify(manifest, null, 2) + '\n', 'result.md': ['## 美术官 · 交付说明', '', ...manifest.assets.map((a) => '- `' + a.name + '` ' + a.w + '×' + a.h + ' · ' + a.bytes + ' B · ' + a.sha256), '', '主题：' + manifest.theme + '（调色板驱动，可复现）', ''].join('\n') };
for (const [name, buf] of Object.entries(assets)) files['assets/' + name] = buf;
writeFiles(process.cwd(), files);
console.log('[artist] 资产完成：' + manifest.assets.length + ' 件 → assets/');

function parseFlatYaml(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m && !line.startsWith('#')) out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}
