// 重启后的只读冒烟（真实 8830、真实的 017）：只发 GET——打开资源审定台看概览与清单，不点任何会写东西的按钮。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.rmSync('/tmp/pg-s1/chrome', { recursive: true, force: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9335', '--user-data-dir=/tmp/pg-s1/chrome', '--window-size=1480,960', '--no-first-run', '--disable-extensions', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch('http://127.0.0.1:9335/json/version')).ok) break; } catch {} await sleep(300); }
  const page = (await (await fetch('http://127.0.0.1:9335/json')).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); const errs = [];
  ws.addEventListener('message', (ev0) => { const m = JSON.parse(ev0.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method === 'Runtime.exceptionThrown' && m.params.exceptionDetails.url !== 'about:srcdoc') errs.push((m.params.exceptionDetails.exception?.description || '').split('\n')[0]); });
  const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1480, height: 960, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:8830/' });
  for (let i = 0; i < 60; i++) { try { if (await ev(`typeof RUNS !== 'undefined' && RUNS.some(r => r.runId === 'RUN-1123-017')`)) break; } catch {} await sleep(300); }
  // 只许 GET：万一有 POST 就记下来（证明这次冒烟没写 017 的东西）
  await ev(`(() => { window.__posts = []; const real = window.fetch.bind(window); window.fetch = (input, init) => { const m = ((init && init.method) || 'GET').toUpperCase(); if (m !== 'GET') window.__posts.push(m + ' ' + String(typeof input === 'string' ? input : input.url).split('?')[0]); return real(input, init); }; return true; })()`);
  await ev(`(async () => { const i = APPS.findIndex((a) => a.dir === 'minigame-develop-flow'), run = RUNS.find((r) => r.runId === 'RUN-1123-017'); select(i, document.querySelector('.app-item[data-i="' + i + '"]'), run); await new Promise((r) => setTimeout(r, 900)); openResources(); return true; })()`);
  const cap = await ev(`pgCap()`);
  console.log((cap && cap.frameAuto ? '  ✓ ' : '  ✗ ') + '页面探到新服务端（自动附画面 / 回滚点整目录存档 都可用）：' + JSON.stringify(cap));
  await sleep(1200);
  await ev(`document.querySelector('.rs-tab[data-t="objs"]').click(); true`);
  const done = await (async () => { for (let i = 0; i < 240; i++) { if (await ev(`!/…|检查中/.test((document.querySelector('.bl-nums') || {}).textContent || '') && document.querySelectorAll('.bc').length === 14`)) return true; await sleep(500); } return false; })();
  console.log((done ? '  ✓ ' : '  ✗ ') + '资源审定台在真实的 017 上验完 14 件');
  const nums = await ev(`[...document.querySelectorAll('.bl-nums b')].map((b) => b.textContent).join(' / ')`);
  console.log((nums === '14 / 7 / 7 / 0' ? '  ✓ ' : '  ✗ ') + '概览：对象 ' + nums.replace(/ \/ /g, ' · ').replace('14 · ', '').replace('7 · ', '入口闸已过 7 · ').replace('7 · ', '待修 7 · ').replace('0', '用进游戏 0').replace(/^/, ''));
  console.log('  ' + (await ev(`document.querySelector('.rs-runsum').textContent.replace(/\\s+/g, ' ').trim()`)));
  console.log('  ' + (await ev(`[...document.querySelectorAll('.bc-cat')].map((b) => b.textContent.trim()).join(' | ')`)));
  console.log('  ' + (await ev(`document.querySelector('.bai [data-target]').textContent.replace(/\\s+/g, ' ').trim()`)));
  const posts = await ev(`window.__posts`);
  console.log((posts.length === 0 ? '  ✓ ' : '  ✗ ') + '这次冒烟全程只发了 GET（POST 数：' + posts.length + (posts.length ? '：' + posts.join('；') : '') + '）');
  console.log((errs.length === 0 ? '  ✓ ' : '  ✗ ') + '页面没有抛异常' + (errs.length ? '：' + errs.join(' | ') : ''));
  await ev(`closeResources(); true`);
  ws.close();
} catch (e) { console.error('脚本异常：' + (e.stack || e)); process.exitCode = 1; } finally { chrome.kill('SIGKILL'); fs.rmSync('/tmp/pg-s1/chrome', { recursive: true, force: true }); }
