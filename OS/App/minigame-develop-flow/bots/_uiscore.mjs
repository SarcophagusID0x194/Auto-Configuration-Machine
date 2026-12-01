/* 对照环打分器（2026-11-27 追加 · GameUIAgent 反思控制器口径）：「左参考｜右成品」并排图 → 板载零 token 打分。
   五维（<GameUIAgent 五维的落地版>）：①色板贴近（成品主色 vs 参考主色的最近邻占比加权距离）
   ②明暗结构（亮度均值/标准差偏差）③细节密度（边缘密度比）④饱和度偏差 ⑤色相分布重合（12 格直方图交）。
   规则三条：**只出数字与人话解读，不拦截**（拦截在对照环流程里由「只接受变好」规则做）；
   **整页渲染后才打分**（GameUIAgent 渲染-评估保真原则：半成品截图会放大结构缺陷误判——调用方保证）；
   每轮分数落 docs/compare/score-<轮>.json，反思环只接受总分不降的一轮。
   模块：scoreFrames(refMeasure, gameMeasure) → { total, dims{}, words[] }；CLI：对 refs 图 + live 帧各量一遍再打分。 */
import fs from 'node:fs';
import path from 'node:path';
import { decodePng, measure } from './_eyes.mjs';

const HEX = /^#([0-9a-f]{6})$/i;
const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(1 + i, 3 + i), 16));

/** 主色板序列的最近邻加权距离（0~1，越小越像）：成品每色到参考序列的最近距离 × 成品占比求和 */
function paletteDist(refPal, gamePal) {
  if (!refPal?.length || !gamePal?.length) return null;
  const R = refPal.filter((p) => HEX.test(p.hex)).map((p) => ({ rgb: rgb(p.hex), share: parseFloat(String(p.share || 0)) || 0 }));
  if (!R.length) return null;
  let sum = 0, wsum = 0;
  for (const g of gamePal) {
    if (!HEX.test(g.hex)) continue;
    const gr = rgb(g.hex), gs = parseFloat(String(g.share || 0)) || 0;
    let best = Infinity;
    for (const r of R) {
      const d = Math.sqrt((gr[0] - r.rgb[0]) ** 2 + (gr[1] - r.rgb[1]) ** 2 + (gr[2] - r.rgb[2]) ** 2) / 441.7;
      if (d < best) best = d;
    }
    sum += best * gs; wsum += gs;
  }
  return wsum ? sum / wsum : null;
}

/** 12 格色相直方图交（0~1，越大越像） */
function hueOverlap(refImg, gameImg) {
  const hist = (img) => {
    const b = new Array(12).fill(0); let n = 0;
    const { w, h, data } = img;
    for (let i = 0; i < data.length; i += 64) {
      if (data[i + 3] < 16) continue;
      const r = data[i] / 255, g = data[i + 1] / 255, bl = data[i + 2] / 255;
      const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), d = mx - mn;
      if (d < 0.05 || mx < 0.12) continue;   /* 近灰/近黑不入色相（另由 luma/sat 维覆盖） */
      let hh;
      if (mx === r) hh = ((g - bl) / d) % 6; else if (mx === g) hh = (bl - r) / d + 2; else hh = (r - g) / d + 4;
      hh = Math.round(hh * 60); if (hh < 0) hh += 360;
      b[Math.min(11, Math.floor(hh / 30))]++; n++;
    }
    return { b, n };
  };
  const A = hist(refImg), B = hist(gameImg);
  if (!A.n || !B.n) return null;
  let inter = 0;
  for (let i = 0; i < 12; i++) inter += Math.min(A.b[i] / A.n, B.b[i] / B.n);
  return inter;
}

/** 主入口：量数（measure() 输出，含 dominant）+ 可选解码图（色相直方图用）→ 五维分 + 总分 */
export function scoreFrames(refM, gameM, refImg, gameImg) {
  const dims = {}, words = [];
  const rel = (a, b) => (Math.max(a, b) ? Math.abs(a - b) / Math.max(a, b) : 0);
  /* ①色板贴近（measure().dominant 的 hex 已带 # —— 020 夜实录：再拼 '#' 会变 ##→NaN→恒 0 分） */
  const pd = paletteDist(refM.dominant?.map((s) => ({ hex: s.split(' ')[0], share: s.split(' ')[1] })), gameM.dominant?.map((s) => ({ hex: s.split(' ')[0], share: s.split(' ')[1] })));
  dims.palette = pd == null ? null : Math.max(0, 100 - pd * 220);   /* 距离 0→100 分，0.45 距离≈0 分 */
  /* ②明暗结构 */
  const lumaPen = rel(refM.luma || 0, gameM.luma || 0) * 100, sdPen = rel(refM.luma_sd || 1, gameM.luma_sd || 1) * 60;
  dims.luma = Math.max(0, 100 - lumaPen - sdPen);
  /* ③细节密度 */
  dims.detail = refM.edge ? Math.max(0, 100 - rel(refM.edge, gameM.edge) * 100) : null;
  /* ④饱和度 */
  dims.sat = (refM.sat_mean != null && gameM.sat_mean != null) ? Math.max(0, 100 - rel(refM.sat_mean, gameM.sat_mean) * 120) : null;
  /* ⑤色相分布 */
  const ho = (refImg && gameImg) ? hueOverlap(refImg, gameImg) : null;
  dims.hue = ho == null ? null : Math.round(ho * 100);
  const got = Object.values(dims).filter((v) => v != null);
  const total = got.length ? Math.round(got.reduce((a, b) => a + b, 0) / got.length) : null;
  /* 人话解读（给对照环的「差在哪」排序） */
  const name = { palette: '色板贴近', luma: '明暗结构', detail: '细节密度', sat: '饱和度', hue: '色相分布' };
  for (const [k, v] of Object.entries(dims)) {
    if (v == null) continue;
    const w = v >= 85 ? '✓ ' + name[k] + ' ' + Math.round(v) : (v >= 70 ? '△ ' + name[k] + ' ' + Math.round(v) : '✗ ' + name[k] + ' ' + Math.round(v));
    words.push({ dim: k, score: Math.round(v), line: w });
  }
  words.sort((a, b) => a.score - b.score);   /* 最弱在前——反思环先修它 */
  return { total, dims: Object.fromEntries(Object.entries(dims).map(([k, v]) => [k, v == null ? null : Math.round(v)])), words };
}

/** CLI：refs 参考图 + 成品帧 → 打分 JSON 落 docs/compare/（板载/人工都能点） */
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
  const refP = arg('ref'), gameP = arg('game'), out = arg('out');
  if (!refP || !gameP) { console.error('usage: node bots/_uiscore.mjs --ref <参考图> --game <成品帧> [--out json]'); process.exit(1); }
  const refImg = decodePng(fs.readFileSync(refP)), gameImg = decodePng(fs.readFileSync(gameP));
  const r = scoreFrames(measure(refImg), measure(gameImg), refImg, gameImg);
  const j = JSON.stringify(r, null, 1);
  if (out) { fs.writeFileSync(out, j + '\n'); console.log('[uiscore] total ' + r.total + ' → ' + out); }
  else console.log(j);
}
