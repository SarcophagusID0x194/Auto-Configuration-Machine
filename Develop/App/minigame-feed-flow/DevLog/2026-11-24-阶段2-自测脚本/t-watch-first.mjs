// 盯首单：只读 state.json 与 events.ndjson，打印每一步的状态变化，直到走到人工闸（needs-human）或停下（failed / done）。不发任何请求。
import fs from 'node:fs';
const DIR = '/Users/dongchunguang/DCG/Work/XX_MiniGame2/Runtime/tasks/minigame-feed-flow-RUN-1124-001';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now(); const mm = () => ((Date.now() - t0) / 60000).toFixed(1) + ' 分';
let seen = '';
for (;;) {
  let s = null; try { s = JSON.parse(fs.readFileSync(DIR + '/state.json', 'utf8')); } catch { /* 还没写出 */ }
  if (s) {
    const sig = Object.entries(s.steps).map(([k, v]) => k + '=' + v.state + (v.attempt ? '#' + v.attempt : '')).join(' ');
    if (sig !== seen) { seen = sig; console.log('[' + mm() + '] ' + s.status + ' · ' + sig); }
    if (['needs-human', 'failed', 'done', 'cancelled'].includes(s.status)) {
      const evs = fs.readFileSync(DIR + '/events.ndjson', 'utf8').trim().split('\n').map((l) => JSON.parse(l));
      console.log('── 事件（去掉步骤状态行）');
      for (const e of evs) if (e.kind !== 'step') console.log('  ' + String(e.ts).slice(11, 19) + ' ' + e.kind + ' ' + (e.text || e.error || '').slice(0, 400));
      for (const k of Object.keys(s.steps)) { try { const l = fs.readFileSync(DIR + '/stages/' + k + '/log.txt', 'utf8').trim(); if (l) console.log('── 步骤记录 ' + k + '（尾 900 字）\n' + l.slice(-900)); } catch { /* 没有 */ } }
      break;
    }
  }
  if (Date.now() - t0 > 55 * 60000) { console.log('盯了 55 分钟还没到头，先退'); break; }
  await sleep(15000);
}
