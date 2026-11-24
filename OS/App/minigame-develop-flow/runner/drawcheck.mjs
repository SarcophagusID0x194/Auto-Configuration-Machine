/* 对象入口闸（v1.2.2 · 2026-11-23 厂长拍板「加一道验收闸：交付后自动打开每件对象，画不出或空白就打回」）：
   每件代码形态的资源对象（out/ 里的脚本）必须「自己能画出自己」——浏览器里单独加载它，空参数调 __DRAW__.draw(ctx, x, y, t, {})，
   也要有画面。017 实录：14 件的入口都从库对象上取配方表（AK.R），而配方表挂在全局 R → 入口一调就报错；14 张单件预览页全空白（没一张验过）。
   两步：repairEntries 先做确定性修复（已知写法问题，零 AI 成本）→ drawCheck 无头 Chrome 逐件画 → 还坏的交回美术官（任务书带清单）。
   顺带每件存一张缩略图 docs/eyes/objects/<对象名>.png（资源台左栏用）。
   纪律同长眼睛（_eyes.mjs）：量不到如实写「未验 + 原因」，不拦线；任何失败都不抛到产线。零 npm 依赖。 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { objectsOf, activeFile } from './assets.mjs';
import { openPage, CHROME_CANDIDATES } from '../bots/_eyes.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const INK_MIN = 0.5;   /* 非底色像素占比下限（%）——320×320 画布上约 512 个像素 */

/* ── 源码定位小工具（给下面的修复用）：与 src[i] 的定界符配对的下标，跳过 字符串 / 模板串（含 ${} 嵌套）/ 注释 / 正则字面量；配不上=-1 ── */
function matchDelim(src, i, open, close) {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === "'" || c === '"') { j = skipQuoted(src, j); if (j < 0) return -1; continue; }
    if (c === '`') { j = skipTemplate(src, j); if (j < 0) return -1; continue; }
    if (c === '/' && src[j + 1] === '/') { j = src.indexOf('\n', j); if (j < 0) return -1; continue; }
    if (c === '/' && src[j + 1] === '*') { j = src.indexOf('*/', j + 2); if (j < 0) return -1; j += 1; continue; }
    if (c === '/' && regexMayStart(src, j)) { j = skipRegex(src, j); if (j < 0) return -1; continue; }
    if (c === open) depth++;
    else if (c === close) { depth--; if (depth === 0) return j; }
  }
  return -1;
}
function skipQuoted(src, i) {
  const q = src[i];
  for (let j = i + 1; j < src.length; j++) { if (src[j] === '\\') { j++; continue; } if (src[j] === q) return j; }
  return -1;
}
function skipTemplate(src, i) {   /* 模板串：${…} 里递归配对 */
  for (let j = i + 1; j < src.length; j++) {
    if (src[j] === '\\') { j++; continue; }
    if (src[j] === '`') return j;
    if (src[j] === '$' && src[j + 1] === '{') { j = matchDelim(src, j + 1, '{', '}'); if (j < 0) return -1; }
  }
  return -1;
}
function skipRegex(src, i) {
  let cls = false;
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') { j++; continue; }
    if (c === '\n') return -1;   /* 除法写到了换行=这不是正则 */
    if (c === '[') cls = true; else if (c === ']') cls = false; else if (c === '/' && !cls) return j;
  }
  return -1;
}
const RX_KW = /^(return|typeof|case|in|of|delete|void|new|do|else|yield|await)$/;
function regexMayStart(src, i) {   /* 这个斜杠是正则开头还是除号：看前一个有意义的记号 */
  const before = src.slice(0, i);
  const w = before.match(/([A-Za-z_$][\w$]*)\s*$/);
  if (w) return RX_KW.test(w[1]);
  const c = before.replace(/\s+$/, '').slice(-1);
  return c === '' || !/[)\]\w$.]/.test(c);
}
function stmtStart(src, i) {   /* src[i] 之前是不是语句起点（文件头 / ; / { / }，中间可隔注释）——是=这个函数字面量是被当语句丢掉的 */
  let s = src.slice(0, i);
  for (;;) {
    const t = s.replace(/\s+$/, '');
    const lc = t.match(/\/\/[^\n]*$/), bc = /\/\*$/.test(t);
    if (lc) { s = t.slice(0, lc.index); continue; }
    if (bc) { const k = t.lastIndexOf('/*'); if (k < 0) return false; s = t.slice(0, k); continue; }
    s = t; break;
  }
  const c = s.slice(-1);
  return c === '' || c === ';' || c === '{' || c === '}';
}

/** 已知写法问题的确定性修复 → [{ name, fixes: [...] }]（没命中不动文件；可重复跑；改完先过语法校验，改坏了就不写）
    A 内联副本没被调用（017 实录 14 件全中）：`out/draw.js` 自包含=把绘制库和配方内联进来，写成了 `(function (root) { … });`——
      少了实参，两段副本从未执行，入口 init(<占位库>) 拿到的库是全 0 的占位对象 → 调 draw 就报「R.drawXxx is not a function」。
      判定：参数名叫 root 的函数字面量，当语句丢掉（前面是语句起点、闭合括号后直接分号）→ 闭合后补 `(<占位库名>)`
    B 入口取值：入口里 `for (var k in AK.R)` 只从库对象取——补一句「全局有 R 优先」（预加载 _kit 的页面里两边一致），并把 R 挂回库对象
    C 预览页引用：preview/*.html 里 `src="draw.js"` 而同目录没有 draw.js、上级 out/ 里有 → 改指 `../<生效脚本>` */
export function repairEntries(ws) {
  const out = [];
  for (const o of objectsOf(ws)) {
    const rel = activeFile(o, ws);
    const fixes = [];
    if (rel && /\.(js|mjs)$/i.test(rel)) {
      const p = path.join(ws, rel);
      let src = '';
      try { src = fs.readFileSync(p, 'utf8'); } catch { continue; }
      let cur = src;   /* 几步依次在同一份文本上改，最后一次性写回 */
      const kit = (cur.match(/__DRAW__ = init\((\w+)\);/) || cur.match(/return init\((\w+)\);/) || [])[1];
      if (kit) {
        let next = cur, hit = 0, from = 0;
        const sig = /\(function \(\s*root\s*\) \{/g;
        for (let m; (m = sig.exec(next));) {
          const close = matchDelim(next, m.index, '(', ')');
          if (close < 0 || !stmtStart(next, m.index) || !/^\s*(;|$)/.test(next.slice(close + 1, close + 80))) continue;
          next = next.slice(0, close + 1) + '(' + kit + ')' + next.slice(close + 1);
          hit++;
          sig.lastIndex = close + kit.length + 3;
        }
        if (hit) {
          try { new Function(next); cur = next; fixes.push('内联库没调用'); } catch { /* 改坏了就不动 */ }
        }
      }
      /* 变量名按捕获组回写——只认「从库对象取 R」这一种结构，不写死名字 */
      const pat = /var (\w+) = \(function \(\) \{ var (\w+) = \{\}; for \(var (\w+) in (\w+)\.R\) \{ \2\[\3\] = \4\.R\[\3\]; \} return \2; \}\)\(\);/;
      if (pat.test(cur)) {
        const next = cur.replace(pat, 'var $1 = (function () { var $2 = {}; var src = (typeof globalThis !== \'undefined\' ? globalThis.R : 0) || $4.R || {};'
          + ' for (var $3 in src) { $2[$3] = src[$3]; } try { $4.R = $2; } catch (e) {} return $2; })();');
        try { new Function(next); cur = next; fixes.push('入口取配方表'); } catch { /* 改坏了就不动 */ }
      }
      if (cur !== src) { try { fs.writeFileSync(p, cur); } catch { /* 写不进留给闸报 */ fixes.length = 0; } }
    }
    const pd = path.join(o.dir, 'preview');
    let pages = [];
    try { pages = fs.readdirSync(pd).filter((f) => /\.html$/i.test(f)); } catch { /* 没有预览页 */ }
    for (const f of pages) {
      const pp = path.join(pd, f);
      let html = '';
      try { html = fs.readFileSync(pp, 'utf8'); } catch { continue; }
      if (!/<script[^>]*\ssrc="draw\.js"/.test(html) || fs.existsSync(path.join(pd, 'draw.js')) || !rel) continue;
      const inObj = rel.startsWith('assets/' + o.name + '/') ? rel.slice(('assets/' + o.name + '/').length) : rel;   /* 相对对象夹（预览页的上一级） */
      const next = html.replace(/(<script[^>]*\ssrc=")draw\.js"/g, '$1../' + inObj + '"');
      try { fs.writeFileSync(pp, next); fixes.push(f + ' 引用'); } catch { /* 同上 */ }
    }
    if (fixes.length) out.push({ name: o.name, fixes: [...new Set(fixes)] });
  }
  return out;
}

/** 页面内：先按文件名顺序加载共享绘制库 assets/_kit/*.js（v1.2.1 约定：整合台装代码对象前也先装它——依赖库的入口在这里才跑得起来），
    再单独加载一件的脚本 → 三种摆位 × 两个时刻 × 白底/黑底 各画一遍 → 最好的一张的非底色像素占比 + 截图 */
const PROBE = `(async function (src, kits) {
  var out = { ok: false, ink: 0, err: '', png: '' };
  window.__DRAW__ = undefined;
  var load = function (u) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = u;
      s.onload = function () { ok(); };
      s.onerror = function () { no(new Error('script load failed')); };
      document.head.appendChild(s);
      setTimeout(function () { no(new Error('script not loaded in 8s')); }, 8000);
    });
  };
  var M = null;
  try {
    for (var i = 0; i < (kits || []).length; i++) {
      try { await load(kits[i]); } catch (e) { out.err = 'shared kit load failed: ' + kits[i].split('/').pop(); return out; }
    }
    await load(src);
    M = window.__DRAW__;
  } catch (e) { out.err = String(e && e.message || e); return out; }
  if (!M || typeof M.draw !== 'function') { out.err = 'no __DRAW__.draw'; return out; }
  var best = null, ways = [[320, 320, 2], [320, 320, 1], [640, 360, 1]], ts = [0.13, 0.62], bgs = ['#ffffff', '#000000'];
  for (var a = 0; a < ways.length; a++) for (var b = 0; b < ts.length; b++) for (var c = 0; c < bgs.length; c++) {
    var w = ways[a][0], h = ways[a][1], sc = ways[a][2], t = ts[b], bg = bgs[c];
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h; var x = cv.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, w, h);
    try { x.save(); if (w !== 640) { x.translate(w / 2, h * 0.6); x.scale(sc, sc); } M.draw(x, 0, 0, t, {}); x.restore(); }
    catch (e) { if (!out.err) out.err = String(e && e.message || e).slice(0, 160); continue; }
    var d; try { d = x.getImageData(0, 0, w, h).data; } catch (e) { if (!out.err) out.err = 'getImageData failed: ' + (e && e.message || e); continue; }
    var base = bg === '#ffffff' ? 255 : 0, k = 0, n = 0;
    for (var i = 0; i < d.length; i += 16) { n++; if (Math.abs(d[i] - base) + Math.abs(d[i + 1] - base) + Math.abs(d[i + 2] - base) > 60) k++; }
    var ink = k / n * 100;
    if (!best || ink > best.ink) best = { ink: ink, png: cv.toDataURL('image/png') };
  }
  out.ink = best ? Math.round(best.ink * 100) / 100 : 0;
  out.png = best ? best.png : '';
  out.ok = out.ink >= ${INK_MIN};
  if (!out.ok && !out.err) out.err = 'blank: draw(ctx, x, y, t, {}) painted nothing';
  return out;
})`;
const ERR_ZH = { 'script load failed': '脚本加载失败', 'no __DRAW__.draw': '没有 __DRAW__.draw 入口', 'blank: draw(ctx, x, y, t, {}) painted nothing': '空白：空参数调用没画出东西' };
const KIT_ERR = /^shared kit load failed: (.+)$/;

/** 预览页（交了才查）：打开后要有画面元素，且不能全是纯色画布 */
const PV_PROBE = `(function () {
  var cs = [...document.querySelectorAll('canvas')], imgs = [...document.images].filter(function (i) { return i.naturalWidth > 0; });
  var blank = 0, n = 0;
  for (var i = 0; i < cs.length; i++) {
    var x = null; try { x = cs[i].getContext('2d'); } catch (e) {} if (!x) continue;
    n++;
    try {
      var d = x.getImageData(0, 0, cs[i].width, cs[i].height).data; if (!d.length) { blank++; continue; }
      var b = [d[0], d[1], d[2]], k = 0, m = 0;
      for (var j = 0; j < d.length; j += 64) { m++; if (Math.abs(d[j] - b[0]) + Math.abs(d[j + 1] - b[1]) + Math.abs(d[j + 2] - b[2]) > 60) k++; }
      if (k / m < 0.002) blank++;
    } catch (e) { /* 读不出像素的画布（跨域图片）算有内容 */ }
  }
  return { canvases: cs.length, imgs: imgs.length, blank: blank, n2d: n };
})()`;

/** 无头 Chrome 逐件验 → { list: [{ name, file, ok, ink, err, perr }], note }
    ok = 入口能画出自己（err=入口没过的原因）且预览页不空白（perr=预览页没过的原因；没交预览页不查）；note 非空=没验成（不拦线）。
    能画出的件顺手存一张缩略图 docs/eyes/objects/<对象名>.png（资源台左栏用） */
export async function drawCheck(ws) {
  const list = objectsOf(ws).map((o) => {
    const pd = path.join(o.dir, 'preview');
    let pv = '';
    try { pv = ['index.html'].concat(fs.readdirSync(pd).filter((f) => /\.html$/i.test(f) && f !== 'index.html')).map((f) => path.join(pd, f)).find((p) => fs.existsSync(p)) || ''; } catch { /* 没有预览页 */ }
    return { name: o.name, file: activeFile(o, ws) || '', preview: pv };
  }).filter((x) => /\.(js|mjs)$/i.test(x.file));
  const res = { list: [], note: '' };
  if (!list.length) return res;
  const chrome = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!chrome) { res.note = '未验：本机没找到 Chrome/Chromium/Edge（可设环境变量 CHROME_PATH 指定）'; return res; }
  if (typeof WebSocket === 'undefined') { res.note = '未验：Node 没有内置 WebSocket（需 ≥22）'; return res; }
  const port = 9300 + Math.floor(Math.random() * 600);
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-draw-'));
  const shell = path.join(prof, 'shell.html');
  fs.writeFileSync(shell, '<!doctype html><meta charset="utf-8"><body>');
  const child = spawn(chrome, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--mute-audio', '--allow-file-access-from-files', '--enable-unsafe-swiftshader', '--window-size=640,400', 'about:blank'], { stdio: 'ignore' });
  let page = null;
  try {
    let up = false;
    for (let i = 0; i < 80 && !up; i++) { try { up = (await fetch('http://127.0.0.1:' + port + '/json/version', { signal: AbortSignal.timeout(500) })).ok; } catch { await sleep(100); } }
    if (!up) throw new Error('Chrome 调试口 ' + port + ' 没起来（8 秒）');
    page = await openPage(port);
    await page.send('Runtime.enable');
    /* 导航后等「新文档加载完」再问——只看 load 事件会拿到上一次的，evaluate 落在旧页面里 */
    const goto = async (p, wait) => {
      page.send('Page.navigate', { url: 'file://' + encodeURI(p) }).catch(() => {});
      const want = encodeURIComponent(path.basename(path.dirname(p))) + '/' + encodeURIComponent(path.basename(p));
      for (let i = 0; i < 160; i++) {
        const s = await page.send('Runtime.evaluate', { expression: 'location.href + "|" + document.readyState', returnByValue: true }).catch(() => null);
        const v = String((s && s.result && s.result.value) || '');
        if (v.indexOf(want) > -1 && /complete$/.test(v)) break;
        await sleep(50);
      }
      await sleep(wait);
    };
    const dir = path.join(ws, 'docs', 'eyes', 'objects');
    /* 共享绘制库（整合台的同一顺序：按文件名）——每件验之前先装一遍；自包含的入口多装一次库无妨 */
    const kitDir = path.join(ws, 'assets', '_kit');
    const kits = (fs.existsSync(kitDir) ? fs.readdirSync(kitDir).filter((f) => { try { return /\.js$/i.test(f) && fs.statSync(path.join(kitDir, f)).isFile(); } catch { return false; } }) : []).sort().map((f) => 'file://' + encodeURI(path.join(kitDir, f)));
    for (const it of list) {
      await goto(shell, 100);
      const r = await page.send('Runtime.evaluate', { expression: PROBE + '(' + JSON.stringify('file://' + encodeURI(path.join(ws, it.file))) + ',' + JSON.stringify(kits) + ')', awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) it.err = '页面内检查没跑完：' + String(r.exceptionDetails.text || r.exceptionDetails.exception?.description || '').slice(0, 120);
      else {
        const v = (r.result && r.result.value) || {};
        const raw = String(v.err || '');
        const kit = raw.match(KIT_ERR);
        it.ok = !!v.ok; it.ink = v.ink || 0; it.err = kit ? '共享绘制库加载失败：assets/_kit/' + kit[1] : ERR_ZH[raw] || raw.replace(/^Error:\s*/, '');
        if (it.ok && v.png) { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, it.name + '.png'), Buffer.from(String(v.png).split(',')[1], 'base64')); } catch { /* 缩略图存不下不碍事 */ } }
      }
      if (it.preview) {   /* 交了预览页就必须能看 */
        await goto(it.preview, 500);
        /* 隔 600ms 看两眼，任一眼有画面就算过——带动画的预览页会有恰好空着的时刻 */
        const seen = [];
        for (let k = 0; k < 2; k++) {
          const q = await page.send('Runtime.evaluate', { expression: PV_PROBE, returnByValue: true });
          seen.push((q.result && q.result.value) || null);
          if (k === 0) await sleep(600);
        }
        const has = (f) => seen.some((pv) => pv && f(pv));
        it.perr = seen.some((pv) => !pv) ? '预览页没查成'
          : !has((pv) => (pv.canvases || 0) + (pv.imgs || 0) > 0) ? '预览页空白：没有画面元素'
          : !has((pv) => pv.n2d > 0 && pv.blank < pv.n2d) && has((pv) => pv.n2d > 0) ? '预览页空白：画布都是纯色' : '';
      }
      it.ok = !!it.ok && !it.perr;
    }
    res.list = list;
  } catch (e) {
    res.note = '未验：' + String(e.message || e).slice(0, 160);
  } finally {
    try { if (page) page.close(); } catch { /* 已关 */ }
    try { child.kill('SIGKILL'); } catch { /* 已退 */ }
    try { fs.rmSync(prof, { recursive: true, force: true }); } catch { /* 临时档删不掉不碍事 */ }
  }
  return res;
}
