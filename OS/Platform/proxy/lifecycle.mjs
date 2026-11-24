/**
 * proxy/lifecycle —— 管家生命周期（唯一指定管家 OpenMausBot，项目提供；2026-11-16 拍板）
 * 职责：只管保证管家正常——项目启动正常后默认后台拉起（server 就绪即触发，失败不阻塞控制台，
 * 引擎页如实显示状态与日志）；App 发起流程前可再调 ensureButler 幂等兜底。
 * 启动命令解析顺序：①工作区 package.json bin（项目提供，M2 装载后生效）②PATH openmausbot（调试装过）。
 * 零 npm 依赖（node:fs/net/path/child_process）。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';

const BUTLER_DIR = 'OpenMausBot';
const DEFAULT_PORT = 8799;

const strip = (v) => v.trim().replace(/\s+#.*$/, '').replace(/^['"]|['"]$/g, '');

/** 读 engine.yaml 为平铺键（两级缩进：块内子键记作 块.子键；足够 lifecycle 使用） */
export function parseEngineYaml(text) {
  const flat = {};
  let section = '';
  for (const line of String(text || '').split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;
    if (/^\S[^:]*:/.test(line)) {
      const m = line.match(/^(\S[^:]*):\s*(.*)$/);
      section = m[1].trim();
      if (m[2].trim()) flat[section] = strip(m[2]);
      continue;
    }
    const c = line.match(/^\s+([\w-]+):\s*(.*)$/);
    if (c && section) flat[section + '.' + c[1]] = strip(c[2]);
  }
  return flat;
}

function butlerYaml(root) {
  try { return parseEngineYaml(fs.readFileSync(path.join(root, 'OS/Engine', BUTLER_DIR, 'engine.yaml'), 'utf8')); }
  catch { return {}; }
}

/** HTTP 健康口 + 身份握手（2026-11-16 实测：GET /api/health 免鉴权，返回 app:"openmausbot"）——防端口撞车 */
async function healthy(port) {
  try {
    const j = await fetch('http://127.0.0.1:' + port + '/api/health', { signal: AbortSignal.timeout(1500) }).then((r) => r.json());
    return !!(j && j.app === 'openmausbot');
  } catch { return false; }
}

/** 主机快照（管家页"主机"卡）：核数/内存/负载——评估管家可用资源用 */
export function hostInfo() {
  const c = os.cpus();
  return {
    platform: os.platform() + ' ' + os.arch(), cpus: c.length, cpuModel: (c[0] || {}).model || '',
    totalMemMB: Math.round(os.totalmem() / 1048576), freeMemMB: Math.round(os.freemem() / 1048576),
    loadavg: os.loadavg().map((x) => x.toFixed(2)),
  };
}

/** 运行实例信息（后台「管家」页）：pid/存活/运行时长/内存RSS/CPU/子进程数/日志尾 */
export function butlerRuntime(root) {
  const y = butlerYaml(root);
  const port = Number(y['detect.harness_port'] || DEFAULT_PORT);
  const pidPath = path.join(root, 'Runtime/server/butler.pid');
  const out = { port, pid: null, alive: false, etime: '', logTail: '' };
  try { out.pid = Number(fs.readFileSync(pidPath, 'utf8').trim()); } catch { /* 非本项目启动 */ }
  if (out.pid) {
    try { process.kill(out.pid, 0); out.alive = true; } catch { /* 已退出 */ }
  }
  return new Promise((resolve) => {
    if (!out.alive) { out.logTail = logTail(path.join(root, 'Runtime/logs/openmausbot.log')); return resolve(out); }
    execFile('ps', ['-o', 'etime=,rss=,pcpu=', '-p', String(out.pid)], (e, stdout) => {
      if (!e) {
        const f = stdout.trim().split(/\s+/);
        out.etime = f[0] || '';
        out.rssMB = f[1] ? Math.round(Number(f[1]) / 1024) : null;   // KB → MB
        out.cpu = f[2] || null;                                       // %
      }
      execFile('pgrep', ['-P', String(out.pid)], (e2, so) => {
        out.children = e2 ? 0 : so.trim().split('\n').filter(Boolean).length;  // 子进程≈活跃 bot/引擎进程
        out.logTail = logTail(path.join(root, 'Runtime/logs/openmausbot.log'));
        resolve(out);
      });
    });
  });
}

/** 状态快照（引擎页/守护判断用） */
export async function butlerStatus(root) {
  const { port } = await butlerRuntime(root);
  return { port, up: await healthy(port) };
}

/** 解析管家启动命令：①工作区 package.json bin ②PATH（dispatch 自动 team apply 等子进程复用） */
export async function resolveCommand(root) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'OS/Engine', BUTLER_DIR, 'package.json'), 'utf8'));
    const bin = typeof pkg.bin === 'string' ? pkg.bin : (pkg.bin && (pkg.bin.openmausbot || Object.values(pkg.bin)[0]));
    if (bin) return { cmd: 'node', args: [path.join(root, 'OS/Engine', BUTLER_DIR, bin)], from: 'workspace' };
  } catch { /* 工作区未装载（M2 前）→ 落 PATH */ }
  return new Promise((resolve) => execFile('command', ['-v', 'openmausbot'], (e, out) => {
    if (!e && out.trim()) resolve({ cmd: out.trim(), args: [], from: 'path' }); else resolve(null);
  }));
}

function logTail(logPath, lines = 3) {
  try {
    return fs.readFileSync(logPath, 'utf8').split('\n').filter(Boolean).slice(-lines).join(' | ');
  } catch { return ''; }
}

/**
 * 拉起管家（幂等：端口已在则复用）。控制台就绪后后台调用；发起流程前兜底调用。
 * @returns {ok, state: reused|started|not-provided|timeout, port, detail?}
 */
export async function ensureButler(root, { timeoutMs = 30_000 } = {}) {
  const y = butlerYaml(root);
  const port = Number(y['detect.harness_port'] || DEFAULT_PORT);
  if (await healthy(port)) return { ok: true, state: 'reused', port };

  const cmdSpec = await resolveCommand(root);
  if (!cmdSpec) return {
    ok: false, state: 'not-provided', port,
    detail: '管家本体未装载（M2 从 Resource 拷入工作区）且 PATH 无 openmausbot——引擎页显示离线，不影响控制台',
  };

  const args = String(y.serve_args || 'serve --no-open').split(/\s+/).filter(Boolean);
  fs.mkdirSync(path.join(root, 'Runtime/logs'), { recursive: true });
  fs.mkdirSync(path.join(root, 'Runtime/server'), { recursive: true });
  const logPath = path.join(root, 'Runtime/logs/openmausbot.log');
  const out = fs.openSync(logPath, 'a');
  fs.appendFileSync(logPath, `\n===== ${new Date().toISOString()} proxy/lifecycle 拉起（${cmdSpec.from}）=====\n`);
  const child = spawn(cmdSpec.cmd, [...cmdSpec.args, ...args], {
    cwd: path.join(root, 'OS/Engine', BUTLER_DIR),
    detached: true, stdio: ['ignore', out, out],
  });
  child.unref();
  fs.writeFileSync(path.join(root, 'Runtime/server/butler.pid'), String(child.pid));

  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    await new Promise((r) => setTimeout(r, 800));
    if (await healthy(port)) return { ok: true, state: 'started', port, pid: child.pid };
  }
  return { ok: false, state: 'timeout', port, pid: child.pid, detail: logTail(logPath) || '超时且无日志输出' };
}

/** 停止管家（引擎页手动操作；只停我们启动的——有 pid 记录才算） */
export function stopButler(root) {
  const pidPath = path.join(root, 'Runtime/server/butler.pid');
  let pid;
  try { pid = Number(fs.readFileSync(pidPath, 'utf8').trim()); } catch { return { ok: false, detail: '无 pid 记录（管家非本项目启动，不予终止）' }; }
  try { process.kill(pid, 'SIGTERM'); } catch (e) { return { ok: false, detail: '终止失败：' + e.message }; }
  setTimeout(() => { try { process.kill(pid, 0); process.kill(pid, 'SIGKILL'); } catch { /* 已退出 */ } }, 3000).unref();
  return { ok: true, pid };
}
