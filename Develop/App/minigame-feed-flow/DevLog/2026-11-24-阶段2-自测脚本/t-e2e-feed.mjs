// 阶段 2 · 端到端（测试实例 8833，带 FEED_AI=off：执行器不派 AI，任务书照常落盘）。
// 走一遍：向导发起 → 找料（真打 GitHub，只读）→ 初评（派单已关 → 失败）→ 手工补一份合格的初评产物、重启执行器 →
// 断线直通进闸 → 过目面板（第①道）→ 驳回 → 执行器落结论（重做初评、归档旧产物、带上厂长的话）→ 第②道面板外观。
// 会写共享任务目录里的一次性测试单——测完由 t-e2e-clean.sh 清理。016/017 全程不碰。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const ROOT = '/Users/dongchunguang/DCG/Work/XX_MiniGame2';
const APP = ROOT + '/OS/App/minigame-feed-flow';
const TASKS = ROOT + '/Runtime/tasks';
const RUNDIR = TASKS + '/minigame-feed-flow-RUN-1124-001';
const WS = RUNDIR + '/WorkSpace';
const OUT = '/tmp/pg-s2/shots';
const PORT = 8833, CDP = 9338;
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms, step = 500) => { const t0 = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(step); } };
let cand = null;   // 候选单（发起后由找料产出；续跑时直接读）
let pass = 0, fail = 0; const t = (n, c, x) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (x ? '   ' + String(x).slice(0, 300) : '')); };
const state = () => { try { return JSON.parse(fs.readFileSync(RUNDIR + '/state.json', 'utf8')); } catch { return null; } };
const json = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const exists = (p) => fs.existsSync(p);
const startRunner = () => { const c = spawn(process.execPath, [APP + '/runner.mjs', '--run', RUNDIR], { env: { ...process.env, FEED_AI: 'off' }, stdio: 'ignore', detached: true }); c.unref(); return c.pid; };

const RESUME = process.argv.includes('--resume');   // 续跑：测试单与候选单已在，跳过发起与找料，从「补初评产物进闸」开始
const BASE = RESUME ? 0 : 1;   // 写请求的计数基线：完整跑有那一发发起；续跑没有
if (exists(RUNDIR) && !RESUME) { console.error('测试单目录已存在，先清理：' + RUNDIR); process.exit(2); }
if (RESUME && exists(RUNDIR + '/state.json')) {
  const s = state();
  for (const k of ['fetch', 'read', 'refine', 'stash', 'accept', 'screen']) Object.assign(s.steps[k], { state: 'pending', doneCount: 0, finished_at: null, error: null, artifact: null, attempt: 0 });
  for (const k of ['fetch', 'read', 'refine', 'stash', 'accept', 'screen']) { delete s.steps[k].redo; delete s.steps[k].redoWhy; }
  Object.assign(s, { status: 'failed', round: 1, verdict: null, gate_seen: '', gate_passed: 0, stash_fail: 0, review: { pending: false, since: null, last_reason: '' } });
  fs.writeFileSync(RUNDIR + '/state.json', JSON.stringify(s, null, 2));
}
fs.rmSync('/tmp/pg-s2/chrome', { recursive: true, force: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=' + CDP, '--user-data-dir=/tmp/pg-s2/chrome', '--window-size=1480,960', '--no-first-run', '--disable-extensions', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch('http://127.0.0.1:' + CDP + '/json/version')).ok) break; } catch {} await sleep(300); }
  const page = (await (await fetch('http://127.0.0.1:' + CDP + '/json')).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); const errs = [];
  ws.addEventListener('message', (ev0) => { const m = JSON.parse(ev0.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split('\n')[0]); });
  const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(OUT + '/' + name + '.png', Buffer.from(r.data, 'base64')); console.log('     📷 ' + name); };
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1480, height: 960, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/' });
  for (let i = 0; i < 60; i++) { try { if (await ev(`typeof APPS !== 'undefined' && APPS.length`)) break; } catch {} await sleep(300); }
  /* 拦截：只放行 /api/flow-start 与 /api/flow-action（这两个要真发给 8833）；其余写请求一律拦下并计数 */
  await ev(`(() => { const real = window.fetch.bind(window); window.__stub = { blocked: [], sent: [] };
    window.fetch = (input, init) => { const url = typeof input === 'string' ? input : input.url, method = ((init && init.method) || 'GET').toUpperCase(), ep = url.split('?')[0];
      if (method !== 'GET' && !['/api/flow-start', '/api/flow-action'].includes(ep)) { window.__stub.blocked.push(method + ' ' + ep); return Promise.resolve(new Response(JSON.stringify({ ok: false, error: '测试拦截', __stub: 1 }), { status: 200, headers: { 'content-type': 'application/json' } })); }
      if (method !== 'GET') window.__stub.sent.push(method + ' ' + ep);
      return real(input, init); }; return true; })()`);
  t('先验拦截生效（调改台的写接口被拦下）', await ev(`fetch('/api/playground-chat', { method: 'POST', body: '{}' }).then((r) => r.json()).then((x) => x.__stub === 1)`));
  await ev(`window.__stub.blocked.length = 0; true`);   // 上面那一发是验证拦截用的，清掉，后面才好断言「其余写接口一个没发」
  t('测试实例可达', (await fetch('http://127.0.0.1:' + PORT + '/api/apps')).status === 200);

  /* ①②③ 向导发起 → 找料 → 初评失败（续跑时跳过） */
  if (!RESUME) {
  /* ① 向导发起 */
  await ev(`(() => { const i = APPS.findIndex((a) => a.dir === 'minigame-feed-flow'); select(i, document.querySelector('.app-item[data-i="' + i + '"]')); return true; })()`);
  await sleep(400);
  await ev(`document.getElementById('wz-title').value = '取料·端到端测试单'; document.getElementById('wz-topic').value = '框架选型深读：ECS / 事件与响应式 / GAS 技能系统 / 2D 小引擎 / WebGPU 与 three 生态 / 调试小件'; true`);
  const goW = await ev(`({ w: document.getElementById('wz-go').getBoundingClientRect().width, h: document.getElementById('wz-go').getBoundingClientRect().height, lines: Math.round(document.getElementById('wz-go').getBoundingClientRect().height / 20) })`);
  t('「发起并运行」按钮不折行（一行高）', goW.w > 100 && goW.w / goW.h > 2.2, JSON.stringify(goW));
  const t0 = Date.now();
  await ev(`document.getElementById('wz-go').click(); true`);
  const started = await until(() => state(), 15000);
  t('点「发起并运行」→ 建了 Run（控制台发起接口认这份流程图与规则文件）', !!started && started.status !== undefined, started ? started.run_id + ' · status=' + started.status : '');
  t('发起请求真发了、只发了这一条', JSON.stringify(await ev(`window.__stub.sent`)) === JSON.stringify(['POST /api/flow-start']), JSON.stringify(await ev(`window.__stub.sent`)));
  const st0 = state() || {};
  t('Run 档案：题目落在「想法」格（refs/idea.md 的引用行 + input.json.idea）', exists(WS + '/refs/idea.md') && /框架选型深读/.test(fs.readFileSync(WS + '/refs/idea.md', 'utf8')) && /框架选型深读/.test((json(WS + '/refs/input.json') || {}).idea?.text || ''));
  t('Run 档案：图纸快照 / 绑定（两个 AI 岗绑到管家）/ 6 张岗位卡 / 7 个步骤位', exists(RUNDIR + '/flow.yaml') && ((json(RUNDIR + '/bindings.json') || {}).screener || {}).engine === 'OpenMausBot' && ((json(RUNDIR + '/bindings.json') || {}).refiner || {}).engine === 'OpenMausBot' && fs.readdirSync(RUNDIR + '/bots').length === 6 && Object.keys(st0.steps || {}).length === 7);
  t('标题是「取料·端到端测试单」', (st0.title || '') === '取料·端到端测试单', st0.title);
  t('发起接口走完了全程（首测在这里断过：写 task.yaml 报错、执行器没派生）：任务容器建了、执行器派生了', await until(() => exists(TASKS + '/minigame-feed-flow/task.yaml') && exists(RUNDIR + '/runner.log'), 12000) !== null, 'task.yaml=' + exists(TASKS + '/minigame-feed-flow/task.yaml') + ' runner.log=' + exists(RUNDIR + '/runner.log'));
  t('执行器真启动了（账本状态离开 ready）', await until(() => { const s = state(); return s && s.status !== 'ready' && s.runner_pid ? s : null; }, 12000) !== null, JSON.stringify({ status: (state() || {}).status, pid: (state() || {}).runner_pid }));

  /* ② 找料（真打 GitHub）→ 初评（派单已关） */
  console.log('     …等找料跑完（真打 GitHub，只读）');
  const sc = await until(() => { const s = state(); return s && s.steps.scout.state !== 'running' && s.steps.scout.state !== 'pending' ? s : null; }, 9 * 60000, 2000);
  t('找料完成（板载，不花 token）', !!sc && sc.steps.scout.state === 'done', sc ? sc.steps.scout.state + ' · ' + ((Date.now() - t0) / 1000).toFixed(0) + ' 秒' : '');
  cand = json(WS + '/docs/candidates.json');
  t('候选单：名单直取 20 个全中 + 关键词搜到的新面孔', !!cand && cand.stats.seedOk === 20 && cand.items.length > 40 && cand.items.filter((x) => !x.seed).length > 20, cand ? JSON.stringify(cand.stats) : '');
  t('候选单：人读的 md 与简介快照都在', exists(WS + '/docs/candidates.md') && fs.readdirSync(WS + '/docs/readme').length > 50);
  const fin = await until(() => { const s = state(); return s && s.status === 'failed' ? s : null; }, 60000);
  t('初评：派单已关 → 两次都没交齐 → 步骤失败、整单停下（没去碰管家）', !!fin && fin.steps.screen.state === 'failed' && fin.steps.screen.attempt === 1 && fin.steps.accept.state === 'pending', fin ? 'screen=' + fin.steps.screen.state + ' attempt=' + fin.steps.screen.attempt : '');
  const brief1 = fs.existsSync(RUNDIR + '/stages/screen/brief.unsent.md') ? fs.readFileSync(RUNDIR + '/stages/screen/brief.unsent.md', 'utf8') : '';
  t('初评任务书落在了步骤记录里：候选表 + 口味表 + 交付形状；第一次不是重做', /候选清单（\d+ 个）/.test(brief1) && /六把尺/.test(brief1) && /shortlist\.json/.test(brief1) && !/这是重做/.test(brief1), brief1.length + ' 字');
  t('事件里写明是派单被关，不是管家出错', /管家派单已关/.test(fs.readFileSync(RUNDIR + '/events.ndjson', 'utf8')));
  t('进度：找料 1 / 8', (fin.progress || {}).done === 1 && fin.progress.total === 8, JSON.stringify(fin.progress));

  /* ③ 页面：流程视图 */
  await ev(`(() => { const run = RUNS.find((r) => r.runId === 'RUN-1124-001'); const i = APPS.findIndex((a) => a.dir === 'minigame-feed-flow'); select(i, document.querySelector('.app-item[data-i="' + i + '"]'), run); curView = '流程视图'; renderStage(); return true; })()`);
  await until(() => ev(`document.querySelectorAll('.fnode').length === 7`), 15000);
  t('流程视图：7 个节点', await ev(`document.querySelectorAll('.fnode').length === 7`));
  t('流程视图：找料=完成、初评=失败（状态照账本画）', /s-done/.test(await ev(`document.querySelector('.fnode[data-node="scout"]').className + ' ' + document.querySelector('.fnode[data-node="scout"] .fn-state').className`)) && /s-failed/.test(await ev(`document.querySelector('.fnode[data-node="screen"] .fn-state').className`)), await ev(`document.querySelector('.fnode[data-node="screen"] .fn-state').textContent.trim()`));
  t('操作栏：失败态没有「去拍板」、也没有「写总结」', !(await ev(`!!document.getElementById('review-btn') || !!document.getElementById('summary-run-btn')`)));
  await shot('feed-8833-找料完初评败');
  } else { cand = json(WS + '/docs/candidates.json'); console.log('     …续跑模式：跳过发起与找料，直接从「补初评产物进闸」开始（候选 ' + (cand ? cand.items.length : 0) + ' 个）'); }

  /* ④ 手工补一份合格的初评产物，重启执行器 → 断线直通进闸 */
  const screened = cand.screened, by = Object.fromEntries(cand.items.map((x) => [x.name, x]));
  const deep = ['pmndrs/koota', 'NateTheGreatt/bitECS', 'kutuluk/js13k-ecs'].filter((n) => screened.includes(n));
  fs.writeFileSync(WS + '/docs/shortlist.json', JSON.stringify({ topic: cand.topic, deep, verdicts: screened.map((n, i) => ({ name: n, grade: deep.includes(n) ? 'deep' : 'skip', why: deep.includes(n) ? '测试用：' + (by[n] || {}).desc : '测试用：先不读', focus: deep.includes(n) ? '看查询' : '' })) }, null, 1));
  fs.writeFileSync(WS + '/docs/shortlist.md', '# 深读名单（测试用假件）\n\n建议深读下面 ' + deep.length + ' 个：都是为了对照我们自己的百行 ECS——看查询怎么写、变更怎么缓存、事件怎么接。其余先不读，理由见各条。\n\n## 值得深读\n' + deep.map((n) => '- `' + n + '`——' + (by[n] || {}).desc).join('\n') + '\n\n## 不取\n' + screened.filter((n) => !deep.includes(n)).map((n) => '- `' + n + '`——测试用：这一轮先不读').join('\n') + '\n');
  { const s = state(); Object.assign(s.steps.screen, { state: 'pending', error: null, finished_at: null }); s.status = 'running'; s.finished_at = null; fs.writeFileSync(RUNDIR + '/state.json', JSON.stringify(s, null, 2)); }
  startRunner();
  const gate1 = await until(() => { const s = state(); return s && s.status === 'needs-human' ? s : null; }, 30000);
  t('重启执行器：初评产物已齐 → 不重派直接算完成 → 进闸（第①道）', !!gate1 && gate1.steps.screen.state === 'done' && gate1.steps.accept.state === 'needs-human', gate1 ? 'screen=' + gate1.steps.screen.state + ' accept=' + gate1.steps.accept.state : '');
  t('事件里有「产物已在，不重派」', /产物已在（上次派单在本端断开期间完成），不重派/.test(fs.readFileSync(RUNDIR + '/events.ndjson', 'utf8')));
  const g1 = json(WS + '/docs/gate.json');
  t('过目清单：第①道、先看深读名单、材料里有候选单', !!g1 && g1.stage === 1 && g1.files[0].path === 'WorkSpace/docs/shortlist.md' && g1.files.some((f) => f.label === '候选单'), g1 ? JSON.stringify(g1.files.map((f) => f.label)) : '');

  /* ⑤ 过目面板（第①道） */
  await ev(`refreshRuns(); true`); await sleep(1500);
  await ev(`(() => { const run = RUNS.find((r) => r.runId === 'RUN-1124-001'); const i = APPS.findIndex((a) => a.dir === 'minigame-feed-flow'); select(i, document.querySelector('.app-item[data-i="' + i + '"]'), run); curView = '流程视图'; renderStage(); return true; })()`);
  await until(() => ev(`(document.getElementById('review-btn') || {}).textContent === '🚩 去拍板'`), 10000);
  t('操作栏出现「🚩 去拍板」，没有「写总结」', await ev(`(document.getElementById('review-btn') || {}).textContent === '🚩 去拍板' && !document.getElementById('summary-run-btn')`));
  await ev(`document.getElementById('review-btn').click(); true`); await sleep(1200);
  t('点开的是过目面板（不是调改台）', await ev(`!!document.querySelector('.fg-panel[aria-label="取料 · 过目"]') && !document.querySelector('.pg-panel[aria-label="调改台"]')`));
  t('左栏：材料清单与过目清单一致，第一项「深读名单」选中', await ev(`document.querySelectorAll('.fg-file').length === ${g1.files.length} && document.querySelector('.fg-file.is-on span').textContent === '深读名单'`), await ev(`[...document.querySelectorAll('.fg-file span:first-child')].map((x) => x.textContent).join(' | ')`));
  await until(() => ev(`! /读取中/.test(document.getElementById('fg-doc').textContent)`), 8000);
  t('中栏：深读名单渲染成了标题与列表', await ev(`/深读名单/.test(document.getElementById('fg-doc').textContent) && document.querySelectorAll('#fg-doc .doc-h1').length === 1 && document.querySelectorAll('#fg-doc .doc-li').length >= 3`));
  await ev(`[...document.querySelectorAll('.fg-file')].find((b) => b.textContent.includes('候选单')).click(); true`); await sleep(1500);
  t('点「候选单」：表格画出来了（名单直取 20 行 + 搜到的新面孔）', await ev(`document.querySelectorAll('#fg-doc table').length >= 2 && document.querySelectorAll('#fg-doc tbody tr').length >= 50 && /bitECS/.test(document.getElementById('fg-doc').textContent)`), await ev(`document.querySelectorAll('#fg-doc table').length + ' 张表 · ' + document.querySelectorAll('#fg-doc tbody tr').length + ' 行'`));
  t('中栏：外部简介里的尖括号没有变成标签', await ev(`!document.querySelector('#fg-doc script, #fg-doc img, #fg-doc iframe')`));
  t('右栏：通过按钮叫「按这个名单读」、驳回要写原因', await ev(`document.getElementById('fg-accept').textContent === '✅ 按这个名单读' && !!document.getElementById('fg-reason') && document.getElementById('fg-reason').maxLength === 4000`));
  await shot('feed-8833-过目面板第1道');
  await ev(`document.getElementById('fg-reject').click(); true`); await sleep(500);
  t('不写原因点驳回：被拦下，面板还在，没发请求', await ev(`!!document.querySelector('.fg-panel') && window.__stub.sent.length === ${BASE} && /驳回要写一句/.test(document.body.textContent)`));
  const REASON = '只读前 1 个：去掉 kutuluk/js13k-ecs';
  await ev(`const ta = document.getElementById('fg-reason'); ta.value = ${JSON.stringify(REASON)}; ta.dispatchEvent(new Event('input', { bubbles: true })); true`);
  t('原因框计数跟着走', await ev(`document.getElementById('fg-n').textContent === '${REASON.length}'`), await ev(`document.getElementById('fg-n').textContent`));
  await ev(`document.getElementById('fg-reject').click(); true`);
  await until(() => ev(`!document.querySelector('.fg-panel')`), 8000);
  t('提交驳回：面板关闭、请求真发了', await ev(`!document.querySelector('.fg-panel') && window.__stub.sent.length === ${BASE + 1} && window.__stub.sent[${BASE}] === 'POST /api/flow-action'`), JSON.stringify(await ev(`window.__stub.sent`)));

  /* ⑥ 执行器落结论 */
  const rej = await until(() => { const s = state(); return s && s.status === 'failed' && s.steps.screen.attempt >= 2 ? s : null; }, 60000);
  t('执行器落结论：驳回 → 初评重做（派单已关 → 再次失败停下）', !!rej, rej ? 'screen=' + rej.steps.screen.state + ' attempt=' + rej.steps.screen.attempt : '');
  const rv = json(RUNDIR + '/review/1-reject.json');
  t('验收记录：review/1-reject.json，原因一字不差', !!rv && rv.verdict === 'reject' && rv.reason === REASON && rv.round === 1, rv ? rv.reason : '');
  t('账本：闸口回到待处理、结论清空、轮次前移、初评带上「必须重做」与厂长的话', !!rej && rej.steps.accept.state === 'pending' && rej.verdict === null && rej.round === 2 && rej.steps.screen.redo === true && rej.steps.screen.redoWhy === REASON, rej ? JSON.stringify({ accept: rej.steps.accept.state, verdict: rej.verdict, round: rej.round, redo: rej.steps.screen.redo, redoWhy: rej.steps.screen.redoWhy }) : '');
  t('上一轮的初评产物归档了（挪进步骤记录，不是删）', exists(RUNDIR + '/stages/screen/上一次-1/shortlist.json') && exists(RUNDIR + '/stages/screen/上一次-1/shortlist.md'));
  const brief2 = fs.readFileSync(RUNDIR + '/stages/screen/brief.unsent.md', 'utf8');
  t('重做的任务书：带「这是重做」与厂长原话', /这是重做/.test(brief2) && brief2.includes(REASON));
  t('进度：找料 1 + 初评 1 + 闸口第 1 道结论 1 = 3 / 8', rej && rej.progress.done === 3, JSON.stringify(rej.progress));

  /* ⑦ 第②道的面板外观（手工摆一份，不走执行器） */
  fs.mkdirSync(WS + '/docs/items/demo-item/Cards/代码框架/demo-card', { recursive: true });
  fs.writeFileSync(WS + '/docs/verdict.md', '# 选型结论 · 框架选型深读（测试用假件）\n\n## 一句话结论\n\n测试用。\n\n## 可直接内置\n\n- 无\n\n## 学不抄\n\n- 无\n\n## 必须自写\n\n- 无\n');
  fs.writeFileSync(WS + '/docs/leads.md', '# 新线索\n\n没有（测试用）。\n');
  fs.writeFileSync(WS + '/docs/items/demo-item/meta.yaml', 'id: demo-item\n');
  fs.writeFileSync(WS + '/docs/items/demo-item/Cards/代码框架/demo-card/真源.md', '---\nid: demo-card\n---\n## 一句话\n测试卡。\n');
  { const s = state(); Object.assign(s, { status: 'needs-human', finished_at: null }); Object.assign(s.steps, { read: { ...s.steps.read, state: 'done', doneCount: 1 }, refine: { ...s.steps.refine, state: 'done', doneCount: 1 }, fetch: { ...s.steps.fetch, state: 'done', doneCount: 1 } }); Object.assign(s.steps.accept, { state: 'needs-human' }); s.review = { ...(s.review || {}), pending: true }; s.round = 4; fs.writeFileSync(RUNDIR + '/state.json', JSON.stringify(s, null, 2)); }
  // 用执行器自己的清单函数出第②道的过目清单：借 --dry 之外的入口没有导出 → 照 writeGate 的形状手写，只测面板
  fs.writeFileSync(WS + '/docs/gate.json', JSON.stringify({ stage: 2, title: '拍板② · 过目结论与卡草稿', hint: '通过＝存成入库候选包（还没进资源库）。不满意：驳回，写一句哪里不对。深读后想换名单：驳回并以「重选名单：…」开头。', files: [{ path: 'WorkSpace/docs/verdict.md', label: '选型结论' }, { path: 'WorkSpace/docs/leads.md', label: '新线索' }, { path: 'WorkSpace/docs/reads/kutuluk__js13k-ecs.md', label: '深读单 · kutuluk/js13k-ecs' }, { path: 'WorkSpace/docs/items/demo-item/Cards/代码框架/demo-card/真源.md', label: '入库件 demo-item · demo-card' }] }, null, 1));
  fs.mkdirSync(WS + '/docs/reads', { recursive: true }); fs.writeFileSync(WS + '/docs/reads/kutuluk__js13k-ecs.md', '# kutuluk/js13k-ecs · 深读单\n\n测试用假件。\n\n## 1 它是什么\n\n- 测试。\n');
  await ev(`refreshRuns(); true`); await sleep(1500);
  await ev(`(() => { const run = RUNS.find((r) => r.runId === 'RUN-1124-001'); const i = APPS.findIndex((a) => a.dir === 'minigame-feed-flow'); select(i, document.querySelector('.app-item[data-i="' + i + '"]'), run); curView = '流程视图'; renderStage(); return true; })()`);
  await until(() => ev(`(document.getElementById('review-btn') || {}).textContent === '🚩 去拍板'`), 10000);
  await ev(`document.getElementById('review-btn').click(); true`); await sleep(1500);
  t('第②道面板：标题「拍板② · 过目结论与卡草稿」', /拍板② · 过目结论与卡草稿/.test(await ev(`document.getElementById('fg-sub').textContent`)), await ev(`document.getElementById('fg-sub').textContent`));
  t('第②道面板：通过按钮叫「通过，存候选包」，提示里有「重选名单」', await ev(`document.getElementById('fg-accept').textContent === '✅ 通过，存候选包' && /重选名单/.test(document.getElementById('fg-side').textContent)`));
  t('第②道面板：材料有选型结论 / 新线索 / 深读单 / 卡', await ev(`['选型结论', '新线索'].every((x) => [...document.querySelectorAll('.fg-file span:first-child')].some((s) => s.textContent === x)) && document.querySelectorAll('.fg-file').length === 4`), await ev(`[...document.querySelectorAll('.fg-file span:first-child')].map((x) => x.textContent).join(' | ')`));
  await ev(`[...document.querySelectorAll('.fg-file')].find((b) => b.textContent.includes('demo-card')).click(); true`); await sleep(1200);
  t('点卡：卡片正文显示出来了（字段头当文本，不当标签）', await ev(`/id: demo-card/.test(document.getElementById('fg-doc').textContent) && !document.querySelector('#fg-doc script, #fg-doc img')`));
  await ev(`document.querySelector('#fg-exit').click(); true`); await sleep(400);
  t('退出按钮关面板；Esc 也能关', await ev(`(async () => { openFeedGate(); await new Promise((r) => setTimeout(r, 300)); const a = !!document.querySelector('.fg-panel'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await new Promise((r) => setTimeout(r, 400)); return a && !document.querySelector('.fg-panel'); })()`));
  t('第②道这段只看没提交：写请求仍只有发起 + 那一次驳回', JSON.stringify(await ev(`window.__stub.sent`)) === JSON.stringify(RESUME ? ['POST /api/flow-action'] : ['POST /api/flow-start', 'POST /api/flow-action']), JSON.stringify(await ev(`window.__stub.sent`)));
  t('其余写接口一个没发', (await ev(`window.__stub.blocked.length`)) === 0, JSON.stringify(await ev(`window.__stub.blocked`)));
  t('页面没有抛异常', errs.length === 0, errs.join(' | '));
  console.log('\n通过 ' + pass + ' / 失败 ' + fail);
  ws.close();
} catch (e) { fail++; console.error('脚本异常：' + (e.stack || e)); console.log('\n通过 ' + pass + ' / 失败 ' + fail); } finally { chrome.kill('SIGKILL'); fs.rmSync('/tmp/pg-s2/chrome', { recursive: true, force: true }); }
