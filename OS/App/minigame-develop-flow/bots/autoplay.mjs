#!/usr/bin/env node
/** 试玩员（autoplay）· 板载 worker：pack 后体检——零外链/配置/结构/manifest 对账 + 长眼睛量数（v1.2.0），出《体检报告》给厂长验收带账。
 *  零 npm 依赖纪律：静态项纯文件检查；长眼睛用本机已装 Chrome 的无头模式 + Node 内置 WebSocket（bots/_eyes.mjs）；硬门不过=exit 2（走故障裁决）。 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { eyes, aiLook, openPage, CHROME_CANDIDATES, decodePng, measure, collectNetFailures } from './_eyes.mjs';
import { reconCoverage } from '../runner/recon.mjs';   /* 素材对账（2026-11-27 一期）：与 runner pack 闸同一把尺 */
import { scoreFrames } from './_uiscore.mjs';   /* 对照环打分（2026-11-27 追加 · GameUIAgent 反思控制器口径）：五维零 token */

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
  /* 静态匹配前剥注释（018 实录）：块注释与行内 //（排除 https:// 的冒号）先删掉再匹配——注释里提到 fetch 或外链不等于运行期发请求，不能拦硬门 */
  const bare = game.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const ext = bare.match(/(?:src|href)\s*=\s*["']https?:\/\/[^"']+["']/i);
  if (ext) hard.push('外链资源（宪法：单文件零外链）：' + ext[0].slice(0, 80));
  const fetchNet = bare.match(/(?:fetch|XMLHttpRequest)[^;\n]{0,60}https?:\/\//i);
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
    const _m = JSON.parse(raw); const list = Array.isArray(_m.assets) ? _m.assets : Array.isArray(_m.blocks) ? _m.blocks : [];   /* 018 实录：fx/audio 岗用 blocks 顶层键——与 runner manifestOk 同一决定，两种都认 */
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

/* ── 素材对账（2026-11-27 一期 · 画面真值线）：参考件素材进工作区覆盖率——与 runner pack 闸同一把尺，此处只报数不拦 ── */
try {
  const rc = reconCoverage(ws);
  rows.push('| 素材对账 | ' + (rc
    ? '参考件素材进工作区 ' + rc.hit + '/' + rc.total + '（' + Math.round(rc.ratio * 100) + '%）' + (rc.missing.length ? ' · 未进场 top：' + rc.missing.slice(0, 5).join('、') : '')
    : '— 不适用（refs 无参考工程或参考件无 public/）') + ' |');
} catch (e) { rows.push('| 素材对账 | — 失败：' + String((e && e.message) || e).slice(0, 80) + ' |'); }

/* GDD 与契约在场性（给厂长的验收索引） */
for (const doc of ['docs/gdd.md', 'docs/contract.md', 'docs/LOG.md']) {
  rows.push('| ' + doc + ' | ' + (read(path.join(ws, doc)) ? '✓ 在场' : '— 缺失') + ' |');
}

/* ── 长眼睛（v1.2.0 · 2026-11-23 厂长拍板「产线长眼睛」）：真开无头浏览器截帧 + 脚本量数（零 token）。
   档位读 run.yaml 的 eyes：off 关 / measure 量数（默认）/ vision 看图（量数 + AI 看 ≤3 张——只有这档花 token）。
   量不到如实写「未量+原因」；任何失败都不拦线（软观察）——硬门仍然只有上面的静态项。 ── */
let eye = { mode: 'off', rows: [], soft: [], note: '未配置（按默认 measure）', frames: [], ai: '' };
const refsDir = fs.existsSync(path.join(ws, 'refs')) ? path.join(ws, 'refs') : path.join(runDir, 'refs');
const refImgs = (() => { try { return fs.readdirSync(refsDir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort().slice(0, 3).map((f) => path.join(refsDir, f)); } catch { return []; } })();
try {
  const rm = {};
  for (const l of (read(path.join(runDir, 'run.yaml')) || '').split(/\r?\n/)) { const m2 = l.match(/^([\w-]+)\s*:\s*(.*)$/); if (m2 && !l.startsWith('#')) rm[m2[1]] = m2[2].trim(); }
  const mode = ['off', 'measure', 'vision'].includes(rm.eyes) ? rm.eyes : 'measure';
  /* 有参考帧时 vision 的 AI 问答改由对照环出（aiLookCompare 问「差在哪」）——避免同一单双份看图问答（2026-11-27 一期换问法） */
  const effMode = mode === 'vision' && refImgs.length ? 'measure' : mode;
  eye = await eyes({ ws, gamePath, contract: read(path.join(ws, 'docs', 'contract.md')) || '', mode: effMode, runId: path.basename(runDir) });
  eye.reqMode = mode;
  for (const r of eye.rows) rows.push(r);
  for (const s of eye.soft) soft.push(s);
} catch (e) { soft.push('长眼睛异常（不拦线）：' + String((e && e.message) || e).slice(0, 160)); }

/* ── 动态三闸（2026-11-27 一期 · 厂长批准）：真开【有头】窗口试跑 ~18s——把「能玩」变成机器断言。
   ①帧差闸：开战后三帧两两像素采样 diff <0.1% =画面定格（018 实录：替身 fromArray 炸帧、画面定格但静态体检全绿）
   ②错误数闸：console.error+未捕获异常 >20 条=报错风暴（018 实测 173 条只算软警告的窟窿）
   ③可玩性断言闸：window.__GAME__ 句柄在（代码岗契约件）、敌人出生过（alive>0）、HUD 文本有变化
   无头模式 rAF 数秒后停摆（2026-11-26 实测：反节流 flag/beginFrame/screencast 均救不稳）→ 一期用有头窗口（屏幕闪约 18 秒）。── */
async function liveGates() {
  const out = { rows: [], hard: [], soft: [], note: '', frames: [], take: null, uiShots: [] };
  const chrome = CHROME_CANDIDATES.find((p) => p && fs.existsSync(p));
  if (!chrome) { out.note = '未量：本机没找到 Chrome'; return out; }
  const W = 1280, H = 800;
  /* 常驻测试浏览器（_chrome.mjs · 2026-11-28 事故根治）：有头实例也常驻复用——窗口固定一个（左上角 40,40），
     动态三闸在同一个窗口开 tab 测完即关；--use-mock-keychain 根治钥匙串弹窗。 */
  const { ensureChrome, closeAllTabs, LIVE_PORT, LIVE_PROFILE } = await import('./_chrome.mjs');
  const port = LIVE_PORT;
  await ensureChrome(chrome, port, LIVE_PROFILE, ['--allow-file-access-from-files', '--enable-unsafe-swiftshader', '--window-position=40,40', '--window-size=' + W + ',' + H]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    let up = false;
    for (let i = 0; i < 80 && !up; i++) { try { up = (await fetch('http://127.0.0.1:' + port + '/json/version', { signal: AbortSignal.timeout(500) })).ok; } catch { await sleep(100); } }
    if (!up) throw new Error('Chrome 调试口没起来（8 秒）');
    const page = await openPage(port);
    await page.send('Page.enable'); await page.send('Runtime.enable'); await page.send('Log.enable');
    await page.send('Network.enable');   /* 资源加载失败带文件名（2026-11-27 一期） */
    await page.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    page.send('Page.navigate', { url: 'file://' + encodeURI(gamePath) }).catch(() => {});
    await page.waitEvent('Page.loadEventFired', 8000);
    await sleep(1500);
    /* 过开始画面：中心两连点 + 空格/回车（开始按钮位置各游戏不一，覆盖常见位） */
    for (const [cx, cy] of [[W / 2, H / 2], [W / 2, Math.round(H * 0.53)]]) {
      for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x: cx, y: cy, button: 'left', clickCount: 1 }).catch(() => {});
      await sleep(400);
    }
    for (const key of [{ key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }, { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }]) {
      await page.send('Input.dispatchKeyEvent', { type: 'keyDown', ...key }).catch(() => {});
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key }).catch(() => {});
    }
    /* 三个采样点：6s/9s/12s——截帧 + 状态探针 */
    const shots = [];
    let maxAlive = -1, gSeen = false, hudTexts = [];
    const t0 = Date.now();
    for (const t of [6000, 9000, 12000]) {
      await sleep(Math.max(0, t - (Date.now() - t0)));
      const shot = await page.send('Page.captureScreenshot', { format: 'png' }).catch(() => null);
      if (shot) {
        const png = Buffer.from(shot.data, 'base64');
        const f = path.join(ws, 'docs', 'eyes', 'live-' + t + 'ms.png');
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, png);
        out.frames.push(f);
        shots.push(decodePng(png));
      }
      const st = await page.send('Runtime.evaluate', { expression: 'JSON.stringify({ g: !!window.__GAME__, alive: (function(){ try { const en = window.__GAME__ && window.__GAME__.waves && window.__GAME__.waves.enemies; return en ? en.filter(function (e) { return e && e.alive; }).length : -1; } catch (e) { return -1; } })(), hud: (document.body ? String(document.body.innerText).slice(0, 400) : "") })', returnByValue: true, awaitPromise: false }).catch(() => null);
      if (st && st.result && st.result.value) {
        try {
          const v = JSON.parse(st.result.value);
          if (v.g) gSeen = true;
          if (v.alive > maxAlive) maxAlive = v.alive;
          hudTexts.push(v.hud);
        } catch { /* 探针解析失败不拦 */ }
      }
    }
    /* ①帧差闸 */
    if (shots.length >= 2) {
      let minDiff = 1;
      for (let a = 0; a < shots.length; a++) for (let b = a + 1; b < shots.length; b++) {
        const A = shots[a], B = shots[b];
        if (A.w !== B.w || A.h !== B.h) continue;
        let diff = 0, n = 0;
        for (let i = 0; i < A.data.length; i += 32) { n++; if (Math.abs(A.data[i] - B.data[i]) > 6 || Math.abs(A.data[i + 1] - B.data[i + 1]) > 6) diff++; }
        const r = n ? diff / n : 1;
        if (r < minDiff) minDiff = r;
      }
      out.rows.push('| 动态·画面连续 | ' + (minDiff >= 0.001 ? '✓ 三帧持续变化（最小帧差 ' + (minDiff * 100).toFixed(2) + '%）' : '❌ 定格（最小帧差 ' + (minDiff * 100).toFixed(3) + '%）') + ' |');
      if (minDiff < 0.001) out.hard.push('画面定格：战斗期三帧像素差 <0.1%（渲染停摆——常见根因：帧内异常中断绘制，看体检附件 top 错误）');
    } else out.soft.push('动态帧差未量成（截帧不足）');
    /* ②错误数闸（2026-11-27 一期修订：404 由 Network 域出**带文件名**版；撤掉「manifest 404 是预期噪音」
       的预筛——那条豁免恰把贴图没加载的信号滤掉了，018 实录。无名 ERR_FILE_NOT_FOUND 日志行跳过（已有带名版） */
    const errs = [];
    for (const e of page.events) {
      if (e.method === 'Runtime.exceptionThrown') errs.push(String(e.params?.exceptionDetails?.exception?.description || e.params?.exceptionDetails?.text || '').split('\n')[0]);
      else if (e.method === 'Runtime.consoleAPICalled' && e.params?.type === 'error') errs.push((e.params.args || []).map((a) => String(a.value ?? a.description ?? '')).join(' '));
      else if (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error' && !/ERR_FILE_NOT_FOUND/.test(String(e.params.entry.text || ''))) errs.push(String(e.params.entry.text || ''));
    }
    const netMiss = collectNetFailures(page.events);
    errs.push(...netMiss);
    const real = errs;
    out.rows.push('| 动态·运行期报错 | ' + (real.length <= 20 ? '✓ ' + real.length + ' 条（阈值 20）' : '❌ ' + real.length + ' 条（报错风暴）') + ' |');
    if (real.length > 20) out.hard.push('运行期报错风暴：' + real.length + ' 条（阈值 20）。Top：' + [...new Set(errs)].slice(0, 3).join(' ／ ').slice(0, 240));
    else if (real.length) out.soft.push('运行期报错 ' + real.length + ' 条：' + [...new Set(errs)].slice(0, 2).join(' ／ ').slice(0, 160));
    if (netMiss.length) out.rows.push('| 动态·资源404 | ❌ ' + netMiss.length + ' 件没加载：' + [...new Set(netMiss)].slice(0, 6).map((s) => s.replace('资源加载失败：', '')).join('、') + ' |');
    if (netMiss.length) out.soft.push('资源没加载（上面带文件名）——画面缺图/贴图退化的直接信号，对照素材对账行定位');
    /* ③可玩性断言闸 */
    out.rows.push('| 动态·__GAME__ 句柄 | ' + (gSeen ? '✓ 在场' : '— 未检出') + ' |');
    if (!gSeen) out.hard.push('缺 window.__GAME__ 调试句柄（代码岗契约件：{ combat, waves, traveller, ... }——体检可玩性断言读它）');
    if (maxAlive < 0) out.soft.push('敌情无法评估（waves 句柄缺或结构不同）');
    else if (maxAlive === 0) out.hard.push('战斗期始终无敌人出生（waves.enemies alive 恒 0——查波次调度）');
    else out.rows.push('| 动态·敌人出生 | ✓ 同屏峰值 alive=' + maxAlive + ' |');
    const hudChanged = hudTexts.length >= 2 && hudTexts.some((t, i) => i > 0 && t !== hudTexts[0]);
    out.rows.push('| 动态·HUD 推进 | ' + (hudChanged ? '✓ 文本有变化' : '— 采样窗内无变化') + ' |');
    if (!hudChanged) out.soft.push('HUD 文本在采样窗（6~12s）内无变化——若本作开局 HUD 本就静止可忽略；倒计时类数字不动=查 hud.update 接线');
    /* ④静默降级点名（2026-12-01 R4 · 023 实录：贴图 404 静默回退平涂无人发现——全单零辉光零渐变就是这么溜过去的） */
    try {
      const fbRaw = await page.send('Runtime.evaluate', { expression: 'JSON.stringify(window.__ASSET_FALLBACKS__ || null)', returnByValue: true, awaitPromise: false }).catch(() => null);
      const fbVal = fbRaw && fbRaw.result ? fbRaw.result.value : undefined;
      let fb = null; try { fb = JSON.parse(fbVal || 'null'); } catch { /* 非数组 */ }
      if (Array.isArray(fb) && fb.length) {
        out.rows.push('| 动态·静默降级 | ❌ ' + fb.length + ' 项走了回退：' + fb.slice(0, 6).join('、') + ' |');
        out.soft.push('静默降级 ' + fb.length + ' 项（__ASSET_FALLBACKS__：' + fb.slice(0, 4).join('、') + '）——贴图/字体没加载成，画面在用替代画法；对照素材对账行定位');
      } else if (fbVal === 'null') {
        out.rows.push('| 动态·静默降级 | — 未接计数器 |');
        out.soft.push('游戏未接 __ASSET_FALLBACKS__ 降级计数（程序岗契约 R4）——静默降级无从点名');
      } else {
        out.rows.push('| 动态·静默降级 | ✓ 无回退 |');
      }
    } catch { /* 读不了不拦 */ }
    /* 录像试玩（2026-11-27 二期 §十B）：docs/play.mjs 是程序岗交的剧本——照它真玩 ~18s 录成 take.mp4。
       截图法= captureScreenshot jpeg 每 ~100ms（确定性、复用现有 CDP 客户端）；best window 用 ffmpeg 场景分（best_window.py 思路 node 版）。 */
    out.take = { note: '未录（程序岗没交 docs/play.mjs 试玩脚本——程序契约四条之一）' };
    const playPath = path.join(ws, 'docs', 'play.mjs');
    if (fs.existsSync(playPath)) {
      try {
        const mod = await import(pathToFileURL(playPath).href);
        if (typeof mod.play !== 'function') throw new Error('play.mjs 没有 export async function play');
        const keymap = { Enter: 13, Space: 32, ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Shift: 16, Control: 17, KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68 };
        const keyEvt = (k, type) => page.send('Input.dispatchKeyEvent', { type, key: k, code: /^[A-Z]$/.test(k) ? 'Key' + k : k, windowsVirtualKeyCode: keymap[k] || (k.length === 1 ? k.toUpperCase().charCodeAt(0) : 0) }).catch(() => {});
        const shim = {
          keyboard: {
            down: async (k) => keyEvt(k, 'keyDown'),
            up: async (k) => keyEvt(k, 'keyUp'),
            press: async (k) => { await keyEvt(k, 'keyDown'); await sleep(60); await keyEvt(k, 'keyUp'); },
          },
          evaluate: async (expr) => { const r = await page.send('Runtime.evaluate', { expression: String(expr), returnByValue: true, awaitPromise: false }).catch(() => null); return r && r.result ? r.result.value : undefined; },
          waitForTimeout: async (ms) => sleep(ms),
        };
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-take-'));
        const frames = [];
        let playing = true;
        const sampler = (async () => {
          let i = 0;
          while (playing) {
            try { const s = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), Buffer.from(s.data, 'base64')); frames.push(Date.now()); i++; } catch { break; }
            await sleep(100);
          }
        })();
        let playErr = '';
        try { await Promise.race([mod.play(shim, { seconds: 18, t0: Date.now() }), sleep(33000).then(() => { playErr = 'play() 超时 33s 叫停'; })]); }
        catch (e) { playErr = 'play() 异常：' + String((e && e.message) || e).slice(0, 100); }
        playing = false; await sampler;
        if (frames.length >= 10) {
          const list = frames.map((t, i2) => `file '${String(i2).padStart(5, '0')}.jpg'\nduration ${((frames[i2 + 1] ?? t + 100) - t) / 1000}`);
          fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n') + `\nfile '${String(frames.length - 1).padStart(5, '0')}.jpg'\n`);
          const takePath = path.join(ws, 'docs', 'eyes', 'take.mp4');
          fs.mkdirSync(path.dirname(takePath), { recursive: true });
          execSync('ffmpeg -v error -y -f concat -safe 0 -i ' + JSON.stringify(path.join(dir, 'list.txt')) + ' -vf "scale=1280:800:flags=lanczos,format=yuv420p" -c:v libx264 -crf 23 -an ' + JSON.stringify(takePath), { timeout: 120000, stdio: ['ignore', 'ignore', 'pipe'] });
          let best = '';
          try {
            const err = execSync('ffmpeg -i ' + JSON.stringify(takePath) + ' -vf "select=\'gte(scene,0)\',metadata=print" -an -f null - 2>&1 || true', { timeout: 120000, shell: '/bin/bash', encoding: 'utf8' }) || '';
            const ts = [...err.matchAll(/pts_time:([\d.]+)/g)].map((m2) => +m2[1]);
            const ss = [...err.matchAll(/lavfi\.scene_score=([\d.]+)/g)].map((m2) => +m2[1]);
            if (ts.length && ss.length) {
              let bi = 0, bs = -1;
              for (let w = 0; w + 10 <= ts[ts.length - 1] + 0.01; w += 0.5) {
                let sum = 0, cnt = 0;
                for (let j = 0; j < ts.length; j++) if (ts[j] >= w && ts[j] < w + 10) { sum += ss[j] || 0; cnt++; }
                if (cnt && sum > bs) { bs = sum; bi = w; }
              }
              best = '最活片段 ' + bi.toFixed(1) + '→' + (bi + 10).toFixed(1) + 's';
            }
          } catch { /* 场景分算不出不拦 */ }
          out.take = { note: '录像 ' + (frames.length / 10).toFixed(0) + 's · ' + frames.length + ' 帧' + (best ? ' · ' + best : '') + (playErr ? ' · ' + playErr : ''), path: takePath };
        } else out.take = { note: '录像失败：只截到 ' + frames.length + ' 帧' + (playErr ? ' · ' + playErr : '') };
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* 临时帧删不掉不碍事 */ }
      } catch (e) { out.take = { note: '录像试玩未成：' + String((e && e.message) || e).slice(0, 120) }; }
    }
    /* 界面稿渲染（2026-11-27 二期B）：docs/ui/*.svg → docs/compare/ui-*.png——设计稿进报告，验收并排看 */
    try {
      const uiDir = path.join(ws, 'docs', 'ui');
      const svgs = fs.readdirSync(uiDir).filter((f) => f.endsWith('.svg')).slice(0, 4);
      for (const f of svgs) {
        await page.send('Page.navigate', { url: 'file://' + encodeURI(path.join(uiDir, f)).replace(/#/g, '%23') }).catch(() => {});
        await sleep(350);
        const shot = await page.send('Page.captureScreenshot', { format: 'png' }).catch(() => null);
        if (shot) { const dest = path.join(ws, 'docs', 'compare', 'ui-' + f.replace(/\.svg$/, '') + '.png'); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, Buffer.from(shot.data, 'base64')); out.uiShots.push(dest); }
      }
    } catch { /* 渲染失败不拦 */ }
    out.note = '有头试跑 15 秒（帧 ' + shots.length + ' · 错误 ' + real.length + ' · 敌峰值 ' + maxAlive + '）';
    page.close();
  } catch (e) {
    out.soft.push('动态体检未成：' + String((e && e.message) || e).slice(0, 160));
    out.note = '动态体检未成';
  } finally { try { await closeAllTabs(port); } catch { /* 常驻浏览器留着，本端口 tab 清掉 */ } }
  return out;
}
const live = await liveGates();
for (const r of live.rows) rows.push(r);
for (const h of live.hard) hard.push(h);
for (const sf of live.soft) soft.push(sf);
rows.push('| 试玩录像 | ' + (live.take ? live.take.note : '未录') + (live.take && live.take.path ? '（docs/eyes/take.mp4——手感/节奏验收时回放）' : '') + ' |');
if (live.uiShots.length) rows.push('| 界面稿渲染 | ✓ ' + live.uiShots.length + ' 张进 docs/compare/（设计稿并列；与实机逐页对照打分软观察后接） |');

/* ── 对照图 + 量数偏差（2026-11-27 一期 · 画面真值线）：live 三帧 × 参考帧并排 → docs/compare/。
   参考帧来源=refs/ 里用户贴的图（三期进场体检接上后自动多一路）；没有参考帧 → 如实写「缺」，不假装比过。
   「看着对了」没有对照图不算检查（video-to-game 硬规则①）。 ── */
const cmp = { pairs: [], refM: [], note: '' };
try {
  if (refImgs.length && live.frames.length) {
    const cmpDir = path.join(ws, 'docs', 'compare');
    fs.mkdirSync(cmpDir, { recursive: true });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-cmp-'));
    for (let i = 0; i < live.frames.length; i++) {
      const ref = refImgs[i % refImgs.length];
      const pair = path.join(cmpDir, 'pair-' + path.basename(live.frames[i]).replace(/\.png$/, '') + '.jpg');
      /* 左参考右成品；本机 ffmpeg 无 drawtext——左右身份写在文件名与本报告里 */
      execSync('ffmpeg -v error -y -i ' + JSON.stringify(ref) + ' -i ' + JSON.stringify(live.frames[i])
        + ' -filter_complex "[0:v]scale=-2:540,setsar=1,pad=iw+8:ih:0:0:white[a];[1:v]scale=-2:540,setsar=1[b];[a][b]hstack=2" -frames:v 1 -q:v 3 ' + JSON.stringify(pair), { timeout: 30000, stdio: ['ignore', 'ignore', 'pipe'] });
      cmp.pairs.push(pair);
      const refPng = path.join(tmp, 'ref' + i + '.png');
      try {
        execSync('ffmpeg -v error -y -i ' + JSON.stringify(ref) + ' -vf scale=-2:800 ' + JSON.stringify(refPng), { timeout: 30000, stdio: ['ignore', 'ignore', 'pipe'] });
        cmp.refM.push(measure(decodePng(fs.readFileSync(refPng))));
      } catch { /* 参考帧量数失败不拦 */ }
    }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* 临时目录删不掉不碍事 */ }
    cmp.note = refImgs.length + ' 张参考帧 × ' + live.frames.length + ' 张成品帧';
  } else cmp.note = live.frames.length ? '参考帧缺（refs/ 无图片；三期进场体检接上后自动补）——对照未成，不假装比过' : '无成品帧（动态试跑未截到）';
} catch (e) { cmp.note = '对照未成：' + String((e && e.message) || e).slice(0, 120); }
if (cmp.pairs.length) {
  rows.push('| 对照图 | ✓ ' + cmp.pairs.length + ' 张并排（docs/compare/ · 左参考右成品） |');
  const bm = live.frames.map((f) => { try { return measure(decodePng(fs.readFileSync(f))); } catch { return null; } }).filter(Boolean);
  if (cmp.refM.length && bm.length) {
    const avg = (arr, k) => arr.reduce((n, x) => n + (Number(x[k]) || 0), 0) / arr.length;
    const r2 = (x) => Math.round(x * 100) / 100;
    rows.push('| 量数偏差（参考→成品） | 亮度 ' + r2(avg(cmp.refM, 'luma')) + '→' + r2(avg(bm, 'luma'))
      + ' · 对比度 ' + r2(avg(cmp.refM, 'luma_sd')) + '→' + r2(avg(bm, 'luma_sd'))
      + ' · 暗部% ' + r2(avg(cmp.refM, 'dark_pct')) + '→' + r2(avg(bm, 'dark_pct'))
      + ' · 边缘密度 ' + r2(avg(cmp.refM, 'edge')) + '→' + r2(avg(bm, 'edge'))
      + ' · 饱和度 ' + r2(avg(cmp.refM, 'sat_mean')) + '→' + r2(avg(bm, 'sat_mean')) + ' |');
    /* 对照环打分（2026-11-27 追加）：逐对（参考帧i, 成品帧i）打分取均值——最弱维在前，给「只修最大处」排序；
       分数落 docs/compare/score.json（反思环规则：改一轮看一次分，只接受总分不降的改动，最多 3 轮） */
    try {
      const refImg0 = decodePng(fs.readFileSync(refImgs[0]));
      const scores = [];
      for (let i = 0; i < live.frames.length; i++) {
        const gm = (() => { try { return measure(decodePng(fs.readFileSync(live.frames[i]))); } catch { return null; } })();
        const gi = (() => { try { return decodePng(fs.readFileSync(live.frames[i])); } catch { return null; } })();
        if (gm && gi) scores.push(scoreFrames(cmp.refM[i % cmp.refM.length], gm, refImg0, gi));
      }
      if (scores.length) {
        const avg2 = (k) => Math.round(scores.map((s) => s.dims[k]).filter((v) => v != null).reduce((a, b, _i, arr) => a + b / arr.length, 0));
        const total = Math.round(scores.reduce((a, s) => a + (s.total || 0), 0) / scores.length);
        const weak = scores[0].words.slice(0, 3).map((w) => w.line.replace(/^..\s*/, '')).join('、');
        const prev = (() => { try { return JSON.parse(fs.readFileSync(path.join(ws, 'docs', 'compare', 'score.json'), 'utf8')); } catch { return null; } })();
        const delta = prev && prev.total != null ? '（上一轮 ' + prev.total + ' → ' + (total >= prev.total ? '↑' : '↓') + '）' : '（首轮基线）';
        rows.push('| 对照环打分 | ' + total + '/100 ' + delta + ' · 最弱：' + weak + ' |');
        const outScore = { at: new Date().toISOString(), total, dims: scores[0].dims, weakest: scores[0].words.slice(0, 3), rule: '反思环：只接受总分不降的改动；最多 3 轮；打分前成品必须整页渲染（GameUIAgent 渲染-评估保真原则）' };
        fs.writeFileSync(path.join(ws, 'docs', 'compare', 'score.json'), JSON.stringify(outScore, null, 1) + '\n');
      }
    } catch (e) { rows.push('| 对照环打分 | — 失败：' + String((e && e.message) || e).slice(0, 80) + ' |'); }
  }
} else rows.push('| 对照图 | — ' + cmp.note + ' |');

/* vision 且有参考帧：AI 看对照图说差在哪（换问法——旧三问在无参照时判过白卡树「没有缺图」，018 实录） */
if (eye.reqMode === 'vision' && cmp.pairs.length && !eye.ai) {
  try {
    const rc = reconCoverage(ws);
    eye.ai = await aiLook(path.basename(runDir), cmp.pairs.slice(0, 3), { compare: true, extra: rc ? '素材对账背景：参考件素材进工作区 ' + rc.hit + '/' + rc.total + '（内容哈希对账）。' : '' });
  } catch (e) { eye.ai = '（对照看图未成：' + String((e && e.message) || e).slice(0, 120) + '）'; }
}

/* ── 报告落盘（交付契约）── */
const pass = !hard.length;
const report = [
  '# 试玩体检报告 · ' + path.basename(runDir), '',
  '> 试玩员（板载 · 零依赖）。静态体检 + 长眼睛量数（eyes=' + eye.mode + '，本次：' + eye.note + '）+ 动态三闸（' + live.note + '）：画面定格/报错风暴/可玩性断言已机器拦。', '',
  '## 结论：' + (pass ? '✅ 通过——硬门全过，可交人工验收' : '❌ 未过——' + hard.length + ' 条硬门拦截'), '',
  '## 硬门（不过=产线失败）', ...(hard.length ? hard.map((h) => '- ❌ ' + h) : ['- ✅ 零外链 / 配置对象 / 资产注入 / 文档完整 全过']), '',
  '## 检查明细', '', '| 项 | 结果 |', '|---|---|', ...rows, '',
  ...(eye.frames.length ? ['截帧（验收时可打开对照）：', ...eye.frames.map((p) => '- `' + p + '`'), ''] : []),
  ...(live.frames.length ? ['动态试跑截帧（验收时可打开对照）：', ...live.frames.map((p) => '- `' + p + '`'), ''] : []),
  ...(cmp.pairs.length ? ['**与参考的并排对照图（左=参考｜右=成品）**：', ...cmp.pairs.map((p) => '- `' + p + '`'), ''] : []),
  ...(live.uiShots.length ? ['**界面稿渲染（docs/ui/ 设计稿）**：', ...live.uiShots.map((p) => '- `' + p + '`'), ''] : []),
  ...(live.take && live.take.path ? ['**试玩录像**：`' + live.take.path + '`（' + live.take.note + '）', ''] : []),
  ...(eye.ai ? ['## AI 看图（' + (cmp.pairs.length ? '对照问答 · 左参考右成品' : 'vision 档 · 每单 ≤3 张') + '）', '', eye.ai, ''] : []),
  '## 软观察（不拦线，供验收参考）', ...(soft.length ? soft.map((s) => '- ⚠️ ' + s) : ['- 无']), '',
  '## 未验证项（如实列出 · 吸收 ohmygame game-playtest 协议：静默不等于通过）', '',
  '本报告含静态体检+动态三闸，以下维度仍未真实验证，验收时请以人工试玩为准：', '',
  '| 维度 | 状态 |', '|---|---|',
  '| 判负/重开与数值难度曲线 | 未验证（动态三闸已覆盖：渲染连续/敌人出生/HUD 推进） |',
  '| 手感（输入响应/判定宽容度） | 未验证 |', '| 特效/音效触发时机 | 未验证 |',
  '| 长时运行稳定性（内存/掉帧） | 未验证 |', '',
].join('\n');
fs.mkdirSync(path.join(ws, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ws, 'docs', 'autoplay-report.md'), report);
fs.writeFileSync(path.join(stageDir, 'result.md'), '## 试玩员 · 交付说明\n\n- docs/autoplay-report.md · 结论 ' + (pass ? '通过' : '拦截') + (soft.length ? ' · 软观察 ' + soft.length + ' 条' : '') + '\n');
console.log('[autoplay] 体检完成：' + (pass ? '通过' : '拦截 ' + hard.length + ' 条'));
process.exit(pass ? 0 : 2);
