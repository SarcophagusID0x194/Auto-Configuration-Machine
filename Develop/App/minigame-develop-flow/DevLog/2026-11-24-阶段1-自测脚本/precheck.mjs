// 重启 8830 前的安全检查：没有 runner 在跑、没有处于运行中的单、最近没有未收尾的 AI 派单、最近没有人动任务目录。
import fs from 'node:fs';
import path from 'node:path';
const ROOT = '/Users/dongchunguang/DCG/Work/XX_MiniGame2', TASKS = ROOT + '/Runtime/tasks';
const now = Date.now(); let ok = true;
const say = (good, msg) => { if (!good) ok = false; console.log((good ? '  ✓ ' : '  ✗ ') + msg); };
const runs = [];
for (const d of fs.readdirSync(TASKS, { withFileTypes: true })) {
  if (!d.isDirectory()) continue;
  const base = path.join(TASKS, d.name);
  const cands = fs.existsSync(path.join(base, 'state.json')) ? [base] : [];
  for (const sub of ['runs', '']) for (const e of (fs.existsSync(path.join(base, sub)) ? fs.readdirSync(path.join(base, sub), { withFileTypes: true }) : [])) if (e.isDirectory() && fs.existsSync(path.join(base, sub, e.name, 'state.json'))) cands.push(path.join(base, sub, e.name));
  for (const c of cands) { try { runs.push({ dir: c, st: JSON.parse(fs.readFileSync(path.join(c, 'state.json'), 'utf8')) }); } catch { /* 坏档 */ } }
}
say(runs.length > 0, '任务目录里的单：' + runs.length);
// 只看真单（state.json 里有 steps 的）；App 的常驻任务容器（kind: flow-multi，无步骤、无 runner）状态栏常年是 running，不算
const real = runs.filter((r) => r.st.steps && Object.keys(r.st.steps).length);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const running = real.filter((r) => r.st.status === 'running');
say(running.length === 0, '处于 running 的单：' + running.length + (running.length ? '（' + running.map((r) => path.basename(r.dir) + ' runner_pid=' + r.st.runner_pid + ' 存活=' + (r.st.runner_pid ? alive(r.st.runner_pid) : false)).join('；') + '）' : ''));
const liveRunner = real.filter((r) => r.st.runner_pid && alive(r.st.runner_pid));
say(liveRunner.length === 0, '登记着存活 runner 的单：' + liveRunner.length);
const byStatus = {}; for (const r of real) byStatus[r.st.status] = (byStatus[r.st.status] || 0) + 1;
console.log('     各状态：' + Object.entries(byStatus).map(([k, v]) => k + ' ' + v).join(' · '));
// 最近 20 分钟里有没有没收尾的 AI 派单（理解单 / 改单 / 写总结）
const pend = [];
for (const r of runs) {
  const f = path.join(r.dir, 'playground/chat.ndjson');
  if (!fs.existsSync(f)) continue;
  for (const ln of fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).slice(-12)) {
    let d; try { d = JSON.parse(ln); } catch { continue; }
    const age = (now - new Date(d.ts).getTime()) / 60000; if (!(age >= 0 && age <= 20)) continue;
    const t = String(d.text || '');
    if (d.role === 'system' && /^理解单：/.test(t)) pend.push(path.basename(r.dir) + ' 理解单 ' + age.toFixed(1) + ' 分钟前');
    if (d.role === 'system' && /写总结/.test(t) && !/已写入|未成|错误/.test(t)) pend.push(path.basename(r.dir) + ' 写总结 ' + age.toFixed(1) + ' 分钟前');
    if (d.role === 'me' && age <= 15) pend.push(path.basename(r.dir) + ' 改单（厂长刚发了指令）' + age.toFixed(1) + ' 分钟前');
  }
}
say(pend.length === 0, '最近 20 分钟未收尾的派单：' + (pend.length ? pend.join('；') : '无'));
// 最近 10 分钟任务目录里有没有文件变动
let recent = 0; const walk = (d, depth) => { if (depth > 6) return; let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const e of es) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, depth + 1); else { try { if (now - fs.statSync(p).mtimeMs < 10 * 60000) recent++; } catch { /* skip */ } } } };
walk(TASKS, 0);
say(recent === 0, '最近 10 分钟任务目录里变动的文件：' + recent);
console.log(ok ? '\n可以重启' : '\n先别重启'); process.exit(ok ? 0 : 1);
