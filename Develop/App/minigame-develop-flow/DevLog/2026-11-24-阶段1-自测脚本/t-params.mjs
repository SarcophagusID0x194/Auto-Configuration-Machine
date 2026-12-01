// 「参数 · 直接调」专项实测（一次性）：无头 Chrome + 测试实例 8833 + 测试单 RUN-1124-T02 里的合成对象 t_param_demo。
// 会派 AI 的接口照例在页面里拦掉（只看发出去的指令文本）。验：面板按参数表出控件 → 拖一下画图壳真的按新值重画 → 写回指令 → 恢复默认。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const RUN = 'RUN-1124-T02', OUT = '/tmp/pg-s1/shots';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms) => { const t0 = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(250); } };
let pass = 0, fail = 0; const t = (n, c, x) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (x ? '   ' + String(x).slice(0, 220) : '')); };
fs.rmSync('/tmp/pg-s1/chrome', { recursive: true, force: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9336', '--user-data-dir=/tmp/pg-s1/chrome', '--window-size=1480,960', '--no-first-run', '--disable-extensions', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch('http://127.0.0.1:9336/json/version')).ok) break; } catch {} await sleep(300); }
  const page = (await (await fetch('http://127.0.0.1:9336/json')).json()).find((x) => x.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map(); const errs = [];
  ws.addEventListener('message', (ev0) => { const m = JSON.parse(ev0.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method === 'Runtime.exceptionThrown' && m.params.exceptionDetails.url !== 'about:srcdoc') errs.push((m.params.exceptionDetails.exception?.description || '').split('\n')[0]); });
  const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => { const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(OUT + '/' + name + '.png', Buffer.from(r.data, 'base64')); console.log('     📷 ' + name); };
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1480, height: 960, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:8833/' });
  for (let i = 0; i < 60; i++) { try { if (await ev(`typeof RUNS !== 'undefined' && RUNS.some(r => r.runId === '${RUN}')`)) break; } catch {} await sleep(300); }
  await ev(`(() => {
    const real = window.fetch.bind(window);
    window.__stub = { hits: {} };
    const j = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input.url, method = ((init && init.method) || 'GET').toUpperCase(), ep = url.split('?')[0];
      if (method === 'POST' && ['/api/playground-understand', '/api/playground-chat', '/api/flow-action'].includes(ep)) {
        window.__stub.hits[ep] = (window.__stub.hits[ep] || 0) + 1; window.__stub.last = { ep, body: JSON.parse((init && init.body) || '{}') };
        if (ep === '/api/flow-action') return Promise.resolve(j({ ok: false, error: '测试拦截', __stub: 1 }));
        if (ep === '/api/playground-understand') return Promise.resolve(j({ ok: true, __stub: 1, understand: { needChange: true, summary: '把默认参数改成这组值', options: [{ label: '按此执行', desc: '写回参数表 def 与绘制库默认值', final: true }] } }));
        return Promise.resolve(j({ ok: true, reply: '演示回执', rebuilt: true, checkpoint: 1, __stub: 1 }));
      }
      return real(input, init);
    }; return true; })()`);
  t('先验拦截生效', await ev(`fetch('/api/playground-understand', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((x) => x.__stub === 1)`));
  await ev(`(async () => { const i = APPS.findIndex((a) => a.dir === 'minigame-develop-flow'), run = RUNS.find((r) => r.runId === '${RUN}'); select(i, document.querySelector('.app-item[data-i="' + i + '"]'), run); await new Promise((r) => setTimeout(r, 900)); openResources(); return true; })()`);
  await sleep(1200);
  await ev(`document.querySelector('.rs-tab[data-t="objs"]').click(); true`);
  await until(() => ev(`document.querySelectorAll('.bc').length === 15`), 10000);
  await ev(`document.querySelector('.bc[data-name="t_param_demo"]').click(); true`);
  { const t0 = Date.now(); const got = await until(() => ev(`document.querySelectorAll('[data-params] .bm-p').length === 4`), 30000); const dt = Date.now() - t0;
  t('选最后一件（还没轮到后台验）→ 优先验它，参数面板出了 4 条控件，等了 ' + (dt / 1000).toFixed(1) + ' 秒', !!got && dt < 9000); }
  const panel = await ev(`({ h: document.querySelector('[data-params] .bm-ph').textContent.replace(/\\s+/g, ' ').trim(), labels: [...document.querySelectorAll('[data-params] .bm-p>i')].map((i) => i.textContent), types: [...document.querySelectorAll('[data-params] .bm-p [data-k]')].map((i) => i.tagName === 'SELECT' ? 'select' : i.type), vals: [...document.querySelectorAll('[data-params] .bm-p>em')].map((e) => e.textContent) })`);
  t('控件按参数表的类型出：颜色 / 滑杆 / 滑杆 / 下拉，默认值对', panel.labels.join('|') === '主色|墨线宽|折角|形状' && panel.types.join('|') === 'color|range|range|select' && panel.vals.join('|') === '#d9a441|1.5|30|圆' && /拖一下立即重渲染/.test(panel.h), JSON.stringify(panel));
  const px = () => ev(`(() => { const f = document.querySelector('[data-paneB] .wb-frame:not(.warm)'); const c = f.contentWindow.document.getElementById('c'); const g = c.getContext('2d'); return [[0.5, 0.25], [0.5, 0.5]].map(([a, b]) => { const d = g.getImageData(Math.round(c.width * a), Math.round(c.height * b), 1, 1).data; return d[0] + ',' + d[1] + ',' + d[2]; }); })()`);
  const p0 = await px();
  t('重画前：画图壳中间是默认主色 #d9a441（217,164,65）', p0[0] === '217,164,65', p0.join(' / '));
  await shot('params-1-默认');
  const set = (k, v) => ev(`(() => { const e = document.querySelector('[data-params] [data-k="${k}"]'); e.value = ${JSON.stringify(String(v))}; e.dispatchEvent(new Event('input', { bubbles: true })); if (e.tagName === 'SELECT') e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
  await set('main', '#2f4f8f'); await set('ink', 6); await set('fold', 10); await set('state', '方');
  await sleep(400);
  const vals = await ev(`[...document.querySelectorAll('[data-params] .bm-p>em')].map((e) => e.textContent).join('|')`);
  t('拖主色 / 墨线宽 / 折角，选形状 → 读数跟着变', vals === '#2f4f8f|6.0|10|方', vals);
  const p1 = await px();
  t('画图壳按新参数重画了：中间变成深蓝 #2f4f8f（47,79,143）', p1[0] === '47,79,143', p1.join(' / '));
  await shot('params-2-调过');
  const u0 = await ev(`window.__stub.hits['/api/playground-understand'] || 0`);
  await ev(`document.querySelector('[data-params] [data-writeback]').click(); true`);
  t('点「让 AI 把这组值写成默认」→ 发出理解单（拦下了，没真派）', !!(await until(() => ev(`(window.__stub.hits['/api/playground-understand'] || 0) > ${u0}`), 8000)));
  const msg = await ev(`window.__stub.last.body.message`);
  t('指令里把改过的 4 个值都写上了，并说清写回哪里', /主色 = #2f4f8f/.test(msg) && /墨线宽 = 6/.test(msg) && /折角 = 10/.test(msg) && /形状 = 方/.test(msg) && /params 里的 def/.test(msg), msg.slice(0, 160));
  t('出的是一句话确认条（写回也要点「改」才动文件）', !!(await until(() => ev(`!!document.querySelector('.bai .ab-card.confirm:not(.seen) [data-go]')`), 5000)));
  await ev(`document.querySelector('.bai .ab-card.confirm:not(.seen) [data-no]').click(); true`);
  await ev(`document.querySelector('[data-params] [data-preset]').click(); true`);
  await sleep(400);
  t('点「恢复默认」→ 读数与画面都回到默认', (await ev(`[...document.querySelectorAll('[data-params] .bm-p>em')].map((e) => e.textContent).join('|')`)) === '#d9a441|1.5|30|圆' && (await px())[0] === '217,164,65');
  t('切到别的对象再切回来：调过的值还在', await ev(`(async () => { document.querySelector('[data-params] [data-k="fold"]').value = '60'; document.querySelector('[data-params] [data-k="fold"]').dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.bc[data-name="hero_messenger"]').click(); await new Promise((r) => setTimeout(r, 1500)); document.querySelector('.bc[data-name="t_param_demo"]').click(); await new Promise((r) => setTimeout(r, 1500)); return [...document.querySelectorAll('[data-params] .bm-p>em')].map((e) => e.textContent).join('|'); })()`) === '#d9a441|1.5|60|圆');
  t('没有参数表的对象（小信使）这边如实说没有、不出控件', await ev(`(async () => { document.querySelector('.bc[data-name="hero_messenger"]').click(); await new Promise((r) => setTimeout(r, 2000)); return document.querySelectorAll('[data-params] .bm-p').length === 0 && /没有机读参数表/.test(document.querySelector('[data-params]').textContent); })()`));
  t('页面没有抛异常', errs.length === 0, errs.join(' | '));
  console.log('\n通过 ' + pass + ' / 失败 ' + fail);
  ws.close();
} catch (e) { fail++; console.error('脚本异常：' + (e.stack || e)); console.log('\n通过 ' + pass + ' / 失败 ' + fail); } finally { chrome.kill('SIGKILL'); fs.rmSync('/tmp/pg-s1/chrome', { recursive: true, force: true }); }
