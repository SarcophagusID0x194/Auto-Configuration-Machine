#!/usr/bin/env node
/** 试玩员（autoplay）· 板载 worker：pack 后体检——零外链/配置/结构/manifest 对账 + 长眼睛量数（v1.2.0），出《体检报告》给厂长验收带账。
 *  零 npm 依赖纪律：静态项纯文件检查；长眼睛用本机已装 Chrome 的无头模式 + Node 内置 WebSocket（bots/_eyes.mjs）；硬门不过=exit 2（走故障裁决）。 */
import fs from 'node:fs';
import path from 'node:path';
import { eyes } from './_eyes.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const stageDir = path.resolve(arg('stage') || '.');
const runDir = path.resolve(arg('run') || stageDir + '/../..');
const ws = path.join(runDir, 'WorkSpace');

const gamePath = path.join(ws, 'output', 'game.html');
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const kb = (n) => (n / 1024).toFixed(1) + ' KB';

const hard = [];   /* 硬门：不过=产线失败 */
const soft = [];   /* 软观察：报告提示，不拦线 */
const rows = [];

/* ── 硬门 ── */
const game = read(gamePath);
if (!game) { hard.push('output/game.html 缺失（整合台未交付？）'); }
else {
  rows.push('| 产物 | game.html ' + kb(Buffer.byteLength(game)) + ' |');
  if (!game.includes('</html>')) hard.push('game.html 不完整（无 </html>）');
  if (!game.includes('GAME_CONFIG')) hard.push('缺 GAME_CONFIG 配置对象');
  if (game.includes('window.__ASSETS__ = null;')) hard.push('资产占位未注入（__ASSETS__ 仍为 null）');
  const ext = game.match(/(?:src|href)\s*=\s*["']https?:\/\/[^"']+["']/i);
  if (ext) hard.push('外链资源（宪法：单文件零外链）：' + ext[0].slice(0, 80));
  const fetchNet = game.match(/(?:fetch|XMLHttpRequest)[^;\n]{0,60}https?:\/\//i);
  if (fetchNet) hard.push('运行期网络请求：' + fetchNet[0].slice(0, 80));
  if (Buffer.byteLength(game) > 3 * 1024 * 1024) soft.push('体积 ' + kb(Buffer.byteLength(game)) + ' 超过 3MB 预算（大资产建议离屏烘焙）');
}

/* ── 软检查：结构清单 / manifest 对账 ── */
const sj = read(path.join(ws, 'docs', 'structure.json'));
if (sj) {
  try {
    const layers = (JSON.parse(sj).layers || []).filter((l) => l && Array.isArray(l.modules) && l.modules.length);
    rows.push('| 架构清单 | ' + layers.length + ' 层 · ' + layers.reduce((n, l) => n + l.modules.length, 0) + ' 模块 |');
    if (layers.length < 6) soft.push('structure.json 层覆盖 ' + layers.length + '/6（整合前已由程序岗把关，此处复核）');
  } catch { soft.push('structure.json 解析失败'); }
} else soft.push('structure.json 缺失');

const audit = (rel, label) => {
  const raw = read(path.join(ws, rel));
  if (!raw) return;   /* 不存在的 manifest 不追诉（该工位未扩编） */
  try {
    const list = JSON.parse(raw).assets || [];
    let miss = 0, objs = 0;
    for (const a of list) {
      if (!a || !a.file) { miss++; continue; }
      const p = path.join(ws, a.file);
      /* 资源对象（v1.2.0）：file=对象名，对账看它的夹——meta.yaml 在且生效文件在才算齐 */
      const om = path.join(ws, 'assets', a.file, 'meta.yaml');
      if (fs.existsSync(om)) {
        objs++;
        let ok = false;
        try {
          const meta = fs.readFileSync(om, 'utf8');
          const mo = (meta.match(/^out:\s*(.+)$/m) || [])[1];
          const od = path.join(ws, 'assets', a.file, 'out');
          ok = mo ? fs.existsSync(path.join(ws, 'assets', a.file, mo.trim())) : (fs.existsSync(od) && fs.readdirSync(od).filter((x) => !x.startsWith('.')).length === 1);
        } catch { /* 读不出=缺件 */ }
        if (!ok) { miss++; soft.push(label + ' 资源对象缺生效文件：' + a.file + '/（meta.out 或 out/）'); }
        continue;
      }
      /* 路径两种写法都认：相对工作区（assets/xx.png）或相对 assets/（美术官自写清单常写 <对象名>/out/draw.js——2026-11-23 验证单实录误报 14 件缺件） */
      const hit = [p, path.join(ws, 'assets', a.file)].find((x) => fs.existsSync(x));
      if (!hit) { miss++; soft.push(label + ' 对账缺件：' + a.file); }
    }
    const noTag = list.filter((a) => a && !a.source).length;
    rows.push('| ' + label + ' | ' + list.length + ' 件' + (objs ? '（资源对象 ' + objs + '）' : '') + ' · 缺件 ' + miss + ' · 缺来源标签 ' + noTag + ' |');
  } catch { soft.push(label + ' 解析失败'); }
};
audit('assets/manifest.json', '画面资产');
audit('assets/fx-manifest.json', '特效模块');
audit('assets/audio-manifest.json', '音频模块');

/* GDD 与契约在场性（给厂长的验收索引） */
for (const doc of ['docs/gdd.md', 'docs/contract.md', 'docs/LOG.md']) {
  rows.push('| ' + doc + ' | ' + (read(path.join(ws, doc)) ? '✓ 在场' : '— 缺失') + ' |');
}

/* ── 长眼睛（v1.2.0 · 2026-11-23 厂长拍板「产线长眼睛」）：真开无头浏览器截帧 + 脚本量数（零 token）。
   档位读 run.yaml 的 eyes：off 关 / measure 量数（默认）/ vision 看图（量数 + AI 看 ≤3 张——只有这档花 token）。
   量不到如实写「未量+原因」；任何失败都不拦线（软观察）——硬门仍然只有上面的静态项。 ── */
let eye = { mode: 'off', rows: [], soft: [], note: '未配置（按默认 measure）', frames: [], ai: '' };
try {
  const rm = {};
  for (const l of (read(path.join(runDir, 'run.yaml')) || '').split(/\r?\n/)) { const m2 = l.match(/^([\w-]+)\s*:\s*(.*)$/); if (m2 && !l.startsWith('#')) rm[m2[1]] = m2[2].trim(); }
  const mode = ['off', 'measure', 'vision'].includes(rm.eyes) ? rm.eyes : 'measure';
  eye = await eyes({ ws, gamePath, contract: read(path.join(ws, 'docs', 'contract.md')) || '', mode, runId: path.basename(runDir) });
  for (const r of eye.rows) rows.push(r);
  for (const s of eye.soft) soft.push(s);
} catch (e) { soft.push('长眼睛异常（不拦线）：' + String((e && e.message) || e).slice(0, 160)); }

/* ── 报告落盘（交付契约）── */
const pass = !hard.length;
const report = [
  '# 试玩体检报告 · ' + path.basename(runDir), '',
  '> 试玩员（板载 · 零依赖）。静态体检之外，v1.2.0 起带「长眼睛」：真开无头浏览器截帧、脚本量数（档位 eyes=' + eye.mode + '，本次：' + eye.note + '）。帧率与判负可达性仍未验证。', '',
  '## 结论：' + (pass ? '✅ 通过——硬门全过，可交人工验收' : '❌ 未过——' + hard.length + ' 条硬门拦截'), '',
  '## 硬门（不过=产线失败）', ...(hard.length ? hard.map((h) => '- ❌ ' + h) : ['- ✅ 零外链 / 配置对象 / 资产注入 / 文档完整 全过']), '',
  '## 检查明细', '', '| 项 | 结果 |', '|---|---|', ...rows, '',
  ...(eye.frames.length ? ['截帧（验收时可打开对照）：', ...eye.frames.map((p) => '- `' + p + '`'), ''] : []),
  ...(eye.ai ? ['## AI 看图（vision 档 · 每单 ≤3 张）', '', eye.ai, ''] : []),
  '## 软观察（不拦线，供验收参考）', ...(soft.length ? soft.map((s) => '- ⚠️ ' + s) : ['- 无']), '',
  '## 未验证项（如实列出 · 吸收 ohmygame game-playtest 协议：静默不等于通过）', '',
  '本报告是**静态体检**，以下维度未经真实运行验证，验收时请以人工试玩为准：', '',
  '| 维度 | 状态 |', '|---|---|',
  '| 核心循环可达（进入→游玩→判负/重开） | 未验证——需真开游戏 |', '| 数值/难度符合 GDD 曲线 | 未验证 |',
  '| 手感（输入响应/判定宽容度） | 未验证 |', '| 特效/音效触发时机 | 未验证 |',
  '| 长时运行稳定性（内存/掉帧） | 未验证 |', '',
].join('\n');
fs.mkdirSync(path.join(ws, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ws, 'docs', 'autoplay-report.md'), report);
fs.writeFileSync(path.join(stageDir, 'result.md'), '## 试玩员 · 交付说明\n\n- docs/autoplay-report.md · 结论 ' + (pass ? '通过' : '拦截') + (soft.length ? ' · 软观察 ' + soft.length + ' 条' : '') + '\n');
console.log('[autoplay] 体检完成：' + (pass ? '通过' : '拦截 ' + hard.length + ' 条'));
process.exit(pass ? 0 : 2);
