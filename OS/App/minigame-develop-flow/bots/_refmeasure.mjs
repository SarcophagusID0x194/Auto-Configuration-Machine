#!/usr/bin/env node
/* 读图量数（2026-11-27 · 厂长批「可以」）：参考图 → 机器量数（色板带色值占比 / 亮度分布 / 逐行亮度带）——
   「量不要回忆」的机器底座：界面设计师/AI 读锚图时，色值与占比全部引这份输出，不凭感觉报色。
   纯标准库（PNG 解码复用 _eyes.decodePng；JPG/WebP 交 ffmpeg 转临时 PNG 后量——本机 ffmpeg 已实测可用）。
   CLI：node bots/_refmeasure.mjs <图路径...> [--out <json>] ；模块：measureRefFile(path) → {palette, luma, rows} */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { decodePng, measure } from './_eyes.mjs';

/** 一张图 → 量数（非 PNG 先 ffmpeg 转 /tmp 临时 PNG；失败抛错由调用方留痕） */
export function measureRefFile(imgPath) {
  let png = imgPath;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'refm-'));
  try {
    if (!/\.png$/i.test(imgPath)) {
      png = path.join(tmp, 'conv.png');
      execSync('ffmpeg -v error -y -i ' + JSON.stringify(imgPath) + ' ' + JSON.stringify(png), { timeout: 30000, stdio: ['ignore', 'ignore', 'pipe'] });
    }
    const img = decodePng(fs.readFileSync(png));
    const m = measure(img);   /* palette/dominant/luma/luma_sd/sat_mean/edge ——整图统计 */
    /* 逐行亮度带（10 横带）：布局量测的辅助——顶栏/中央/底栏各自明暗，元素群落的锚 */
    const { w, h, data } = img;
    const rows = [];
    for (let b = 0; b < 10; b++) {
      let n = 0, sum = 0;
      for (let y = Math.floor(h * b / 10); y < Math.floor(h * (b + 1) / 10); y += 2) {
        for (let x = 0; x < w; x += 4) {
          const i = (y * w + x) * 4;
          if (data[i + 3] < 16) continue;
          n++; sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        }
      }
      rows.push(n ? Math.round(sum / n) : 0);
    }
    return { file: path.basename(imgPath), width: w, height: h, palette: m.dominant, luma: m.luma, luma_sd: m.luma_sd, sat_mean: m.sat_mean, edge: m.edge, rowBands: rows };
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 临时档 */ } }
}

/* CLI：量一张或多张，JSON 落盘或 stdout */
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const argv = process.argv.slice(2);
  const oi = argv.indexOf('--out');
  const out = oi > -1 ? argv.splice(oi, 2)[1] : null;
  const files = argv.filter((a) => !a.startsWith('--'));
  if (!files.length) { console.error('usage: node bots/_refmeasure.mjs <图路径...> [--out <json>]'); process.exit(1); }
  const results = [];
  for (const f of files) { try { results.push(measureRefFile(f)); } catch (e) { results.push({ file: path.basename(f), error: String(e?.message || e).slice(0, 120) }); } }
  const json = JSON.stringify(results.length === 1 ? results[0] : results, null, 1);
  if (out) { fs.writeFileSync(out, json + '\n'); console.log('[refmeasure] ' + results.length + ' 张 → ' + out); }
  else console.log(json);
}
