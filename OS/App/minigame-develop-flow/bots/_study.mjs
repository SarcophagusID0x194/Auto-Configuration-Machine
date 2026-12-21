#!/usr/bin/env node
/* 进场体检（2026-11-27 三期 · 画面真值线 · 厂长原则「不修，当矿搜」）：Run 开工前对参考件做一次——
   ①静态自检：入口/相对 import 逐条对文件（018 实录：papertrails 快照缺 core/config/，14 条断链开工才发现）
   ②试启动（限时）：静态站直接起服务；node 工程有 node_modules 就 build，没有就 npm install 一次
   ③等画面非空白（最多 150s）→ 截 3 帧 + 量数 → docs/study/
   失败：不修——study.json 记 run:failed + 断链清单 + 静态五类搜指针；研究任务书置顶为「现场发现」。
   零依赖；有头 Chrome（复用 _eyes）；任何失败不阻塞产线（账本层纪律）。幂等：study.json 在即跳过。
   CLI：node bots/_study.mjs --run <runDir> */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn, execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { openPage, CHROME_CANDIDATES, decodePng, measure } from './_eyes.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 参考件根（Snapshot）：refs/input.json 的 proto 路径——条目在库时引擎快照在 <条目>/Snapshot（与 steps.mjs 原型直用同一规则） */
function protoRootOf(ws) {
  try {
    const raw = fs.readFileSync(path.join(ws, 'refs', 'input.json'), 'utf8');
    const t = String((JSON.parse(raw).proto || {}).text || '').trim();
    if (!t) return null;
    /* 候选提取：整串优先（路径含空格——Escape 2 实录），其次 AssetLib 前缀匹配，再退「去引号的整串」；
       每个候选存在即认——不按空格硬切（会把带空格路径截断） */
    const cands = [t.replace(/^["'「]|["'」]$/g, '')];
    const m = t.match(/[^\s「"]*AssetLib[^\s「"]*/);
    if (m) cands.push(m[0]);
    for (const c of cands) {
      if (!c || !c.startsWith('/') || c.length <= 2) continue;
      const item = fs.existsSync(c) ? c : null;
      if (!item) continue;
      const snap = path.join(item, 'Snapshot');
      return fs.existsSync(snap) ? snap : item;
    }
    return null;
  } catch { return null; }
}

/** 相对 import 断链扫描（018 实录的 20 行临时脚本转正） */
function scanBrokenImports(root) {
  const broken = []; let files = 0;
  const walk = (d) => {
    let es = []; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js') || e.name.endsWith('.mjs')) {
        files++;
        let s = ''; try { s = fs.readFileSync(p, 'utf8'); } catch { continue; }
        for (const m of s.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g)) {
          const tgt = path.resolve(path.dirname(p), m[1]);
          if (!fs.existsSync(tgt) && !fs.existsSync(tgt + '.js') && !fs.existsSync(tgt + '.mjs') && !fs.existsSync(path.join(tgt, 'index.js'))) broken.push({ from: path.relative(root, p), to: m[1] });
        }
      }
    }
  };
  walk(root);
  return { files, broken };
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.ktx2': 'image/ktx2' };

function serveDir(dir) {
  return new Promise((ok, no) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent((req.url || '/').split('?')[0]);
      let f = path.join(dir, path.normalize(u).replace(/^(\.\.[\/\\])+/, ''));
      if (!f.startsWith(dir)) { res.writeHead(403); res.end(); return; }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream' });
      res.end(fs.readFileSync(f));
    });
    srv.on('error', no);
    srv.listen(0, '127.0.0.1', () => ok({ srv, url: 'http://127.0.0.1:' + srv.address().port + '/' }));
  });
}

/* 场景参数静态直读（2026-12-01 R3 · 023 实录：起不来也要给下游「像不像」的靶子——拼参考帧与抠图染色的参数源；序列化值直读近似，诚实标注） */
function rgb2hex(r, g, b) { return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')).join(''); }
function sceneParamsOf(root) {
  const out = { source: root, cameraBg: [], note: '序列化值直读近似；昼夜主题另见研究岗场景解读' };
  const skip = new Set(['Library', 'Logs', 'obj', 'UserSettings', 'Temp', 'Builds', 'Packages']);
  const scan = (dir, depth) => {
    if (depth > 6 || out.cameraBg.length >= 4) return;
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!skip.has(e.name)) scan(p, depth + 1); continue; }
      if (!/\.(unity|asset)$/.test(e.name)) continue;
      let t = ''; try { t = fs.readFileSync(p, 'utf8'); } catch { continue; }
      const m = t.match(/m_BackGroundColor: \{r: ([\d.]+), g: ([\d.]+), b: ([\d.]+)/);
      if (m) out.cameraBg.push({ file: path.relative(root, p), hex: rgb2hex(+m[1], +m[2], +m[3]) });
      if (out.cameraBg.length >= 4) return;
    }
  };
  try { scan(root, 0); } catch { /* 全目录读不了 */ }
  return out;
}

/** 主入口：ctx（runner 同源）→ study 对象（落 docs/study/study.json）；无参考件返回 null */
export async function primeStudy(ctx) {
  const ws = ctx.WS;
  const proto = protoRootOf(ws);
  if (!proto) return null;   /* 无参考工程：不适用（品类画像单） */
  const studyDir = path.join(ws, 'docs', 'study');
  const outPath = path.join(studyDir, 'study.json');
  if (fs.existsSync(outPath)) { try { return JSON.parse(fs.readFileSync(outPath, 'utf8')); } catch { /* 坏档重做 */ } }
  fs.mkdirSync(studyDir, { recursive: true });
  const study = { date: new Date().toISOString(), proto, run: null, stage: '', reason: '', static: {}, frames: [], metrics: [], harvest: null };

  /* ①静态自检 */
  study.stage = 'static';
  const entry = fs.existsSync(path.join(proto, 'index.html')) ? path.join(proto, 'index.html') : null;
  const pkg = path.join(proto, 'package.json');
  const hasPkg = fs.existsSync(pkg);
  const scan = scanBrokenImports(path.join(proto, 'src'));
  study.static = { entry: entry ? 'index.html' : (hasPkg ? 'package.json（需构建）' : '未找到'), jsFiles: scan.files, brokenCount: scan.broken.length, brokenImports: scan.broken.slice(0, 40) };
  const blockers = [];
  if (!entry && !hasPkg) blockers.push('没有根入口（index.html / package.json 都没有）');
  if (scan.broken.length) blockers.push('相对 import 断链 ' + scan.broken.length + ' 条（示例 ' + scan.broken.slice(0, 3).map((b) => b.from + ' → ' + b.to).join('；') + '）——快照不完整');

  /* ②试启动（零断链才值得；不修原则：装/编失败就地停） */
  let server = null, url = null;
  if (!blockers.length) {
    study.stage = 'launch';
    try {
      let serveRoot = proto;
      if (hasPkg) {
        if (!fs.existsSync(path.join(proto, 'node_modules'))) {
          try { execSync('npm install --no-audit --no-fund --loglevel=error', { cwd: proto, timeout: 240000, stdio: ['ignore', 'ignore', 'pipe'] }); }
          catch (e) { throw new Error('npm install 失败（不修）：' + String(e.stderr || e.message).split('\n').slice(-1)[0].slice(0, 100)); }
        }
        try { execSync('npm run build --if-present', { cwd: proto, timeout: 240000, stdio: ['ignore', 'ignore', 'pipe'] }); }
        catch (e) { throw new Error('npm run build 失败（不修）：' + String(e.stderr || e.message).split('\n').slice(-1)[0].slice(0, 100)); }
        serveRoot = ['dist', 'build'].map((d) => path.join(proto, d)).find((d) => fs.existsSync(path.join(d, 'index.html'))) || (entry ? proto : null);
        if (!serveRoot) throw new Error('构建产物里没有 index.html');
      } else if (!entry) throw new Error('无静态入口');
      const s = await serveDir(serveRoot);
      server = s.srv; url = s.url;
    } catch (e) { blockers.push(String(e.message || e).slice(0, 160)); }
  }

  /* ③有头 Chrome 截帧（无头 rAF 停摆——用有头） */
  if (url) {
    study.stage = 'capture';
    const chrome = CHROME_CANDIDATES.find((p) => p && fs.existsSync(p));
    if (!chrome) blockers.push('本机没有 Chrome/Edge（CHROME_PATH 可指定）');
    else {
      /* 常驻测试浏览器（_chrome.mjs · 2026-11-28 事故根治）：有头实例复用（LIVE_PORT），mock-keychain 不弹钥匙串 */
      const { ensureChrome, closeAllTabs, LIVE_PORT, LIVE_PROFILE } = await import('./_chrome.mjs');
      const port = LIVE_PORT;
      await ensureChrome(chrome, port, LIVE_PROFILE, ['--enable-unsafe-swiftshader', '--window-position=40,40', '--window-size=1280,800']);
      try {
        const page = await openPage(port);
        await page.send('Page.enable'); await page.send('Runtime.enable');
        await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
        page.send('Page.navigate', { url }).catch(() => {});
        await page.waitEvent('Page.loadEventFired', 30000);
        /* 等画面真出来（在线/构建资源慢）：每 3s 试量一帧，非空白才计时；最多 150s */
        let ready = false, waited = 0;
        while (!ready && waited < 150000) {
          await sleep(3000); waited += 3000;
          try { const s = await page.send('Page.captureScreenshot', { format: 'png' }); ready = !measure(decodePng(Buffer.from(s.data, 'base64'))).blank; } catch { /* 截不了继续等 */ }
        }
        if (!ready) throw new Error('150 秒画面仍空白（资源加载失败或需要交互）');
        await sleep(1200);
        for (const t of [3000, 6000, 9000]) {
          await sleep(Math.max(0, t - (waited ? 0 : 0)));
          const s = await page.send('Page.captureScreenshot', { format: 'png' });
          const f = path.join(studyDir, 'frame-' + t + 'ms.png');
          fs.writeFileSync(f, Buffer.from(s.data, 'base64'));
          study.frames.push(f);
          try { study.metrics.push({ t, ...measure(decodePng(Buffer.from(s.data, 'base64'))) }); } catch { /* 量数失败不拦 */ }
        }
        study.run = 'ok';
        try { page.close(); } catch { /* 已关 */ }
      } catch (e) { blockers.push(String(e.message || e).slice(0, 160)); }
      finally { try { await closeAllTabs(port); } catch { /* 常驻浏览器留着，本端口 tab 清掉 */ } }
    }
  }
  if (server) { try { server.close(); } catch { /* 已关 */ } }

  if (study.run !== 'ok') {
    study.run = 'failed';
    study.reason = blockers.join('；').slice(0, 300) || '未知';
    /* 不修，当矿搜：静态五类指针（研究任务书置顶） */
    study.harvest = {
      资源: 'Snapshot/public 逐目录（贴图/模型/图集，尺寸与色板可离线提取）',
      配置: 'src/**/config*.js 常量表直读（标文件:行）',
      逻辑: '入口/主循环/数据结构/状态机（对照断链清单挑还完整的读）',
      UI: 'index.html 的 DOM/CSS + 场景 json（布局常量）',
      图像: 'README/og-image/仓库页截图（本地没有→上游找，只当事实与倾向）',
    };
    /* 参考帧拼图参数（2026-12-01 R3）：相机底色等静态参数 → scene-params.json（研究岗拼 ref-scene-* 用） */
    try {
      const sp = sceneParamsOf(proto);
      fs.writeFileSync(path.join(studyDir, 'scene-params.json'), JSON.stringify(sp, null, 1) + '\n');
      study.sceneParams = 'docs/study/scene-params.json';
      if (sp.cameraBg.length) study.harvest.光色 = '相机底色 ' + sp.cameraBg.map((c) => c.hex).join(' / ') + '；材质/辉光带贴图在 Material（shaders/mat）目录——抠图按场景染色后存，勿存纯白蒙版原图';
    } catch { /* 场景参数读不了不拦 */ }
  }
  fs.writeFileSync(outPath, JSON.stringify(study, null, 1) + '\n');
  return study;
}

/* CLI（人工可点；runner 走 import） */
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
  const runDir = path.resolve(arg('run') || '.');
  const ws = path.join(runDir, 'WorkSpace');
  primeStudy({ WS: ws }).then((st) => { console.log('[study] ' + (st ? (st.run === 'ok' ? '启动成功 · 截帧 ' + st.frames.length + ' 张 → docs/study/' : '起不来（不修）· ' + st.reason) : '无参考件，不适用')); }).catch((e) => { console.error('[study] 异常：' + String(e?.message || e)); process.exit(2); });
}
