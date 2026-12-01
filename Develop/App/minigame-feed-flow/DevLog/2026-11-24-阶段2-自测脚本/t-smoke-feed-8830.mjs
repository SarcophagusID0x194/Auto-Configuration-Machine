// 阶段 2 · 真实 8830 只读冒烟（不重启、不发任何非 GET 请求）：
// 验①控制台认出取料流、它的启动页只有一个题目框；②游戏产线的页面没被带偏（四空向导 / 17 个节点 / 验收与写总结按钮 / 资源台）；
// ③页面零异常、POST 数为 0。017 是厂长的真实单——只看不碰（不开调改台）。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const OUT = '/tmp/pg-s2/shots';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms) => { const t0 = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(250); } };
let pass = 0, fail = 0; const t = (n, c, x) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (x ? '   ' + String(x).slice(0, 260) : '')); };
fs.rmSync('/tmp/pg-s2/chrome', { recursive: true, force: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9337', '--user-data-dir=/tmp/pg-s2/chrome', '--window-size=1480,960', '--no-first-run', '--disable-extensions', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch('http://127.0.0.1:9337/json/version')).ok) break; } catch {} await sleep(300); }
  const page = (await (await fetch('http://127.0.0.1:9337/json')).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); const errs = [];
  ws.addEventListener('message', (ev0) => { const m = JSON.parse(ev0.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split('\n')[0]); });
  const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(OUT + '/' + name + '.png', Buffer.from(r.data, 'base64')); console.log('     📷 ' + name); };
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1480, height: 960, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:8830/' });
  /* 保险：先验拦截——非 GET 一律拦下并计数（这一轮不该有任何写请求） */
  for (let i = 0; i < 60; i++) { try { if (await ev(`typeof APPS !== 'undefined' && APPS.length`)) break; } catch {} await sleep(300); }
  await ev(`(() => { const real = window.fetch.bind(window); window.__posts = []; window.fetch = (input, init) => { const method = ((init && init.method) || 'GET').toUpperCase(); if (method !== 'GET') { window.__posts.push(method + ' ' + (typeof input === 'string' ? input : input.url)); return Promise.resolve(new Response(JSON.stringify({ ok: false, error: '只读冒烟：写请求已拦' }), { status: 200, headers: { 'content-type': 'application/json' } })); } return real(input, init); }; return true; })()`);
  t('先验拦截生效', await ev(`fetch('/api/flow-action', { method: 'POST', body: '{}' }).then((r) => r.json()).then((x) => /拦/.test(x.error))`));
  await ev(`window.__posts.length = 0; true`);

  /* ① 取料流 */
  t('应用清单里有「小游戏取料流」且是流程型', await ev(`(() => { const a = APPS.find((x) => x.dir === 'minigame-feed-flow'); return !!a && a.hasFlow === true && a.name === '小游戏取料流'; })()`));
  t('它的页签：启动 / 流程 / Bot 库 / 结果（没有游戏的「全景视图」）', await ev(`JSON.stringify(VTABS[APPS.findIndex((a) => a.dir === 'minigame-feed-flow')]) === JSON.stringify(['启动视图', '流程视图', 'Bot 库', '结果视图'])`), await ev(`JSON.stringify(VTABS[APPS.findIndex((a) => a.dir === 'minigame-feed-flow')])`));
  t('它的流程图：7 个节点 / 6 个岗位 / 人工闸叫「你拍板」', await ev(`(() => { const f = FLOWS[APPS.findIndex((a) => a.dir === 'minigame-feed-flow')]; return f && f.steps.length === 7 && f.bots.length === 6 && f.steps.filter((s) => s.mode === 'human').length === 1 && f.steps.find((s) => s.mode === 'human').name === '你拍板'; })()`));
  await ev(`(() => { const i = APPS.findIndex((a) => a.dir === 'minigame-feed-flow'); select(i, document.querySelector('.app-item[data-i="' + i + '"]')); return true; })()`);
  await sleep(500);
  const wz = await ev(`({ topic: !!document.getElementById('wz-topic'), proto: !!document.getElementById('wz-proto'), eyes: !!document.getElementById('wz-eyes'), title: (document.getElementById('wz-title') || {}).value, go: (document.getElementById('wz-go') || {}).textContent, tabs: [...document.querySelectorAll('[data-vtab]')].map((b) => b.dataset.vtab), ph: (document.getElementById('wz-topic') || {}).placeholder })`);
  t('启动页只有一个题目框：有 wz-topic，没有四空与长眼睛', wz.topic && !wz.proto && !wz.eyes, JSON.stringify(wz));
  t('这一单默认叫「取料」，按钮是「发起并运行」', wz.title === '取料' && wz.go === '发起并运行');
  t('没选单时页签只有「启动视图」（与游戏产线同一规矩）', JSON.stringify(wz.tabs) === JSON.stringify(['启动视图']), JSON.stringify(wz.tabs));
  t('题目框的示例提示在', /框架选型深读/.test(wz.ph || ''));
  t('isFeed()：取料流下为真', await ev(`isFeed() === true`));
  await shot('feed-8830-启动页');
  t('启动页上「发起并运行」的点击处理会读题目框（读了 wz-topic）', await ev(`document.getElementById('wz-go').onclick.toString().includes('wz-topic')`));

  /* ② 游戏产线没被带偏 */
  await ev(`(() => { const i = APPS.findIndex((a) => a.dir === 'minigame-develop-flow'), run = RUNS.find((r) => r.runId === 'RUN-1123-017'); select(i, document.querySelector('.app-item[data-i="' + i + '"]'), run); curView = '流程视图'; renderStage(); return true; })()`);
  const nodes = await until(() => ev(`document.querySelectorAll('.fnode').length === 17`), 15000);
  t('游戏产线 017：流程视图 17 个节点照常', !!nodes, await ev(`document.querySelectorAll('.fnode').length`));
  t('isFeed()：游戏产线下为假', await ev(`isFeed() === false`));
  const bar = await ev(`({ review: (document.getElementById('review-btn') || {}).textContent, summary: !!document.getElementById('summary-run-btn'), gate: [...document.querySelectorAll('[data-gate]')].map((b) => b.textContent.trim()) })`);
  t('操作栏：「去验收」「写总结」都在，闸口按钮叫「去验收」', bar.review === '🚩 去验收' && bar.summary && bar.gate.includes('🚩 去验收'), JSON.stringify(bar));
  t('验收入口仍通向调改台（没被分流到过目面板）', await ev(`document.getElementById('review-btn').onclick.toString().includes('openPlayground()') && document.querySelector('[data-gate]').onclick.toString().includes('openPlayground()')`));
  await ev(`[...document.querySelectorAll('[data-vtab]')].find((b) => b.dataset.vtab === '启动视图').click(); true`);
  await until(() => ev(`!!document.getElementById('wz-proto')`), 8000);
  t('启动视图仍是四空向导（有原型框，没有题目框）', await ev(`!!document.getElementById('wz-proto') && !document.getElementById('wz-topic')`));
  await ev(`[...document.querySelectorAll('[data-vtab]')].find((b) => b.dataset.vtab === 'Bot 库').click(); true`);
  await sleep(600);
  t('Bot 库照常（16 个岗位卡）', await ev(`document.querySelectorAll('.bot-card, .bot-item, [data-bot]').length >= 15`), await ev(`document.querySelectorAll('.bot-card, .bot-item, [data-bot]').length`));
  await ev(`[...document.querySelectorAll('[data-vtab]')].find((b) => b.dataset.vtab === 'Bot 库').click(); true`);
  await ev(`(() => { curView = '结果视图'; renderStage(); return true; })()`);
  await sleep(900);
  const res = await ev(`({ res: !!document.querySelector('#run-result-panel [onclick="openResources()"]'), play: [...document.querySelectorAll('#run-result-panel a')].filter((a) => /试玩/.test(a.textContent)).length, empty: (document.querySelector('#run-result-panel .empty-sm') || {}).textContent || '' })`);
  t('结果视图：有「资源台」按钮（取料流才隐藏）', res.res, JSON.stringify(res));
  t('过目面板的函数在、入口分流函数在', await ev(`typeof openFeedGate === 'function' && typeof closeFeedGate === 'function' && typeof fgMd === 'function'`));
  t('fgMd 会画表格（候选单与口味表都是表）', await ev(`(() => { const h = fgMd('| 仓库 | ★ |\\n|---|---|\\n| a/b | 12 |'); return /<table>/.test(h) && /<th>仓库<\\/th>/.test(h) && /<td>a\\/b<\\/td>/.test(h) && /<td>12<\\/td>/.test(h); })()`));
  t('fgMd 先转义再拼（外部简介里的尖括号不会变成标签）', await ev(`!/<script|<img/.test(fgMd('> <script>alert(1)</script> <img src=x onerror=alert(1)>'))`));
  const B = String.fromCharCode(96), Q = B.repeat(4), q3 = B.repeat(3);   // 用拼的，免得测试脚本自己被嵌套反引号绕晕
  const md4 = '\n' + Q + 'markdown\n# x\n' + q3 + '\njs\n' + q3 + '\n' + Q + '\n\n## 之后';
  t('fgMd 认四反引号围栏（任务书包模板用）', await ev(`(() => { const h = fgMd(${JSON.stringify(md4)}); return (h.match(/doc-pre/g) || []).length === 1 && /doc-h2/.test(h) && !/doc-h1/.test(h.replace(/<pre[\\s\\S]*?<\\/pre>/, '')); })()`));
  const posts = await ev(`window.__posts`);
  t('全程没有发任何写请求', posts.length === 0, JSON.stringify(posts));
  t('页面没有抛异常', errs.length === 0, errs.join(' | '));
  console.log('\n通过 ' + pass + ' / 失败 ' + fail);
  ws.close();
} catch (e) { fail++; console.error('脚本异常：' + (e.stack || e)); console.log('\n通过 ' + pass + ' / 失败 ' + fail); } finally { chrome.kill('SIGKILL'); fs.rmSync('/tmp/pg-s2/chrome', { recursive: true, force: true }); }
