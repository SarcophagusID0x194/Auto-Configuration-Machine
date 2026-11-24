#!/usr/bin/env node
/**
 * boot.mjs —— XX_MiniGame2 启动逻辑（启动流第 1 步的核心）
 * 流程：查环境 → 已有健康实例则复用（--restart 停旧起新）→ 挑端口 → 派生 Shell/console/server
 *       → 健康检查（/api/ping）→ 打开浏览器。仅用 Node 内置模块，零 npm 依赖。
 * 由 Shell/启动/start-<os>.* 三平台薄壳调用；根目录 启动.command/.bat/.sh 只做转发。
 *
 * 参数与环境变量：
 *   --restart / -r   显式停掉现役实例再起（改后端代码后用；默认行为不变）
 *   PORT=8830        基础端口（占用则向后找 20 个；8830 避开旧项目 8787 / PixelPerfect 8790 / webhook 8800）
 *   XXM_NO_OPEN=1    不弹浏览器（脚本/自测用）
 * 定位 PID：lsof（真话）→ Runtime/server/server.pid（启动方所写，可能过时，兜底）。
 * 注：控制台 server（Shell/console/server）未实现时给出明确提示并退出——启动链路本身已就绪。
 */
import { spawn, exec, execFile } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const START_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(START_DIR, '../..');
const CONSOLE = path.join(ROOT, 'Shell/console/server');
const PID_FILE = path.join(ROOT, 'Runtime/server/server.pid');
const BASE_PORT = Number(process.env.PORT || 8830);   // 端口规划：8787=旧项目 / 8790=PixelPerfect 工具 / 8800=OpenMausBot webhook / 8830=本项目控制台
const TAG = '[XX_MiniGame2]';

const RESTART = process.argv.includes('--restart') || process.argv.includes('-r') || process.env.XXM_RESTART === '1';
const NO_OPEN = process.env.XXM_NO_OPEN === '1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 交互式退出：双击 .command 时 Terminal 会在脚本退出瞬间关窗——提示会一闪而过（用户看到的就是"没反应"）。
 *  所以交互模式下先暂停等回车；脚本模式（XXM_NO_OPEN=1）不暂停。 */
async function exitNow(code) {
  if (!NO_OPEN && process.stdin?.isTTY) {
    console.log(code === 0 ? '\n按回车键关闭窗口…' : '\n出现问题——按回车键关闭窗口…');
    await new Promise((r) => process.stdin.once('data', r));
  }
  process.exit(code);
}

/** 控制台 server 入口探测：返回 { cmd, args } 或 null（未实现）。优先直接 node 入口文件，避免依赖 npm。 */
function findServerEntry() {
  const direct = ['src/index.mjs', 'src/index.js', 'src/main.mjs', 'src/main.js', 'server.mjs', 'server.js', 'index.mjs', 'index.js'];
  for (const rel of direct) {
    if (fs.existsSync(path.join(CONSOLE, rel))) return { cmd: process.execPath, args: [path.join(CONSOLE, rel)] };
  }
  const pkgPath = path.join(CONSOLE, 'package.json');
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    if (pkg.main && fs.existsSync(path.join(CONSOLE, pkg.main))) return { cmd: process.execPath, args: [path.join(CONSOLE, pkg.main)] };
    if (pkg.scripts?.start) return { cmd: 'npm', args: ['start'], shell: true, cwd: CONSOLE }; // 兜底：交给 package.json
  } catch { /* 无 package.json */ }
  return null;
}

function isFree(port) {
  return new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1');
    s.on('connect', () => { s.destroy(); resolve(false); });       // 有人监听 → 不空闲
    s.on('error', () => resolve(true));                             // 连不上 → 空闲
  });
}

async function pickPort() {
  for (let p = BASE_PORT; p < BASE_PORT + 20; p++) {
    if (await isFree(p)) return p;
  }
  throw new Error(`端口 ${BASE_PORT}~${BASE_PORT + 19} 均被占用`);
}

/** 项目标识握手：/api/ping 必须返回含 "app":"xx-minigame2" 的 JSON。
 *  防跨项目误认——同机上别的项目（如旧项目 8787）也有 /api/ping，只看 r.ok 会把它们当成自己的实例复用/误杀。 */
const ping = async (port) => {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/ping`);
    if (!r.ok) return false;
    return (await r.text()).includes('"app":"xx-minigame2"');
  } catch { return false; }
};

/** 找已在运行的健康实例：多实例会脑裂（各写各的 Runtime 状态），有活实例就复用。 */
async function findLive() {
  for (let p = BASE_PORT; p < BASE_PORT + 20; p++) {
    if (await ping(p)) return p;
  }
  return null;
}

/** 端口 → 监听进程 PID。lsof 优先（唯一真话），pid 文件兜底（可能是上一轮留下的过时值）。 */
async function pidOnPort(port) {
  if (process.platform !== 'win32') {
    const fromLsof = await new Promise((resolve) => {
      execFile('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], (err, stdout) => {
        if (err) return resolve(null);
        const pid = Number(String(stdout).trim().split(/\s+/)[0]);
        resolve(Number.isInteger(pid) && pid > 0 ? pid : null);
      });
    });
    if (fromLsof) return fromLsof;
  }
  try {
    const pid = Number(fs.readFileSync(PID_FILE, 'utf8').trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch { return null; }
}

/** 停掉现役实例并等端口真的空出来（SIGTERM → 3s 不走再 SIGKILL）。@returns 是否已停干净 */
async function stopLive(port) {
  const pid = await pidOnPort(port);
  if (!pid) {
    console.warn(`${TAG} --restart：找不到 ${port} 上的监听进程——先手停（或直接重开终端）再启动`);
    return !(await ping(port));
  }
  if (pid === process.pid) return true; // 防自杀（理论上到不了）
  console.log(`${TAG} --restart：停止现役实例 pid=${pid}（端口 ${port}）`);
  try { process.kill(pid, 'SIGTERM'); } catch { /* 已死 */ }
  for (let i = 0; i < 30; i++) {           // 最多 3s 等优雅退出
    if (await isFree(port)) { console.log(`${TAG} 端口已释放`); return true; }
    await sleep(100);
  }
  console.warn(`${TAG} pid=${pid} 3s 未退出 → SIGKILL`);
  try { process.kill(pid, 'SIGKILL'); } catch { /* 已死 */ }
  for (let i = 0; i < 30; i++) {
    if (await isFree(port)) { console.log(`${TAG} 端口已释放（强杀）`); return true; }
    await sleep(100);
  }
  console.error(`${TAG} 端口 ${port} 仍被占用——请手动处理：lsof -nP -iTCP:${port} -sTCP:LISTEN`);
  return false;
}

function openBrowser(url) {
  if (NO_OPEN) return;
  const cmd = process.platform === 'darwin' ? `open "${url}"`
    : process.platform === 'win32' ? `start "" "${url}"`
    : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

(async () => {
  try {
    // 查环境（启动流第 7 步环境检测的前置）：Node 版本由根脚本预检过，这里查控制台入口
    const entry = findServerEntry();
    if (!entry) {
      console.log(`${TAG} Shell/console/server 尚未就绪：启动链路正常，但没有可启动的控制台入口`);
      console.log(`${TAG} 请把 server 入口放入 Shell/console/server/（src/index.mjs 或 package.json）`);
      await exitNow(0);
      return;
    }

    const live = await findLive(); // 先看有没有活着的实例
    let port;
    if (live !== null && !RESTART) {
      console.log(`${TAG} 已有实例在运行：http://127.0.0.1:${live}/（直接复用，不再另起；要换码请加 --restart）`);
      openBrowser(`http://127.0.0.1:${live}/`);
      await exitNow(0);
      return;
    }
    if (live !== null) {
      if (!(await stopLive(live))) await exitNow(1);
      port = live; // 重启沿用原端口：书签/页面地址不飘
    } else {
      port = await pickPort();
    }
    console.log(`${TAG} 启动中… 端口 ${port}`);

    const child = spawn(entry.cmd, [...entry.args, '--port', String(port)], {
      cwd: entry.cwd ?? ROOT,
      stdio: 'inherit',
      env: { ...process.env, PORT: String(port) },   // 双通道传端口：--port 参数 + PORT 环境变量，server 任选其一
      ...(entry.shell ? { shell: true } : {}),
    });
    // pid 文件由启动方写（lsof 之外的兜底定位手段）
    try {
      fs.mkdirSync(path.dirname(PID_FILE), { recursive: true });
      fs.writeFileSync(PID_FILE, String(child.pid), 'utf8');
    } catch { /* pid 文件写不了不阻断启动 */ }
    child.on('exit', (code) => {
      try { if (fs.readFileSync(PID_FILE, 'utf8').trim() === String(child.pid)) fs.unlinkSync(PID_FILE); } catch { /* 无文件 */ }
      console.log(`${TAG} Server 已退出（code=${code}）`);
      process.exit(code ?? 0);
    });

    // 健康检查（最多 15s）
    for (let i = 0; i < 30; i++) {
      if (await ping(port)) break;
      await sleep(500);
      if (i === 29) { console.error(`${TAG} Server 健康检查超时（15s）——看上方 server 自己的报错`); await exitNow(1); }
    }

    const url = `http://127.0.0.1:${port}/`;
    console.log(`${TAG} 就绪：${url}（Ctrl+C 退出；关掉本窗口 = 停止控制台）`);
    if (RESTART) console.log(`${TAG} --restart 完成：新代码已在跑，页面刷新即可`);
    openBrowser(url);
  } catch (err) {
    console.error(`${TAG} 启动失败：${err.message}`);
    await exitNow(1);
  }
})();
