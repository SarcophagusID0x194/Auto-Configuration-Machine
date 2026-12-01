/* 长眼睛（v1.2.0 · 2026-11-23 厂长拍板「产线长眼睛」）：试玩员真开浏览器截帧 + 脚本量数（零 token）。
   零 npm 依赖：用本机已装的 Chrome/Edge（无头）+ Node ≥22 自带的 WebSocket 走 CDP；PNG 解码手写（node:zlib）。
   三档（run.yaml 的 eyes：APP.yaml 给默认 · 发起向导可覆盖）——
     off      关：只做静态体检
     measure  量数（默认）：截 2 帧，脚本算 主色板数/亮度/暗部亮部/边缘密度/是否空画面 + 启动期 JS 错误；主色板对照契约刻度
     vision   看图：量数之外把截图交给 AI 看（每单 ≤3 张——这一档才花 token）
   纪律：量不到就如实写「未量 + 原因」；任何失败都不拦线（进软观察）。截帧前固定随机种子（同包同帧）。 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const APP = path.dirname(path.dirname(fileURLToPath(import.meta.url)));   // bots/ 的上一级=App 目录
const ROOT = path.resolve(APP, '..', '..', '..');
export const CHROME_CANDIDATES = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'].filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VIEW = { width: 960, height: 600 };
/* 固定种子（mulberry32）：游戏里的 Math.random 全部走它——同包每次截到同一画面 */
const SEED = '(function(){var s=20261123>>>0;Math.random=function(){s=(s+0x6D2B79F5)>>>0;var t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};})();';

/* ── CDP 最小客户端：一个页面一条 WebSocket ── */
export async function openPage(port) {
  const res = await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' });
  if (!res.ok) throw new Error('CDP /json/new HTTP ' + res.status);
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('CDP WebSocket 连不上')); });
  let seq = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (m) => {
    let d;
    try { d = JSON.parse(m.data); } catch { return; }
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); if (d.error) p.no(new Error(d.error.message)); else p.ok(d.result); } else events.push(d);
  };
  const send = (method, params = {}) => new Promise((ok, no) => { const id = ++seq; pending.set(id, { ok, no }); try { ws.send(JSON.stringify({ id, method, params })); } catch (e) { no(e); } });
  const waitEvent = (method, ms) => new Promise((ok) => {
    const t0 = Date.now();
    (function poll() {
      const i = events.findIndex((e) => e.method === method);
      if (i >= 0) { ok(events.splice(i, 1)[0]); return; }
      if (Date.now() - t0 > ms) { ok(null); return; }
      setTimeout(poll, 30);
    })();
  });
  return { send, waitEvent, events, close: () => { try { ws.close(); } catch { /* 已关 */ } } };
}

/* ── PNG 解码（8 位 · 非隔行 · 灰/灰α/RGB/RGBA）→ { w, h, data: RGBA } ── */
export function decodePng(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('不是 PNG');
  let p = 8, w = 0, h = 0, ct = 0, bd = 8, interlace = 0;
  const idat = [];
  while (p + 12 <= buf.length) {
    const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bd = data[8]; ct = data[9]; interlace = data[12]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct];
  if (!ch || bd !== 8 || interlace !== 0) throw new Error('不支持的 PNG（位深 ' + bd + ' 色类 ' + ct + ' 隔行 ' + interlace + '）');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * ch, out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const off = y * (stride + 1), f = raw[off], cur = Buffer.from(raw.subarray(off + 1, off + 1 + stride));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = cur[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const i = x * ch, o = (y * w + x) * 4;
      if (ch === 1) { out[o] = out[o + 1] = out[o + 2] = cur[i]; out[o + 3] = 255; }
      else if (ch === 2) { out[o] = out[o + 1] = out[o + 2] = cur[i]; out[o + 3] = cur[i + 1]; }
      else if (ch === 3) { out[o] = cur[i]; out[o + 1] = cur[i + 1]; out[o + 2] = cur[i + 2]; out[o + 3] = 255; }
      else { out[o] = cur[i]; out[o + 1] = cur[i + 1]; out[o + 2] = cur[i + 2]; out[o + 3] = cur[i + 3]; }
    }
    prev = cur;
  }
  return { w, h, data: out };
}

/* ── 量数：主色板数（4 位/通道量化后占屏 ≥0.5% 的色格）/ 亮度均值与标准差 / 暗部亮部占比 / 边缘密度 / 空画面 ── */
export function measure(img) {
  const { w, h, data } = img;
  const bins = new Map();
  let opaque = 0, sumL = 0, sumL2 = 0, dark = 0, bright = 0, grad = 0, satSum = 0;
  for (let y = 0; y < h; y++) {
    let prevL = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 16) continue;
      opaque++;
      const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
      bins.set(key, 1 + (bins.get(key) || 0));
      const L = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      sumL += L; sumL2 += L * L;
      if (L < 40) dark++; else if (L > 220) bright++;
      if (x > 0) grad += Math.abs(L - prevL);
      prevL = L;
      const mx = Math.max(data[i], data[i + 1], data[i + 2]), mn = Math.min(data[i], data[i + 1], data[i + 2]);
      satSum += mx ? (mx - mn) / mx : 0;
    }
  }
  if (!opaque) return { blank: true, note: '全透明' };
  const sorted = [...bins.entries()].sort((a, b) => b[1] - a[1]);
  const mean = sumL / opaque;
  const hex = (k) => '#' + [k >> 8, (k >> 4) & 15, k & 15].map((v) => (v * 17).toString(16).padStart(2, '0')).join('');
  return {
    blank: sorted[0][1] / opaque >= 0.995, opaque_share: Math.round(opaque / (w * h) * 100) / 100,
    palette: sorted.filter(([, c]) => c / opaque >= 0.005).length,
    dominant: sorted.slice(0, 5).map(([k, c]) => hex(k) + ' ' + Math.round(c / opaque * 100) + '%'),
    luma: Math.round(mean), luma_sd: Math.round(Math.sqrt(Math.max(0, sumL2 / opaque - mean * mean))),
    dark_pct: Math.round(dark / opaque * 100), bright_pct: Math.round(bright / opaque * 100),
    edge: Math.round(grad / opaque * 100) / 100,
    sat_mean: Math.round(satSum / opaque * 100) / 100,
  };
}

/* 资源加载失败要带文件名（2026-11-27 一期）：Log.entryAdded 的 ERR_FILE_NOT_FOUND 不带 URL、还曾被当「预期噪音」
   预筛掉——而它恰是贴图没加载的信号（018 实录）。开 Network 域，requestWillBeSent 记 requestId→URL，
   loadingFailed 时点名文件；带名的 404 替掉无名的那条。 */
export function collectNetFailures(events) {
  const urlOf = new Map(), out = [];
  for (const e of events) {
    if (e.method === 'Network.requestWillBeSent') urlOf.set(e.params?.requestId, String(e.params?.request?.url || ''));
    else if (e.method === 'Network.loadingFailed' && /ERR_FILE_NOT_FOUND|ERR_FAILED/i.test(String(e.params?.errorText || ''))) {
      const u = urlOf.get(e.params.requestId) || ('request:' + e.params.requestId);
      out.push('资源加载失败：' + decodeURIComponent(u.split('/').pop().split('?')[0] || u) + '（' + e.params.errorText + '）');
    }
  }
  return out;
}

/* vision 档：把截图交给 AI 看（每单 ≤3 张）——走管家通道，5 分钟超时；失败如实记。
   compare=true 时输入是「参考|成品」并排对照图：问题换成六维差异（2026-11-27 一期换问法——
   旧问法「画面完整吗」在无参照时会判白卡树「没有缺图」，018 实录）。 */
async function aiLook(runId, framePaths, compare) {
  const { dispatch } = await import(pathToFileURL(path.join(ROOT, 'OS/Platform/proxy/dispatch.mjs')).href);
  const brief = compare
    ? [
        '# 界面对照 · 看图（对照环）', '',
        '- Run：' + runId + '。下面每张图都是**左=参考画面｜右=成品画面**的并排对照（绝对路径，**用读图工具逐张查看**）：',
        ...framePaths.map((p) => '- ' + p),
        ...(compare.extra ? ['- ' + compare.extra] : []), '',
        '- 任务：逐张对照，按【画风 / 风格 / 比例 / 布局 / 节奏（看得见才说）】说出成品和参考**差在哪**，每条≤2 句、按影响从大到小排序，最多 5 条；每条指明位置（如「右图左上角血条」）。',
        '- 纪律：只说你看到的；右图有而左图没有的东西（HUD/文字）不算差异；说不出就如实说「看不出明显差异」，不要凑数；不要给代码。',
      ].join('\n')
    : [
        '# 试玩员 · 看图（长眼睛 vision 档）', '',
        '- Run：' + runId + '——下面是刚从成品 game.html 无头浏览器里截的画面（绝对路径，**用读图工具逐张查看**）：',
        ...framePaths.map((p) => '- ' + p), '',
        '- 任务：只回答三问，每问 ≤3 句：①画面完整吗（有没有缺图/纯色块/明显错位/文字溢出）②第一眼是什么类型什么画风 ③最该改的 1 处是什么、指哪个位置。',
        '- 纪律：只说你看到的；看不清就说看不清，不要猜实现；不要给代码。',
      ].join('\n');
  const r = await dispatch(ROOT, {
    name: '试玩员', title: compare ? '对照看图 · 画面真值线' : '看图 · 试玩体检', section: '小游戏工厂', taskTitle: runId + (compare ? ' · 界面对照' : ' · 看图'),
    description: compare ? '对照看图：读并排对照图，说出成品与参考的六维差异。' : '试玩员（看图）：读成品截图，回答画面三问。', brief,
    sendId: ('eyes-' + runId + '-' + Date.now()).replace(/[^\w-]/g, ''), timeoutMs: 5 * 60000, busyWaitMs: 5 * 60000,
  });
  return r.ok ? String(r.reply || '').trim().slice(0, 1500) : '（看图未成：' + String(r.state || '') + '/' + String(r.status || '') + '）';
}
export { aiLook };

/** 主入口：{ ws, gamePath, contract, mode, runId } → { mode, rows, soft, note, frames, metrics } */
export async function eyes({ ws, gamePath, contract = '', mode = 'measure', runId = '' }) {
  const out = { mode, rows: [], soft: [], note: '', frames: [], metrics: [], ai: '' };
  if (mode === 'off') { out.note = '关（eyes=off）'; return out; }
  if (!fs.existsSync(gamePath)) { out.note = '未量：game.html 不存在'; return out; }
  const chrome = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!chrome) { out.note = '未量：本机没找到 Chrome/Chromium/Edge（可设环境变量 CHROME_PATH 指定）'; return out; }
  if (typeof WebSocket === 'undefined') { out.note = '未量：Node 没有内置 WebSocket（需 ≥22）'; return out; }
  /* 常驻测试浏览器（_chrome.mjs · 2026-11-28 事故根治）：固定 profile+mock-keychain（钥匙串弹窗根治）
     +固定端口+探活复用；测完关 tab 不杀浏览器。原实现=每次冷启随机端口临时 profile（8s 等待+profile 堆积）。 */
  const { ensureChrome, closeAllTabs, EYES_PORT, EYES_PROFILE } = await import('./_chrome.mjs');
  const port = EYES_PORT;
  await ensureChrome(chrome, port, EYES_PROFILE, ['--headless=new', '--allow-file-access-from-files', '--enable-unsafe-swiftshader', '--window-size=' + VIEW.width + ',' + VIEW.height]);
  let page = null;
  const shots = [];
  try {
    let up = false;
    for (let i = 0; i < 80 && !up; i++) { try { up = (await fetch('http://127.0.0.1:' + port + '/json/version', { signal: AbortSignal.timeout(500) })).ok; } catch { await sleep(100); } }
    if (!up) throw new Error('Chrome 调试口 ' + port + ' 没起来（8 秒）');
    page = await openPage(port);
    await page.send('Page.enable'); await page.send('Runtime.enable'); await page.send('Log.enable');
    await page.send('Network.enable');   /* 资源加载失败带文件名（2026-11-27 一期） */
    await page.send('Emulation.setDeviceMetricsOverride', { width: VIEW.width, height: VIEW.height, deviceScaleFactor: 1, mobile: false });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: SEED });
    page.send('Page.navigate', { url: 'file://' + encodeURI(gamePath) }).catch(() => {});
    await page.waitEvent('Page.loadEventFired', 8000);
    await sleep(1200);
    /* 过开始画面：点一下中央 + 敲一下空格/回车（很多小游戏「点击开始」） */
    const cx = VIEW.width / 2, cy = VIEW.height / 2;
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 }).catch(() => {});
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 }).catch(() => {});
    await sleep(800);
    for (const key of [{ key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }, { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }]) {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key }).catch(() => {});
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key }).catch(() => {});
    }
    /* 两帧：3s（刚进场）/ 7s（跑了一会儿） */
    let elapsed = 2000;
    for (const t of [3000, 7000]) {
      await sleep(Math.max(0, t - elapsed)); elapsed = t;
      const shot = await page.send('Page.captureScreenshot', { format: 'png' });
      shots.push({ t, png: Buffer.from(shot.data, 'base64') });
    }
    /* 启动期错误：未捕获异常 / console.error / 日志 error（ERR_FILE_NOT_FOUND 的无名日志行跳过——
       已由 collectNetFailures 出带文件名的版本，018 实录：无名版曾被当噪音筛掉，恰是贴图没加载的信号） */
    const errs = [];
    for (const e of page.events) {
      if (e.method === 'Runtime.exceptionThrown') errs.push('异常：' + String(e.params?.exceptionDetails?.exception?.description || e.params?.exceptionDetails?.text || '').split('\n')[0].slice(0, 140));
      else if (e.method === 'Runtime.consoleAPICalled' && e.params?.type === 'error') errs.push('console.error：' + (e.params.args || []).map((a) => String(a.value ?? a.description ?? '')).join(' ').slice(0, 140));
      else if (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error' && !/ERR_FILE_NOT_FOUND/.test(String(e.params.entry.text || ''))) errs.push('日志：' + String(e.params.entry.text || '').slice(0, 140));
    }
    errs.push(...collectNetFailures(page.events));
    /* 落盘 + 量数 */
    const dir = path.join(ws, 'docs', 'eyes');
    fs.mkdirSync(dir, { recursive: true });
    for (const s of shots) {
      const p = path.join(dir, 'frame-' + s.t + 'ms.png');
      fs.writeFileSync(p, s.png);
      out.frames.push(p);
      try { out.metrics.push({ t: s.t, ...measure(decodePng(s.png)) }); } catch (e) { out.soft.push('长眼睛：帧 ' + s.t + 'ms 解码/量数失败——' + (e.message || e)); }
    }
    const m = out.metrics[0];
    if (m) {
      /* 主色板只报数，不再对「契约刻度」打倍数（2026-11-27 一期撤：那把尺量的是像素量化格数，
         原游戏同尺 57~59 色——「43 色是 10 色刻度 4.3 倍」属量错对象；像不像改由对照图+参考帧量数偏差负责） */
      const pal = m.blank ? '空画面' : '主色板 ' + m.palette + ' 色';
      out.rows.push('| 长眼睛·量数 | 截帧 ' + shots.length + ' 张（' + shots.map((s) => s.t / 1000 + 's').join('/') + '，960×600，种子固定）· JS 错误 ' + errs.length + ' 条 · ' + pal
        + ' · 亮度 ' + m.luma + '±' + m.luma_sd + ' · 暗部 ' + m.dark_pct + '% 亮部 ' + m.bright_pct + '% · 边缘密度 ' + m.edge + ' · 饱和度 ' + m.sat_mean + ' |');
      if (m.blank) out.soft.push('长眼睛：截到的是空画面（近乎单色）——游戏可能没渲染出来（WebGL/资源加载问题），验收时留意');
      if (m.luma < 60) out.soft.push('长眼睛：画面偏暗（亮度均值 ' + m.luma + '）——厂长偏好明亮画面');
      if (m.luma_sd < 12) out.soft.push('长眼睛：画面几乎无明暗对比（标准差 ' + m.luma_sd + '）');
    }
    for (const e of [...new Set(errs)].slice(0, 5)) out.soft.push('长眼睛：' + e);
    out.note = out.frames.length ? '已量 ' + out.frames.length + ' 帧' : '未量：没截到帧';
    if (mode === 'vision' && out.frames.length) {
      try { out.ai = await aiLook(runId || path.basename(ws), out.frames.slice(0, 3)); } catch (e) { out.ai = '（看图未成：' + (e.message || e) + '）'; }
    }
  } catch (e) {
    out.note = '未量：' + String(e.message || e).slice(0, 160);
  } finally {
    try { if (page) page.close(); } catch { /* 已关 */ }
    try { await closeAllTabs(port); } catch { /* 常驻浏览器留着，本端口 tab 清掉 */ }
  }
  return out;
}
