// 阶段 2 · 在真实 8830 上发首单（框架选型深读）。走真实向导：选取料流 → 填标题与题目 → 点「发起并运行」。
// 只放行 /api/flow-start 这一条写请求（其余写接口照例拦下并计数）；发完截图就退出，之后由盯梢脚本看进展。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const ROOT = '/Users/dongchunguang/DCG/Work/XX_MiniGame2';
const OUT = '/tmp/pg-s2/shots';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms) => { const t0 = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(400); } };
const TITLE = '框架选型深读';
const TOPIC = [
  '框架选型深读：ECS / 事件与响应式 / GAS 技能系统 / 2D 小引擎 / WebGPU 与 three 生态 / 调试小件',
  '目的：给自研游戏框架 v1 定三张清单——哪些能直接内置、哪些学不抄、哪些必须自写。',
  '家底：状态机表驱动骨架（fsm-skeleton）与百行 ECS 薄内核（ecs-micro）——别重复造，重点看它们缺什么。',
  '口径：独立无对外依赖（2D 零三方，3D 只许 three.js）；交付形态是单文件 game.html。',
].join('\n');
const only = process.argv.includes('--only-check');   // 只做出车前检查，不发起

/* ── 出车前检查 ── */
let ok = true; const chk = (name, pass, x) => { console.log((pass ? '  ✓ ' : '  ✗ ') + name + (x ? '   ' + String(x).slice(0, 200) : '')); if (!pass) ok = false; };
const rl = await (await fetch('https://api.github.com/rate_limit', { headers: { 'user-agent': 'minigame-factory-feed' } })).json();
chk('接口限额够找料用（名单 20 个 + 余量）', rl.resources.core.remaining >= 25, 'core ' + rl.resources.core.remaining + '/60 · search ' + rl.resources.search.remaining);
const T = ROOT + '/Runtime/tasks';
if (!fs.existsSync(T + '/minigame-feed-flow')) fs.mkdirSync(T + '/minigame-feed-flow', { recursive: true });   // 绕过发起接口的老 bug（8830 未重启）
chk('任务容器目录在（未重启的 8830 需要它）', fs.existsSync(T + '/minigame-feed-flow'));
chk('没有取料流的单与进程（首单从 001 开始）', !fs.readdirSync(T).some((x) => x.startsWith('minigame-feed-flow-RUN') || x === 'minigame-feed-flow.seq'));
const ping = await fetch('http://127.0.0.1:8830/api/apps').then((x) => x.json()).catch(() => null);
const toolApps = new Set((((ping && ping.apps) || ping || [])).filter?.((a) => a.group === 'tool').map((a) => a.dir) || []);
const running = [];
for (const d of fs.readdirSync(T)) { const p = T + '/' + d + '/state.json'; if (!fs.existsSync(p)) continue; try { const s = JSON.parse(fs.readFileSync(p, 'utf8')); if (s.kind === 'flow-multi' || toolApps.has(d)) continue;   /* 常驻的任务容器与工具类单例是常态，不算在跑 */ if (['running', 'ready'].includes(s.status) && !d.startsWith('minigame-feed-flow')) running.push(d + '(' + s.status + ')'); } catch { /* 跳过 */ } }
chk('没有别的单在跑（不跟游戏产线抢大脑）', running.length === 0, running.join('、'));
chk('真实 8830 在线且认出取料流', !!ping && JSON.stringify(ping).includes('minigame-feed-flow'));
chk('测试实例已停', !(await fetch('http://127.0.0.1:8833/api/ping').then((x) => x.ok).catch(() => false)));
console.log(ok ? '出车前检查全过' : '出车前检查没过——不发');
if (!ok || only) process.exit(ok ? 0 : 1);

/* ── 发起 ── */
fs.rmSync('/tmp/pg-s2/chrome', { recursive: true, force: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9339', '--user-data-dir=/tmp/pg-s2/chrome', '--window-size=1480,960', '--no-first-run', '--disable-extensions', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch('http://127.0.0.1:9339/json/version')).ok) break; } catch {} await sleep(300); }
  const page = (await (await fetch('http://127.0.0.1:9339/json')).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); const errs = [];
  ws.addEventListener('message', (ev0) => { const m = JSON.parse(ev0.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split('\n')[0]); });
  const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1480, height: 960, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:8830/' });
  for (let i = 0; i < 60; i++) { try { if (await ev(`typeof APPS !== 'undefined' && APPS.length`)) break; } catch {} await sleep(300); }
  await ev(`(() => { const real = window.fetch.bind(window); window.__posts = []; window.fetch = (input, init) => { const url = typeof input === 'string' ? input : input.url, method = ((init && init.method) || 'GET').toUpperCase(), ep = url.split('?')[0]; if (method !== 'GET') { window.__posts.push(method + ' ' + ep); if (ep !== '/api/flow-start') return Promise.resolve(new Response(JSON.stringify({ ok: false, error: '发车脚本：只放行发起' }), { status: 200, headers: { 'content-type': 'application/json' } })); } return real(input, init); }; return true; })()`);
  await ev(`(() => { const i = APPS.findIndex((a) => a.dir === 'minigame-feed-flow'); select(i, document.querySelector('.app-item[data-i="' + i + '"]')); return true; })()`);
  await until(() => ev(`!!document.getElementById('wz-topic')`), 8000);
  await ev(`document.getElementById('wz-title').value = ${JSON.stringify(TITLE)}; document.getElementById('wz-topic').value = ${JSON.stringify(TOPIC)}; true`);
  const shot = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(OUT + '/feed-8830-首单待发.png', Buffer.from(shot.data, 'base64'));
  await ev(`document.getElementById('wz-go').click(); true`);
  const run = await until(async () => { const j = await (await fetch('http://127.0.0.1:8830/api/runs')).json(); return (j.runs || j || []).find((r) => r.appDir === 'minigame-feed-flow'); }, 20000);
  await sleep(2500);
  const shot2 = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(OUT + '/feed-8830-首单发起.png', Buffer.from(shot2.data, 'base64'));
  const posts = await ev(`window.__posts`);
  console.log('  首单：' + (run ? run.runId + ' · ' + run.status + ' · ' + run.title + ' · ' + run.dir : '没看到新单'));
  console.log('  写请求：' + JSON.stringify(posts));
  console.log('  页面异常：' + (errs.length ? errs.join(' | ') : '无'));
  const st = run ? JSON.parse(fs.readFileSync(ROOT + '/' + run.dir + '/state.json', 'utf8')) : null;
  if (st) console.log('  执行器：pid ' + st.runner_pid + ' · 状态 ' + st.status + ' · 找料 ' + st.steps.scout.state + '｜初评绑定 ' + JSON.parse(fs.readFileSync(ROOT + '/' + run.dir + '/bindings.json', 'utf8')).screener.engine);
  console.log('  首单目录：' + (run ? run.dir : '—'));
  ws.close();
} catch (e) { console.error('发车脚本异常：' + (e.stack || e)); process.exitCode = 1; } finally { chrome.kill('SIGKILL'); fs.rmSync('/tmp/pg-s2/chrome', { recursive: true, force: true }); }
