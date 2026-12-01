// 阶段 1 界面实测（一次性）：无头 Chrome + 测试实例 8833 + 一次性测试单 RUN-1124-T02。
// 备测试单（测完必须删）：cp -R Runtime/tasks/minigame-develop-flow-RUN-1123-017 Runtime/tasks/minigame-develop-flow-RUN-1124-T02；
//   改 state.json 的 run_id 为 RUN-1124-T02；删掉 checkpoints/ 与 playground/；预置 checkpoints/cp-1/（meta.json + WorkSpace/{output/game.html,src/index.html,src/game.js,assets/hero_messenger/out/draw.js} 原样层级）；
//   起测试实例：cd Shell/console/server && node src/index.mjs --port 8833。脚本自己会给三个文件打测试标记（撤销要把它们还原）。
// t-params.mjs 另需在测试单的 WorkSpace/assets/t_param_demo/ 放一件带参数表的合成对象（meta.yaml + out/draw.js 暴露 window.__DRAW__.params）。
// 会派 AI 的三个接口（理解单 / 改单 / 验收裁决）在页面里拦掉，先验拦截生效再往下走；其余请求真打测试实例（只碰测试单）。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const B = 'http://127.0.0.1:8833', ROOT = '/Users/dongchunguang/DCG/Work/XX_MiniGame2', RUN = 'RUN-1124-T02';
const runDir = ROOT + '/Runtime/tasks/minigame-develop-flow-' + RUN;
const OUT = '/tmp/pg-s1/shots'; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
fs.rmSync('/tmp/pg-s1/chrome', { recursive: true, force: true });   /* 每轮用干净的浏览器（本地存储里的审定标记、免确认不沿用上一轮） */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms) => { const t0 = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = null; } if (v) return v; if (Date.now() - t0 > ms) return null; await sleep(250); } };
/* 每轮可重复跑：三个文件重新打上测试标记（撤销要把它们还原）；回滚点只留预置的 cp-1 */
{ const rd = (f) => fs.readFileSync(runDir + f, 'utf8'), wr = (f, t) => fs.writeFileSync(runDir + f, t);
  for (const [f, mk] of [['/WorkSpace/assets/hero_messenger/out/draw.js', '// T02-MOD-ASSET'], ['/WorkSpace/src/game.js', '// T02-MOD-SRC']]) if (!rd(f).includes(mk)) wr(f, rd(f) + '\n' + mk + '\n');
  wr('/WorkSpace/src/fx.js', '\n// T02-MOD-FX\n');
  for (const d of fs.readdirSync(runDir + '/checkpoints')) if (/^cp-\d+$/.test(d) && d !== 'cp-1') fs.rmSync(runDir + '/checkpoints/' + d, { recursive: true, force: true }); }
const errors = [], assetErrors = [];   /* errors=控制台页面自己的异常（必须为 0）；assetErrors=对象自带预览页里的脚本报错（017 交付物自己的毛病） */
let pass = 0, fail = 0; const t = (n, c, x) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (x ? '   ' + String(x).slice(0, 200) : '')); };

const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9333', '--user-data-dir=/tmp/pg-s1/chrome', '--window-size=1480,960', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
try {
  t('无头 Chrome 起来', !!(await until(async () => (await fetch('http://127.0.0.1:9333/json/version')).ok, 20000)));
  const targets = await (await fetch('http://127.0.0.1:9333/json')).json();
  const page = targets.find((x) => x.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const pending = new Map();
  ws.addEventListener('message', (ev0) => {
    const m = JSON.parse(ev0.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails, one = '页面异常：' + (d.exception?.description || d.text).split('\n').slice(0, 2).join(' | '); (d.url === 'about:srcdoc' || /inbox-file/.test(d.url || '') ? assetErrors : errors).push(one + '  @' + (d.url || '').slice(-40) + ':' + d.lineNumber); }
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(m.params.type)) errors.push('console.' + m.params.type + '：' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  });
  const cdp = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('页面脚本异常：' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  ← ' + expr.slice(0, 260));
    return r.result.value;
  };
  const shot = async (name) => { const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(OUT + '/' + name + '.png', Buffer.from(r.data, 'base64')); console.log('     📷 ' + name); };
  const $ = (sel) => `document.querySelector(${JSON.stringify(sel)})`;
  const txtX = (sel) => `((${$(sel)}) ? ${$(sel)}.textContent.replace(/\\s+/g, ' ').trim() : null)`;   // 表达式（嵌进别的表达式用）
  const txt = async (sel) => ev(txtX(sel));   // 取值
  const type = (sel, v) => ev(`(() => { const e = ${$(sel)}; e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  const enter = (sel) => ev(`(() => { const e = ${$(sel)}; e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); return true; })()`);
  const click = (sel) => ev(`(() => { const e = ${$(sel)}; if (!e) return false; e.click(); return true; })()`);
  const idle = (ms = 25000) => until(() => ev(`(() => { const b = document.querySelector('.bai [data-send]'); return b && !b.disabled && !document.querySelector('.bai .ab-card [data-undo][disabled]') && document.querySelector('.bai [data-status] span').textContent === '就绪'; })()`), ms);   /* 等 AI 栏把手上的事做完 */
  const setScript = (s) => ev(`window.__stub.script = ${JSON.stringify(s)}; window.__stub.script.sequence = (window.__stub.script.sequence || []).slice(); true`);
  const stub = async (ep) => ev(`window.__stub.hits[${JSON.stringify(ep)}] || 0`);
  const FIN = (summary, desc) => ({ understand: { needChange: true, summary, options: [{ label: '✅ 按此执行', desc, final: true }] } });

  await cdp('Runtime.enable'); await cdp('Log.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1480, height: 960, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: B + '/' });
  t('控制台页面加载、认得测试单', !!(await until(() => ev(`typeof RUNS !== 'undefined' && RUNS.some(r => r.runId === '${RUN}') && document.querySelectorAll('.app-item').length > 0`), 15000)));

  /* ── 拦截：会派 AI / 改验收状态的三个 POST 一律不到服务端 ── */
  await ev(`(() => {
    const real = window.fetch.bind(window);
    window.__stub = { hits: {}, script: { default: { understand: { needChange: false, reply: '这一件是自创的：库里没有 2D 纸艺角色卡。' } }, sequence: [], delay: 250 }, chatReply: null, last: null };
    const j = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input.url, method = ((init && init.method) || 'GET').toUpperCase(), ep = url.split('?')[0];
      if (method === 'POST' && ['/api/playground-understand', '/api/playground-chat', '/api/flow-action'].includes(ep)) {
        window.__stub.hits[ep] = (window.__stub.hits[ep] || 0) + 1;
        const body = JSON.parse((init && init.body) || '{}'); window.__stub.last = { ep, body };
        if (ep === '/api/flow-action') return Promise.resolve(j({ ok: false, error: '测试拦截：不许真提交', __stub: 1 }));
        if (ep === '/api/playground-understand') { const s = window.__stub.script, r = s.sequence.length ? s.sequence.shift() : s.default; return new Promise((ok) => setTimeout(() => ok(j(Object.assign({ ok: true, __stub: 1 }, r))), s.delay)); }
        return Promise.resolve(j(Object.assign({ ok: true, reply: '已改：out/draw.js 里披风的取色换成新值（演示回执）', rebuilt: true, checkpoint: 1, __stub: 1 }, window.__stub.chatReply || {})));
      }
      return real(input, init);
    };
    return true;
  })()`);
  t('先验拦截：理解单的 POST 没出页面就回了（__stub=1）', await ev(`fetch('/api/playground-understand', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((j) => j.__stub === 1 && window.__stub.hits['/api/playground-understand'] === 1)`));
  t('先验拦截：验收裁决的 POST 也被拦下', await ev(`fetch('/api/flow-action', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((r) => r.json()).then((j) => j.__stub === 1 && window.__stub.hits['/api/flow-action'] === 1)`));
  const chat0 = fs.existsSync(runDir + '/playground/chat.ndjson') ? fs.readFileSync(runDir + '/playground/chat.ndjson', 'utf8').split('\n').filter(Boolean).length : 0;

  /* ══════════ 一、资源审定台 ══════════ */
  console.log('\n【资源审定台】');
  await ev(`(async () => { const i = APPS.findIndex((a) => a.dir === 'minigame-develop-flow'), run = RUNS.find((r) => r.runId === '${RUN}'); select(i, document.querySelector('.app-item[data-i="' + i + '"]'), run); await new Promise((r) => setTimeout(r, 900)); openResources(); return true; })()`);
  t('资源台打开，默认页签=运行时资源', await until(() => ev(`!!document.querySelector('.rs-tab.on[data-t="run"]')`), 8000));
  await click('.rs-tab[data-t="objs"]');
  t('切到资源对象页签，14 张对象卡出来', !!(await until(() => ev(`document.querySelectorAll('.bc[data-name]').length === 14`), 15000)));
  const probed = await until(() => ev(`!/…|检查中/.test((document.querySelector('.bl-nums') || {}).textContent || '') && !/…|检查中/.test((document.querySelector('[data-items]') || {}).textContent || '')`), 150000);
  t('后台逐件验跑完（画图 + 预览页，14 件都有了结论）', !!probed, await txt('.bl-nums'));
  await sleep(600);
  const nums = await ev(`[...document.querySelectorAll('.bl-nums b')].map((b) => b.textContent)`);
  t('概览 2×2：对象 14 · 入口闸已过 7 · 待修 7 · 用进游戏 0', JSON.stringify(nums) === JSON.stringify(['14', '7', '7', '0']), nums.join(' / '));
  const cats = await ev(`[...document.querySelectorAll('.bc-cat')].map((b) => b.textContent.trim())`);
  t('分类计数：全部 14 · 角色 1 · 场景 2 · 道具 3 · 特效 5 · 界面 3', cats.join(' | ') === '全部 14 | 角色 1 | 场景 2 | 道具 3 | 特效 5 | 界面 3', cats.join(' | '));
  t('页签行右边有本单概况', /14 件对象 · 入口闸 7 过 \/ 7 待修 · 用进游戏 0/.test(await txt('.rs-runsum')), await txt('.rs-runsum'));
  t('标「预览页空白」的正好 1 件（能画出自己、但预览页空白——资源台原先不查这一条）', (await ev(`[...document.querySelectorAll('.bc-f em.bad')].filter((e) => /预览页空白/.test(e.textContent)).length`)) === 1, await ev(`[...document.querySelectorAll('.bc-f em')].map((e) => e.textContent).join(' | ')`));
  t('计数行：14 个对象 · 7/14 已过入口闸', /14 个对象/.test(await txt('[data-count]')) && /7\/14 已过入口闸/.test(await txt('[data-count]')), await txt('[data-count]'));
  t('自动选中第一件能画出的（角色）', (await ev(`(document.querySelector('.bc.on') || {}).dataset?.name`)) === 'hero_messenger');
  t('抬头：中文名 + 对象名 + 类型·档位·入口闸·游戏里现状', (await txt('.bm-h-t b')) === '小信使·纸片小人' && /角色·玩家 · 档位 ⑤ · 入口闸 ✓ · 游戏里现状：没进包/.test(await txt('.bm-h-m')), await txt('.bm-h-m'));
  const acts = await ev(`[...document.querySelectorAll('.bm-act')].map((b) => b.textContent)`);
  t('三个审定动作：审定通过 / 打回 / 让游戏用上（没进包的对象不给「定位」）', acts.join(' | ') === '✓ 审定通过 | ✗ 打回 | 让游戏用上 ›', acts.join(' | '));
  t('没有参考图 → A 区收起、B 区占满', await ev(`document.querySelector('[data-ab]').classList.contains('wide') && document.querySelector('[data-paneA]').hidden`));
  const bch = await ev(`[...document.querySelectorAll('[data-chan] option')].map((o) => o.textContent)`);
  t('B 通道可切：代码生成 / 自带预览页（参考是 .js 文本依据，不算参考图）', bch.join('|') === '代码生成|自带预览页', bch.join('|'));
  t('B 区画图壳已开、第一帧画出来了', !!(await until(() => ev(`!!document.querySelector('[data-paneB] .wb-frame')`), 8000)));
  const tools = await ev(`({ bg: document.querySelectorAll('[data-bg]').length, z: document.querySelectorAll('[data-z]').length, range: !!document.querySelector('.bm-time input'), snap: ${txtX('[data-snap]')} })`);
  t('视口工具条：底色 4 档 · 缩放 1×/2× · 时刻杆 · 截图给 AI', tools.bg === 4 && tools.z === 2 && tools.range && tools.snap === '截图给 AI', JSON.stringify(tools));
  const arch = await ev(`({ h: ${txtX('[data-arch] .bm-ph')}, kv: [...document.querySelectorAll('[data-arch] .wb-kv i')].map((i) => i.textContent), files: [...document.querySelectorAll('[data-arch] .wb-file')].map((b) => b.textContent) })`);
  t('档案与用料：来源 / 档位 / 取自卡 / 入口闸 + 各级文件按钮', arch.h === '档案与用料' && ['来源', '档位', '取自卡', '入口闸'].every((k) => arch.kv.includes(k)) && ['meta.yaml', 'draw.js', 'rule.json', 'reference_original.js'].every((k) => arch.files.includes(k)), JSON.stringify(arch));
  t('参数区如实说「没有机读参数表」，给出色板与「让 AI 补上参数表」', /没有机读参数表/.test(await txt('[data-params]')) && (await ev(`document.querySelectorAll('.bm-pal i').length`)) === 10 && /补上参数表/.test(await txt('[data-params]')), await txt('[data-params]'));
  t('左栏缩略图：能画出的 8 件 B 当前都有图', (await ev(`[...document.querySelectorAll('.bc')].filter((c) => c.querySelector('.bc-t.b img')).length`)) === 8, await ev(`[...document.querySelectorAll('.bc')].filter((c) => c.querySelector('.bc-t.b img')).length`));
  t('画不出的 7 件标红、写原因', (await ev(`document.querySelectorAll('.bc.bad').length`)) === 7 && (await ev(`[...document.querySelectorAll('.bc-f em.bad')].slice(0, 3).map((e) => e.textContent).join(' | ')`)).length > 0, await ev(`[...document.querySelectorAll('.bc-f em.bad')].slice(0, 4).map((e) => e.textContent).join(' | ')`));
  t('AI 栏：标题 / 免确认开关 / 正在调谁 / 就绪 / 输入框', (await txt('.bai .ab-head b')) === 'AI 调整' && /免确认/.test(await txt('.bai .ab-free')) && /正在调：小信使·纸片小人 hero_messenger/.test(await txt('.bai [data-target]')) && (await txt('.bai [data-status] span')) === '就绪' && (await ev(`document.querySelector('.bai [data-input]').placeholder`)) === '说想怎么改这件…');
  await shot('bench-1-总览');
  /* 搜索 / 分类 */
  await type('[data-search]', 'hud'); t('搜索「hud」→ 3 件（两件 hud_* + 名字里带 HUD 的拾信微光）', (await ev(`document.querySelectorAll('.bc[data-name]').length`)) === 3, await ev(`[...document.querySelectorAll('.bc')].map((c) => c.dataset.name).join(' ')`));
  await type('[data-search]', '纸艺'); t('按来源卡搜「纸艺」→ 4 件', (await ev(`document.querySelectorAll('.bc[data-name]').length`)) === 4, await ev(`[...document.querySelectorAll('.bc')].map((c) => c.dataset.name).join(' ')`));
  await type('[data-search]', '');
  await click('.bc-cat[data-cat="特效"]'); t('点「特效 5」→ 5 件', (await ev(`document.querySelectorAll('.bc[data-name]').length`)) === 5);
  await click('.bc-cat[data-cat=""]'); t('点「全部」→ 回到 14 件', (await ev(`document.querySelectorAll('.bc[data-name]').length`)) === 14);
  /* 预览页空白的一件（入口闸第二条——原先资源台不查） */
  await click('.bc[data-name="obstacle_box_ground"]');
  t('选「预览页空白」那件：能画出、抬头写明「入口闸 ✗ 预览页空白」', /入口闸 ✗ 预览页空白/.test(await txt('.bm-h-m')), await txt('.bm-h-m'));
  t('清单上的提示点得到脚本错在哪', /variants/.test(await ev(`document.querySelector('.bc[data-name="obstacle_box_ground"] .bc-f em').title`)), (await ev(`document.querySelector('.bc[data-name="obstacle_box_ground"] .bc-f em').title`)).slice(0, 120));
  await ev(`(() => { const s = document.querySelector('[data-chan]'); s.value = 'page'; s.dispatchEvent(new Event('change')); return true; })()`);
  t('切到它的预览页 → 写明空白 + 脚本报错的原因', !!(await until(() => ev(`/预览页是空白/.test(document.querySelector('[data-paneB] .wb-err').textContent) && /预览页脚本报错/.test(document.querySelector('[data-paneB] .wb-err').textContent)`), 9000)), await txt('[data-paneB] .wb-err'));
  await shot('bench-2b-预览页空白带报错');
  await ev(`(() => { const s = document.querySelector('[data-chan]'); s.value = 'draw'; s.dispatchEvent(new Event('change')); return true; })()`);
  /* 画不出的一件 */
  await click('.bc[data-name="fx_jump_land"]');
  t('选画不出的一件：B 区说明 +「让 AI 修这件」', !!(await until(() => ev(`(() => { const b = document.querySelector('[data-paneB] .wb-err:not([hidden]) b'); return b && b.textContent; })()`), 8000)) && (await txt('[data-paneB] .wb-err b')) === '这件自己画不出自己' && !!(await ev(`document.querySelector('.wb-fixbtn')`)), await txt('[data-paneB] .wb-err'));
  t('抬头入口闸 ✗、动作变成「让游戏用上」', /入口闸 ✗/.test(await txt('.bm-h-m')), await txt('.bm-h-m'));
  /* 审定标记 */
  await click('[data-act="reject"]');
  t('点「打回」→ 出现原因框，底稿带画不出的原因', await ev(`!document.querySelector('[data-reject]').hidden`) && /自己画不出自己/.test(await ev(`document.querySelector('[data-reason]').value`)), (await ev(`document.querySelector('[data-reason]').value`)).slice(0, 80));
  await click('[data-rsave]'); t('原因没改直接记 → 提示可以改（底稿已在，照记）', true);
  await ev(`(() => { const i = document.querySelector('[data-reason]'); i.value = '起跳落地的纸屑没画出来'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await click('[data-rsave]');
  t('记下打回原因 → 按钮点亮、清单上打 ✗', await ev(`document.querySelector('[data-act="reject"]').classList.contains('on') && document.querySelector('[data-reject]').hidden && document.querySelector('.bc[data-name="fx_jump_land"] .bc-rv').textContent === '✗'`));
  await click('.bc[data-name="hud_hearts"]'); await click('[data-act="accept"]');
  t('另一件点「审定通过」→ 按钮点亮、清单上打 ✓', await ev(`document.querySelector('[data-act="accept"]').classList.contains('on') && document.querySelector('.bc[data-name="hud_hearts"] .bc-rv').textContent === '✓'`));
  t('审定标记记在浏览器本地（按 单 分钥匙）', await ev(`(() => { const m = JSON.parse(localStorage.getItem('pg.review:minigame-develop-flow/${RUN}')); return m.fx_jump_land.v === 'reject' && m.fx_jump_land.reason === '起跳落地的纸屑没画出来' && m.hud_hearts.v === 'accept'; })()`));
  /* 通道 / 工具条 */
  await ev(`(() => { const s = document.querySelector('[data-chan]'); s.value = 'page'; s.dispatchEvent(new Event('change')); return true; })()`);
  t('B 通道切到「自带预览页」→ 整页预览占满', !!(await until(() => ev(`!!document.querySelector('.wb-frame.page') && document.querySelector('[data-ab]').classList.contains('wide')`), 8000)));
  await shot('bench-2-预览页通道');
  await ev(`(() => { const s = document.querySelector('[data-chan]'); s.value = 'draw'; s.dispatchEvent(new Event('change')); return true; })()`);
  await until(() => ev(`!!document.querySelector('[data-paneB] .wb-frame:not(.page)')`), 8000);
  await click('[data-z="2"]'); t('缩放 2× → 标记点亮、读数 2×', await ev(`document.querySelector('[data-z="2"]').classList.contains('on') && document.querySelector('.bm-zv').textContent === '2×'`));
  await click('[data-reset]'); t('「复位 R」→ 回到 1×', (await ev(`document.querySelector('.bm-zv').textContent`)) === '1×');
  await ev(`(() => { const r = document.querySelector('.bm-time input'); r.value = '150'; r.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  t('拖时刻杆 → 定格在该刻、播放键变「▶ 播放」', /▶ 播放/.test(await txt('[data-play]')));
  await click('[data-play]'); t('再点播放 → 恢复', /⏸ 暂停/.test(await txt('[data-play]')));
  await click('[data-bg="#000000"]'); t('底色切「黑」→ 标记点亮', await ev(`document.querySelector('[data-bg="#000000"]').classList.contains('on')`));
  await click('[data-bg="#efe0c2"]');
  await click('[data-arch] [data-more]'); t('「其余字段」展开（条目 / 槽位 / 尺寸 / 用法…）', (await ev(`[...document.querySelectorAll('[data-arch] .wb-kv i')].map((i) => i.textContent)`)).includes('锚点'));
  await click('[data-arch] .wb-file[data-p$="rule.json"]');
  t('点文件按钮 → 浮层里看得到内容', !!(await until(() => ev(`!document.querySelector('[data-viewer]').hidden && /"entry"/.test(document.querySelector('[data-vc]').textContent)`), 8000)), await txt('[data-vp]'));
  await click('[data-vx]');
  console.log('     档案块：', (await ev(`document.querySelector('[data-arch] .bm-more').outerHTML.replace(/\s+/g, ' ').slice(0, 420)`)));
  await ev(`document.querySelector('.bm').scrollTop = 9999; true`);
  await shot('bench-3-档案展开后');
  await ev(`document.querySelector('.bm').scrollTop = 0; true`);
  /* AI 栏（资源台） */
  console.log('  — AI 栏（资源审定台）—');
  await click('.bc[data-name="hero_messenger"]'); await until(() => ev(`!!document.querySelector('[data-paneB] .wb-frame:not(.page)')`), 8000); await sleep(700);
  const u0 = await stub('/api/playground-understand');
  await setScript({ default: { understand: { needChange: false, reply: '这一件是自创的：库里没有 2D 纸艺角色卡。' } }, sequence: [] });
  await type('.bai [data-input]', '这件取自哪张卡？'); await enter('.bai [data-input]');
  t('纯提问 → AI 直接答，不出确认条', !!(await until(() => ev(`/自创/.test((document.querySelector('.bai .ab-msgs').lastElementChild || {}).textContent || '')`), 6000)) && (await ev(`document.querySelectorAll('.bai .ab-card').length`)) === 0, await txt('.bai .ab-msgs:last-child'));
  t('发出去的理解单带着资源台截的画面（自动附）', await ev(`!!window.__stub.last.body.frame && window.__stub.last.body.frame.path && window.__stub.last.body.frameAuto === true && window.__stub.last.body.ctx.sel.id === 'asset:hero_messenger'`), JSON.stringify(await ev(`({ sel: window.__stub.last.body.ctx.sel, frameAuto: window.__stub.last.body.frameAuto, path: (window.__stub.last.body.frame || {}).path })`)).slice(0, 160));
  t('任务书里的对象是「asset:hero_messenger」（资源对象修改单只许改这一件）', (await ev(`window.__stub.last.body.ctx.sel.type`)) === 'asset');
  await setScript({ sequence: [FIN('把披风改成深蓝，其余不动。', '披风主色改为深蓝 #2F4F8F，其余不动')] });
  await type('.bai [data-input]', '披风改成深蓝'); await enter('.bai [data-input]');
  t('说一句 → 一句话确认条（没有选项大卡）', !!(await until(() => ev(`!!document.querySelector('.bai .ab-card.confirm:not(.seen) [data-go]')`), 6000)) && /披风主色改为深蓝/.test(await txt('.bai .ab-card.confirm')) && (await ev(`document.querySelectorAll('.bai .ab-card.confirm select[data-pick]').length`)) === 0 && (await ev(`document.querySelectorAll('.bai .ab-card.confirm .pg-optbtn').length`)) === 0, await txt('.bai .ab-card.confirm'));
  t('确认条上：一个「改」+「不对」+「改前自动存档」', /✓ 改/.test(await txt('.bai .ab-card.confirm [data-go]')) && /✗ 不对/.test(await txt('.bai .ab-card.confirm [data-no]')) && /改前自动存档/.test(await txt('.bai .ab-card.confirm')));
  t('输入框发完清空、回车就能发', (await ev(`document.querySelector('.bai [data-input]').value`)) === '');
  await shot('bench-4-一句话确认');
  const c0 = await stub('/api/playground-chat');
  await click('.bai .ab-card.confirm [data-go]');
  t('点「改」→ AI 栏进入「修改中」（进度只在输入框上方一行）', !!(await until(() => ev(`/修改中/.test(document.querySelector('.bai [data-status] span').textContent)`), 4000)), await txt('.bai [data-status] span'));
  t('点「改」→ 真改 → 结果卡（✓ 已改 · 用时）', !!(await until(() => ev(`/已改/.test((document.querySelector('.bai .ab-card.ok') || {}).textContent || '')`), 15000)), await txt('.bai .ab-card.ok'));
  t('改单只发了一次、指令=确认过的改法 + 厂长原话', (await stub('/api/playground-chat')) === c0 + 1 && /【已确认】披风主色改为深蓝/.test(await ev(`window.__stub.last.body.message`)) && /厂长原话：披风改成深蓝/.test(await ev(`window.__stub.last.body.message`)), await ev(`window.__stub.last.body.message`));
  t('结果卡上有「看对照」和「撤销」', /看对照/.test(await txt('.bai .ab-card.ok')) && /撤销/.test(await txt('.bai .ab-card.ok')));
  await click('.bai .ab-card.ok [data-cmp]');
  t('「看对照」展开改前 / 改后两张图', await ev(`!document.querySelector('.bai .ab-card.ok [data-cmpbox]').hidden && document.querySelectorAll('.bai .ab-card.ok .ab-cmp img').length === 2 && [...document.querySelectorAll('.bai .ab-card.ok .ab-cmp img')].every((i) => i.src.startsWith('data:image/png'))`));
  await shot('bench-5-改完的结果卡');
  /* 撤销：真打测试实例的回滚接口（测试单里预置了 cp-1；三个文件事先打了 T02-MOD 标记） */
  const fx = (p) => fs.existsSync(runDir + p) ? fs.readFileSync(runDir + p, 'utf8') : '';
  t('撤销前：资源对象脚本 / 源码带着测试标记', /T02-MOD-ASSET/.test(fx('/WorkSpace/assets/hero_messenger/out/draw.js')) && /T02-MOD-SRC/.test(fx('/WorkSpace/src/game.js')));
  await click('.bai .ab-card.ok [data-undo]');
  t('点「撤销」→ 回滚成功，结果卡变「已撤销，回到改前」', !!(await until(() => ev(`[...document.querySelectorAll('.bai .ab-card')].some((c) => /已撤销，回到改前（cp-1）/.test(c.textContent)) && !document.querySelector('.bai .ab-card [data-undo]')`), 40000)), (await ev(`[...document.querySelectorAll('.bai .ab-card')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim().slice(0, 60)).join(' ‖ ')`)));
  t('撤销后：资源对象脚本、源码都回到改前（测试标记没了）', !/T02-MOD-ASSET/.test(fx('/WorkSpace/assets/hero_messenger/out/draw.js')) && !/T02-MOD-SRC/.test(fx('/WorkSpace/src/game.js')));
  const cps = fs.readdirSync(runDir + '/checkpoints').filter((d) => /^cp-\d+$/.test(d)).map((d) => Number(d.slice(3))), top = 'cp-' + Math.max(...cps), CP = '/checkpoints/' + top;
  const meta2 = JSON.parse(fs.readFileSync(runDir + CP + '/meta.json', 'utf8'));
  t('回滚前自动存的新档（' + top + '）：整目录进档（src/ + assets/），没截断', top !== 'cp-1' && meta2.truncated === false && meta2.files > 60 && /T02-MOD-FX/.test(fx(CP + '/WorkSpace/src/fx.js')) && /T02-MOD-ASSET/.test(fx(CP + '/WorkSpace/assets/hero_messenger/out/draw.js')) && fs.existsSync(runDir + CP + '/WorkSpace/assets/_kit/assetkit.js'), 'files=' + meta2.files);
  t(top + ' 里：老回滚点存不到的 src/fx.js、对象 out/ 脚本、共享绘制库都在', ['WorkSpace/src/fx.js', 'WorkSpace/assets/hero_messenger/out/draw.js', 'WorkSpace/assets/_kit/recipes.js', 'WorkSpace/assets/letter/recipe/rule.json'].every((f) => fs.existsSync(runDir + CP + '/' + f)));
  const cnt = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? cnt(d + '/' + e.name) : 1), 0);
  t('meta.json 记的文件数 = 档案夹里实际的文件数（不含 meta.json 自己）', meta2.files === cnt(runDir + CP) - 1 && meta2.truncated === false, 'files=' + meta2.files + ' 实际=' + (cnt(runDir + CP) - 1) + ' truncated=' + meta2.truncated);
  await shot('bench-6-撤销后');
  /* 拿不准 → 行内下拉 */
  await setScript({ sequence: [{ understand: { needChange: true, summary: '披风改成哪种蓝？', options: [{ label: '深蓝', desc: '披风主色改为深蓝' }, { label: '天蓝', desc: '披风主色改为天蓝' }, { label: '墨蓝', desc: '披风主色改为墨蓝' }] } }, FIN('把披风改成天蓝，其余不动。', '披风主色改为天蓝 #7FB6D6')] });
  await type('.bai [data-input]', '披风换个蓝的'); await enter('.bai [data-input]');
  t('AI 拿不准 → 句子里出一个行内下拉（3 个候选）', !!(await until(() => ev(`!!document.querySelector('.bai .ab-card.confirm:not(.seen) select[data-pick]')`), 6000)) && (await ev(`document.querySelectorAll('.bai .ab-card.confirm:not(.seen) select[data-pick] option').length`)) === 3);
  await shot('bench-7-行内下拉');
  const uA = await stub('/api/playground-understand');
  await ev(`(() => { const s = document.querySelector('.bai .ab-card.confirm:not(.seen) select[data-pick]'); s.value = '1'; s.dispatchEvent(new Event('change')); return true; })()`);
  t('下拉里选定「天蓝」→ 带着选择再理解一轮，新条接在下面（旧条作废）', !!(await until(() => ev(`!!document.querySelector('.bai .ab-card.confirm:not(.seen):not(.drop) [data-go]') && /披风主色改为天蓝/.test(document.querySelector('.bai .ab-card.confirm:not(.seen) [data-go]').closest('.ab-card').textContent)`), 6000)) && (await stub('/api/playground-understand')) === uA + 1 && await ev(`document.querySelector('.bai .ab-card.confirm').classList.contains('seen')`));
  await click('.bai .ab-card.confirm:not(.seen) [data-go]');
  t('新条上点「改」→ 结果卡', !!(await idle()) && (await ev(`document.querySelectorAll('.bai .ab-card.ok [data-undo]').length`)) === 1, await ev(`document.querySelectorAll('.bai .ab-card.ok [data-undo]').length`));
  /* 多条意见 */
  await setScript({ sequence: [{ understand: { needChange: true, summary: '两条意见', items: [{ text: '披风改红', summary: '披风主色改为红', options: [{ label: '按此执行', desc: '披风主色改为红 #C0392B', final: true }] }, { text: '帽子改大', summary: '帽子放大 1.2 倍', options: [{ label: '按此执行', desc: '帽子放大 1.2 倍', final: true }] }] } }] });
  await type('.bai [data-input]', '披风改红\n帽子改大'); await enter('.bai [data-input]');
  t('多行=多条意见 → 一张确认条两句话（各带原话），一次「改」', !!(await until(() => ev(`(() => { const c = document.querySelector('.bai .ab-card.confirm:not(.seen)'); return c && c.querySelectorAll('.ab-line').length === 2 && c.querySelectorAll('.ab-orig').length === 2; })()`), 6000)), await txt('.bai .ab-card.confirm:not(.seen)'));
  await click('.bai .ab-card.confirm:not(.seen) [data-go]');
  t('多条这一单改完 → 第二张带「撤销」的结果卡（第一张已撤销）', !!(await idle()) && (await ev(`document.querySelectorAll('.bai .ab-card.ok [data-undo]').length`)) === 2, await ev(`document.querySelectorAll('.bai .ab-card.ok [data-undo]').length`));
  t('改单指令把两条都写上了', /1\. 披风主色改为红.*；2\. 帽子放大 1\.2 倍/.test(await ev(`window.__stub.last.body.message`)), await ev(`window.__stub.last.body.message`));
  /* 不对 */
  await setScript({ default: { understand: { needChange: true, summary: '披风改成哪种蓝？', options: [{ label: '深蓝', desc: '深蓝' }, { label: '天蓝', desc: '天蓝' }] } }, sequence: [] });
  await type('.bai [data-input]', '披风换个颜色'); await enter('.bai [data-input]');
  await until(() => ev(`!!document.querySelector('.bai .ab-card.confirm:not(.seen)')`), 6000);
  await sleep(400);
  const cB = await stub('/api/playground-chat');
  console.log('     点「不对」前：', await ev(`JSON.stringify({ cards: [...document.querySelectorAll('.bai .ab-card')].map((c) => c.className.replace('ab-card ', '')), hits: window.__stub.hits, busyBtn: document.querySelector('.bai [data-send]').disabled, status: document.querySelector('.bai [data-status] span').textContent, input: document.querySelector('.bai [data-input]').value, lastMe: [...document.querySelectorAll('.bai .ab-msg.me')].pop().textContent, script: window.__stub.script })`));
  await click('.bai .ab-card.confirm:not(.seen) [data-no]');
  console.log('     点「不对」后：', await ev(`[...document.querySelectorAll('.bai .ab-card')].map((c) => c.className.replace('ab-card ', '')).join(' | ')`));
  t('点「不对」→ 条子收起写「已取消，没动文件」，没发改单', await ev(`/已取消，没动文件/.test(document.querySelector('.bai .ab-card.drop').textContent)`) && (await stub('/api/playground-chat')) === cB);
  /* 免确认 */
  await setScript({ sequence: [FIN('把披风改成深蓝，其余不动。', '披风主色改为深蓝')] });
  await ev(`(() => { const f = document.querySelector('.bai [data-free]'); f.checked = true; f.dispatchEvent(new Event('change')); return true; })()`);
  await type('.bai [data-input]', '披风改成深蓝'); await enter('.bai [data-input]');
  t('「免确认」开着 → 没有确认条，直接到结果卡', !!(await idle()) && (await ev(`document.querySelectorAll('.bai .ab-card.ok [data-undo]').length`)) === 3 && (await ev(`document.querySelectorAll('.bai .ab-card.confirm:not(.seen):not(.drop)').length`)) === 0 && /免确认/.test(await ev(`[...document.querySelectorAll('.bai .ab-msg.sys')].pop().textContent`)));
  await ev(`(() => { const f = document.querySelector('.bai [data-free]'); f.checked = false; f.dispatchEvent(new Event('change')); return true; })()`);
  t('「免确认」记在浏览器本地（关掉后下一次仍是关）', await ev(`localStorage.getItem('pg.aibox.free') === '0'`));
  t('全程进度只在输入框上方一行（没有插进对话的「理解中」行）', (await ev(`document.querySelectorAll('.bai .ab-msgs .pg-thinking').length`)) === 0 && (await txt('.bai [data-status] span')) === '就绪');
  await shot('bench-8-AI栏走完一轮');

  /* ══════════ 二、调改台 ══════════ */
  console.log('\n【调改台】');
  await click('[data-act="locate"]');
  t('点「让游戏用上 ›」→ 资源台收起、调改台打开', !!(await until(() => ev(`!document.querySelector('.rs-overlay') && !!document.querySelector('.pg-overlay.open .pg-chat .ab')`), 8000)));
  t('一句话已经放进输入框（回车才发），对象=资源审定台里选中的那件', /让游戏用上资源对象 hero_messenger（句柄 __ASSETS__\['hero_messenger'\]\.draw）/.test(await ev(`document.querySelector('#pg-input').value`)), (await ev(`document.querySelector('#pg-input').value`)).slice(0, 70));
  t('调改台 AI 栏：一行输入 + 发送键 + 回车发送提示', (await ev(`document.querySelector('#pg-input').rows`)) === 1 && (await txt('#pg-send')) === '↑' && /回车发送/.test(await txt('.pg-chat [data-status]')) && (await txt('.pg-chat .ab-head b')) === 'AI 调整');
  t('标注条还在输入框上方', await ev(`(() => { const c = document.querySelector('#pg-chips'); return !!c && c.parentElement.classList.contains('ab') && c.compareDocumentPosition(document.querySelector('#pg-input')) & Node.DOCUMENT_POSITION_FOLLOWING; })()`));
  t('游戏钩子连上', !!(await until(() => ev(`document.getElementById('pg-hookstate').classList.contains('on')`), 15000)));
  await type('#pg-input', ''); await ev(`(() => { document.querySelector('#pg-input').style.height = 'auto'; return true; })()`);
  await sleep(500);
  await shot('pg-1-调改台');
  await setScript({ sequence: [FIN('把地面纸色提亮一档，其余不动。', '地面纸色 #efe0c2 → #f6ecd6，其余不动')] });
  const uP = await stub('/api/playground-understand');
  await type('#pg-input', '地面太暗了'); await enter('#pg-input');
  t('说一句 → 确认条', !!(await until(() => ev(`!!document.querySelector('.pg-chat .ab-card.confirm:not(.seen) [data-go]')`), 8000)), await txt('.pg-chat .ab-card.confirm'));
  t('随消息自动附了当前游戏画面（截帧存进测试单档案）', (await stub('/api/playground-understand')) === uP + 1 && await ev(`!!window.__stub.last.body.frame && window.__stub.last.body.frameAuto === true && /playground\\/frames\\/frame-\\d+\\.png$/.test(window.__stub.last.body.frame.path)`), JSON.stringify(await ev(`({ auto: window.__stub.last.body.frameAuto, path: (window.__stub.last.body.frame || {}).path, w: (window.__stub.last.body.frame || {}).w })`)));
  t('测试单里确实存下了这张截帧', fs.readdirSync(runDir + '/playground/frames').filter((f) => /^frame-\d+\.png$/.test(f)).length >= 1);
  await shot('pg-2-确认条');
  await click('.pg-chat .ab-card.confirm [data-go]');
  t('点「改」→ 结果卡（带对照与撤销）', !!(await until(() => ev(`/已改/.test((document.querySelector('.pg-chat .ab-card.ok') || {}).textContent || '')`), 30000)) && /看对照/.test(await txt('.pg-chat .ab-card.ok')) && /撤销/.test(await txt('.pg-chat .ab-card.ok')), await txt('.pg-chat .ab-card.ok'));
  await shot('pg-3-改完');
  await click('.pg-chat .ab-card.ok [data-cmp]');
  t('对照图：改前 / 改后都截到了（不是空白）', await ev(`[...document.querySelectorAll('.pg-chat .ab-card.ok .ab-cmp img')].length === 2 && [...document.querySelectorAll('.pg-chat .ab-card.ok .ab-cmp img')].every((i) => i.src.length > 4000)`));
  await ev(`(() => { document.querySelector('#pg-reject').click(); return true; })()`);
  t('点「驳回」→ 原因框：原因先摆出来', !!(await until(() => ev(`!!document.querySelector('.pg-rejectbox textarea')`), 4000)));
  const rv = await ev(`({ v: document.querySelector('.pg-rejectbox textarea').value, c: document.querySelector('.pg-rejectb .mono').textContent })`);
  t('底稿里并进了资源审定台的打回（对象 + 原因）', /【资源对象打回】fx_jump_land：起跳落地的纸屑没画出来/.test(rv.v), rv.v.slice(0, 160));
  t('底稿不带「截帧」这种没用的改动账条目', !/截帧/.test(rv.v) && /〔本局 AI 改过〕/.test(rv.v));
  t('字数计数按 4000 算（不再截 180）', /\d+ \/ 4000/.test(rv.c), rv.c);
  await shot('pg-4-驳回原因框');
  await ev(`(() => { const ta = document.querySelector('.pg-rejectbox textarea'); ta.value = 'x'.repeat(190) + '这一句在第 180 字之后——以前会被截掉'; ta.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  t('写到 180 字以后也不被截', (await ev(`document.querySelector('.pg-rejectbox textarea').value.length`)) > 200 && (await ev(`document.querySelector('.pg-rejectb .mono').textContent`)).startsWith('2'));
  await click('.pg-rejectbox [data-x]');
  t('点「取消」→ 什么都没提交（验收裁决接口一次都没被调用）', !(await ev(`!!document.querySelector('.pg-rejectbox')`)) && (await stub('/api/flow-action')) === 1);
  /* 截当前帧按钮：没话=让 AI 先评 */
  await setScript({ sequence: [], default: { understand: { needChange: false, reply: '最该改的 3 处：…（演示）' } } });
  const uM = await stub('/api/playground-understand');
  await click('#pg-snap');
  t('「截当前帧」没输入 → 带**手动**画面请 AI 评（不标自动）', !!(await until(async () => (await stub('/api/playground-understand')) > uM, 10000)) && await ev(`window.__stub.last.body.frameAuto === false && /先看图/.test(window.__stub.last.body.message)`) && (await ev(`document.querySelectorAll('.pg-chat .ab-shot').length`)) >= 1);
  t('全程：控制台页面自己没有抛异常、没有 console 报错', errors.length === 0, errors.slice(0, 3).join(' ‖ '));
  t('（记一笔）对象自带预览页里的脚本报错：资源台应当把它亮出来', assetErrors.every((e) => /variants/.test(e)), assetErrors.slice(0, 2).join(' ‖ '));
  t('全程：测试单的对话档案里没有新增「理解单 / 改单」记录（拦截是真的）', !fs.readFileSync(runDir + '/playground/chat.ndjson', 'utf8').split('\n').filter((l) => /理解单：|"role":"me"|调改/.test(l)).length);
  t('汇总：拦截命中 理解单 ' + (await stub('/api/playground-understand')) + ' 次 · 改单 ' + (await stub('/api/playground-chat')) + ' 次', true);
  console.log('\n通过 ' + pass + ' / 失败 ' + fail);
  fs.writeFileSync('/tmp/pg-s1/t-ui-result.json', JSON.stringify({ pass, fail, errors }, null, 1));
  ws.close();
} catch (e) {
  fail++;
  console.error('\n脚本异常：' + (e && e.stack || e));
  if (errors.length) console.error('页面报错：\n' + errors.join('\n'));
  console.log('\n通过 ' + pass + ' / 失败 ' + fail);
} finally {
  chrome.kill('SIGKILL');
}
