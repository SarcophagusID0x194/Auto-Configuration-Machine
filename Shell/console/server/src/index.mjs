/**
 * console server —— XX_MiniGame2 控制台服务端（L1，第一片：M1 启动链路的落点）
 * 零 npm 依赖，仅用 Node 内置模块（对齐旧项目 XX_MiniGame/App/Server 的模式）：
 * http.createServer + 手写路由 + 内联页面。运行 100% 本机，不联网、不连任何外部服务。
 * 路由：GET /api/ping（boot.mjs 标识握手合同）· GET /api/apps（App 列表 JSON，协议面备用）·
 *       GET /api/open?dir=<OS/App 下的相对路径>（在本机文件管理器打开目录，仅限 APPS_DIR 内真实存在的目录）
 *       GET /icon/<dir>（App 自定义头像）· GET /（控制台页面）
 * 页面布局（简约专业）：顶栏左上角系统标题 · 左侧栏 App 列表 · 主区选中 App 详情（查看/启动）。
 * 端口：--port 参数或 PORT 环境变量（boot.mjs 双通道传入，默认 8830）。
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFile, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { probeEngines, parseInlineList, listEngineDefs } from '../../../../OS/Platform/proxy/engines.mjs';
import { ensureButler, butlerRuntime, hostInfo } from '../../../../OS/Platform/proxy/lifecycle.mjs';
import { butlerSnapshot } from '../../../../OS/Platform/proxy/mcp.mjs';
import { runDevSummary } from './pg-summary.mjs';
import { listTestBrowsers, killBrowsers, killAbnormal } from './browser-cop.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');   // src → server → console → Shell → 项目根
const APPS_DIR = path.join(ROOT, 'OS/App');
const TASKS_DIR = path.join(ROOT, 'Runtime', 'tasks');
const RESOURCE_DIR = path.join(ROOT, 'Develop', 'Resource', 'AssetLib');   // 中央资源库真源·实时（2026-11-17 拍板：资料库列表跟真源走，不再读 NetworkResources 入库拷贝——那份曾滞后 8 条；宪法 §7 只读）

// --port 参数优先，其次 PORT 环境变量（boot.mjs 双通道），默认 8830
const portFlag = process.argv.indexOf('--port');
const PORT = Number((portFlag > -1 ? process.argv[portFlag + 1] : NaN) || process.env.PORT || 8830);

/** 扫描发布区 OS/App 下每个 App 目录的 APP.yaml，轻解析 id/name/type/meaning（完整 YAML 解析归 app-loader，M1 后续）
 *  分组（Shell 启动流的两型 App）：tool=本机执行（无工作流）；其余（flow 等，出现 flow.yaml）=需要 AI 外设 */
function listApps() {
  const apps = [];
  let entries = [];
  try { entries = fs.readdirSync(APPS_DIR, { withFileTypes: true }); } catch { return apps; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const yamlPath = path.join(APPS_DIR, e.name, 'APP.yaml');
    let text = '';
    try { text = fs.readFileSync(yamlPath, 'utf8'); } catch { continue; }
    const pick = (re) => (text.match(re)?.[1] ?? '').trim();
    const type = pick(/^type:\s*(\S+)/m);
    const hasFlow = fs.existsSync(path.join(APPS_DIR, e.name, 'flow.yaml'));
    // 自定义头像与显示名：App 内 icon/ 文件夹（可选项）——icon.png|svg|… 头像；name.txt 显示名（覆盖 APP.yaml 的 name）
    const iconDir = path.join(APPS_DIR, e.name, 'icon');
    let iconFile = null;
    let customName = '';
    try { iconFile = fs.readdirSync(iconDir).find((f) => /^icon\.(png|svg|jpe?g|webp|gif)$/i.test(f)) || null; } catch { /* 无 icon 目录 */ }
    try { customName = fs.readFileSync(path.join(iconDir, 'name.txt'), 'utf8').trim(); } catch { /* 无 name.txt */ }
    apps.push({
      dir: e.name,
      id: pick(/^id:\s*(\S+)/m),
      name: customName || pick(/^name:\s*(.+)/m),
      type: type || (hasFlow ? 'flow' : 'tool'),
      group: type === 'tool' && !hasFlow ? 'tool' : 'agent',
      hasIcon: !!iconFile,
      hasFlow,
      desc: parseMeaning(text).slice(0, 160),
      full: parseMeaning(text, 1200),   // 检查器「说明」页签用全文
    });
  }
  return apps;
}

/** 轻解析 APP.yaml 的 meaning 块（块标量 | 取前几行；单行取冒号后内容）——展示用，不追求完整 YAML。
 *  cap 限制累计字符数：列表摘要用默认 200；检查器「说明」页签传 1200 取全文。 */
function parseMeaning(text, cap = 200) {
  const lines = text.split(/\r?\n/);
  const i = lines.findIndex((l) => /^meaning:/.test(l));
  if (i < 0) return '';
  if (!/meaning:\s*\|/.test(lines[i])) return lines[i].replace(/^meaning:\s*/, '').trim();
  const out = [];
  for (let j = i + 1; j < lines.length; j++) {
    const l = lines[j];
    if (l.trim() === '') { if (out.length) out.push(''); continue; }
    if (/^\S/.test(l)) break;          // 缩进结束 = 下一个键
    out.push(l.trim());
    if (out.join('').length > cap) break;
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

/** 把 meaning 压成简明说明：首句做一句话简介；「→」链自动拆成原理步骤（每步 ≤46 字，最多 8 步）。
 *  无 → 链时退化为逐句拆分。 */
function briefDesc(full) {
  const clean = (full || '').replace(/\s+/g, ' ').trim();
  if (!clean) return { one: '', steps: [] };
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const parts = clean.split('→').map((s) => s.trim()).filter(Boolean);
  let one, steps;
  if (parts.length >= 2) {
    one = cut(parts[0].split('。')[0], 64);
    steps = parts.slice(1).map((s) => cut(s.replace(/[。；]$/, ''), 46)).slice(0, 8);
  } else {
    const sents = clean.split('。').map((s) => s.trim()).filter(Boolean);
    one = cut(sents[0] || '', 64);
    steps = sents.slice(1, 7).map((s) => cut(s, 46));
  }
  return { one, steps };
}

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

/** 轻解析 console/rules.yaml（app 自带的控制台操作规则：mode/views/accepts/inbox/entry/templates）——不存在返回 null */
/** 流程 App 用户偏好（发起默认值）：读 Runtime/tasks/<app>/prefs.json，缺项回 rules 默认 */
function loadAppPrefs(app, rules) {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(path.join(TASKS_DIR, app, 'prefs.json'), 'utf8')); } catch { /* 无保存文件 */ }
  const prefs = {};
  for (const p of rules.prefs || []) prefs[p.key] = (saved.prefs && saved.prefs[p.key]) || p.default || '';
  return {
    template: saved.template || (rules.templates || [])[0]?.id || '',
    difficulty: saved.difficulty || (rules.difficulties || [])[0] || '普通',
    theme: saved.theme || (rules.themes || [])[0] || '墨绿',
    prefs,
    bindings: saved.bindings || {},
    /* v1.2.0 长眼睛启动配置：逐 App 记住的档位（prefs.json 的 run.eyes，不是口味偏好——不进 GDD）+ APP.yaml 的默认档 */
    run: saved.run && EYES.includes(saved.run.eyes) ? { eyes: saved.run.eyes } : {},
    eyesDefault: eyesDefaultOf(path.join(APPS_DIR, app)),
  };
}
const EYES = ['off', 'measure', 'vision'];
const EYES_LABEL = { off: '关', measure: '量数（零 token）', vision: '看图（每单 ≤3 张）' };
/** APP.yaml 的 eyes 默认档（off/measure/vision）；没写或写错=measure */
function eyesDefaultOf(appDir) {
  try { const m = fs.readFileSync(path.join(appDir, 'APP.yaml'), 'utf8').match(/^eyes:\s*(\S+)/m); if (m && EYES.includes(m[1])) return m[1]; } catch { /* 无 APP.yaml */ }
  return 'measure';
}
/** APP.yaml 的 auto_summary（验收结论一出自动写总结，2026-11-24）：没写=开；写 false / off / manual 才关 */
function autoSummaryOf(appDir) {
  try { const m = fs.readFileSync(path.join(appDir, 'APP.yaml'), 'utf8').match(/^auto_summary:\s*(\S+)/m); return !(m && /^(false|off|manual)$/i.test(m[1])); } catch { /* 无 APP.yaml=开 */ }
  return true;
}
/** 某 Run 实际用的长眼睛档位（run.yaml 的 eyes；没写=按默认档 measure） */
function eyesOfRun(runDir) {
  try { const m = fs.readFileSync(path.join(runDir, 'run.yaml'), 'utf8').match(/^eyes:\s*(\S+)/m); if (m && EYES.includes(m[1])) return m[1]; } catch { /* 无 run.yaml */ }
  return 'measure';
}

function parseRules(appDir) {
  let text = '';
  try { text = fs.readFileSync(path.join(appDir, 'console', 'rules.yaml'), 'utf8'); } catch { return null; }
  const pick = (k) => { const m = text.match(new RegExp('^' + k + ':\\s*(.*)$', 'm')); return m ? m[1].trim().replace(/\s+#.*$/, '').replace(/^['"]|['"]$/g, '') : null; };
  const accepts = (text.match(/^accepts:\s*\[([^\]]*)\]/m) || [, ''])[1].split(',').map((s) => s.trim()).filter(Boolean);
  const views = (text.match(/^views:\s*\[([^\]]*)\]/m) || [, ''])[1].split(',').map((s) => s.trim()).filter(Boolean);
  const inline = (k) => { const m = text.match(new RegExp('^' + k + ':\\s*\\[([^\\]]*)\\]', 'm')); return m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : []; };
  return {
    accepts, inbox: pick('inbox') || 'inbox', entry: pick('entry') || '', mode: pick('mode') || '',
    views: views.length ? views : null,
    templates: parseInlineList(text, 'templates'), prefs: parseInlineList(text, 'prefs'), difficulties: inline('difficulties'), themes: inline('themes'),
  };
}

/** 轻解析 flow.yaml（流程真源：标量 + bots/steps/lanes/edges 单行内联映射列表）——与 App runner.mjs 的解析同构 */
function parseFlowYaml(text) {
  const scalars = {};
  const lists = { bots: [], steps: [], lanes: [], edges: [] };
  let cur = null;
  for (const line of String(text).split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;
    const sm = line.match(/^([\w-]+):\s*(\S.*)$/);
    if (sm && !line.startsWith(' ')) { scalars[sm[1]] = sm[2].trim(); cur = null; continue; }
    const km = line.match(/^([\w-]+):\s*$/);
    if (km && !line.startsWith(' ')) { cur = lists[km[1]] !== undefined ? km[1] : null; continue; }
    const im = line.match(/^\s*-\s*\{(.*)\}\s*$/);
    if (im && cur) {
      const item = {};
      for (const kv of im[1].split(/,(?=\s*[\w-]+\s*:)/)) {
        const p = kv.trim().match(/^([\w-]+)\s*:\s*(.*)$/);
        if (p) item[p[1]] = p[2].trim().replace(/^['"]|['"]$/g, '');
      }
      lists[cur].push(item);
    }
  }
  return { ...scalars, ...lists };
}

/** 轻解析 params.yaml（受约束子集：顶层 accepts:[..] + params 下的扁平字段项）——操作视图表单数据源。
 *  文件不存在返回 null（操作视图显示待接入空态）。 */
function parseParams(dir) {
  let text = '';
  try { text = fs.readFileSync(path.join(APPS_DIR, dir, 'params.yaml'), 'utf8'); } catch { return null; }
  const accepts = (text.match(/^accepts:\s*\[([^\]]*)\]/m) || [, ''])[1].split(',').map((s) => s.trim()).filter(Boolean);
  const params = [];
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const item = line.match(/^\s*-\s+(\w+):\s*(.*)$/);
    const field = line.match(/^\s+(\w+):\s*(.*)$/);
    if (item) { cur = { key: (item[2] || item[1]).trim() }; params.push(cur); continue; }
    if (!cur || !field) continue;
    const k = field[1], v = field[2].trim();
    if (k === 'options') cur.options = v.replace(/^\[|\]$/g, '').split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    else if (k === 'adv' || k === 'required') cur[k] = v === 'true';
    else cur[k] = v.replace(/^['"]|['"]$/g, '');
  }
  return { accepts, params: params.filter((p) => p.key) };
}

/** 读取请求体（上限 cap 字节）——收件上传用 */
function readBody(req, cap) {
  return new Promise((resolve, reject) => {
    let size = 0, over = false;
    const chunks = [];
    req.on('data', (c) => {
      if (over) return;   /* 超限后的分片只丢弃不累计 */
      size += c.length;
      if (size > cap) {
        over = true; chunks.length = 0;
        const e = new Error('请求体超上限（上限 ' + Math.round(cap / 1024) + ' KB）');
        e.code = 'BODY_TOO_LARGE';
        reject(e);
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => { if (!over) resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', (e) => { if (!over) reject(e); });
  });
}

/** 请求体读失败的统一出口：超限=413、其它=400，回人话 JSON（2026-11-27）。
 *  实录：readBody 超限原先直接 req.destroy()——连接一断，页面只能看到 Failed to fetch、读不到原因；
 *  且调改台一族 9 个接口的调用链没接 catch，一超限就成了未处理的异步错误 → 整个控制台进程退出。 */
const bodyErr = (res) => (e) => {
  try {
    res.writeHead(e && e.code === 'BODY_TOO_LARGE' ? 413 : 400, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: String((e && e.message) || e) }));
  } catch (err) { console.error('[console] 请求体出错且回执写不回去：' + String((err && err.message) || err)); }
};

/** 工具类单例任务账本（全局 Runtime/tasks/<app>/，无则建、有则复用）；追加事件并刷新 state.json（extra 合入状态） */
function taskTouch(taskName, event, status, extra = {}) {
  const taskDir = path.join(TASKS_DIR, taskName);
  fs.mkdirSync(taskDir, { recursive: true });
  const statePath = path.join(taskDir, 'state.json');
  let st = {};
  try { st = JSON.parse(fs.readFileSync(statePath, 'utf8')); } catch { /* 首次创建 */ }
  const now = new Date().toISOString();
  st.task_id = taskName;
  st.app = taskName;
  st.status = st.status === 'running' ? 'running' : (status || 'ready');
  st.updated_at = now;
  if (!st.created_at) st.created_at = now;
  Object.assign(st, extra);
  fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
  fs.appendFileSync(path.join(taskDir, 'events.ndjson'), JSON.stringify({ ts: now, ...event }) + '\n');
}



const COVER_EXTS = ['svg', 'png', 'jpg', 'webp'];
const APPFILE_MIME = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.json': 'application/json', '.md': 'text/markdown', '.txt': 'text/plain' };

/* ── 中央资源库（Develop/Resource）轻解析——「网络资源库」App 只读数据源（宪法 §7：App 永不写 Resource）── */
/** 取 YAML 块标量（meaning: |）首段，截断 cap 字符 */
function yamlBlock(text, key, cap = 240) {
  const lines = text.split(/\r?\n/);
  const i = lines.findIndex((l) => new RegExp('^' + key + ':\\s*\\|').test(l));
  if (i < 0) return '';
  const out = [];
  for (let j = i + 1; j < lines.length; j++) {
    const l = lines[j];
    if (l.trim() === '') { if (out.length) break; continue; }
    if (/^\S/.test(l)) break;
    out.push(l.trim());
    if (out.join(' ').length > cap) break;
  }
  return out.join(' ').slice(0, cap);
}
/** 取 source.url 首个 http(s) 链接（无则空串；「无/待补」类标注不产出链接） */
function yamlUrl(text) {
  const m = text.match(/^\s+url:\s*(.*)$/m);
  if (!m) return '';
  const u = m[1].match(/https?:\/\/[^\s｜|，,、）)]+/);
  return u ? u[0] : '';
}
/** Icon/tags.yaml：内联数组或「- 项」列表两种写法都收 */
function parseIconTags(p) {
  let text = '';
  try { text = fs.readFileSync(p, 'utf8'); } catch { return []; }
  const inline = text.match(/tags:\s*\[([^\]]*)\]/);
  if (inline) return inline[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  return [...text.matchAll(/^\s*-\s+(.+)$/gm)].map((m) => m[1].trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
}
/** 展示名：Icon/intro.md 首个正文行（跳过 <!-- auto --> 管理标记与空行）取首个分隔符前的名称；推不出回落 id */
function introName(p, id) {
  let first = '';
  try {
    first = fs.readFileSync(p, 'utf8').split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('<!--')) || '';
  } catch { return id; }
  const m = first.split(/[：:（(—]/)[0].trim();
  return (m && m.length <= 40) ? m : id;
}
const RES_TYPE_CN = { 'project-snapshot': '项目快照', 'spec': '规范', 'role-pack': '角色包', 'playbook': '方法手册', 'template': '模板', 'asset': '资产', 'reference': '参考档案' };
/** 扫描 Resource/<id>/：meta.yaml（档案）+ Icon/（展示面）→ 卡片数据 */
function listCentralResources() {
  let types = [];
  try { types = fs.readdirSync(RESOURCE_DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_')); } catch { return []; }
  const entries = [];
  for (const t of types) {
    const tp = path.join(RESOURCE_DIR, t.name);
    const subs = (t.name === '游戏') ? fs.readdirSync(tp, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_')) : [null];
    for (const sub of subs) {
      const sp = sub ? path.join(tp, sub.name) : tp;
      let items = [];
      try { items = fs.readdirSync(sp, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_')); } catch { continue; }
      for (const it of items) entries.push({ type: t.name, sub: sub ? sub.name : '', name: it.name });
    }
  }
  return entries.map((e) => {
    const d = { name: e.name };
    const dir = path.join(RESOURCE_DIR, e.type, e.sub, e.name);
    let text = '';
    try { text = fs.readFileSync(path.join(dir, 'meta.yaml'), 'utf8'); } catch { return null; }
    const pick = (re) => (text.match(re)?.[1] ?? '').trim().replace(/^['"]|['"]$/g, '');
    const iconDir = path.join(dir, 'Icon');
    let icon = '';
    try { icon = COVER_EXTS.map((x) => 'Icon/icon.' + x).find((rel) => fs.existsSync(path.join(dir, rel))) || ''; } catch { /* 无 Icon */ }
    let intro = '';
    /* v1.2.1（2026-11-23）：先剥掉 <!-- auto:管理台生成… --> 管理标记再取介绍——此前标记原样显示在介绍位、还占掉了 240 字的开头 */
    try { intro = fs.readFileSync(path.join(iconDir, 'intro.md'), 'utf8').replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240); } catch { /* 无 intro */ }
    let mtime = 0;
    try { mtime = fs.statSync(path.join(dir, 'meta.yaml')).mtimeMs; } catch { /* 无 mtime */ }
    const type = pick(/^type:\s*(\S+)/m);
    return {
      id: d.name,
      name: introName(path.join(iconDir, 'intro.md'), d.name),
      url: yamlUrl(text),
      category: pick(/^category:\s*(.+)$/m) || RES_TYPE_CN[type] || type || '未分类',
      star: Number(pick(/^star:\s*(\d+)/m)) || 0,
      tags: parseIconTags(path.join(iconDir, 'tags.yaml')),
      desc: intro || yamlBlock(text, 'meaning'),
      added: pick(/^version:\s*(.+)/m),
      source: pick(/^\s+origin:\s*(.+)/m) || pick(/^\s+repo:\s*(.+)/m),
      license: pick(/^\s+license:\s*(.+)/m),
      icon,
      page: fs.existsSync(path.join(iconDir, 'page.html')) ? 'Icon/page.html' : '',
      dir: 'Develop/Resource/AssetLib/' + e.type + (e.sub ? '/' + e.sub : '') + '/' + d.name,
      mtime,
    };
  }).filter(Boolean).sort((a, b) => b.mtime - a.mtime);
}

/** 扫描任务列（mtime 降序，最近有动静的在前）：
 *  全部运行时数据都在全局 Runtime/tasks/<app>/（2026-11-15 架构归位：OS/App 内不存任何 runtime 数据）：
 *  工具类 = 单例常驻任务（inbox/ 收件 + runs/<exec>/ 执行历史）；流程类多实例任务的归位结构待定稿（原则同上）。 */
/** 工具类单例任务保证存在（常驻）：无则静默创建 Runtime/tasks/<app>/（task.yaml + state.json，不刷事件） */
function ensureTaskDir(taskName) {
  const taskDir = path.join(TASKS_DIR, taskName);
  const statePath = path.join(taskDir, 'state.json');
  if (fs.existsSync(statePath)) return false;
  const now = new Date().toISOString();
  fs.mkdirSync(taskDir, { recursive: true });
  fs.writeFileSync(path.join(taskDir, 'task.yaml'), ['# 任务档案 · ' + taskName + '（工具类常驻任务）', 'id: ' + taskName, 'app: ' + taskName, 'kind: tool-standalone', 'created: ' + now.slice(0, 10), 'entry: run.mjs', ''].join('\n'));
  fs.writeFileSync(statePath, JSON.stringify({ task_id: taskName, app: taskName, kind: 'tool-standalone', status: 'ready', created_at: now, updated_at: now }, null, 2));
  return true;
}

/* 流程类任务目录（2026-11-17 拍板：任务目录 = <app>-<RUN>，可识别；内建 WorkSpace/ 工作空间）：
   Runtime/tasks/<app>-RUN-<MMDD>-<NNN>/
   = { WorkSpace/ 工作空间（做游戏的所有东西，所有 bot 在此操作：refs/ 原始输入 + 各步骤交付 docs/src/assets/output/…）,
       run.yaml 档案, flow.yaml 图纸快照, bindings.json 引擎绑定, bots/ bot 资源库, state.json 状态账本,
       events.ndjson 事件与通信, stages/<step>/{brief.md,log.txt} 步骤记录, review/ 验收记录, runner.log }。
   旧布局 Runtime/tasks/<app>/runs/RUN-…/（无 WorkSpace，交付散在 stages/<step>/work/）兼容读取，存量 Run 不迁移。 */
function nextRunId(app) {
  const now = new Date();
  const mmdd = String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
  let max = 0;
  const re = new RegExp('^' + app + '-RUN-\\d{4}-(\\d{3})$');
  try { for (const d of fs.readdirSync(TASKS_DIR)) { const m = d.match(re); if (m) max = Math.max(max, Number(m[1])); } } catch { /* 尚无任务 */ }
  try { for (const d of fs.readdirSync(path.join(TASKS_DIR, app, 'runs'))) { const m = d.match(/^RUN-\d{4}-(\d{3})$/); if (m) max = Math.max(max, Number(m[1])); } } catch { /* 旧布局无 runs */ }
  /* 棘轮文件（2026-11-18 用户拍板：任务序号全期累加永不复用）——目录被删也不回收编号 */
  const seqFile = path.join(TASKS_DIR, app + '.seq');
  try { max = Math.max(max, parseInt(fs.readFileSync(seqFile, 'utf8').trim(), 10) || 0); } catch { /* 无棘轮文件 */ }
  const next = max + 1;
  try { fs.writeFileSync(seqFile, String(next)); } catch { /* 写失败仅退化为目录扫描 */ }
  return 'RUN-' + mmdd + '-' + String(next).padStart(3, '0');
}
/** Run 目录解析：新布局 <app>-<RUN>/ 优先（判据=目录存在 state.json），旧布局 <app>/runs/<RUN>/ 兜底 */
function resolveRunDir(app, runId) {
  const nd = path.join(TASKS_DIR, app + '-' + runId);
  if (fs.existsSync(path.join(nd, 'state.json'))) return nd;
  return path.join(TASKS_DIR, app, 'runs', runId);
}

/** 派生流程 runner（detached；日志追加 run 目录 runner.log） */
function spawnRunner(app, runDir) {
  const runnerPath = path.join(APPS_DIR, app, 'runner.mjs');
  if (!fs.existsSync(runnerPath)) throw new Error('runner 不存在：' + runnerPath);
  const logFd = fs.openSync(path.join(runDir, 'runner.log'), 'a');
  const child = spawn(process.execPath, [runnerPath, '--run', runDir], { detached: true, stdio: ['ignore', logFd, logFd] });
  child.unref();
  fs.closeSync(logFd);
  return child.pid;
}

/** flow-detail 组装：state + 图纸 + 绑定 + bot 资源库 + 事件尾 + 产物清单 + 验收记录 */
const agentDisabled = () => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'OS', 'Platform', 'proxy', 'agents-enabled.json'), 'utf8')).disabled || []; } catch { return []; }
};
function flowDetail(app, runId) {
  const runDir = resolveRunDir(app, runId);
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  const flow = parseFlowYaml(fs.readFileSync(path.join(runDir, 'flow.yaml'), 'utf8'));
  const bindings = JSON.parse(fs.readFileSync(path.join(runDir, 'bindings.json'), 'utf8'));
  const bots = [];
  try {
    for (const f of fs.readdirSync(path.join(runDir, 'bots')).filter((x) => x.endsWith('.yaml')).sort()) {
      const card = {};
      for (const line of fs.readFileSync(path.join(runDir, 'bots', f), 'utf8').split(/\r?\n/)) {
        const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
        if (m && !line.startsWith('#')) card[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
      }
      if (card.id) bots.push({ ...card, stats: state.bots?.[card.id] || { msgs: 0, jobs: 0 } });
    }
  } catch { /* 无 bots 目录 */ }
  let events = [];
  try { events = fs.readFileSync(path.join(runDir, 'events.ndjson'), 'utf8').trim().split('\n').filter(Boolean).slice(-120).map((l) => JSON.parse(l)); } catch { /* 无事件 */ }
  const artifacts = [];
  const walk = (dir, prefix) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, prefix + e.name + '/');
      else artifacts.push({ name: prefix + e.name, bytes: fs.statSync(p).size, mtime: fs.statSync(p).mtimeMs });
    }
  };
  const outRoot = fs.existsSync(path.join(runDir, 'WorkSpace', 'output')) ? path.join(runDir, 'WorkSpace', 'output') : path.join(runDir, 'output');
  walk(outRoot, path.relative(runDir, outRoot).split(path.sep).join('/') + '/');   /* 产物名=真实相对路径（新布局含 WorkSpace/ 前缀） */
  const reviews = [];
  try { for (const f of fs.readdirSync(path.join(runDir, 'review')).sort()) { try { reviews.push(JSON.parse(fs.readFileSync(path.join(runDir, 'review', f), 'utf8'))); } catch { /* 跳过坏行 */ } } } catch { /* 无验收 */ }
  return { ok: true, runId, dir: path.relative(ROOT, runDir).split(path.sep).join('/'), outPrefix: fs.existsSync(path.join(runDir, 'WorkSpace', 'output')) ? 'WorkSpace/output' : 'output', state, flow, bindings, bots, events, artifacts, reviews };
}

function listRuns(apps) {
  const nameOf = new Map(apps.map((a) => [a.dir, a.name || a.id || a.dir]));
  const rows = [];
  let entries = [];
  try { entries = fs.readdirSync(APPS_DIR, { withFileTypes: true }); } catch { return rows; }
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    /* 工具类单例任务：常驻保证（无则静默创建） */
    const appMeta = apps.find((a) => a.dir === e.name);
    if (appMeta && appMeta.group === 'tool') ensureTaskDir(e.name);
    const taskDir = path.join(TASKS_DIR, e.name);
    const taskStatePath = path.join(taskDir, 'state.json');
    let tText = null;
    let tMtime = 0;
    try { tText = fs.readFileSync(taskStatePath, 'utf8'); tMtime = fs.statSync(taskStatePath).mtimeMs; } catch { tText = null; }
    if (tText !== null && (!appMeta || appMeta.group === 'tool')) {   /* 流程类不占任务级行（其 Run 行在下方分支） */
      const pick = (re) => (tText.match(re)?.[1] ?? '').trim();
      let events = [];
      try { events = fs.readFileSync(path.join(taskDir, 'events.ndjson'), 'utf8').trim().split('\n').filter(Boolean).slice(-20); } catch { /* 无事件 */ }
      let execs = [];
      try {
        execs = fs.readdirSync(path.join(taskDir, 'runs'), { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => {
          let m = 0;
          try { m = fs.statSync(path.join(taskDir, 'runs', x.name)).mtimeMs; } catch { /* 无 mtime */ }
          /* inp/out=首图（缩略图用）；inpList/outList=全部 PNG（操作视图画布台多件翻页用） */
          let inp = '', out = '', inpList = [], outList = [];
          try {
            const inDir = path.join(taskDir, 'runs', x.name, 'input');
            inpList = fs.readdirSync(inDir).filter((f) => f.toLowerCase().endsWith('.png')).sort()
              .map((f) => 'Runtime/tasks/' + e.name + '/runs/' + x.name + '/input/' + f);
            if (inpList.length) inp = inpList[0];
          } catch { /* 尚无输入 */ }
          try {
            const od = path.join(taskDir, 'runs', x.name, 'output');
            outList = fs.readdirSync(od).filter((f) => f.toLowerCase().endsWith('.png')).sort()
              .map((f) => 'Runtime/tasks/' + e.name + '/runs/' + x.name + '/output/' + f);
            if (outList.length) out = outList[0];
          } catch { /* 尚无输出 */ }
          return { id: x.name, mtime: m, inp, out, inpList, outList };
        }).sort((a, b) => b.mtime - a.mtime);
      } catch { /* 尚无执行历史 */ }
      rows.push({
        appDir: e.name, appName: nameOf.get(e.name) || e.name,
        runId: e.name, kind: 'task', dir: 'Runtime/tasks/' + e.name,
        status: pick(/"status"\s*:\s*"([^"]+)"/) || 'ready',
        createdAt: pick(/"created_at"\s*:\s*"([^"]+)"/) || '',
        mtime: tMtime, events, execs,
      });
    }
    /* 流程类多实例任务：每条 Run = 任务列一行（kind:run；状态/进度取 run 的 state.json）
       新布局任务目录 <app>-RUN-*（直接在 Runtime/tasks/ 下，2026-11-17 拍板）；旧布局 <app>/runs/RUN-* 兼容 */
    if (appMeta && appMeta.hasFlow) {
      const found = [];
      try { for (const x of fs.readdirSync(TASKS_DIR, { withFileTypes: true })) if (x.isDirectory() && x.name.startsWith(e.name + '-RUN-')) found.push({ id: x.name.slice(e.name.length + 1), rd: path.join(TASKS_DIR, x.name) }); } catch { /* 尚无 */ }
      const legacyDir = path.join(taskDir, 'runs');
      try { for (const x of fs.readdirSync(legacyDir, { withFileTypes: true })) if (x.isDirectory() && /^RUN-/.test(x.name)) found.push({ id: x.name, rd: path.join(legacyDir, x.name) }); } catch { /* 旧布局无 runs */ }
      for (const r of found) {
        let st = null, mtime = 0;
        try { st = JSON.parse(fs.readFileSync(path.join(r.rd, 'state.json'), 'utf8')); mtime = fs.statSync(path.join(r.rd, 'state.json')).mtimeMs; } catch { continue; }
        let events = [];
        try { events = fs.readFileSync(path.join(r.rd, 'events.ndjson'), 'utf8').trim().split('\n').filter(Boolean).slice(-20); } catch { /* 无事件 */ }
        const pg = st.progress || {};
        const outPrefix = fs.existsSync(path.join(r.rd, 'WorkSpace', 'output')) ? 'WorkSpace/output' : 'output';   /* 产物前缀双布局（验收弹窗拼试玩链接用） */
        rows.push({
          appDir: e.name, appName: nameOf.get(e.name) || e.name,   /* 主名=App 名（哪个流程）；sub=游戏名/任务名（副名） */
          runId: r.id, kind: 'run', dir: path.relative(ROOT, r.rd).split(path.sep).join('/'), outPrefix,
          status: st.status || 'ready', createdAt: st.created_at || '', title: st.title || '', sub: st.title || '',
          progress: (pg.done ?? 0) + '/' + (pg.total ?? 0), mtime, events,
        });
      }
    }
  }
  rows.sort((a, b) => b.mtime - a.mtime);
  return rows;
}

/* ── 控制台页面（内联，无任何外部资源）────────────────────────────── */
/* 皮肤对齐 Develop/Shell/原型/AI游戏工厂-Skill工作台-可交互原型.html（图纸×信号橙，token 同源，对比度已验证） */
function page() {
  const apps = listApps();
  const runs = listRuns(apps);
  const descs = apps.map((a) => briefDesc(a.full));
  const paramsCfg = apps.map((a) => parseParams(a.dir));
  const rulesCfg = apps.map((a) => parseRules(path.join(APPS_DIR, a.dir)));
  const jsafe = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  const boot = jsafe({ apps, runs, params: paramsCfg, descs, rules: rulesCfg,
    flows: apps.map((a) => { if (!a.hasFlow) return null; try { return parseFlowYaml(fs.readFileSync(path.join(APPS_DIR, a.dir, 'flow.yaml'), 'utf8')); } catch { return null; } }),
    tabs: apps.map((a, i) => (paramsCfg[i] && paramsCfg[i].params.length) ? ['概要', '说明', '参数'] : ['概要', '说明']),   /* 「日志」页签已退役（2026-11-19 厂长去掉）；流程节点重试走流程视图语境的「节点」页签 */
    vtabs: apps.map((a, i) => { const r = rulesCfg[i]; if (r && Array.isArray(r.views) && r.views.length) return r.views; return a.group === 'tool' ? ['操作视图', '结果视图'] : ['启动视图', '流程视图', '全景视图', 'Bot 库', '结果视图']; }),
    port: PORT });
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>XX_MiniGame2 · Shell</title>
<link rel="stylesheet" href="/console.css"></head><body>
<div class="shell">
  <aside class="sidebar">
    <div class="brand">
      <span class="brand-glyph"><svg class="ic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="5.5" height="5.5"/><rect x="11.5" y="3" width="5.5" height="5.5"/><rect x="3" y="11.5" width="5.5" height="5.5"/><path d="M14.25 11.5v5.5M11.5 14.25h5.5"/></svg></span>
      <span><span class="brand-name">AI 游戏工厂</span><span class="brand-sub"><span class="dot"></span>本机运行 · 端口 ${PORT}</span></span>
    </div>
    <div class="mode-pills" id="mode-pills" role="tablist" aria-label="主界面">
      <button type="button" class="mode-pill active" data-mode="factory" role="tab" aria-selected="true">工厂</button>
      <button type="button" class="mode-pill" data-mode="engines" role="tab" aria-selected="false">后台</button>
    </div>
    <div id="list"></div>
    <div class="count" id="count"></div>
  </aside>
  <aside class="taskcol">
    <div class="colcap"><span>任务 · RUNS</span><span style="display:flex;align-items:center;gap:6px"><span class="mono" id="run-count"></span><button type="button" class="filter-btn" id="run-filter" aria-pressed="true">隐藏完结</button></span></div>
    <div class="task-list" id="task-list"></div>
  </aside>
  <div class="centercol">
    <header class="topbar">
      <h1>任务</h1><span class="topbar-sub">选择左侧 App</span>
      <a class="btn btn-sm" href="/classics" target="_blank" rel="noopener">玩法乐园</a>
      <a class="btn btn-sm" href="/ui-studio.html" target="_blank" rel="noopener">界面工坊</a>
      <button type="button" class="btn btn-sm" id="tb-browsers" title="测试浏览器稽查：清点所有带调试口的 Chrome（谁开的/几个），可一键终止" style="margin-left:auto">🧪 浏览器</button>
    </header>
    <div class="stagetabs" id="stagetabs" hidden></div>
    <div class="opbar-dock" id="opbar-dock" hidden></div>
    <div class="stagebody" id="stagebody"><div class="empty"><b>从左侧选择一个 App</b>查看详情与启动</div></div>
  </div>
  <aside class="inspector">
    <div class="colcap">检查器 · APP</div>
    <div id="insp"><p class="insp-tip">选择 App 后显示页签。</p></div>
    <div class="cli-strip"><code>api · GET /api/apps · GET /api/ping · GET /icon/&lt;app&gt;</code></div>
  </aside>
</div>
<div class="hintbar" id="hintbar" role="status"></div>
<script>window.BOOT = ${boot};</script>
<script src="/console.js"></script>
</body></html>`;
}

const ICON_MIME = { '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url.startsWith('/icon/')) {
    // App 自定义头像：OS/App/<dir>/icon/icon.* —— 目录名白名单 + 解析后必须仍在 APPS_DIR 内（防路径穿越）
    const dir = url.slice('/icon/'.length).replace(/[^A-Za-z0-9._-]/g, '');
    let iconPath = null;
    if (dir && !dir.startsWith('.')) {
      const resolved = path.resolve(APPS_DIR, dir);
      const iconBase = path.join(resolved, 'icon');   // 图标在 App 的 icon/ 子文件夹里
      if (resolved.startsWith(APPS_DIR + path.sep) && fs.existsSync(iconBase)) {
        try {
          const f = fs.readdirSync(iconBase).find((f) => /^icon\.(png|svg|jpe?g|webp|gif)$/i.test(f));
          if (f) iconPath = path.join(iconBase, f);
        } catch { /* 无 icon 目录 */ }
      }
    }
    if (!iconPath) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': ICON_MIME[path.extname(iconPath).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(fs.readFileSync(iconPath));
    return;
  }
  if (url === '/api/ping') {
    // 标识握手合同：boot.mjs 靠响应体里的 "app":"xx-minigame2" 区分自家实例（防跨项目误认，见 boot.mjs）
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ app: 'xx-minigame2', pong: true, ts: Date.now() }));
    return;
  }
  if (url === '/api/apps') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ apps: listApps() }));
    return;
  }
  if (url === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(page());
    return;
  }
  if (url === '/api/open') {
    // 在本机文件管理器打开项目内目录：resolve 后必须仍在项目根内且真实存在（防路径穿越）
    const sub = new URL(req.url, 'http://x').searchParams.get('dir') || '';
    const target = path.resolve(ROOT, sub.replace(/\\/g, '/'));
    let ok = false, why = '路径不存在或越界';
    try {
      ok = target.startsWith(ROOT + path.sep) && fs.existsSync(target) && fs.statSync(target).isDirectory();
    } catch { ok = false; }
    if (!ok) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: why }));
      return;
    }
    const cmd = process.platform === 'darwin' ? 'open' : (process.platform === 'win32' ? 'explorer' : 'xdg-open');
    spawn(cmd, [target], { detached: true, stdio: 'ignore' }).unref();
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, path: target }));
    return;
  }
  if (req.method === 'POST' && url === '/api/inbox') {
    // 收件上传（对齐旧版数据流）：{app, items:[{path,b64}]} → 落盘 console/rules.yaml 指定的 inbox 目录；
    // 单件=平铺 <ts>-<名>；多件/文件夹=<ts>/<相对结构>；同时维护单例任务 runtime/task/（无则建有则复用）+ 追加事件
    readBody(req, 100 * 1024 * 1024).then((raw) => {
      try {
        const { app, items } = JSON.parse(raw);
        const appDir = path.resolve(APPS_DIR, String(app || '').replace(/\\/g, '/'));
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir) || !fs.statSync(appDir).isDirectory()) {
          res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'App 目录不存在或越界' }));
          return;
        }
        const list = Array.isArray(items) ? items : [];
        if (!list.length) throw new Error('没有收到文件（空拖拽）');
        const ts = String(Date.now());
        /* 拖入即新建工作（2026-11-16 语义定稿）：直接落 Runtime/tasks/<app>/runs/<ts>/input/，
           不再经 inbox 暂存（消除收件+执行输入两份拷贝）；转化在该工作目录就地执行。
           dir 返回项目根相对路径（前端画布 /api/inbox-file 直接可用） */
        const dropRel = 'Runtime/tasks/' + app + '/runs/' + ts + '/input';
        const dropAbs = path.join(TASKS_DIR, String(app), 'runs', ts, 'input');
        let count = 0, bytes = 0;
        for (const it of list.slice(0, 500)) {
          const rel = String(it.path || '').replace(/\\/g, '/').replace(/^\/+/, '');
          if (!rel || rel.split('/').some((seg) => seg === '..' || seg === '')) throw new Error('非法路径：' + rel);
          const buf = Buffer.from(String(it.b64 || ''), 'base64');
          if (!buf.length) continue;
          const dest = path.join(dropAbs, rel);
          if (!dest.startsWith(dropAbs + path.sep)) throw new Error('越界：' + rel);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, buf);
          count++; bytes += buf.length;
        }
        if (!count) throw new Error('空文件');
        taskTouch(String(app), { event: 'work_created', dir: dropRel, exec: ts, count, bytes }, 'ready', { last_input: dropRel });
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, dir: dropRel, exec: ts, count, bytes }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (req.method === 'POST' && url === '/api/run-tool') {
    // 真执行（2026-11-16 改为就地执行）：{app, exec, params:{...}} →
    // 执行拖入时已建的工作目录 runs/<exec>/（input/ 已在），补 output/ + params.json + log.txt → spawn rules.entry
    readBody(req, 1024 * 1024).then((raw) => {
      (async () => {
        const { app, exec, params } = JSON.parse(raw);
        const appDir = path.resolve(APPS_DIR, String(app || '').replace(/\\/g, '/'));
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir) || !fs.statSync(appDir).isDirectory()) {
          res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'App 目录不存在或越界' }));
          return;
        }
        const rules = parseRules(appDir) || {};
        const entry = rules.entry || 'run.mjs';
        const entryPath = path.join(appDir, entry);
        if (!fs.existsSync(entryPath)) { res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ ok: false, error: '运行入口不存在：' + entry })); return; }
        const execId = String(exec || '').replace(/[^0-9]/g, '');
        const execDir = path.join(TASKS_DIR, app, 'runs', execId);
        const inDir = path.join(execDir, 'input');
        if (!execId || !fs.existsSync(inDir)) { res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ ok: false, error: '工作不存在 —— 先在收件区拖入图片' })); return; }
        if (!fs.readdirSync(inDir).length) { res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ ok: false, error: '该工作没有输入文件' })); return; }
        const t0 = Date.now();
        const outDir = path.join(execDir, 'output');
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(execDir, 'params.json'), JSON.stringify(params || {}, null, 2));
        /* 任务账本：state → running + 事件 */
        const taskDir = path.join(TASKS_DIR, app);
        const statePath = path.join(taskDir, 'state.json');
        let st = {};
        try { st = JSON.parse(fs.readFileSync(statePath, 'utf8')); } catch { /* 首次 */ }
        const now = new Date().toISOString();
        st.task_id = app; st.app = app;
        st.status = 'running'; st.current_run = execId; st.updated_at = now;
        if (!st.created_at) st.created_at = now;
        fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
        fs.appendFileSync(path.join(taskDir, 'events.ndjson'), JSON.stringify({ ts: now, event: 'run_started', exec: execId, params: params || {} }) + '\n');
        /* 组 CLI 参数并执行（rules.entry） */
        const p = params || {};
        const args = [entryPath, '--in', inDir, '--out', outDir];
        if (p.size) args.push('--size', String(p.size));
        if (p.colors !== undefined && p.colors !== '') args.push('--colors', String(p.colors));
        if (p.scale) args.push('--scale', String(p.scale));
        if (p.alpha !== undefined && p.alpha !== '') args.push('--alpha', String(p.alpha));
        if (p.palette) args.push('--palette', String(p.palette));
        const child = spawn(process.execPath, args, { cwd: execDir });
        let log = '';
        const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* 已退出 */ } }, 120000);
        child.stdout.on('data', (c) => { log += c; });
        child.stderr.on('data', (c) => { log += c; });
        child.on('close', (code) => {
          clearTimeout(timer);
          const ms = Date.now() - t0;
          fs.writeFileSync(path.join(execDir, 'log.txt'), log + `\n[exit ${code} · ${ms}ms]\n`);
          const ok = code === 0;
          st = {};
          try { st = JSON.parse(fs.readFileSync(statePath, 'utf8')); } catch { /* 重建 */ }
          st.status = ok ? 'done' : 'failed';
          st.last_run = execId;
          st.updated_at = new Date().toISOString();
          fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
          fs.appendFileSync(path.join(taskDir, 'events.ndjson'), JSON.stringify({ ts: st.updated_at, event: 'run_finished', exec: execId, exit: code, ms }) + '\n');
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok, exec: execId, exit: code, ms, log: log.split('\n').filter(Boolean).slice(-8) }));
        });
      })().catch((e) => {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      });
    }).catch((e) => {
      res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (req.method === 'POST' && url === '/api/ensure-task') {
    // 工具类点击 App 即激活其唯一任务：无则创建（task_created 事件），有则原样返回（不刷事件）
    readBody(req, 64 * 1024).then((raw) => {
      try {
        const { app } = JSON.parse(raw);
        const appDir = path.resolve(APPS_DIR, String(app || '').replace(/\\/g, '/'));
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir) || !fs.statSync(appDir).isDirectory()) throw new Error('App 目录不存在或越界');
        const taskDir = path.join(TASKS_DIR, String(app));
        const statePath = path.join(taskDir, 'state.json');
        let created = false;
        if (!fs.existsSync(statePath)) {
          const now = new Date().toISOString();
          fs.mkdirSync(taskDir, { recursive: true });
          fs.writeFileSync(statePath, JSON.stringify({ task_id: String(app), app: path.basename(appDir), status: 'ready', created_at: now, updated_at: now }, null, 2));
          fs.appendFileSync(path.join(taskDir, 'events.ndjson'), JSON.stringify({ ts: now, event: 'task_created' }) + '\n');
          created = true;
        }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, created }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (req.method === 'POST' && url === '/api/clear-history') {
    // 清空运行时（2026-11-16 语义升级）：清空任务区全部运行数据——runs/（工作与执行档案）+ 遗留 inbox/（暂存退役前的收件）；
    // 保留任务本体（task.yaml/state.json/events.ndjson）；两段式确认在客户端。运行时随时可清，App 资料与逻辑不受损
    readBody(req, 64 * 1024).then((raw) => {
      try {
        const { app } = JSON.parse(raw);
        const appDir = path.resolve(APPS_DIR, String(app || '').replace(/\\/g, '/'));
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir) || !fs.statSync(appDir).isDirectory()) throw new Error('App 目录不存在或越界');
        const taskDir = path.join(TASKS_DIR, String(app));
        const runsDir = path.join(taskDir, 'runs');
        const inboxDir = path.join(taskDir, 'inbox');   // 退役暂存区遗留
        let removed = 0;
        try { removed = fs.readdirSync(runsDir).filter((d) => fs.statSync(path.join(runsDir, d)).isDirectory()).length; } catch { /* 尚无历史 */ }
        fs.rmSync(runsDir, { recursive: true, force: true });
        fs.rmSync(inboxDir, { recursive: true, force: true });
        taskTouch(String(app), { event: 'runtime_cleared', removed }, 'ready');
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, removed }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (url === '/api/runs') {
    // 任务列实时刷新数据源（收件/执行后客户端拉取）
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ runs: listRuns(listApps()) }));
    return;
  }
  if (url === '/api/butler/overview') {
    // 后台「管家」页数据源：运行实例(lifecycle) + 健康口 + 大脑数 + bots/channels(MCP 只读快照)
    butlerRuntime(ROOT).then(async (runtime) => {
      const j = (p) => fetch('http://127.0.0.1:' + runtime.port + p, { signal: AbortSignal.timeout(1500) }).then((r) => r.json()).catch(() => null);
      const [health, engines, snapshot] = await Promise.all([j('/api/health'), j('/api/health/engines'), butlerSnapshot()]);
      let catalog = null;
      try {
        const ct = fs.readFileSync(path.join(ROOT, 'OS/Platform/proxy/catalog.yaml'), 'utf8');
        catalog = { brains: parseInlineList(ct, 'brains'), combos: parseInlineList(ct, 'combos'), rules: parseInlineList(ct, 'rules') };
      } catch { /* 无档案 */ }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: !!(health && health.app === 'openmausbot'), runtime, host: hostInfo(), health, engines, snapshot, catalog }));
    }).catch((e) => {
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (url === '/api/agent-prefs' && req.method === 'GET') {
    // 可用 Agent 停用表（OS/Platform/proxy/agents-enabled.json 管家配置区；缺文件=全启用）
    try {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, disabled: agentDisabled() }));
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    }
    return;
  }
  if (url === '/api/agent-prefs' && req.method === 'POST') {
    // 勾选保存：只存停用名单（不在名单=启用；local-exec 保底永不停用）
    readBody(req, 64 * 1024).then((raw) => {
      try {
        const body = JSON.parse(raw);
        const disabled = Array.isArray(body.disabled) ? [...new Set(body.disabled.map(String).filter((s) => s && s !== 'local-exec'))] : [];
        const f = path.join(ROOT, 'OS', 'Platform', 'proxy', 'agents-enabled.json');
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, JSON.stringify({ disabled, updated: new Date().toISOString() }, null, 2) + '\n');
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, disabled }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (url === '/api/engines') {
    // 引擎注册表与健康检查（proxy：板载 + OS/Engine 唯一管家；?refresh=1 强制重探）
    const refresh = new URL(req.url, 'http://x').searchParams.get('refresh') === '1';
    probeEngines(ROOT, { refresh }).then((engines) => {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, engines }));
    }).catch((e) => {
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (url === '/api/flow-detail') {
    // 单条 Run 全量数据（全景画布 / Bot 库 / 结果视图 / 检查器共用）
    try {
      const q = new URL(req.url, 'http://x').searchParams;
      const app = String(q.get('app') || '').replace(/[^A-Za-z0-9._-]/g, '');
      const runId = String(q.get('run') || '').replace(/[^A-Za-z0-9._-]/g, '');
      if (!app || !runId) throw new Error('缺 app / run 参数');
      const d = flowDetail(app, runId);
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(d));
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    }
    return;
  }
  if (url === '/api/flow-inputs') {
    // 发起参数回填（重启模式真源）：refs/input.json 快照；旧 Run 无快照时从 refs/*.md 逆向重建
    try {
      const q = new URL(req.url, 'http://x').searchParams;
      const app = String(q.get('app') || '').replace(/[^A-Za-z0-9._-]/g, '');
      const runId = String(q.get('run') || '').replace(/[^A-Za-z0-9._-]/g, '');
      const runDir = resolveRunDir(app, runId);
      if (!runDir.startsWith(TASKS_DIR + path.sep) || !fs.existsSync(runDir)) throw new Error('Run 不存在');
      const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
      let bindings = {};
      try { bindings = JSON.parse(fs.readFileSync(path.join(runDir, 'bindings.json'), 'utf8')); } catch { /* 无绑定 */ }
      /* refs 双布局：新=WorkSpace/refs（原始输入属游戏内容），旧=run 根 refs/ */
      const refDir = fs.existsSync(path.join(runDir, 'WorkSpace', 'refs')) ? path.join(runDir, 'WorkSpace', 'refs') : path.join(runDir, 'refs');
      const refImgs = (prefix) => {
        try { return fs.readdirSync(refDir).filter((f) => f.startsWith(prefix) && f.endsWith('.png')).sort(); } catch { return []; }
      };
      const fromMd = (name) => {
        try {
          const md = fs.readFileSync(path.join(refDir, name), 'utf8');
          if (md.includes('（未提供')) return null;
          const out = [];
          let sec = '';
          for (const line of md.split(/\r?\n/)) {
            if (line.startsWith('## ')) { sec = line.slice(3).trim(); continue; }
            if (sec === '描述' && line.startsWith('> ')) out.push(line.slice(2));
            else if ((sec === '网址' || sec === '本地目录') && line.startsWith('- ')) out.push(line.slice(2).trim().replace(/（[^）]*）$/, ''));
            else if (sec === '内部资料库条目' && line.startsWith('- ')) {
              const m = line.slice(2).trim().match(/^(\S+?)(?:（(.*?)）)?——OS\/App\/NetworkResources/);
              if (m) out.push('@lib:' + m[1] + (m[2] ? ' ' + m[2] : ''));
            }
          }
          return { text: out.join('\n'), images: refImgs(name.replace('.md', '-')) };
        } catch { return null; }
      };
      let inputs = null;
      try { inputs = JSON.parse(fs.readFileSync(path.join(refDir, 'input.json'), 'utf8')); } catch { /* 旧 Run 无快照 */ }
      if (!inputs) {
        inputs = {
          title: state.title, note: (fromMd('note.md') || {}).text || '',
          game: fromMd('game.md'), art: fromMd('art.md'),
          prefs: state.params?.prefs || {},
        };
        inputs.noteImages = refImgs('note-');
      }
      inputs.title = state.title || inputs.title;   /* 改名后以 state 为真源（快照可能滞后） */
      inputs.eyes = eyesOfRun(runDir);   /* v1.2.0：重启回填长眼睛档位 */
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, runId, title: state.title, inputs, bindings }));
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    }
    return;
  }
  if (url === '/api/run-file') {
    // Run 目录内文件读取（重启回填的 refs 配图等）：p 相对 runDir，防越界
    try {
      const q = new URL(req.url, 'http://x').searchParams;
      const app = String(q.get('app') || '').replace(/[^A-Za-z0-9._-]/g, '');
      const runId = String(q.get('run') || '').replace(/[^A-Za-z0-9._-]/g, '');
      const runDir = resolveRunDir(app, runId);
      /* refs/ 前缀映射：新布局原始输入在 WorkSpace/refs（客户端统一用 refs/ 相对路径） */
      const rel = String(q.get('p') || '');
      const mapped = rel.startsWith('refs/') && fs.existsSync(path.join(runDir, 'WorkSpace', 'refs'))
        ? path.join('WorkSpace', rel) : rel;
      const target = path.resolve(runDir, mapped);
      if (!runDir.startsWith(TASKS_DIR + path.sep) || !target.startsWith(path.resolve(runDir) + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) throw new Error('404');
      res.writeHead(200, { 'content-type': path.extname(target).toLowerCase() === '.png' ? 'image/png' : 'application/octet-stream', 'cache-control': 'no-cache' });
      res.end(fs.readFileSync(target));
    } catch {
      res.writeHead(404); res.end('404');
    }
    return;
  }
  if (req.method === 'POST' && url === '/api/flow-rename') {
    // 启动参数页：游戏名单独保存——回写 run.yaml title 行 + state.title（任务列副名/全景 meta 随之更新）+ events 记账
    readBody(req, 64 * 1024).then((raw) => {
      try {
        const body = JSON.parse(raw);
        const runDir = resolveRunDir(String(body.app || ''), String(body.run || '').replace(/[^A-Za-z0-9._-]/g, ''));
        if (!runDir.startsWith(TASKS_DIR + path.sep) || !fs.existsSync(runDir)) throw new Error('Run 不存在');
        const title = String(body.title || '').replace(/[\r\n]/g, '').trim().slice(0, 40) || '妙想小游戏';
        const statePath = path.join(runDir, 'state.json');
        const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
        const now = new Date().toISOString();
        try {
          const yp = path.join(runDir, 'run.yaml');
          const rows = fs.readFileSync(yp, 'utf8').split('\n');
          const i = rows.findIndex((r) => r.startsWith('title:'));
          if (i > -1) rows[i] = 'title: ' + title; else rows.splice(1, 0, 'title: ' + title);
          fs.writeFileSync(yp, rows.join('\n'));
        } catch { /* run.yaml 缺失不阻塞 */ }
        state.title = title;
        state.updated_at = now;
        fs.writeFileSync(statePath, JSON.stringify(state, null, 2));
        fs.appendFileSync(path.join(runDir, 'events.ndjson'), JSON.stringify({ ts: now, kind: 'renamed', title }) + '\n');
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, runId: state.run_id, title }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (url === '/api/prefs' && req.method === 'GET') {
    // 流程 App 用户偏好（发起默认值）：Runtime/tasks/<app>/prefs.json（无则回 rules 默认）
    try {
      const app = String(new URL(req.url, 'http://x').searchParams.get('app') || '').replace(/[^A-Za-z0-9._-]/g, '');
      const appDir = path.join(APPS_DIR, app);
      if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir)) throw new Error('App 不存在或越界');
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, prefs: loadAppPrefs(app, parseRules(appDir) || {}) }));
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    }
    return;
  }
  if (url === '/api/prefs' && req.method === 'POST') {
    readBody(req, 64 * 1024).then((raw) => {
      try {
        const body = JSON.parse(raw);
        const app = String(body.app || '').replace(/[^A-Za-z0-9._-]/g, '');
        const appDir = path.join(APPS_DIR, app);
        const rules = parseRules(appDir) || {};
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir)) throw new Error('App 不存在或越界');
        const saved = loadAppPrefs(app, rules);
        const tplId = String(body.template || saved.template);
        if (!(rules.templates || []).some((t) => t.id === tplId)) throw new Error('未知玩法模板：' + tplId);
        const prefs = { ...saved.prefs, ...(body.prefs && typeof body.prefs === 'object' ? body.prefs : {}) };
        const out = {
          template: tplId,
          difficulty: String(body.difficulty || saved.difficulty || '普通').slice(0, 8),
          theme: String(body.theme || saved.theme || '墨绿').slice(0, 8),
          prefs,
          /* v1.2.0：长眼睛档位记在 run.eyes（运行配置，不是口味偏好——不进 GDD）；没传就保留原记忆 */
          run: body.run && EYES.includes(String(body.run.eyes || '')) ? { eyes: String(body.run.eyes) } : (saved.run || {}),
          bindings: saved.bindings || {},   // 原样带走（v1.2.0 补：此前存偏好会丢掉发起绑定记忆）
        };
        fs.mkdirSync(path.join(TASKS_DIR, app), { recursive: true });
        fs.writeFileSync(path.join(TASKS_DIR, app, 'prefs.json'), JSON.stringify(out, null, 2) + '\n');
        fs.appendFileSync(path.join(TASKS_DIR, app, 'events.ndjson'), JSON.stringify({ ts: new Date().toISOString(), event: 'prefs_saved', template: out.template, difficulty: out.difficulty, theme: out.theme }) + '\n');
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, prefs: out }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (req.method === 'POST' && url === '/api/flow-start') {
    // 发起向导落盘：{app, title, template, difficulty, theme, prefs, note, refs:{game,art,note}, bindings} →
    // 建 Runtime/tasks/<app>-RUN-<MMDD>-<NNN>/（WorkSpace/ 工作空间含原始输入 refs/ + 档案 + 图纸快照 + 绑定 + bot 资源库 + 状态账本）→ 派生 runner
    readBody(req, 32 * 1024 * 1024).then((raw) => {
      try {
        const body = JSON.parse(raw);
        const app = String(body.app || '');
        const appDir = path.join(APPS_DIR, app);
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(path.join(appDir, 'flow.yaml'))) throw new Error('不是流程型 App：' + app);
        const rules = parseRules(appDir) || {};
        /* 玩法模板/难度/主题 已移出向导——取用户偏好（prefs.json），请求体显式值仍可覆盖 */
        const savedPrefs = loadAppPrefs(app, rules);
        const tpl = (rules.templates || []).find((t) => t.id === (body.template || savedPrefs.template)) || (rules.templates || [])[0];
        if (!tpl) throw new Error('玩法模板不存在：' + body.template);
        const flowText = fs.readFileSync(path.join(appDir, 'flow.yaml'), 'utf8');
        const flow = parseFlowYaml(flowText);
        /* 引擎绑定校验：AI 岗位可换引擎（必须在本机注册表内），tool=板载、human=厂长固定 */
        const known = new Set(listEngineDefs(ROOT).map((e) => e.id));
        const inBindings = body.bindings && typeof body.bindings === 'object' ? body.bindings : {};
        const bindings = {};
        for (const b of flow.bots) {
          if (b.kind === 'human') bindings[b.id] = { engine: 'human', label: '人工（厂长）' };
          else if (b.kind === 'tool') bindings[b.id] = { engine: 'local-exec', label: '板载执行' };
          else {
            /* 绑定缺省链（2026-11-19 发起端绑定 UI 退役）：请求显式 > prefs 绑定记忆 > OpenMausBot（注册且未停用）> 板载 */
            const pick = String(inBindings[b.id]?.engine || savedPrefs.bindings?.[b.id]?.engine || '');
            const want = pick && known.has(pick) ? pick
              : (known.has('OpenMausBot') && !agentDisabled().includes('OpenMausBot')) ? 'OpenMausBot' : 'local-exec';
            if (!known.has(want)) throw new Error('未知引擎：' + want + '（bot ' + b.id + '）');
            if (want !== 'local-exec' && agentDisabled().includes(want)) throw new Error('引擎已被停用：' + want + '（bot ' + b.id + '）——后台 · 引擎页可恢复');
            bindings[b.id] = { engine: want };
          }
        }
        /* 「无设定」模板需要 AI 通道（2026-11-18）：板载保底三岗均按具体模板基线工作——发起即拒，不烧一次失败 Run */
        if (tpl.id === 'none') {
          const boardAi = Object.entries(bindings)
            .filter(([id, b]) => ['analyst', 'planner', 'coder', 'artist', 'replanner', 'ui'].includes(id) && b.engine === 'local-exec')
            .map(([id]) => (flow.bots.find((x) => x.id === id) || {}).name || id);
          if (boardAi.length) throw new Error('模板「无设定」需要 AI 通道：以下岗位仍是板载执行——' + boardAi.join('、') + '。请启动 OpenMausBot（后台 · 引擎页可查状态），或改选具体玩法模板');
        }
        /* Run 目录与全部档案（2026-11-17 拍板：任务目录 = <app>-<RUN>，内建 WorkSpace/ 工作空间——
           做游戏的所有东西都在 WorkSpace 里，每个 bot 都在这里操作；账本与步骤记录留在任务根） */
        const taskDir = path.join(TASKS_DIR, app);
        const runId = nextRunId(app);
        const runDir = path.join(TASKS_DIR, app + '-' + runId);
        const wsDir = path.join(runDir, 'WorkSpace');
        fs.mkdirSync(wsDir, { recursive: true });
        for (const s of flow.steps) fs.mkdirSync(path.join(runDir, 'stages', s.id), { recursive: true });   /* 步骤记录（brief/log；工作在 WorkSpace） */
        fs.mkdirSync(path.join(runDir, 'bots'), { recursive: true });
        fs.mkdirSync(path.join(runDir, 'review'), { recursive: true });
        const clean = (v, max = 40) => String(v || '').replace(/[\r\n]/g, '').trim().slice(0, max);
        const title = clean(body.title) || '妙想小游戏';
        const difficulty = clean(body.difficulty, 8) || savedPrefs.difficulty || '普通';
        const theme = clean(body.theme, 8) || savedPrefs.theme || '墨绿';
        const now = new Date().toISOString();
        /* 长眼睛档位（v1.2.0 · 2026-11-23）：请求显式 > 逐 App 记住（prefs.json 的 run.eyes）> APP.yaml 默认（measure）——写进 run.yaml，试玩员自己读 */
        const eyes = EYES.includes(String(body.eyes || '')) ? String(body.eyes) : (savedPrefs.run && EYES.includes(savedPrefs.run.eyes) ? savedPrefs.run.eyes : (savedPrefs.eyesDefault || 'measure'));
        /* 用户原始输入（创造游戏填空题五空 + 偏好）——原样落 refs/ 供策划 AI 整理分析，
           run.yaml 只留单行摘要指针（原始文本不入 yaml，避免多行转义） */
        const prefs = Object.keys(body.prefs || {}).length ? body.prefs : savedPrefs.prefs;
        const prefsClean = {};
        for (const p of rules.prefs || []) { const v = clean(prefs[p.key], 24) || p.default || ''; if (v) prefsClean[p.key] = v; }
        const refs = body.refs && typeof body.refs === 'object' ? body.refs : {};
        /* 统一输入混收（无类型下拉）：一行一项按行自动识别——网址 / 本地目录（/ 开头）/ @lib:资料库条目 / 其余=描述文本；图片走独立缩略图 */
        const classifyRef = (r) => {
          const out = { desc: [], url: [], path: [], lib: [] };
          for (const raw of String(r?.text || '').split(/\r?\n/)) {
            const line = raw.trim();
            if (!line) continue;
            const m = line.match(/^@lib:(\S+)(?:\s+(.*))?$/);
            if (m) { out.lib.push({ id: m[1], note: m[2] || '' }); continue; }
            if (/^https?:\/\//i.test(line)) { out.url.push(line); continue; }
            if (/^(~?\/|\.\/)/.test(line)) { out.path.push(line); continue; }
            out.desc.push(line);
          }
          return out;
        };
        const oneLine = (v, max = 120) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
        const refSummary = (r) => {
          if (!r) return '与参考游戏一致';
          const c = classifyRef(r);
          const parts = [];
          if (c.desc.length) parts.push('描述 ' + c.desc.length + ' 行');
          if (c.url.length) parts.push('网址 ' + c.url.length);
          if (c.path.length) parts.push('目录 ' + c.path.length);
          if (c.lib.length) parts.push('资料库 ' + c.lib.length);
          if ((Array.isArray(r.images) ? r.images : []).length) parts.push('配图 ' + r.images.length);
          return parts.length ? '混合输入（' + parts.join(' / ') + '）' : '';
        };
        const refGameSum = refSummary(refs.game);
        const refArtSum = refSummary(refs.art);
        const noteSum = oneLine(body.note, 100);
        fs.writeFileSync(path.join(runDir, 'run.yaml'), [
          '# Run 档案 · ' + runId + '（发起向导生成；参数真源，返工回灌会更新）', 'id: ' + runId, 'title: ' + title,
          'template: ' + tpl.id, 'template_name: ' + tpl.name, 'genre: ' + (tpl.genre || tpl.id),
          'difficulty: ' + difficulty, 'theme: ' + theme, 'created: ' + now, 'eyes: ' + eyes,
          'ref_game: ' + (refGameSum || '未提供'), 'ref_art: ' + (refArtSum || '未提供'),
          ...(noteSum ? ['note: ' + noteSum] : []),
          ...Object.entries(prefsClean).map(([k, v]) => 'pref_' + k + ': ' + v), ''].join('\n'));
        /* refs/ 原始材料（工作空间内：属游戏内容）：md 全文（按行归类）+ 配图（策划 AI 的整理分析输入） */
        const refDir = path.join(wsDir, 'refs');
        fs.mkdirSync(refDir, { recursive: true });
        let imgCount = 0;
        const writeRefMd = (name, r, label, imgPrefix) => {
          const lines = ['# ' + label, ''];
          if (!r) { lines.push('（未提供——与参考游戏一致）'); }
          else {
            const c = classifyRef(r);
            if (c.desc.length) lines.push('## 描述', '', ...c.desc.slice(0, 40).map((l) => '> ' + l), '');
            if (c.url.length) lines.push('## 网址', ...c.url.map((u) => '- ' + u), '');
            if (c.path.length) lines.push('## 本地目录', ...c.path.map((p) => '- ' + p + '（策划 AI 可直接读取）'), '');
            if (c.lib.length) lines.push('## 内部资料库条目', ...c.lib.map((x) => '- ' + x.id + (x.note ? '（' + x.note + '）' : '') + '——OS/App/NetworkResources/resources/' + x.id + '/ 可查'), '');
            const imgs = Array.isArray(r.images) ? r.images.length : 0;
            if (imgs) lines.push('## 配图', '本目录 ' + imgPrefix + 'img-*.png × ' + imgs, '');
            if (lines.length === 2) lines.push('（空）');
          }
          fs.writeFileSync(path.join(refDir, name), lines.join('\n') + '\n');
        };
        const writeRefImgs = (r, prefix) => {
          const saved = [];
          for (const im of (Array.isArray(r?.images) ? r.images : []).slice(0, 4)) {
            if (imgCount >= 8) break;
            try {
              const buf = Buffer.from(String(im.b64 || ''), 'base64');
              if (!buf.length || buf.length > 3 * 1024 * 1024) continue;
              const nm = prefix + 'img-' + (++imgCount) + '.png';
              fs.writeFileSync(path.join(refDir, nm), buf);
              saved.push(nm);
            } catch { /* 坏图跳过 */ }
          }
          return saved;
        };
        /* 填空题四空（v3 基底+修正）：原型/画面/玩法/想法——各路独立落盘（图片前缀按空命名） */
        const BLANKS = [
          ['proto', '原型（全维基底）', 'proto-'],
          ['visual', '画面（部分调整）', 'visual-'],
          ['gameplay', '玩法（部分调整）', 'gameplay-'],
          ['idea', '想法（逐条微调）', 'idea-'],
        ];
        const inBlankImgs = {};
        for (const [k, label, prefix] of BLANKS) {
          writeRefMd(k + '.md', refs[k], label, prefix);
          inBlankImgs[k] = writeRefImgs(refs[k], prefix);
        }
        let inNoteImgs = [];
        if (body.note && String(body.note).trim()) {
          fs.writeFileSync(path.join(refDir, 'note.md'), ['# 自定义提示（发起人原话）', '', ...String(body.note).trim().split(/\r?\n/).slice(0, 60).map((l) => '> ' + l), ''].join('\n'));
          inNoteImgs = writeRefImgs({ images: Array.isArray(refs.note?.images) ? refs.note.images : [] }, 'note-');
        }
        /* 原始输入快照（重启回填真源）：文本原样 + 配图文件名（图片本体已在 refs/） */
        const wrapBlank = (k) => (refs[k] || inBlankImgs[k]?.length) ? { text: String(refs[k]?.text || ''), images: inBlankImgs[k] || [] } : null;
        fs.writeFileSync(path.join(refDir, 'input.json'), JSON.stringify({
          title, note: String(body.note || ''),
          proto: wrapBlank('proto'), visual: wrapBlank('visual'),
          gameplay: wrapBlank('gameplay'), idea: wrapBlank('idea'),
          prefs: prefsClean,
        }, null, 2) + '\n');
        fs.writeFileSync(path.join(runDir, 'flow.yaml'), flowText);   // 图纸快照（Run 与真源解耦，可追溯）
        fs.writeFileSync(path.join(runDir, 'bindings.json'), JSON.stringify(bindings, null, 2) + '\n');
        for (const b of flow.bots) {
          fs.writeFileSync(path.join(runDir, 'bots', b.id + '.yaml'), [
            '# Bot 卡 · ' + b.name + '（Run ' + runId + ' 编制）', 'id: ' + b.id, 'name: ' + b.name, 'avatar: ' + (b.avatar || '🤖'),
            'role: ' + (b.role || ''), 'kind: ' + b.kind, 'engine: ' + bindings[b.id].engine, 'caps: ' + (b.caps || ''), ''].join('\n'));
        }
        const stepsInit = {};
        for (const s of flow.steps) stepsInit[s.id] = {
          state: 'pending', attempt: 0, doneCount: 0, bot: s.bot, engine: bindings[s.bot]?.engine || 'local-exec',
          started_at: null, finished_at: null, artifact: null, log: 'stages/' + s.id + '/log.txt',
        };
        const botsInit = {};
        for (const b of flow.bots) botsInit[b.id] = { msgs: 0, jobs: 0 };
        const state = {
          run_id: runId, app, flow: { id: flow.id, name: flow.name, version: flow.version },
          title, template: tpl.id, params: { difficulty, theme, prefs: prefsClean, note: noteSum || undefined },
          status: 'ready', created_at: now, updated_at: now, started_at: null, finished_at: null,
          round: 1, verdict: null, review: { pending: false, since: null, last_reason: '' },
          steps: stepsInit, bots: botsInit, runner_pid: null,
        };
        fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify(state, null, 2));
        fs.appendFileSync(path.join(runDir, 'events.ndjson'), JSON.stringify({ ts: now, kind: 'run', from: 'none', to: 'ready', title, template: tpl.id, difficulty, theme }) + '\n');
        /* 任务级账本（flow 型：任务=产线，runs 是其运行实例）。
           先建容器目录（2026-11-24）：全新的流程型 App 首次发起时它还不存在——写 task.yaml 报 ENOENT，发起接口回 400，
           Run 目录建了一半、执行器没派生（取料流首测实录；小游戏开发流没撞上只因它的目录早就存在） */
        fs.mkdirSync(taskDir, { recursive: true });
        if (!fs.existsSync(path.join(taskDir, 'task.yaml'))) {
          fs.writeFileSync(path.join(taskDir, 'task.yaml'), ['# 任务档案 · ' + app + '（流程类多实例任务）', 'id: ' + app, 'app: ' + app, 'kind: flow-multi', 'created: ' + now.slice(0, 10), 'entry: runner.mjs', ''].join('\n'));
        }
        const tStatePath = path.join(taskDir, 'state.json');
        let tSt = {};
        try { tSt = JSON.parse(fs.readFileSync(tStatePath, 'utf8')); } catch { /* 首次 */ }
        tSt = { ...tSt, task_id: app, app, kind: 'flow-multi', status: 'running', updated_at: now };
        if (!tSt.created_at) tSt.created_at = now;
        fs.writeFileSync(tStatePath, JSON.stringify(tSt, null, 2));
        fs.appendFileSync(path.join(taskDir, 'events.ndjson'), JSON.stringify({ ts: now, event: 'run_created', run: runId, title }) + '\n');
        /* 绑定记忆（2026-11-18）：发起成功即存 prefs.bindings——下次发起向导回填「上次怎么绑」，不再每次手切 */
        try {
          const prefsPath = path.join(TASKS_DIR, app, 'prefs.json');
          let savedFull = {};
          try { savedFull = JSON.parse(fs.readFileSync(prefsPath, 'utf8')); } catch { /* 首次 */ }
          savedFull.template = tpl.id; savedFull.difficulty = difficulty; savedFull.theme = theme;
          savedFull.prefs = { ...(savedFull.prefs || {}), ...prefsClean };
          savedFull.bindings = Object.fromEntries(Object.entries(bindings).map(([id, b]) => [id, { engine: b.engine }]));
          fs.mkdirSync(path.join(TASKS_DIR, app), { recursive: true });
          fs.writeFileSync(prefsPath, JSON.stringify(savedFull, null, 2) + '\n');
        } catch { /* 记忆失败不阻塞发起 */ }
        spawnRunner(app, runDir);
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, runId, dir: 'Runtime/tasks/' + app + '-' + runId }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (req.method === 'POST' && url === '/api/review-notes') {
    /* 验收编辑模式挑错账（2026-11-19 C1/T1·M1）：{app, run, notes:[{layer,x,y,note,thumb}]} → review/annotations.json（幂等覆盖+追加事件） */
    readBody(req, 512 * 1024).then((raw) => {
      try {
        const { app, run, notes } = JSON.parse(raw);
        const appDir = path.join(APPS_DIR, String(app || ''));
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir)) throw new Error('App 不存在或越界');
        const runDir = resolveRunDir(String(app), String(run || '').replace(/[^A-Za-z0-9._-]/g, ''));
        const list = (Array.isArray(notes) ? notes : []).slice(0, 50).map((n) => ({
          layer: String((n && n.layer) || '').slice(0, 60),
          x: Number(n && n.x) || 0, y: Number(n && n.y) || 0,
          note: String((n && n.note) || '').replace(/[\r\n]/g, ' ').slice(0, 300),
          thumb: String((n && n.thumb) || '').startsWith('data:image/png;base64,') ? n.thumb.slice(0, 40000) : '',
          ts: new Date().toISOString(),
        })).filter((n) => n.note || n.layer);
        fs.writeFileSync(path.join(runDir, 'review', 'annotations.json'), JSON.stringify({ updated_at: new Date().toISOString(), round: JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')).round || 1, notes: list }, null, 2) + '\n');
        fs.appendFileSync(path.join(runDir, 'events.ndjson'), JSON.stringify({ ts: new Date().toISOString(), kind: 'note', text: '验收挑错账已保存：' + list.length + ' 条（编辑模式）' }) + '\n');
        res.end(JSON.stringify({ ok: true, saved: list.length }));
      } catch (e) { res.end(JSON.stringify({ ok: false, error: String(e.message || e) })); }
    }).catch(bodyErr(res));
    return;
  }
  /* ── 调改台（2026-11-19 T2 对话精修）：调改工实时修改 + 回滚点 ── */
  const pgGuard = (app, run) => {
    const appDir = path.join(APPS_DIR, String(app || ''));
    if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(path.join(appDir, 'flow.yaml'))) throw new Error('App 不存在或非流程型');
    const runDir = resolveRunDir(String(app), String(run || '').replace(/[^A-Za-z0-9._-]/g, ''));
    if (!fs.existsSync(path.join(runDir, 'state.json'))) throw new Error('Run 不存在');
    return { appDir, runDir };
  };
  /* 回滚点存哪些文件（mkCheckpoint 与 rollback 共用：后者拿它列档案夹里的文件）。
     v1.2.0：资源对象档案 meta.yaml 也进回滚点（调改工可改 active/codegen_params）。
     2026-11-24：改单可改的文件全进档——此前只有成品 + src/index.html + src/game.js + 各对象 meta.yaml，
       调改工改了 src/fx.js、src/modules/*、资源对象的 out/ 脚本与配方，回滚点里没有这些文件，
       资源审定台的「撤销」撤不干净（改了一半留在盘上）。现在 src/ 与 assets/ 整目录进档；
       单文件 > CP_FILE_MAX 的跳过、整档超过 CP_TOTAL_MAX 的不再往里加（原图、模型——改单本来也不许动它们），超了在 meta.json 记 truncated */
  const CP_FILE_MAX = 8 * 1024 * 1024, CP_TOTAL_MAX = 64 * 1024 * 1024;
  const cpFiles = (runDir) => {
    const base = ['WorkSpace/output/game.html', 'WorkSpace/src/index.html', 'WorkSpace/src/game.js']
      .filter((f) => { try { return fs.statSync(path.join(runDir, f)).isFile(); } catch { return false; } });
    let total = 0;
    cpFiles.capped = false;
    const seen = new Set(base);
    const walk = (rel) => {
      let es; try { es = fs.readdirSync(path.join(runDir, rel), { withFileTypes: true }); } catch { return; }
      for (const e of es) {
        if (e.name.startsWith('.') || e.name === 'node_modules') continue;
        const r = rel + '/' + e.name;
        if (e.isDirectory()) { walk(r); continue; }
        if (!e.isFile() || seen.has(r)) continue;
        seen.add(r);
        try {
          const sz = fs.statSync(path.join(runDir, r)).size;
          if (sz > CP_FILE_MAX) continue;
          if (total + sz > CP_TOTAL_MAX) { cpFiles.capped = true; continue; }
          total += sz; base.push(r);
        } catch { /* 读不到就不进档 */ }
      }
    };
    walk('WorkSpace/src'); walk('WorkSpace/assets');
    return base;
  };
  const mkCheckpoint = (runDir, why) => {
    const dir = path.join(runDir, 'checkpoints');
    fs.mkdirSync(dir, { recursive: true });
    const nums = fs.readdirSync(dir).filter((d) => /^cp-\d+$/.test(d)).map((d) => Number(d.slice(3)));
    const n = (nums.length ? Math.max(...nums) : 0) + 1;
    const cp = path.join(dir, 'cp-' + n);
    fs.mkdirSync(cp, { recursive: true });
    const files = cpFiles(runDir);
    for (const f of files) {
      const dest = path.join(cp, f);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(runDir, f), dest);
    }
    fs.writeFileSync(path.join(cp, 'meta.json'), JSON.stringify({ n, at: new Date().toISOString(), why: String(why || '').slice(0, 120), files: files.length, truncated: !!cpFiles.capped }, null, 2));
    for (const old of nums.sort((a, b) => a - b).slice(0, Math.max(0, nums.length - 5))) fs.rmSync(path.join(dir, 'cp-' + old), { recursive: true, force: true });   /* 留最近 6 档 */
    return n;
  };
  const repack = (appDir, runDir) => {
    const stage = path.join(runDir, 'stages', 'playground');
    fs.mkdirSync(stage, { recursive: true });
    const r = spawnSync(process.execPath, [path.join(appDir, 'bots', 'packer.mjs'), '--stage', stage, '--run', runDir], { encoding: 'utf8', timeout: 120000 });
    return { ok: r.status === 0, tail: String(r.output || r.stderr || '').split('\n').filter(Boolean).slice(-2).join(' | ') };
  };
  /* ── 调试记录（2026-11-23 厂长拍板「调改台的调试记录保存下来，以后可提纯，可做上下文但要考虑长度」）：
     每单改单收尾追加一行到 WorkSpace/debug-log.md（时间｜问题 → 结果：摘要（回滚点）），单行封顶≈180 字；
     理解单/改单任务书只带尾部 5 条（处理过的问题别重复改、别推翻已生效的改动）——文件再长也不进上下文。 ── */
  const dbgLogPath = (ws) => path.join(ws, 'debug-log.md');
  const oneLine = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const dbgStamp = () => { const d = new Date(), p = (x) => String(x).padStart(2, '0'); return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  const dbgTail = (ws, n = 5) => {
    try { return fs.readFileSync(dbgLogPath(ws), 'utf8').split('\n').filter((x) => x.startsWith('- [')).slice(-n); }
    catch { return []; }   /* 无记录=空 */
  };
  const dbgContext = (ws) => {
    const tail = dbgTail(ws);
    return tail.length ? '## 近期调试记录（最近 ' + tail.length + ' 条——处理过的问题别重复改，别推翻已生效的改动；「完成」只代表改单收工，修没修好以厂长实玩为准）\n' + tail.join('\n') + '\n' : '';
  };
  const dbgAppend = (ws, line) => {
    try {
      const p = dbgLogPath(ws);
      if (!fs.existsSync(p)) fs.writeFileSync(p, '# 调试记录（每条：时间｜问题 → 结果：摘要（回滚点））\n\n');
      fs.appendFileSync(p, line + '\n');
      return true;
    } catch { return false; }   /* 记录失败不阻塞改单 */
  };
  /* ── 调教台接库（2026-11-23 v1.2.0 厂长拍板）：调改工任务书带三样——GDD 画风节与条目分配表 / 配料候选单摘要 / 资源对象档案。
     此前调改工只看到场景树文字：不知道这局游戏的画风标准、素材从哪张卡来，也无从「换一张相近的卡」。只读 WorkSpace/docs 与 assets/。 ── */
  const pgRead = (ws, rel) => { try { return fs.readFileSync(path.join(ws, rel), 'utf8'); } catch { return ''; } };
  const pgSection = (txt, re, max) => {   /* 第一个标题（## 或 ###）匹配 re 的节，到下一个同级或更高级标题为止；超长截断 */
    const lines = String(txt || '').split('\n');
    let idx = -1, lvl = 0;
    for (let i = 0; i < lines.length; i++) { const m = lines[i].match(/^(#{2,3})\s+(.*)$/); if (m && re.test(m[2])) { idx = i; lvl = m[1].length; break; } }
    if (idx < 0) return '';
    let j = idx + 1;
    while (j < lines.length) { const m = lines[j].match(/^(#{1,3})\s/); if (m && m[1].length <= lvl) break; j++; }
    const s = lines.slice(idx, j).join('\n').trim();
    return s.length > max ? s.slice(0, max) + '\n…（节选截断，全文见文件）' : s;
  };
  const pgFlat = (txt) => { const o = {}; for (const l of String(txt || '').split(/\r?\n/)) { if (!l.trim() || /^\s*#/.test(l)) continue; const m = l.match(/^([\w-]+)\s*:\s*(.*)$/); if (m) o[m[1]] = m[2].trim(); } return o; };
  const pgObjects = (ws) => {   /* assets/ 下带 meta.yaml 的文件夹=资源对象 */
    const aDir = path.join(ws, 'assets');
    try { return fs.readdirSync(aDir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && fs.existsSync(path.join(aDir, e.name, 'meta.yaml'))).map((e) => e.name); } catch { return []; }
  };
  const pgLib = (ws, sel) => {
    const out = [];
    const gdd = pgRead(ws, 'docs/gdd.md');
    if (!gdd) out.push('### GDD：WorkSpace/docs/gdd.md 读不到');
    else {
      const look = pgSection(gdd, /画风|视觉/, 2600) || pgSection(gdd, /调色板|美术清单|画面/, 2600);
      const tbl = (gdd.match(/(###?\s*[^\n]*条目分配表[^\n]*\n[\s\S]*?)(?=\n#{2,3}\s|$)/) || [])[1] || '';
      out.push(((look ? '#### GDD 画风节\n' + look : '') + (tbl ? '\n#### GDD 条目分配表（「取自」列=用了哪张卡）\n' + tbl.trim().slice(0, 2200) : '')) || '#### GDD：未找到画风节/条目表（全文 WorkSpace/docs/gdd.md）');
    }
    const pick = pgRead(ws, 'docs/pick.md');
    if (pick) out.push('#### 配料候选单摘要（素材卡管理员查架结果；开卡全文按索引里的「真源」路径——要换素材就从这里挑）\n' + (pgSection(pick, /候选卡索引/, 1800) || pick.slice(0, 1500)));
    else out.push('#### 配料候选单：本单没有（v1.2.0 之前的 Run）');
    const objs = pgObjects(ws);
    if (objs.length) {
      const want = sel && String(sel.id || '').startsWith('asset:') ? String(sel.id).slice(6) : '';
      if (want && objs.includes(want)) out.push('#### 资源对象档案 · ' + want + '（厂长当前选中——指令大概率指它）\n' + pgRead(ws, 'assets/' + want + '/meta.yaml') + '\n（夹：WorkSpace/assets/' + want + '/ ——reference/ 参考 · derived/ 改进 · codegen/ 生成 · out/ 当前生效）');
      else out.push('#### 资源对象（' + objs.length + ' 件：名 · 当前级 · 来源 · 取自卡）\n' + objs.map((n) => { const m = pgFlat(pgRead(ws, 'assets/' + n + '/meta.yaml')); return '- ' + n + ' · ' + (m.active || '?') + ' · ' + (m.source || '?') + (m.card ? ' · 卡 ' + m.card : ''); }).join('\n'));
    }
    return out.join('\n\n');
  };
  /* ── 对象扩展表（2026-11-23 厂长拍板「每个运行对象提供可编辑的拾取名字」+「内部增加扩展链接」）：
     每个运行对象按「这一类」一条（对象键=松树 / 纸蝙蝠 / hud_hearts …），键上挂各辅助系统的链接。
     存档 <Run>/playground/ext.json：{ 对象键: { pick: { name, off }, res: {…}, _meta: { autoName, type, firstSeen, hits } } }
       GET                      → 整表
       POST {kind,system,patch} → 字段级合并（值 null=删该字段；patch=false=删该系统整段）
       POST {table,merge:true}  → 只补缺不覆盖（游戏里见过的类回灌：_meta 缺的补上、hits 取大；系统段已有的不动） */
  if (url === '/api/playground-ext' && (req.method === 'GET' || req.method === 'POST')) {
    const handle = (body) => {
      try {
        const q = new URL(req.url, 'http://x').searchParams;
        const { runDir } = pgGuard(body ? body.app : q.get('app'), body ? body.run : q.get('run'));
        const file = path.join(runDir, 'playground', 'ext.json');
        let table = {};
        try { table = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { /* 无档=空表 */ }
        let changed = false;
        if (req.method === 'POST' && body) {
          if (body.merge && body.table && typeof body.table === 'object') {
            for (const [kind, rec] of Object.entries(body.table)) {
              if (!rec || typeof rec !== 'object') continue;
              const dst = table[kind] || (table[kind] = {});
              for (const [sys, val] of Object.entries(rec)) {
                if (!val || typeof val !== 'object') continue;
                if (sys === '_meta') {
                  const m = (dst._meta = dst._meta || {});
                  for (const [k, v] of Object.entries(val)) { if (k === 'hits') m.hits = Math.max(m.hits || 0, Number(v) || 0); else if (m[k] === undefined && v != null) m[k] = v; }
                } else if (dst[sys] === undefined) dst[sys] = val;
              }
            }
            changed = true;
          } else if (body.kind && body.system && typeof body.kind === 'string' && typeof body.system === 'string') {
            const rec = table[body.kind] || (table[body.kind] = {});
            if (body.patch === false) delete rec[body.system];
            else {
              const sys = (rec[body.system] = rec[body.system] || {});
              for (const [k, v] of Object.entries(body.patch || {})) {
                if (v === null) delete sys[k];
                else if (typeof v === 'string') sys[k] = v.trim().slice(0, 80);
                else if (typeof v === 'boolean' || typeof v === 'number') sys[k] = v;
              }
            }
            if (!Object.keys(rec).length) delete table[body.kind];
            changed = true;
          }
        }
        if (changed) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(table, null, 1) + '\n'); }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, table }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
      }
    };
    if (req.method === 'POST') readBody(req, 1024 * 1024).then((raw) => { let body = null; try { body = JSON.parse(raw); } catch { /* 坏体=当空 */ } handle(body); }).catch(bodyErr(res));
    else handle(null);
    return;
  }
  /* ── 资源台数据（2026-11-23 厂长拍板「游戏运行时的资源库需要专门的页面」）：
     GET /api/playground-resources → 打包进游戏的运行时资源清单（打包器产出 output/resources.json；老产物回落解析 game.html 的寻址表）
     GET /api/playground-resthumb?p=<资源路径> → 该资源的内联数据（图片直接给浏览器当缩略图；寻址表按 mtime 缓存解析） */
  const PG_RT_MARK = 'window.__PG_RT=';
  const pgRtCache = (globalThis.__pgRtCache = globalThis.__pgRtCache || { key: '', table: null });   /* 跨请求缓存：请求处理函数每次重建，缓存要挂在进程级 */
  const pgRtTable = (htmlPath) => {
    try {
      const st = fs.statSync(htmlPath), key = htmlPath + ':' + st.mtimeMs + ':' + st.size;
      if (pgRtCache.key === key) return pgRtCache.table;
      const html = fs.readFileSync(htmlPath, 'utf8'), i = html.indexOf(PG_RT_MARK);
      const table = i < 0 ? null : JSON.parse(html.slice(i + PG_RT_MARK.length, html.indexOf(';</script>', i)));
      pgRtCache.key = key; pgRtCache.table = table;
      return table;
    } catch { return null; }
  };
  if (req.method === 'GET' && (url === '/api/playground-resources' || url === '/api/playground-resthumb')) {
    try {
      const q = new URL(req.url, 'http://x').searchParams;
      const { runDir } = pgGuard(q.get('app'), q.get('run'));
      const outDir = path.join(runDir, 'WorkSpace', 'output');
      const table = pgRtTable(path.join(outDir, 'game.html'));
      if (url === '/api/playground-resthumb') {
        const uri = table ? table[String(q.get('p') || '')] : null;
        if (!uri || !/^data:image\//.test(uri)) { res.writeHead(404); res.end('404'); return; }
        const buf = Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64');
        res.writeHead(200, { 'content-type': uri.slice(5, uri.indexOf(';')), 'cache-control': 'no-cache', 'content-length': buf.length });
        res.end(buf);
        return;
      }
      let list = [];
      try { list = JSON.parse(fs.readFileSync(path.join(outDir, 'resources.json'), 'utf8')); } catch { /* 老产物无清单 */ }
      if (!Array.isArray(list) || !list.length) {
        list = table ? Object.entries(table).map(([p, uri]) => ({ path: p, mime: uri.slice(5, uri.indexOf(';')), bytes: Math.floor(uri.length * 3 / 4), mode: 'table' })) : [];
      }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, list, manifest: Array.isArray(list) && list.length > 0 && fs.existsSync(path.join(outDir, 'resources.json')) }));
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
    }
    return;
  }
  if (req.method === 'GET' && url === '/api/playground-assets') {
    // 资源对象面板（v1.2.0）：assets/<对象名>/ 的三级链——档案 + 各级文件清单 + 小图预览（≤300KB 的图片才给 data URL）
    try {
      const q = new URL(req.url, 'http://x').searchParams;
      const { runDir } = pgGuard(q.get('app'), q.get('run'));
      const ws = path.join(runDir, 'WorkSpace');
      const list = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name); } catch { return []; } };
      const thumb = (p) => {
        try {
          if (!/\.(png|jpe?g|webp|gif)$/i.test(p)) return '';
          const b = fs.readFileSync(p);
          if (b.length > 300 * 1024) return '';
          const t = /\.jpe?g$/i.test(p) ? 'jpeg' : /\.webp$/i.test(p) ? 'webp' : /\.gif$/i.test(p) ? 'gif' : 'png';
          return 'data:image/' + t + ';base64,' + b.toString('base64');
        } catch { return ''; }
      };
      const objects = pgObjects(ws).map((name) => {
        const dir = path.join(ws, 'assets', name);
        const meta = pgFlat(pgRead(ws, 'assets/' + name + '/meta.yaml'));
        const files = { reference: list(path.join(dir, 'reference')), derived: list(path.join(dir, 'derived')), codegen: list(path.join(dir, 'codegen')), out: list(path.join(dir, 'out')) };
        const active = meta.out || (files.out.length === 1 ? 'out/' + files.out[0] : '');
        return { name, meta, files, active, thumbs: { reference: files.reference.map((f) => thumb(path.join(dir, 'reference', f))).filter(Boolean), derived: files.derived.map((f) => thumb(path.join(dir, 'derived', f))).filter(Boolean), out: active ? thumb(path.join(dir, active)) : '' } };
      });
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, objects, v2: true }));   /* v2（2026-11-23）=后端已支持资源对象修改单（playground-chat 在选中资源对象时只许改那一个文件夹）；老进程没有这个字段 */
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
    }
    return;
  }
  if (req.method === 'POST' && url === '/api/playground-frame') {
    // 截当前帧存档（v1.2.0 厂长「可随时拾取游戏画面」）：{app, run, png(data URL), w, h} → playground/frames/frame-<ts> → {ok, path}
    readBody(req, 16 * 1024 * 1024).then((raw) => {
      try {
        const { app, run, png } = JSON.parse(raw);
        const { runDir } = pgGuard(app, run);
        const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(String(png || ''));
        if (!m) throw new Error('图片数据无效（无 PNG/JPEG base64）');
        const dir = path.join(runDir, 'playground', 'frames');
        fs.mkdirSync(dir, { recursive: true });
        const p = path.join(dir, 'frame-' + Date.now() + (m[1] === 'png' ? '.png' : '.jpg'));
        fs.writeFileSync(p, Buffer.from(m[2], 'base64'));
        try {   /* 只留最近 60 张，免得一单攒出几百 MB（任务书只带最新那一张） */
          const olds = fs.readdirSync(dir).filter((f) => /^frame-\d+\.(png|jpg)$/.test(f)).map((f) => ({ f, t: Number((/^frame-(\d+)\./.exec(f) || [])[1]) || 0 })).sort((a, b) => b.t - a.t).slice(60);
          for (const o of olds) fs.rmSync(path.join(dir, o.f), { force: true });
        } catch { /* 清旧帧失败不碍事 */ }
        res.end(JSON.stringify({ ok: true, path: p }));
      } catch (e) { res.end(JSON.stringify({ ok: false, error: String(e.message || e) })); }
    }).catch(bodyErr(res));
    return;
  }
  if (req.method === 'POST' && url === '/api/playground-summary') {
    // 开发总结师（v1.2.0 建；2026-11-24 拆成独立模块 pg-summary.mjs 并接自动触发）：这里只管按钮触发（手动）。
    // 人工验收一出结论另由 /api/flow-action 自动触发（APP.yaml auto_summary: false 可关）。逻辑都在 runDevSummary。
    readBody(req, 64 * 1024).then(async (raw) => {
      try {
        const { app, run } = JSON.parse(raw);
        const { appDir, runDir } = pgGuard(app, run);
        const r = await runDevSummary({ ROOT, appDir, runDir, run, trigger: 'manual' });
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(r));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
      }
    }).catch(bodyErr(res));
    return;
  }
  if (req.method === 'POST' && url === '/api/playground-stash') {
    // 回存候选（v1.2.0 · 2026-11-23 厂长拍板「验收后把资源对象提成卡，先记 candidate」）：
    // 把 WorkSpace/assets/<对象名>/ 整夹拷进经验库 实例夹/回存候选/<对象名>/，并起草 候选卡.md。
    // **这是留痕候选包**：本接口只拷经验库、不碰 AssetLib/黄页/台账；归档发布时由 _stash.mjs 自动入资源库（2026-11-26 取消拍板，candidate、不覆盖）。
    readBody(req, 64 * 1024).then(async (raw) => {
      try {
        const { app, run, name } = JSON.parse(raw);
        const { appDir, runDir } = pgGuard(app, run);
        const st = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
        const ws = path.join(runDir, 'WorkSpace');
        const names = name ? [String(name)] : pgObjects(ws);
        const today = new Date().toISOString().slice(0, 10);
        const { expDir } = await import(pathToFileURL(path.join(appDir, 'runner/facts.mjs')).href);
        const dstRoot = path.join(expDir(ROOT, path.basename(appDir), st.run_id || run), '回存候选');
        const stashed = [];
        for (const n of names) {
          const src = path.join(ws, 'assets', n);
          if (!/^[^\s/\\]+$/.test(n) || !fs.existsSync(path.join(src, 'meta.yaml'))) continue;   // 只收资源对象文件夹
          const dst = path.join(dstRoot, n);
          fs.cpSync(src, dst, { recursive: true });
          const meta = pgFlat(fs.readFileSync(path.join(src, 'meta.yaml'), 'utf8'));
          const files = [];
          const walk = (d, rel) => { try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name.startsWith('.')) continue; if (e.isDirectory()) walk(path.join(d, e.name), rel + e.name + '/'); else files.push(rel + e.name); } } catch { /* 空夹 */ } };
          walk(src, '');
          fs.writeFileSync(path.join(dst, '候选卡.md'), [
            '# 候选卡（回存候选 · 草稿）', '',
            '> 这是「回存候选包」——从 Run ' + (st.run_id || run) + ' 《' + (st.title || '') + '》的资源对象 `' + n + '` 拷出来的，**还没进资源库**。',
            '> 入库：归档发布时由发布官自动写进 AssetLib（2026-11-26 取消拍板，candidate、不覆盖）；带 TODO 的字段自动入库前按 00 标准补齐。', '',
            '---', 'card: 游戏素材类',
            '# TODO 入库时按 00 标准填主类型（玩法/画面资产/特效/音频/UI/代码框架/世界内容/模型）与分类型', 'major: 待定', 'sub: 待定',
            'id: 待定', 'intent: []', 'content: []', 'tags: []',
            '# TODO 入库后填 AssetLib/<主类型>/<item>', 'source: 待定',
            'status: candidate', 'captured: ' + today, 'derived_from: ' + (meta.card || '无'), '---', '',
            '## 一句话', '（TODO：一句话说清这张卡给什么用）', '',
            '## 来源', '- Run ' + (st.run_id || run) + ' 的资源对象 `' + n + '`（夹内原样：meta.yaml + 各级子夹）',
            '- 三级链：参考 ' + (meta.reference || '无') + ' ｜ 改进 ' + (meta.derived || '无') + ' ｜ 代码生成 ' + (meta.codegen || '无') + ' ｜ 当前用 ' + (meta.active || '?') + ' 级',
            '- source ' + (meta.source || '?') + ' ｜ origin ' + (meta.origin || '—') + ' ｜ 取自卡 ' + (meta.card || '—'), '',
            '## 用法', meta.usage || '（meta 没写 usage——入库时补）', '',
            '## 校准', meta.calibration || '（无）', '',
            '## 文件', ...files.map((f) => '- `' + f + '`'), '',
            '## 提炼证据 / 可复用方式', '（TODO 入库时按卡片标准补：证据=文件行号；可复用=参数怎么搬到别的游戏）', '',
          ].join('\n'));
          stashed.push({ name: n, dir: dst });
        }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(stashed.length ? { ok: true, stashed, root: dstRoot } : { ok: false, error: '本单没有资源对象（assets/ 下没有带 meta.yaml 的文件夹）——旧 Run 的散件资产不走这条' }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
      }
    }).catch(bodyErr(res));
    return;
  }
  if (req.method === 'GET' && url === '/api/playground-history') {
    // 调改台会话存档回放（2026-11-20 厂长拍板「这个模块要做单独存档」）：chat.ndjson 尾部回传，前端重进恢复聊天流
    try {
      const q = new URL(req.url, 'http://x').searchParams;
      const { runDir } = pgGuard(q.get('app'), q.get('run'));
      const list = [];
      try {
        const lines = fs.readFileSync(path.join(runDir, 'playground', 'chat.ndjson'), 'utf8').split('\n').filter(Boolean).slice(-40);
        for (const ln of lines) {
          try { const d = JSON.parse(ln); if (d.text) list.push({ ts: d.ts, role: d.role || 'sys', text: String(d.text).slice(0, 300) }); } catch { /* 跳过坏行 */ }
        }
      } catch { /* 无档=空列表 */ }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: true, list, fa: 1 }));   /* fa（2026-11-24）=理解单认 frameAuto（自动附的画面只当现状看）；老进程没有这个字段 */
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
    }
  }
  if (req.method === 'GET' && url === '/api/playground-cp') {
    try {
      const q = new URL(req.url, 'http://x').searchParams;
      const { runDir } = pgGuard(q.get('app'), q.get('run'));
      const dir = path.join(runDir, 'checkpoints');
      const list = [];
      try {
        for (const d of fs.readdirSync(dir).filter((x) => /^cp-\d+$/.test(x)).sort((a, b) => Number(b.slice(3)) - Number(a.slice(3)))) {
          try { list.push(JSON.parse(fs.readFileSync(path.join(dir, d, 'meta.json'), 'utf8'))); } catch { /* 无 meta */ }
        }
      } catch { /* 无 checkpoints */ }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ ok: true, list }));
    } catch (e) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
      return;
    }
  }
  if (req.method === 'POST' && url === '/api/playground-rollback') {
    // 回滚到指定档：cp 文件拷回原位 → 重打包 → 前端热载即见
    readBody(req, 16 * 1024).then((raw) => {
      try {
        const { app, run, cp } = JSON.parse(raw);
        const { appDir, runDir } = pgGuard(app, run);
        const cpDir = path.join(runDir, 'checkpoints', 'cp-' + Number(cp));
        if (!fs.existsSync(cpDir)) throw new Error('回滚点不存在：cp-' + cp);
        mkCheckpoint(runDir, '回滚前快照（回到 cp-' + cp + '）');
        for (const f of cpFiles(cpDir)) {
          const dest = path.join(runDir, f);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(path.join(cpDir, f), dest);
        }
        const pk = repack(appDir, runDir);
        fs.appendFileSync(path.join(runDir, 'playground', 'chat.ndjson'), JSON.stringify({ ts: new Date().toISOString(), role: 'system', text: '已回滚到 cp-' + cp + (pk.ok ? ' 并重打包' : '（重打包失败：' + pk.tail + '）') }) + '\n');
        res.end(JSON.stringify({ ok: pk.ok, rebuilt: pk.ok, error: pk.ok ? undefined : pk.tail }));
      } catch (e) { res.end(JSON.stringify({ ok: false, error: String(e.message || e) })); }
    }).catch(bodyErr(res));
    return;
  }
  if (req.method === 'POST' && url === '/api/playground-pickimg') {
    // 点选图析兜底（2026-11-20 厂长拍板「点哪 AI 看哪」）：未命中场景树的点击——两图存 Run 档案，理解官读图识别
    readBody(req, 512 * 1024).then((raw) => {
      try {
        const { app, run, x, y, zoom, full } = JSON.parse(raw);
        const { runDir } = pgGuard(app, run);
        const dir = path.join(runDir, 'playground', 'picks');
        fs.mkdirSync(dir, { recursive: true });
        const save = (b64, name) => {
          const m = /^data:image\/png;base64,(.+)$/.exec(String(b64 || ''));
          if (!m) return null;
          const p = path.join(dir, name);
          fs.writeFileSync(p, Buffer.from(m[1], 'base64'));
          return p;
        };
        const ts = Date.now();
        const zoomPath = save(zoom, 'pick-' + ts + '.png');
        const fullPath = save(full, 'pick-' + ts + '-full.png');
        if (!zoomPath && !fullPath) throw new Error('图片数据无效（无 PNG base64）');
        res.end(JSON.stringify({ ok: true, zoomPath, fullPath, x, y }));
      } catch (e) { res.end(JSON.stringify({ ok: false, error: String(e.message || e) })); }
    }).catch(bodyErr(res));
    return;
  }
  if (req.method === 'POST' && url === '/api/playground-understand') {
    // 理解单（2026-11-20 厂长拍板「改前确认环」）：只读——派调改工读懂厂长意见并出理解卡（总结/计划/相近选项），
    // 禁止改任何文件；不 checkpoint 不 repack。确定性选项被选中并走完开工闸后才进 /api/playground-chat 真改。
    readBody(req, 256 * 1024).then(async (raw) => {
      let runDir;
      try {
        const { app, run, message, notes, history, ctx, pick, frame, frameAuto, dry } = JSON.parse(raw);
        const { runDir: rd } = pgGuard(app, run);
        runDir = rd;
        const ws = path.join(runDir, 'WorkSpace');
        const msg = String(message || '').trim().slice(0, 1000);
        if (!msg) throw new Error('消息为空');
        const st = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
        const hist = (Array.isArray(history) ? history : []).slice(-8).map((h) => (h.role === 'me' ? '厂长：' : '你：') + String(h.text || '').slice(0, 300)).join('\n');
        const ns = (Array.isArray(notes) ? notes : []).slice(0, 8).map((n) => '「' + (n.layer || '未标注') + '」' + (n.entity ? ' 实体:' + n.entity : '') + '：' + String(n.note || '').slice(0, 200)).join('；');
        const cx = (ctx && typeof ctx === 'object') ? ctx : {};
        const cxLines = [
          cx.scene ? '场景树/配置快照（前 60 节点）：' + String(cx.scene).slice(0, 1600) : '',
          cx.ledger ? '本会话改动账（未固化=只改了运行时、已固化=已写源码）：' + String(cx.ledger).slice(0, 900) : '',
          cx.sel ? ('厂长当前选中：' + cx.sel.name + '#' + cx.sel.id + (cx.sel.type ? '（' + cx.sel.type + '）' : '') + '——指令大概率指它') : '',
        ].filter(Boolean).join('\n');
        const dbgCtx = dbgContext(ws);   /* 尾部 5 条调试记录（无记录=空串，不出节） */
        const lib = pgLib(ws, cx.sel);   /* v1.2.0 调教台接库：GDD 画风节/条目表 + 配料候选 + 资源对象档案 */
        const brief = [
          '# 调改工 · 理解单（只读——禁止修改任何文件）', '',
          '- **只认本单**：你服务的对象=本单 Run 的这一个游戏（见下方 Run 与调试台实况）——你作为常驻岗位 bot 可能带着其它 Run 的记忆，一律不适用于本单；描述本游戏时用其 GDD/实况里的词汇（如「瓦片世界」「板块」），不要引入记忆中其它游戏的措辞；',
          '- Run：' + st.run_id + ' 《' + (st.title || '') + '》',
          '- 你的任务：读懂厂长意见，回一张「理解卡」，**不要动手改**——厂长确认后另有改单。',
          '- 输出格式：**回复正文只输出一行严格 JSON，不要任何其他文字/代码块围栏**（summary≤40字，plan 每条≤30字，选项 2~4 个）：',
          '  {"needChange": true|false, "summary": "一句话复述你的理解", "plan": ["改 GAME_CONFIG.xx=值", "..."], "options": [{"label": "选项短名", "desc": "这个选项代表的具体改法", "final": true|false}], "reply": "needChange=false 时的直接回答"}',
          '- options 规则：意见含糊或有多种相近理解时列 2~4 个相近选项（每个 desc 写清具体改法）；',
          '  选项已无歧义可直接开工的标 "final":true；无歧义时也必须给一个 final:true 的「✅ 按此执行」选项。',
          '- 多条意见（输入含编号行「1. 2. 3.」）：逐条理解，改用 "items":[{"text":"原条","summary":"理解","options":[同上]}] 数组',
          '  （顶层 needChange=任一条需要改，summary=一句总括）——用户会逐条确认或一键采纳推荐。',
          '- needChange=false（纯提问/闲聊/无需改动）：reply 里直接回答，options 留空。',
          '- 禁止：改文件、执行修改、反问（用选项代替提问）。',
          hist ? '## 对话历史（最近）\n' + hist : '',
          '## 厂长意见\n' + msg,
          (pick && (pick.zoomPath || pick.fullPath))
            ? '## 厂长点选（图析兜底——未命中场景树，靠你看图识别）\n'
              + '- 点击坐标（逻辑视口）：(' + pick.x + ', ' + pick.y + ')\n'
              + (pick.zoomPath ? '- 局部放大图（点击处 160×160）：' + pick.zoomPath + '（绝对路径——**用读图工具查看**）\n' : '')
              + (pick.fullPath ? '- 全帧缩略图（判断位置与周边）：' + pick.fullPath + '（绝对路径——用读图工具查看）\n' : '')
              + '- 任务：先识别点击处是什么游戏对象/画面元素（写进 summary 开头「【点选识别】…」）；厂长若未说怎么改，needChange=false、reply 给识别结果并提示「继续点选或说怎么改」。'
            : '',
          ns ? '## 选中标注\n' + ns : '',
          cxLines ? '## 调试台实况（自动附上）\n' + cxLines : '',
          (frame && frame.path)
            ? (frameAuto
              /* 自动附的画面（2026-11-24 AI 栏简化：当前画面随消息自动附上）：只当现状看——厂长问什么答什么，别把提问带成「评画面」 */
              ? '## 当前画面（随厂长这句话自动附上的现状，原尺寸 ' + (frame.w || '?') + '×' + (frame.h || '?') + '——绝对路径，需要时**用读图工具查看**）\n- ' + frame.path
                + '\n- 这张只是现状参考（厂长每句话都会自动附上）：厂长问什么答什么、要改什么就出理解卡——不要因为带了画面就去评画面。'
                + (Array.isArray(frame.texts) && frame.texts.length ? '\n- 画面上的界面文字（DOM 元素，不在截图里' + (frame.blank ? '；画布为空=当前是界面页' : '') + '）：' + frame.texts.join(' / ') : '')
              : '## 厂长截取的当前帧（原尺寸 ' + (frame.w || '?') + '×' + (frame.h || '?') + '——绝对路径，**用读图工具查看**）\n- ' + frame.path
              + (Array.isArray(frame.texts) && frame.texts.length ? '\n- 画面上的界面文字（DOM 元素，不在截图里' + (frame.blank ? '；画布为空=当前是界面页' : '') + '）：' + frame.texts.join(' / ') : '')
              + '\n- 任务：先对照下方「本单基准」的画风节与刻度看这张画面；厂长若未说怎么改，needChange=false、reply 给「最该改的 3 处」（每处一句，写明对着哪条标准），并提示「继续说怎么改」；说了怎么改就按意见出理解卡。')
            : '',
          lib ? '## 本单基准（调改要对着它：GDD 画风节与条目表 / 配料候选 / 资源对象三级链）\n' + lib : '',
          dbgCtx,
        ].filter(Boolean).join('\n');
        if (dry) { res.end(JSON.stringify({ ok: true, dry: true, brief })); return; }   /* 调试口（v1.2.0）：只看任务书不派单 */
        let reply = '', dstate = '', chanErr = '';   /* chanErr=底层 AI 通道故障（2026-11-27 厂长：底层问题要明确标注，不能混进 AI 回答） */
        try {
          const { dispatch } = await import(pathToFileURL(path.join(ROOT, 'OS/Platform/proxy/dispatch.mjs')).href);
          const r = await dispatch(ROOT, {
            name: '调改工', title: '理解确认 · 验收调改台', section: '小游戏工厂',
            taskTitle: st.run_id + ' · 理解', description: '验收调改台理解单：读懂厂长意见出理解卡（只读，不改文件）。',
            brief, sendId: ('pgu-' + st.run_id + '-' + Date.now()).replace(/[^\w-]/g, ''),
            timeoutMs: 5 * 60000, busyWaitMs: 5 * 60000, replyLimit: 16000,   /* 长理解卡（多议题 JSON）——800 默认会切头 */
          });
          reply = String(r.reply || '').trim();
          dstate = r.state + '/' + r.status;
          if (!r.ok) { reply = (reply ? reply + '\n' : '') + '〔派单未成功：' + dstate + '〕'; chanErr = '派单未成功：' + dstate; }   /* 失败态别吞——前端要能看出来 */
        } catch (e) { reply = '〔理解单通道失败：' + (e?.message || e) + '〕'; dstate = 'exception'; chanErr = String(e?.message || e); }
        /* JSON 提取 v2（2026-11-21 厂长实录：AI 回多行 items JSON+尾部粘管家 digest——逐行/尾锚全失手）：
           平衡括号扫描器——从首个 { 或 [ 起做栈计数（跳过字符串字面量），提取第一个完整 JSON 值。
           兼容：多行 pretty / ``` 围栏 / 尾部附加文本 / 裸 items 数组（包装成 understand 结构）。 */
        let u = null;
        if (reply) {
          const start = reply.search(/[{\[]/);
          if (start > -1) {
            const opener = reply[start], closer = opener === '{' ? '}' : ']';
            let depth = 0, inStr = false, esc = false, end = -1;
            for (let i = start; i < reply.length; i++) {
              const ch = reply[i];
              if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
              if (ch === '"') { inStr = true; continue; }
              if (ch === '{' || ch === '[') depth++;
              else if (ch === '}' || ch === ']') { depth--; if (depth === 0 && ch === closer) { end = i + 1; break; } }
            }
            if (end > -1) {
              try {
                u = JSON.parse(reply.slice(start, end));
                if (Array.isArray(u)) { if (u.length && u.every((x) => x && typeof x === 'object')) u = { needChange: true, items: u }; else u = null; }
                else if (u && Array.isArray(u.items)) { if (u.items.length) u.needChange = u.needChange === true; else u = null; }
                else if (!(u && typeof u.needChange === 'boolean')) u = null;
              } catch { u = null; }
            }
          }
        }
        fs.mkdirSync(path.join(runDir, 'playground'), { recursive: true });
        const now2 = new Date().toISOString();
        const aiLine = u ? (u.needChange === false
          ? JSON.stringify({ ts: now2, role: 'ai', text: String(u.reply || '').slice(0, 300) })      /* 直接作答也入档（会话回放完整） */
          : JSON.stringify({ ts: now2, role: 'ai', text: '〔理解卡〕' + String(u.summary || '').slice(0, 120) })) : '';   /* 理解卡轨迹 */
        fs.appendFileSync(path.join(runDir, 'playground', 'chat.ndjson'),
          JSON.stringify({ ts: now2, role: 'sys', text: '理解单：' + msg.slice(0, 80), state: dstate, understand: u ? { summary: u.summary, options: (u.options || []).length } : '未解析' }) + '\n' + (aiLine ? aiLine + '\n' : ''));
        /* 通道故障=ok:false + kind:'channel'（前端画成红色系统报错卡，不占「AI」名分）；正常路径不变 */
        res.end(JSON.stringify(chanErr
          ? { ok: false, kind: 'channel', error: chanErr, state: dstate, dbgCount: dbgTail(ws).length }
          : { ok: true, understand: u, raw: u ? undefined : String(reply || '').slice(0, 600), dbgCount: dbgTail(ws).length }));   /* dbgCount=任务书带上的调试记录条数（自检用） */
      } catch (e) {
        try { fs.appendFileSync(path.join(runDir || '/tmp', 'playground', 'chat.ndjson'), JSON.stringify({ ts: new Date().toISOString(), role: 'system', text: '理解单错误：' + (e?.message || e) }) + '\n'); } catch { /* 忽略 */ }
        res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
      }
    }).catch(bodyErr(res));
    return;
  }
  if (req.method === 'POST' && url === '/api/playground-chat') {
    // 调改工实时修改：{app, run, message, notes, history, ctx} → checkpoint → 派调改工改源码 → 重打包 → {reply, rebuilt}
    // ctx=调试台实况（场景树/配置快照+改动账+当前选中，2026-11-20 A 档带眼答题）：注入任务书，调改工不盲改
    readBody(req, 256 * 1024).then(async (raw) => {
      let runDir;
      try {
        const { app, run, message, notes, history, ctx, frame, dry } = JSON.parse(raw);
        const { appDir, runDir: rd } = pgGuard(app, run);
        runDir = rd;
        const ws = path.join(runDir, 'WorkSpace');
        const msg = String(message || '').trim().slice(0, 1000);
        if (!msg) throw new Error('消息为空');
        const st = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
        const cp = dry ? 0 : mkCheckpoint(runDir, msg.slice(0, 60));   /* dry=只看任务书：不存档不派单 */
        const hist = (Array.isArray(history) ? history : []).slice(-8).map((h) => (h.role === 'me' ? '厂长：' : '你：') + String(h.text || '').slice(0, 300)).join('\n');
        const ns = (Array.isArray(notes) ? notes : []).slice(0, 8).map((n) => '「' + (n.layer || '未标注') + '」(' + (n.x || 0) + ',' + (n.y || 0) + ')' + (n.entity ? ' 实体:' + n.entity : '') + '：' + String(n.note || '').slice(0, 200)).join('；');
        const cx = (ctx && typeof ctx === 'object') ? ctx : {};
        const cxLines = [
          cx.scene ? '场景树/配置快照（前 60 节点）：' + String(cx.scene).slice(0, 1600) : '',
          cx.ledger ? '本会话改动账（未固化=只改了运行时、已固化=已写源码）：' + String(cx.ledger).slice(0, 900) : '',
          cx.sel ? ('厂长当前选中：' + cx.sel.name + '#' + cx.sel.id + (cx.sel.type ? '（' + cx.sel.type + '）' : '') + '——指令大概率指它') : '',
        ].filter(Boolean).join('\n');
        const dbgCtx = dbgContext(ws);   /* 尾部 5 条调试记录 */
        const lib = pgLib(ws, cx.sel);   /* v1.2.0 调教台接库 */
        /* 资源对象修改单（v1.2.2 · 2026-11-23 资源台工作台）：厂长在资源台里选中了某一件资源对象再发指令——这一单只许改那一个对象的文件夹。
           2026-11-23 实录：仍用通用修改单时，调改工被「禁改 assets/ 的生成脚本本体」挡住，只回了理解卡，却被记成「完成」 */
        const assetOk = !!(cx.sel && cx.sel.type === 'asset' && /^asset:[\w.-]+$/.test(String(cx.sel.id || '')) && fs.existsSync(path.join(ws, 'assets', String(cx.sel.id).slice(6), 'meta.yaml')));
        const an = assetOk ? String(cx.sel.id).slice(6) : '';
        const brief = [
          '# 调改工 · ' + (assetOk ? '资源对象修改单（资源台工作台）' : '实时修改单（验收调改台）'), '',
          '- Run：' + st.run_id + ' 《' + (st.title || '') + '》',
          '- 绝对工作目录：' + ws + '（只许改这里）',
          assetOk
            ? '- 可改文件：**只许改资源对象 `assets/' + an + '/` 这一个文件夹里的东西**——out/（当前生效的脚本或图）、derived/、recipe/、codegen/、preview/、meta.yaml。厂长要改的是这一件东西本身（长相 / 配色 / 动作 / 尺寸），不是游戏逻辑'
            : '- 可改文件：src/index.html（**主·自包含游戏源=打包唯一输入**）/ src/game.js（归档副本）/ src/fx.js / src/audio.js / src/modules/*.js（存在哪个算哪个）/ assets/<对象名>/meta.yaml（资源对象：当前级 active 与 codegen_params——改了由重打包重新生成）',
          assetOk ? '' : '- **改逻辑必须改 src/index.html（内联版）；只改 src/game.js=改了等于没改**（repack 不读它）——两处同步改（2026-11-21 实录教训）；',
          assetOk ? '- 禁改：其它资源对象的文件夹、src/、docs/、output/、运行时档案' : '- 禁改：docs/（gdd·契约）、assets/ 的图片与生成脚本本体、output/、运行时档案',
          hist ? '## 对话历史（最近）\n' + hist : '',
          '## 厂长最新指令\n' + msg,
          (frame && frame.path) ? '## 厂长截取的当前帧（绝对路径，**用读图工具查看**）：' + frame.path : '',
          ns ? '## 选中标注（定位上下文——分组/坐标/批注）\n' + ns : '',
          cxLines ? '## 调试台实况（自动附上——改前对一对，别推翻厂长已调好的数值）\n' + cxLines : '',
          lib ? '## 本单基准（改之前对一对：GDD 画风节与刻度 / 配料候选 / 资源对象档案——别改出基准之外）\n' + lib : '',
          dbgCtx,
          assetOk ? ['## 这一件的入口约定（改完必须仍然成立——收工后资源台会开浏览器复核，画不出就白改）',
            '- 单独加载即可用：`out/` 的脚本自己内联了绘制库和配方，不依赖页面先加载别的文件；内联进来的每一段都要真的执行（`(function (root) { … })(<库对象名>);` 别漏实参）；',
            '- 空参数也要画出自己：`window.__DRAW__.draw(ctx, x, y, t, s)` 在 `s = {}` 时要画出这件有代表性的画面；',
            '- 交了 `preview/index.html` 就不能是空白（引用的脚本要真实存在：预览页的上一级是对象夹，写 `../out/draw.js`）；',
            '- 机读参数表（可选；有的话要保住）：`window.__DRAW__.params = [{key, label, type: "color"|"number"|"select", def, min, max, step, options}]`，`draw(ctx, x, y, t, s)` 里 `s` 带了同名字段就以 `s` 为准——资源审定台的「参数 · 直接调」靠它；厂长要改默认参数=改表里的 `def` 与绘制库里的默认值（两处要一致），表别删；',
            '- 改配色 / 尺寸要对着上面「本单基准」的画风刻度，别改出基准之外。', ''].join('\n') : '',
      '', '## 纪律', '- 最小改动：只改指令点名的部分，别顺手重构；',
      '- 交付=改完文件即收工，回一句改动说明（改了哪个文件哪里、效果是什么）；',
      '- 改完 server 会自动重打包，你不用管 output/；不向人提问。',
    ].filter(Boolean).join('\n');
    if (dry) { res.end(JSON.stringify({ ok: true, dry: true, brief })); return; }   /* 调试口（v1.2.0） */
        let reply = '', dispatched = false;
        try {
          const { dispatch } = await import(pathToFileURL(path.join(ROOT, 'OS/Platform/proxy/dispatch.mjs')).href);
          const r = await dispatch(ROOT, {
            name: '调改工', title: '实时修改 · 验收调改台', section: '小游戏工厂',
            taskTitle: st.run_id + ' · 调改', description: '验收调改台的实时修改岗：按厂长指令最小化修改游戏源码文件。',
            brief, sendId: ('pg-' + st.run_id + '-' + Date.now()).replace(/[^\w-]/g, ''),
            timeoutMs: 10 * 60000, busyWaitMs: 10 * 60000,
          });
          dispatched = !!r.ok;
          reply = String(r.reply || '').trim().slice(0, 600) || (r.ok ? '（已修改，无文字回执）' : '');
          if (!r.ok) reply = (reply || '') + '〔派单未成功：' + (r.state || '') + '/' + (r.status || '') + '〕';
        } catch (e) { reply = '调改工通道失败：' + (e?.message || e); }
        const pk = dispatched ? repack(appDir, runDir) : { ok: false, tail: '未派单' };
        fs.mkdirSync(path.join(runDir, 'playground'), { recursive: true });
        fs.appendFileSync(path.join(runDir, 'playground', 'chat.ndjson'),
          JSON.stringify({ ts: new Date().toISOString(), role: 'me', text: msg, notes: Array.isArray(notes) ? notes.length : 0 }) + '\n'
          + JSON.stringify({ ts: new Date().toISOString(), role: 'ai', text: reply, rebuilt: pk.ok, cp }) + '\n');
        /* 调试记录入档：一单一行。结果只记事实不记判断（完成=调改工收工且重打包成功；没验证过「修好了没」）；
           回执里粘的管家摘要尾巴（--- [digest] …）剥掉 */
        const dbgWrote = dbgAppend(ws, '- [' + dbgStamp() + '] 问题：' + (cx.sel ? '「' + oneLine(cx.sel.name || cx.sel.id, 20) + '」' : '') + oneLine(msg, 70)
          + ' → ' + (pk.ok ? '完成' : (dispatched ? '改了但打包失败' : '未成')) + '：' + oneLine(String(reply || '').split(/\n---\n\[digest\]/)[0], 70) + '（cp-' + cp + '）');
        res.end(JSON.stringify({ ok: true, reply, rebuilt: pk.ok, checkpoint: cp, packTail: pk.ok ? undefined : pk.tail, dbgLogged: dbgWrote }));
      } catch (e) {
        try { fs.appendFileSync(path.join(runDir || '/tmp', 'playground', 'chat.ndjson'), JSON.stringify({ ts: new Date().toISOString(), role: 'system', text: '错误：' + (e?.message || e) }) + '\n'); } catch { /* 忽略 */ }
        res.end(JSON.stringify({ ok: false, error: String(e.message || e) }));
      }
    }).catch(bodyErr(res));
    return;
  }
  if (url === '/api/test-browsers') {
    // 测试浏览器稽查（browser-cop）：清点带 CDP 口的 Chrome 实例并判归属——厂长 2026-11-28「清点所有 task 的相关操作，并可停止」
    try {
      const rows = listTestBrowsers();
      const abnormal = rows.filter((r) => r.abnormal);
      const byRun = {};
      for (const r of abnormal) if (r.run) { (byRun[r.run] = byRun[r.run] || []).push(r.pid); }
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, rows, abnormalCount: abnormal.length, byRun }));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    }
    return;
  }
  if (req.method === 'POST' && url === '/api/test-browsers/kill') {
    // 终止测试浏览器：{pids:[...]} 杀指定 / {abnormal:true} 杀全部异常（常驻 9777/9778 不动）
    readBody(req, 16 * 1024).then((raw) => {
      try {
        const body = JSON.parse(raw || '{}');
        const killed = body.abnormal ? killAbnormal() : killBrowsers((body.pids || []).map(Number).filter((n) => Number.isInteger(n) && n > 1));
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, killed }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (req.method === 'POST' && url === '/api/flow-action') {
    // 人工闸口与生命周期：{app, run, action: accept|reject|abort, reason}
    // accept/reject 仅在 needs-human；reject 必填原因（将作为返工 bot 的输入）；accept/reject 后派生 runner 续跑
    readBody(req, 64 * 1024).then((raw) => {
      try {
        const { app, run, action, reason } = JSON.parse(raw);
        const appDir = path.join(APPS_DIR, String(app || ''));
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir)) throw new Error('App 不存在或越界');
        const runDir = resolveRunDir(String(app), String(run || '').replace(/[^A-Za-z0-9._-]/g, ''));
        const statePath = path.join(runDir, 'state.json');
        const st = JSON.parse(fs.readFileSync(statePath, 'utf8'));
        const now = new Date().toISOString();
        const ev = (obj) => fs.appendFileSync(path.join(runDir, 'events.ndjson'), JSON.stringify({ ts: now, ...obj }) + '\n');
        let autoSum = null;   // accept/reject 出结论后要自动写总结时，这里挂一个待执行函数（响应发出后再跑）
        if (action === 'abort') {
          if (['done', 'cancelled'].includes(st.status)) throw new Error('Run 已' + (st.status === 'done' ? '完成' : '取消') + '，无需终止');
          if (st.runner_pid) { try { process.kill(st.runner_pid, 'SIGTERM'); } catch { /* 已退出 */ } }
          for (const id of Object.keys(st.steps)) if (['pending', 'running', 'needs-human'].includes(st.steps[id].state)) st.steps[id].state = 'cancelled';
          st.status = 'cancelled'; st.finished_at = now; st.updated_at = now; st.review.pending = false;
          fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
          ev({ kind: 'run', from: 'needs-human|running', to: 'cancelled', by: 'human' });
        } else if (action === 'accept' || action === 'reject') {
          if (st.status !== 'needs-human') throw new Error('当前不是待验收状态（' + st.status + '）');
          const reasonTxt = String(reason || '').replace(/\r\n?/g, '\n').trim().slice(0, 4000);   // 2026-11-24：原先截到 200 字——厂长的驳回意见被腰斩（016 的驳回记录断在半个词上），返工单与经验库拿到的都是残缺信息
          if (action === 'reject' && !reasonTxt) throw new Error('驳回必须填写原因（返工 bot 的输入）');
          const round = st.round || 1;
          fs.writeFileSync(path.join(runDir, 'review', round + '-' + action + '.json'), JSON.stringify({ round, verdict: action, reason: reasonTxt, at: now, run: st.run_id }, null, 2) + '\n');
          const acc = st.steps.accept;
          const prev = acc.state;
          acc.state = 'done'; acc.finished_at = now; acc.doneCount = (acc.doneCount || 0) + 1;
          st.verdict = action;
          st.review.pending = false; st.review.since = null;
          if (action === 'reject') st.review.last_reason = reasonTxt;
          st.status = 'running'; st.updated_at = now;
          fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
          ev({ kind: 'step', step: 'accept', from: prev, to: 'done', by: 'human' });
          ev({ kind: 'review', verdict: action, reason: reasonTxt, round });
          ev({ kind: 'msg', from: 'reviewer', to: action === 'accept' ? 'publisher' : (st.steps.rework?.bot || 'replanner'), text: action === 'accept' ? '验收通过，发布归档' : '驳回：' + reasonTxt });
          spawnRunner(String(app), runDir);
          /* 验收结论一出就自动写总结（2026-11-24 厂长同意）：按钮之外的第二处触发。不阻塞响应；失败只在调教台对话里记一行 */
          if (autoSummaryOf(appDir)) autoSum = () => runDevSummary({ ROOT, appDir, runDir, run: st.run_id || run, trigger: 'verdict:' + action }).catch((e) => {
            try { fs.mkdirSync(path.join(runDir, 'playground'), { recursive: true }); fs.appendFileSync(path.join(runDir, 'playground', 'chat.ndjson'), JSON.stringify({ ts: new Date().toISOString(), role: 'system', text: '错误：写总结（验收结论自动触发）' + (e?.message || e) }) + '\n'); } catch { /* 忽略 */ }
          });
        } else throw new Error('未知 action：' + action);
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, status: st.status }));
        if (autoSum) autoSum();
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (req.method === 'POST' && url === '/api/flow-retry') {
    // 手动重试单节点：{app, run, step}。节点须处于 failed|cancelled；产线活跑中拒绝（runner_pid 存活探测）。
    // attempt 保留（>1 时 runner 走「等管家侧交付产物直通」的断线恢复路径）；下游被取消的节点一并回 pending 使产线可续走。
    readBody(req, 16 * 1024).then((raw) => {
      try {
        const { app, run, step } = JSON.parse(raw);
        const sid = String(step || '').replace(/[^A-Za-z0-9_-]/g, '');
        const appDir = path.join(APPS_DIR, String(app || ''));
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir)) throw new Error('App 不存在或越界');
        const runDir = resolveRunDir(String(app), String(run || '').replace(/[^A-Za-z0-9._-]/g, ''));
        const statePath = path.join(runDir, 'state.json');
        const st = JSON.parse(fs.readFileSync(statePath, 'utf8'));
        if (!st.steps || !st.steps[sid]) throw new Error('节点不存在：' + sid);
        const node = st.steps[sid];
        if (!['failed', 'cancelled'].includes(node.state)) throw new Error('该节点当前状态（' + node.state + '）不可重试');
        if (st.status === 'running' && st.runner_pid) {
          let alive = true;
          try { process.kill(st.runner_pid, 0); } catch { alive = false; }
          if (alive) throw new Error('产线正在运行（runner 存活），请等它退出或先终止再重试');
        }
        const now = new Date().toISOString();
        const flow = parseFlowYaml(fs.readFileSync(path.join(runDir, 'flow.yaml'), 'utf8'));
        /* 依赖闭包：重置 sid 后，其下游仍处 cancelled 的节点复活为 pending（computeReady 只挑 pending） */
        const down = new Set([sid]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const s of flow.steps || []) {
            if (down.has(s.id)) continue;
            const needs = String(s.needs || '').split('+').map((x) => x.trim()).filter(Boolean);
            if (needs.some((n) => down.has(n))) { down.add(s.id); grew = true; }
          }
        }
        const ev = (obj) => fs.appendFileSync(path.join(runDir, 'events.ndjson'), JSON.stringify({ ts: now, ...obj }) + '\n');
        const prevNode = node.state;
        const revived = [];
        for (const id of down) {
          const n = st.steps[id];
          if (!n) continue;
          if (id === sid) { n.state = 'pending'; n.error = null; }
          else if (n.state === 'cancelled') { n.state = 'pending'; revived.push(id); }
        }
        const prevStatus = st.status;
        st.status = 'running'; st.finished_at = null; st.updated_at = now;
        st.repair_count = 0;   /* 人工复活=给满裁决预算（2026-11-28：人工救的单不该背着机器烧完的预算） */
        fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
        ev({ kind: 'step', step: sid, from: prevNode, to: 'pending', by: 'human', note: '手动重试' + (revived.length ? '（下游复活：' + revived.join('+') + '）' : '') });
        ev({ kind: 'run', from: prevStatus, to: 'running', by: 'human', note: '重试节点 ' + sid });
        spawnRunner(String(app), runDir);
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, status: st.status, revived }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(413, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (req.method === 'POST' && url === '/api/flow-delete') {
    // 手动删除流程 Run（非工具类任务）：永久删整个 Run 目录（产物一并删），不设回收站
    // 守卫三道：runId 白名单 / realpath 不越 TASKS_DIR / running|ready 拒删（先终止）；blocked 等无终止钮的状态删除前兜底 kill runner_pid
    readBody(req, 16 * 1024).then((raw) => {
      try {
        const { app, run } = JSON.parse(raw);
        const appDir = path.join(APPS_DIR, String(app || ''));
        if (!appDir.startsWith(APPS_DIR + path.sep) || !fs.existsSync(appDir)) throw new Error('App 不存在或越界');
        const runId = String(run || '');
        if (!/^RUN-\d{4}-\d{3}$/.test(runId)) throw new Error('runId 格式非法');
        const runDir = resolveRunDir(String(app), runId);
        const realRoot = fs.existsSync(TASKS_DIR) ? fs.realpathSync(TASKS_DIR) : path.resolve(TASKS_DIR);
        let realDir;
        try { realDir = fs.realpathSync(runDir); } catch { throw new Error('Run 目录不存在'); }
        if (realDir !== realRoot && !realDir.startsWith(realRoot + path.sep)) throw new Error('Run 目录越界');
        const st = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
        if (['running', 'ready'].includes(st.status)) throw new Error('执行中的 Run 不可删除，请先终止');
        if (st.runner_pid) { try { process.kill(st.runner_pid, 'SIGTERM'); } catch { /* 已退出 */ } }
        fs.rmSync(runDir, { recursive: true, force: true });
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    }).catch((e) => {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: e.message }));
    });
    return;
  }
  if (url === '/api/inbox-file') {
    // 运行期文件预览：仅允许项目 runtime 数据子树内的真实文件（OS/App/*/runtime/ 与 Runtime/tasks/）
    const p = new URL(req.url, 'http://x').searchParams.get('p') || '';
    const target = path.resolve(ROOT, p.replace(/\\/g, '/'));
    let ok = false;
    try {
      const rel = path.relative(ROOT, target);
      const segs = rel.split(path.sep);
      const inRuntime = segs[0] === 'Runtime' && segs[1] === 'tasks';
      ok = !rel.startsWith('..') && inRuntime && fs.existsSync(target) && fs.statSync(target).isFile();
    } catch { ok = false; }
    if (!ok) { res.writeHead(404); res.end('404'); return; }
    const ext = path.extname(target).toLowerCase();
    const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.html': 'text/html; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.zip': 'application/zip' };
    const headers = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': 'no-cache' };
    if (ext === '.zip' || new URL(req.url, 'http://x').searchParams.get('dl') === '1') headers['content-disposition'] = 'attachment; filename="' + path.basename(target) + '"';
    res.writeHead(200, headers);
    res.end(fs.readFileSync(target));
    return;
  }
  if (url === '/api/ops') {
    // 观测聚合（2026-11-18 用户拍板：观测层——资源水位/进程/产线一览，用于排查）。管家侧由前端并行取 overview。
    const totalGB = Math.round(os.totalmem() / 1073741824 * 10) / 10;
    const freeGB = Math.round(os.freemem() / 1073741824 * 10) / 10;
    let disk = null;
    try { const sf = fs.statfsSync(ROOT); disk = { freeGB: Math.round(sf.bavail * sf.bsize / 1073741824 * 10) / 10, totalGB: Math.round(sf.blocks * sf.bsize / 1073741824) }; } catch { /* 卷不支持 */ }
    const runs = [];
    try {
      for (const d of fs.readdirSync(TASKS_DIR)) {
        if (!d.includes('-RUN-')) continue;
        try {
          const st = JSON.parse(fs.readFileSync(path.join(TASKS_DIR, d, 'state.json'), 'utf8'));
          const cur = Object.entries(st.steps || {}).find(([, v]) => v.state === 'running' || v.state === 'failed');
          let pidAlive = null;
          if (st.runner_pid) { try { process.kill(st.runner_pid, 0); pidAlive = true; } catch { pidAlive = false; } }
          runs.push({ runId: st.run_id, app: d.split('-RUN-')[0], title: st.title, status: st.status,
            current: cur ? cur[0] + ':' + cur[1].state : '—', attempt: cur ? (cur[1].attempt || 0) : 0,
            round: st.round || 1, progress: ((st.progress || {}).done ?? '?') + '/' + ((st.progress || {}).total ?? '?'),
            runnerPid: st.runner_pid || null, pidAlive, error: (st.error || '').slice(0, 90) });
        } catch { /* 坏档跳过 */ }
      }
    } catch { /* 无任务目录 */ }
    let topMem = [];
    const respond = () => {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true,
        os: { platform: os.platform(), totalGB, freeGB, freePct: Math.round(os.freemem() / os.totalmem() * 100), loadavg: os.loadavg().map((x) => +x.toFixed(2)), cpus: os.cpus().length, uptimeMin: Math.round(os.uptime() / 60) },
        disk, console: { pid: process.pid, rssMB: Math.round(process.memoryUsage().rss / 1048576), uptimeMin: Math.round(process.uptime() / 60) },
        runs, topMem }));
    };
    const child = spawn('ps', ['aux', '-m']);
    let psout = '';
    child.stdout.on('data', (c) => { psout += c; });
    child.on('error', () => { respond(); });
    child.on('close', () => {
      try {
        topMem = psout.split('\n').slice(1, 9).map((l) => { const c = l.trim().split(/\s+/); return { rssMB: Math.round(Number(c[5]) / 1024), cmd: (c.slice(10).join(' ') || '').replace(/.*\//, '').slice(0, 50) }; }).filter((x) => x.rssMB > 0);
      } catch { /* 解析失败留空 */ }
      respond();
    });
    return;
  }
  if (url === '/api/library' && req.method === 'GET') {
    // 资源库：只读扫描中央资源库 Develop/Resource/<id>/（meta.yaml + Icon/ 展示面）——宪法 §7：App 永不写 Resource
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, resources: listCentralResources() }));
    return;
  }
  /* 资源录入已收敛：中央资源库只读（宪法 §7），新资源走《画像/11-资源收录规范》六步收录，不提供页面写入接口 */
  if (url === '/api/resource-file') {
    // 中央资源库文件服务（Icon 头像 / page.html 介绍页 / gallery 插图）：resolve 后必须在 Develop/Resource 内；
    // 2026-11-17 真源直连后加 Icon/ 子树限制——控制台只服展示面，Origin/Study 大实体不经此口
    const q = new URL(req.url, 'http://x').searchParams;
    const rel = (q.get('p') || '').replace(/\\/g, '/');
    const target = path.resolve(RESOURCE_DIR, rel);
    let ok = false;
    try { ok = /^(?:[^/]+\/){1,3}Icon\//.test(rel) && target.startsWith(RESOURCE_DIR + path.sep) && fs.existsSync(target) && fs.statSync(target).isFile(); } catch { ok = false; }
    if (!ok) { res.writeHead(404); res.end('404'); return; }
    const MIME = { ...APPFILE_MIME, '.html': 'text/html; charset=utf-8' };
    res.writeHead(200, { 'content-type': MIME[path.extname(target).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    if (path.extname(target).toLowerCase() === '.html') {
      // 介绍页在弹窗 iframe 内渲染：父页样式进不去 iframe，交付时注入控制台同款滚动条（不改资源本体）
      const SCROLLBAR_CSS = '<style>html{overflow-y:scroll}::-webkit-scrollbar{width:10px;height:10px}::-webkit-scrollbar-track{background:#FBFAF5}::-webkit-scrollbar-thumb{background:#CFCCC0;border-radius:99px;border:2px solid #FBFAF5}::-webkit-scrollbar-thumb:hover{background:#C2410C}::-webkit-scrollbar-thumb:active{background:#9A3412}::-webkit-scrollbar-corner{background:transparent}</style>';
      let html = fs.readFileSync(target, 'utf8');
      html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, SCROLLBAR_CSS + '</head>') : SCROLLBAR_CSS + html;
      res.end(html);
      return;
    }
    res.end(fs.readFileSync(target));
    return;
  }
  if (url === '/api/appfile') {
    // App 内文件服务（图例/资源预览）：resolve 后必须在该 App 目录内
    const q = new URL(req.url, 'http://x').searchParams;
    const appDir = path.resolve(APPS_DIR, (q.get('app') || '').replace(/\\/g, '/'));
    const target = path.resolve(appDir, (q.get('p') || '').replace(/\\/g, '/'));
    let ok = false;
    try { ok = appDir.startsWith(APPS_DIR + path.sep) && target.startsWith(appDir + path.sep) && fs.existsSync(target) && fs.statSync(target).isFile(); } catch { ok = false; }
    if (!ok) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': APPFILE_MIME[path.extname(target).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(fs.readFileSync(target));
    return;
  }
  // Offline and console views share the same game files. Only these three are served.
  const pixelRoot = 'Develop/Resource/AssetLib/游戏素材/pixel-flow-like/Snapshot/';
  const arcadeFiles = new Map([
    ['/classics', 'index.html'],
    ['/ui-studio.html', 'ui-studio.html'],
    ...['ui_proto_v2.1.html','UI节点.json'].map(f=>{
      const path='Develop/GameEngine/ui-kit/reference/'+f
      return [encodeURI('/'+path),path]
    }),
    ...['classic.html','index.html'].map(f => [encodeURI('/' + pixelRoot + f), pixelRoot + f])
  ]);
  if (arcadeFiles.has(url)) {
    const target = path.join(ROOT, arcadeFiles.get(url));
    if (!fs.existsSync(target)) { res.writeHead(404); res.end('Missing game build'); return; }
    res.writeHead(200, { 'content-type': (target.endsWith('.json')?'application/json':'text/html')+'; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(fs.readFileSync(target));
    return;
  }
  if (url === '/console.css' || url === '/console.js' || /^\/__pg\.html$/.test(url)) {
    // 前端静态产物（web/ 真源）：改动即生效，无需重启进程（__pg.html=调改台复查用临时载体，可删）
    try {
      const f = path.join(HERE, '../../web', url.slice(1));
      res.writeHead(200, { 'content-type': (url.endsWith('.css') ? 'text/css' : url.endsWith('.js') ? 'text/javascript' : 'text/html') + '; charset=utf-8', 'cache-control': 'no-cache' });
      res.end(fs.readFileSync(f));
    } catch {   /* 文件缺失不再拖垮进程 */
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('404');
    }
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('404');
});

/* 进程级兜底（2026-11-27）：未处理的异步错误一律响亮记日志，但不再让整个控制台退出——
   一个坏请求拖垮全部服务，比降级运行更糟（当天实录：调改台带画面发一句话、崩一次）。
   请求级错误应由各路由自己的 catch 回给页面，这里是最后一张网 */
process.on('unhandledRejection', (e) => { console.error('[console] 未处理的异步错误（已兜住·进程不退出）：' + String((e && e.stack) || e)); });

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[XX_MiniGame2] console server 就绪：http://127.0.0.1:${PORT}/（零依赖，仅本机）`);
  /* 项目启动正常后，默认后台拉起唯一管家（2026-11-16 拍板）：不阻塞、失败不上浮，引擎页如实显示 */
  if (!process.argv.includes('--no-butler')) ensureButler(ROOT).then((r) => console.log('[boot] 管家后台启动：' + JSON.stringify(r))).catch((e) => console.log('[boot] 管家后台启动异常：' + e.message));
});
