#!/usr/bin/env node
/**
 * server.mjs —— 像素图完美化·独立工具包本地服务（零 npm 依赖，node:http）
 * ============================================================================
 * 只绑 127.0.0.1（不暴露局域网）；端口 8790 起被占自动 +1；起来后自动开浏览器。
 * 路由：
 *   GET  /              → 操作页（app/ui.html，每次读盘不缓存，改完刷新即见）
 *   GET  /api/health    → { ok:true }（探活）
 *   GET  /samples/<名>  → 示例图（只认 .png，防穿越）
 *   POST /api/process   → 处理。请求 { files:[{name,data(base64)}], palette?:{name,data}, params:{size,colors,scale,alpha} }
 *                         内存直调 run.mjs 算法（不落临时文件），产物另存 output/run-<时间戳>/ 兜底 + 回 base64 给页面预览/下载。
 * 产物命名与 CLI 一致：<名>-perfect.png；同请求重名自动 -2/-3。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decodePng, encodePng, perfectImage } from './run.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); // 包根
const PORT0 = 8790;
const MAX_BODY = 64 * 1024 * 1024; // 64MB（约 20 张 4K 图的 base64 量）
const MIME = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8' };

const json = (res, code, obj) => {
  const buf = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
  res.end(buf);
};

/** 读调色板图 → 不透明色集（与 CLI 的 paletteFromFile PNG 分支同逻辑） */
function paletteFromPng(buf) {
  const { rgba } = decodePng(buf);
  const seen = new Map();
  for (let j = 0; j < rgba.length; j += 4) {
    if (rgba[j + 3] < 255) continue; // 半透明不进调色板（完美像素=实色）
    seen.set(`${rgba[j]},${rgba[j + 1]},${rgba[j + 2]}`, [rgba[j], rgba[j + 1], rgba[j + 2]]);
  }
  if (!seen.size) throw new Error('调色板 PNG 里没有不透明色');
  return [...seen.values()].slice(0, 256);
}

/** 参数归一（与 manifest 默认对齐：size auto / colors 128 / scale '1' / alpha 128；空串/非数=默认，显式 0 才是「不量化」） */
function normParams(p = {}) {
  const num = (v, d) => { const s = String(v ?? '').trim(); if (s === '') return d; const n = Number(s); return Number.isFinite(n) ? n : d; };
  return {
    size: p.size == null || String(p.size).trim() === '' ? 'auto' : String(p.size).trim(),
    colors: num(p.colors, 128),
    scale: p.scale == null || String(p.scale).trim() === '' ? '1' : String(p.scale).trim(),
    alpha: num(p.alpha, 128),
  };
}

/** 处理一批：全内存；产物写 output/run-<ts>/ 兜底；返回报告 + base64 */
function processBatch(body) {
  const files = Array.isArray(body.files) ? body.files : [];
  if (!files.length) throw new Error('没有待处理文件');
  const params = normParams(body.params);
  const opt = { ...params };
  if (body.palette?.data) opt.palette = paletteFromPng(Buffer.from(body.palette.data, 'base64'));
  const ts = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const outDir = path.join(ROOT, 'output', `run-${ts.getMonth() + 1}${pad(ts.getDate())}-${pad(ts.getHours())}${pad(ts.getMinutes())}${pad(ts.getSeconds())}`);
  fs.mkdirSync(outDir, { recursive: true });

  const report = { tool: 'pixel-perfect@1', params, outputs: [], failures: [], summary: { total: files.length, ok: 0, failed: 0 } };
  const payload = []; // { name, base64 }（产物，供页面预览/下载）
  const used = new Map(); // 重名防覆盖：a.png, a-2.png
  for (const f of files) {
    const t0 = Date.now();
    const name = path.basename(String(f.name || '图.png')).replace(/[\\/:*?"<>|]/g, '_') || '图.png';
    try {
      const img = decodePng(Buffer.from(String(f.data || ''), 'base64'));
      const r = perfectImage(img, opt);
      const stem = name.replace(/\.png$/i, '') || '图';
      const n = (used.get(stem) ?? 0) + 1;
      used.set(stem, n);
      const outName = `${stem}${n > 1 ? `-${n}` : ''}-perfect.png`;
      fs.writeFileSync(path.join(outDir, outName), encodePng(r));
      report.outputs.push({ name, outName, ok: true, in: { w: img.width, h: img.height }, out: { w: r.width, h: r.height }, cells: r.cells, splitCells: r.splitCells ?? 0, scale: r.scale, grid: { size: r.size, mode: r.sizeMode, ox: r.ox, oy: r.oy }, paletteColors: r.uniqColors ?? r.palette.length, paletteMode: r.paletteMode, ms: Date.now() - t0 });
      payload.push({ name: outName, base64: encodePng(r).toString('base64') }); // r 再编码一次与落盘同源
      report.summary.ok += 1;
    } catch (err) {
      report.failures.push({ name, error: err.message });
      report.summary.failed += 1;
    }
  }
  report.savedDir = path.relative(ROOT, outDir);
  return { report, files: payload };
}

const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    if (req.method === 'GET' && (u.pathname === '/' || u.pathname === '/index.html')) {
      const buf = fs.readFileSync(path.join(ROOT, 'app', 'ui.html'));
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
      return res.end(buf);
    }
    if (req.method === 'GET' && u.pathname === '/api/health') return json(res, 200, { ok: true, tool: 'pixel-perfect' });
    if (req.method === 'GET' && u.pathname.startsWith('/samples/')) {
      const name = path.basename(u.pathname); // basename 吃掉任何路径部分=防穿越
      const file = path.join(ROOT, 'samples', name);
      if (!file.startsWith(path.join(ROOT, 'samples')) || !/^[\w\u4e00-\u9fff.-]+\.png$/i.test(name) || !fs.existsSync(file)) return json(res, 404, { ok: false, error: '示例不存在' });
      const buf = fs.readFileSync(file);
      res.writeHead(200, { 'Content-Type': MIME['.png'], 'Content-Length': buf.length });
      return res.end(buf);
    }
    if (req.method === 'POST' && u.pathname === '/api/process') {
      const chunks = [];
      let size = 0;
      req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { req.destroy(); json(res, 413, { ok: false, error: `上传超上限（${MAX_BODY / 1024 / 1024}MB）` }); } else chunks.push(c); });
      req.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const r = processBatch(body);
          return json(res, 200, { ok: r.report.summary.failed === 0, ...r });
        } catch (err) {
          return json(res, 400, { ok: false, error: err.message });
        }
      });
      req.on('error', () => {});
      return;
    }
    return json(res, 404, { ok: false, error: 'not found' });
  } catch (err) {
    return json(res, 500, { ok: false, error: err.message });
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    const next = Number(server.address()?.port ?? PORT0) + 1;
    if (next < PORT0 + 10) { server.listen({ port: next, host: '127.0.0.1' }); return; }
  }
  console.error(`✗ 服务启动失败：${err.message}`);
  process.exit(1);
});

server.listen({ port: PORT0, host: '127.0.0.1' }, () => {
  const url = `http://127.0.0.1:${server.address().port}`;
  console.log('像素图完美化·工具包已启动');
  console.log(`  操作页：${url}`);
  console.log('  关闭服务：在本窗口按 Ctrl+C（或直接关掉本窗口）');
  const open = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try { spawn(open, args, { detached: true, stdio: 'ignore' }).unref(); } catch {}
});
