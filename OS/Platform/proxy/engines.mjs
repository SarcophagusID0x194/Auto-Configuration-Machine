/**
 * device-manager/engines —— 引擎注册表与健康检查（跨驱动的共享服务：探测/能力位登记/健康缓存）
 * 引擎层（三层结构 L7）= 管家 + 其托管的 bot（大脑=管家内政）。注册表两类（2026-11-16 拍板：唯一管家、内部指定不切换）：
 *   ① native   板载执行（调度器原生 spawn 本地脚本，非外设，永远在线——保底）
 *   ② bot-host OS/Engine/<dir>/engine.yaml 扫描（当前唯一管家 OpenMausBot，项目提供；启动归 lifecycle）
 * 大脑（本机 agent CLI）是管家的内政，由管家自己管理（Settings→Engines），本项目不体现（2026-11-16）。
 * 探测缓存 Runtime/discovery/engines.json（TTL 60s；refresh 强制刷新）。控制台引擎页与
 * flow 发起向导（bot 绑定推荐）共用本模块。零 npm 依赖。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { parseEngineYaml } from './lifecycle.mjs';

/** 轻量内联映射列表解析：`- { k: v, k: v }` 单行一项（值内不用英文逗号；# 前缀行是注释） */
export function parseInlineList(text, key) {
  const lines = String(text || '').split(/\r?\n/);
  const out = [];
  let on = false;
  for (const line of lines) {
    if (new RegExp('^' + key + ':\\s*$').test(line)) { on = true; continue; }
    if (on) {
      if (/^\S/.test(line)) break;                       // 顶格新键 = 列表结束
      const m = line.match(/^\s*-\s*\{(.*)\}\s*$/);
      if (!m) continue;
      const item = {};
      for (const kv of m[1].split(/,(?=\s*[\w-]+\s*:)/)) {  // 只在「, 键:」边界切分（值里可有中文逗号）
        const p = kv.trim().match(/^([\w-]+)\s*:\s*(.*)$/);
        if (p) item[p[1]] = p[2].trim().replace(/^['"]|['"]$/g, '');
      }
      out.push(item);
    }
  }
  return out;
}

const KIND_CN = { native: '板载', 'bot-host': 'bot 宿主' };
const PROBE_TIMEOUT_MS = 8000;

/** 探测一个可执行（CLI/管家命令）：<version_args> 带超时执行，返回 {state, version, cmdPath, detail} */
function probeCmd(cmd, versionArgs) {
  const vargs = String(versionArgs || '--version').split(/\s+/).filter(Boolean);
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve({ state: 'abnormal', version: '', cmdPath: '', detail: '版本探测超时（>' + PROBE_TIMEOUT_MS / 1000 + 's）' }), PROBE_TIMEOUT_MS);
    execFile(cmd, vargs, { timeout: PROBE_TIMEOUT_MS, encoding: 'utf8' }, (err, stdout, stderr) => {
      clearTimeout(t);
      if (err) {
        if (err.code === 'ENOENT') return resolve({ state: 'offline', version: '', cmdPath: '', detail: '未安装（PATH 中无 ' + cmd + '）' });
        return resolve({ state: 'abnormal', version: '', cmdPath: '', detail: '探测异常：' + String(err.message || err.code).split('\n')[0] });
      }
      const version = String(stdout || stderr || '').trim().split('\n')[0].slice(0, 80);
      resolve({ state: 'online', version, cmdPath: cmd, detail: version || '在线' });
    });
  });
}

/** 引擎定义清单（不含探测结果；确定性纯函数） */
export function listEngineDefs(root) {
  const defs = [];
  defs.push({
    id: 'local-exec', name: '板载执行', kind: 'native', level: 'L3 调度层',
    desc: '调度器原生执行本地脚本（App 自带 workers）。非 AI 外设：永远在线、结果确定、零成本。',
    bots: 'App 自带 workers（bots/*.mjs）',
    path: 'OS/Platform/kernel/scheduler（板载原生执行）', cmd: 'node',
    caps: ['ai', 'tool'], probe_hint: '内置 · 免探测',
  });
  /* ② 管家：OS/Engine 工作区扫描（自包含文件夹，拖入即新增） */
  const engRoot = path.join(root, 'OS/Engine');
  let dirs = [];
  try { dirs = fs.readdirSync(engRoot, { withFileTypes: true }); } catch { /* 无目录 */ }
  for (const d of dirs) {
    if (!d.isDirectory() || d.name.startsWith('.') || d.name.startsWith('_')) continue;
    let y = {};
    try { y = parseEngineYaml(fs.readFileSync(path.join(engRoot, d.name, 'engine.yaml'), 'utf8')); } catch { continue; }
    const cmd = y['detect.command'] || d.name;
    defs.push({
      id: d.name, name: d.name, kind: 'bot-host', level: 'L7 引擎层',
      desc: '唯一指定管家（项目提供，内部绑定不切换）：每 bot 独立大脑、频道建组、MCP 有界控制面。控制权三分（编排完全/宿主面有界/更换完全）。',
      bots: '宿主内托管的 bot 组（team 导入整队）',
      path: 'OS/Engine/' + d.name, cmd,
      caps: ['ai'], status_note: y.status || 'installed', designated: true,
      probe_hint: cmd + ' --version · engine.yaml status=' + (y.status || '?'),
    });
  }
  return defs;
}

/** 全量探测（带缓存）。@returns engines[]（定义 + 探测结果合并，附 kind_cn/state 等展示字段） */
export async function probeEngines(root, { refresh = false } = {}) {
  const cachePath = path.join(root, 'Runtime/discovery/engines.json');
  let cache = null;
  if (!refresh) { try { cache = JSON.parse(fs.readFileSync(cachePath, 'utf8')); } catch { /* 无缓存 */ } }
  if (cache && cache.at && Date.now() - cache.at < 60_000) return decorate(listEngineDefs(root), cache.results, cache.at);
  const defs = listEngineDefs(root);
  const results = {};
  await Promise.all(defs.map(async (d) => { results[d.id] = await probeDef(d); }));
  try { fs.mkdirSync(path.dirname(cachePath), { recursive: true }); fs.writeFileSync(cachePath, JSON.stringify({ at: Date.now(), results }, null, 2)); } catch { /* 缓存写失败不阻断 */ }
  return decorate(defs, results, Date.now());
}

async function probeDef(d) {
  if (d.kind === 'native') return { state: 'online', version: 'node ' + process.version, detail: '板载 workers 原生 spawn，免探测' };
  if (d.kind === 'bot-host') {
    const r = await probeCmd(d.cmd, '--version');
    if (r.state === 'online') return { ...r, detail: '管家 CLI 在线' + (d.status_note && d.status_note !== 'installed' ? '（装载状态 ' + d.status_note + '）' : '') };
    return { state: 'offline', version: '', cmdPath: '', detail: (d.status_note && d.status_note !== 'installed' ? '源码待装载（engine.yaml status: ' + d.status_note + '）' : r.detail) };
  }
  return probeCmd(d.cmd, '--version');   // 兜底：未来新 kind 的通用命令探测
}

function decorate(defs, results, at) {
  return defs.map((d) => {
    const r = results[d.id] || { state: 'offline', version: '', detail: '尚未探测' };
    return { ...d, kind_cn: KIND_CN[d.kind] || d.kind, probe: { ...r, at }, state: r.state };
  });
}
