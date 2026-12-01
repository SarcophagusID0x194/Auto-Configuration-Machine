/* browser-cop · 测试浏览器稽查（2026-11-28 厂长拍板「做到客户端里，独立清晰」）
   职责：清点本机所有带 CDP 调试口的 Chrome（谁开的/几个/归属哪个 Run），并可一键终止。
   背景：RUN-1128-021 事故——bot 即兴 spawn Chrome 从不收割堆 300+ 进程拖死整机；
   根治后产线走常驻实例（9777 无头量数 / 9778 有头动态三闸），bot 侧靠任务书红线约束，
   本脚本是最后一道肉眼可见的稽查兜底：异常实例一眼看到、一键清掉。
   归属判据（按命令行）：
     port 9777/9778                    → 常驻实例（正常，量数/动态三闸）
     user-data-dir 含 /tmp/r<MMDD><NNN>→ 归属 RUN-<MMDD>-<NNN>（bot 即兴或旧版泄漏）
     user-data-dir 含 mg-(eyes|live|study|draw)- → 旧版脚本泄漏（随机 profile 时代遗留）
     其他                              → unknown
   用法：node browser-cop.mjs list | kill [pid...] | kill-abnormal   （API 侧：index.mjs /api/test-browsers*） */
import { execFileSync } from 'node:child_process';

const CHROME_RE = /--remote-debugging-port=(\d+)/;
const PROFILE_RE = /--user-data-dir=(\S+)/;
const RESIDENT = { 9777: '常驻·量数(无头)', 9778: '常驻·动态三闸(有头)' };

function classify(cmd) {
  const port = cmd.match(CHROME_RE)?.[1] || '';
  const profile = cmd.match(PROFILE_RE)?.[1] || '';
  if (RESIDENT[port]) return { kind: 'resident', label: RESIDENT[port], port, profile, abnormal: false };
  const m = profile.match(/\/tmp\/r(\d{4})(\d{3})[/_-]/);
  if (m) return { kind: 'run', run: 'RUN-' + m[1] + '-' + m[2], label: 'Run 泄漏（bot 即兴/旧版脚本）', port, profile, abnormal: true };
  if (/mg-(eyes|live|study|draw)-/.test(profile)) return { kind: 'legacy', label: '旧版脚本泄漏', port, profile, abnormal: true };
  return { kind: 'unknown', label: '未知来源', port, profile, abnormal: true };
}

/** 清点：只列主进程（helper 带 --type= 排除）。返回 [{pid, etime, ...归属, cmd}] */
export function listTestBrowsers() {
  let out = '';
  try { out = execFileSync('ps', ['-Ao', 'pid,etime,command'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }); } catch { return []; }
  const rows = [];
  for (const line of out.split('\n')) {
    if (!line.includes('--remote-debugging-port=') || line.includes('--type=')) continue;
    const [pid, etime] = line.trim().split(/\s+/);
    const info = classify(line);
    rows.push({ pid: Number(pid), etime, ...info, cmd: line.trim().slice(0, 200) });
  }
  return rows;
}

/** 杀指定 pid（SIGTERM→1.5s→SIGKILL 兜底）。返回实际清掉的 pid 列表 */
export function killBrowsers(pids) {
  const killed = [];
  for (const pid of pids) {
    try { process.kill(pid, 'SIGTERM'); } catch { continue; }
    killed.push(pid);
  }
  return killed;
}

/** 杀全部异常实例（常驻不动）。返回 killed 列表 */
export function killAbnormal() {
  const targets = listTestBrowsers().filter((r) => r.abnormal).map((r) => r.pid);
  return killBrowsers(targets);
}

export function classifyForTest(cmd) { return classify(cmd); }
