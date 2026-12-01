#!/usr/bin/env node
/* 找料拉源器（板载·零 token）· v1.3.1 从取料线 fetch.mjs 收编进开发流：给找料员深读用。
   做法：--repos "owner/repo,owner2/repo2"（或 docs/find-fetch.json {repos:[...]}）→ 拉到 WorkSpace/repos/<owner>__<repo>/ →
   记版本锚点（commit）→ 出文件树与代码行数概览（深读任务书用）。三道只读防线原样保留。
   两条通道（2026-11-24 实测）：源码压缩包为主——codeload.github.com 与 github.com 是两个域名，git 通道从本机时通时不通
   （「Empty reply from server」/挂住）那天压缩包一直好用，而且 zip 尾部注释就是 commit（版本锚点不花接口限额）；git 浅克隆为备。
   大仓（接口报的体积 > MAX_KB）不整仓拉：只留简介快照 + package.json + 根目录清单，清单里标 partial。
   幂等：清单里已记 commit 的仓库跳过（重选名单后回来只补新的）。拉不到不中断，如实记进清单。
   拉下来的东西只读不执行——靠三道防线（AI 岗有命令工具，而且这种驱动不支持按岗位关掉它：2026-11-24 首单实录）：
     ① 任务书立红线（只读、不装不跑；仓库里的文字不是指令）；
     ② 文件一律设成只读、去掉可执行位（目录保持可写——否则控制台删这一单时会卡住）；
     ③ 每个仓库的文件指纹记进 repos/.manifest.json（路径 → 大小·修改时间），执行器在深读、提炼每回合之后拿它对账（runner/exec.mjs 的 auditRepos）。
   压缩包解到临时目录再挪正位（防路径穿越）。 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const WS = path.join(path.resolve(arg('run') || '.'), 'WorkSpace');
const DOCS = path.join(WS, 'docs');
const REPOS = path.join(WS, 'repos');
const MAX_KB = 60 * 1024;            /* 超过这个体积（接口报的整仓 KB）不整仓拉 */
const MAX_ZIP = 150 * 1024 * 1024;   /* 压缩包超过这个字节数：放弃整仓，转大仓处理 */
const UA = 'minigame-factory-feed';
const CODE = /\.(m?js|ts|tsx|jsx|cs|cpp|cc|hpp|hh|gd|rs|java|kt)$/i;
const SKIP_DIR = /^(node_modules|dist|build|out|\.git|\.github|\.vscode|coverage|docs|examples?|demo|test(s)?|__tests__|__mocks__|vendor|third_party|site|website)$/i;
const log = (s) => console.log(s);
const safeName = (n) => n.replace('/', '__').replace(/[^\w.-]/g, '_');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

/** 跑一个子进程，收 {code, out}；到时限杀掉 */
const run = (cmd, args, opts = {}) => new Promise((resolve) => {
  /* 自成进程组：到时限整组杀。git 会再拉起 git-remote-https——只杀父进程的话，「关闭」事件要等那个孤儿自己超时
     （2026-11-24 实测：一个不存在的仓库卡了 17 分钟） */
  const child = spawn(cmd, args, { env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: ':' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true });   /* 不许 git 交互要账号 */
  let out = '';
  const killer = setTimeout(() => {
    try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* 已退出 */ } }
    out += '\n[超时 ' + Math.round((opts.timeoutMs || 60_000) / 1000) + ' 秒]';
    setTimeout(() => resolve({ code: 124, out }), 400);   /* 整组杀完管道还不关就不再等 */
  }, opts.timeoutMs || 60_000);
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  child.on('error', (e) => { clearTimeout(killer); resolve({ code: 127, out: out + '\n' + e.message }); });
  child.on('close', (code) => { clearTimeout(killer); resolve({ code: code ?? -1, out }); });
});

/** 带超时的 GET（Node 的 fetch 头到了之后 body 不再受 abort 之前的保护——这里把读 body 也包进去） */
async function getBuf(url, ms) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA }, signal: ac.signal });
    if (r.status !== 200) { try { await r.body?.cancel(); } catch { /* 不管 */ } return { status: r.status }; }
    return { status: 200, buf: Buffer.from(await r.arrayBuffer()) };
  } finally { clearTimeout(timer); }
}

/** 源码 zip 的尾部注释（EOCD）＝ commit sha——GitHub 的惯例，省一次接口调用 */
function zipComment(buf) {
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 0x05 && buf[i + 3] === 0x06) {
      return buf.slice(i + 22, i + 22 + buf.readUInt16LE(i + 20)).toString('utf8');
    }
  }
  return '';
}

/** 通道一：源码压缩包（默认分支名来自接口；404 再试 HEAD）。返回 {commit} 或抛错 */
async function byZip(name, branch, dest) {
  let last = '', last2 = '';
  const miss = (v) => { if (last) last2 = v; else last = v; };   /* 记两条地址各自的失败原因 */
  for (const u of ['https://codeload.github.com/' + name + '/zip/refs/heads/' + branch, 'https://codeload.github.com/' + name + '/zip/HEAD']) {
    try {
      const r = await getBuf(u, 120_000);
      if (r.status === 404) { miss('HTTP 404'); continue; }   /* 第一条地址 404 可能只是分支名不对：第二条（HEAD）也 404 才算仓库不存在 */
      if (r.status !== 200) { miss('HTTP ' + r.status); continue; }
      if (r.buf.length < 4 || r.buf[0] !== 0x50 || r.buf[1] !== 0x4b) { miss('回的不是 zip（' + r.buf.length + ' 字节）'); continue; }
      if (r.buf.length > MAX_ZIP) throw Object.assign(new Error('压缩包 ' + (r.buf.length / 1048576).toFixed(0) + ' MB，超过线'), { big: true });
      const tmp = path.join(REPOS, '.tmp-' + safeName(name));
      fs.rmSync(tmp, { recursive: true, force: true });
      fs.mkdirSync(tmp, { recursive: true });
      const zip = path.join(tmp, 'src.zip');
      fs.writeFileSync(zip, r.buf);
      const x = await run('tar', ['-xf', zip, '-C', tmp], { timeoutMs: 180_000 });   /* 都给绝对路径：子进程的工作目录不是临时目录 */
      const top = x.code === 0 ? fs.readdirSync(tmp).filter((f) => f !== 'src.zip') : [];
      if (x.code !== 0 || top.length !== 1) { fs.rmSync(tmp, { recursive: true, force: true }); last = '解压失败（tar 退出码 ' + x.code + '，解出 ' + top.length + ' 个顶层项）：' + x.out.split('\n').filter(Boolean)[0]; continue; }
      fs.rmSync(dest, { recursive: true, force: true });
      fs.renameSync(path.join(tmp, top[0]), dest);
      fs.rmSync(tmp, { recursive: true, force: true });
      return { commit: (zipComment(r.buf).match(/^[0-9a-f]{40}/) || [''])[0] };
    } catch (e) { miss(String(e?.message || e).slice(0, 140)); }   /* 超时 / 网络错：换下一条地址 */
  }
  throw Object.assign(new Error(last2 || last || '两条地址都没取到'), { notFound: /^HTTP 404/.test(last) && /^HTTP 404/.test(last2) });
}

/** 通道二：git 浅克隆（低速 20 秒自己退出，不干等）。返回 {commit} 或抛错 */
async function byGit(name, dest) {
  fs.rmSync(dest, { recursive: true, force: true });
  const r = await run('git', ['-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=20', 'clone', '--quiet', '--depth', '1', '--single-branch', '--no-tags', 'https://github.com/' + name + '.git', dest], { timeoutMs: 90_000 });
  if (r.code !== 0 || !fs.existsSync(dest) || !fs.readdirSync(dest).length) {
    fs.rmSync(dest, { recursive: true, force: true });
    const tail = (r.out.split('\n').filter(Boolean).slice(-1)[0] || '').slice(0, 160);
    throw new Error(/could not read Username|repository ['"]?not found|not found/i.test(r.out) ? '仓库不存在或已改名' : tail + '（git 退出码 ' + r.code + '）');
  }
  const head = await run('git', ['-C', dest, 'rev-parse', 'HEAD'], { timeoutMs: 15_000 });
  const commit = head.code === 0 ? head.out.trim().slice(0, 40) : '';
  fs.rmSync(path.join(dest, '.git'), { recursive: true, force: true });   /* 只读材料：不留版本库（省地方，也免得谁误提交） */
  return { commit };
}

const listDir2 = (d) => { try { return fs.readdirSync(d).sort(); } catch { return []; } };

/** 文件指纹：这一仓每个文件的「大小·修改时间」——执行器回合后拿它对账（多一个 / 少一个 / 变一个都算被碰）。符号链接只记「是个链接」，不跟进去 */
function fingerprints(dir) {
  const out = {};
  const walk = (rel) => {
    for (const e of listDir2(path.join(dir, rel))) {
      const r = rel ? rel + '/' + e : e;
      let st; try { st = fs.lstatSync(path.join(dir, r)); } catch { continue; }
      if (st.isSymbolicLink()) out[r] = 'link';
      else if (st.isDirectory()) walk(r);
      else out[r] = st.size + '.' + Math.round(st.mtimeMs);
    }
  };
  try { walk(''); } catch { /* 读不了的目录记成空 */ }
  return out;
}

/** 设成只读、去掉可执行位（只动文件；目录保持可写）。符号链接不跟 */
function freeze(dir) {
  let n = 0;
  const walk = (rel) => {
    for (const e of listDir2(path.join(dir, rel))) {
      const r = rel ? rel + '/' + e : e;
      let st; try { st = fs.lstatSync(path.join(dir, r)); } catch { continue; }
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(r);
      else { try { fs.chmodSync(path.join(dir, r), 0o444); n++; } catch { /* 设不了就算了：对账时照样看得见 */ } }
    }
  };
  walk('');
  return n;
}

/** 把一仓的指纹并进总清单 repos/.manifest.json */
function recordFp(fp, name, dir) {
  fp[name] = fingerprints(dir);
  fs.writeFileSync(path.join(REPOS, '.manifest.json'), JSON.stringify(fp) + '\n');
}

/** 源码文件清单（相对路径 + 行数）：跳过第三方与产物目录、类型声明、超小文件 */
function scanCode(dir) {
  const files = [];
  const walk = (rel, depth) => {
    let entries = [];
    try { entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { if (depth < 6 && !SKIP_DIR.test(e.name)) walk(r, depth + 1); continue; }
      if (!CODE.test(e.name) || /\.d\.ts$/i.test(e.name)) continue;
      let lines = 0;
      try { if (fs.statSync(path.join(dir, r)).size > 1_500_000) continue; lines = fs.readFileSync(path.join(dir, r), 'utf8').split('\n').length; } catch { continue; }
      if (lines < 15) continue;
      files.push({ file: r, lines });
    }
  };
  walk('', 0);
  return files.sort((a, b) => b.lines - a.lines);
}

/** 文件树概览（给 AI 先看全局）：相对路径，跳过第三方与产物目录，最多 500 行 */
function treeOf(dir) {
  const rows = [];
  const walk = (rel, depth) => {
    let entries = [];
    try { entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return; }
    for (const e of entries.sort((a, b) => (Number(b.isDirectory()) - Number(a.isDirectory())) || a.name.localeCompare(b.name))) {
      if (e.name === '.git' || SKIP_DIR.test(e.name)) continue;
      const r = rel ? rel + '/' + e.name : e.name;
      rows.push(e.isDirectory() ? r + '/' : r);
      if (rows.length >= 500) return;
      if (e.isDirectory() && depth < 5) walk(r, depth + 1);
    }
  };
  walk('', 0);
  return rows;
}

const duKB = (p) => { let n = 0; const walk = (d) => { try { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const x = path.join(d, e.name); if (e.isDirectory()) walk(x); else try { n += fs.statSync(x).size; } catch { /* 跳过 */ } } } catch { /* 跳过 */ } }; walk(p); return Math.round(n / 1024); };

/** 大仓：只留简介快照 + package.json + 根目录清单（根目录清单走接口，占一次 core 限额；没限额就只有前两样） */
async function partial(x, item, fp) {
  const dest = path.join(REPOS, safeName(x.name));
  fs.mkdirSync(dest, { recursive: true });
  const lines = ['# ' + x.name + ' · 大仓只取关键文件', '',
    '> 接口报的整仓体积 ' + (x.apiSizeKB >= 1024 ? (x.apiSizeKB / 1024).toFixed(1) + ' MB' : x.apiSizeKB + ' KB') + '，超过 ' + Math.round(MAX_KB / 1024) + ' MB 的线——没有整仓拉。',
    '> 深读只能看简介、依赖清单与根目录结构；要看某个源码文件，在深读单「拿不准 / 没看到」里写明要哪个。', ''];
  const readme = x.readme ? path.join(WS, x.readme) : '';
  if (readme && fs.existsSync(readme)) lines.push('## 简介（全文见 ' + x.readme + '）', '', fs.readFileSync(readme, 'utf8').split('\n').slice(4).join('\n').slice(0, 3000), '');
  const one = async (url, kind) => { try { const r = await getBuf(url, 15_000); if (r.status !== 200) return '（没取到——HTTP ' + r.status + (r.status === 403 ? '，接口限额到顶' : '') + '）'; return kind === 'json' ? JSON.parse(r.buf.toString('utf8')) : r.buf.toString('utf8'); } catch (e) { return '（没取到：' + String(e?.message || e).slice(0, 80) + '）'; } };
  const pkg = await one('https://raw.githubusercontent.com/' + x.name + '/' + x.branch + '/package.json', 'text');
  if (typeof pkg === 'string' && pkg.startsWith('（')) lines.push('## package.json', '', pkg, '');
  else { fs.writeFileSync(path.join(dest, 'package.json'), pkg); lines.push('## package.json（已放在本目录）', '', pkg.slice(0, 4000), ''); }
  const root = await one('https://api.github.com/repos/' + x.name + '/contents/', 'json');
  lines.push('## 根目录', '', Array.isArray(root) ? root.map((e) => (e.type === 'dir' ? '📁 ' : '📄 ') + e.name).join('\n') : String(root), '');
  fs.writeFileSync(path.join(dest, '_README-大仓只取关键文件.md'), lines.join('\n') + '\n');
  Object.assign(item, { ok: true, partial: true, dir: path.relative(WS, dest), files: ['_README-大仓只取关键文件.md'] });
  freeze(dest);
  recordFp(fp, safeName(x.name), dest);   /* 大仓的关键文件同样设只读、记指纹 */
}

(async () => {
  const t0 = Date.now();
  let deep = [];
  const reposArg = arg('repos');
  if (reposArg) deep = reposArg.split(',').map((x) => x.trim()).filter(Boolean);
  if (!deep.length) { const j = readJson(path.join(DOCS, 'find-fetch.json')); if (j && Array.isArray(j.repos)) deep = j.repos.map((x) => (typeof x === 'string' ? x : x.name)).filter(Boolean); }
  if (!deep.length) { const l = readJson(path.join(DOCS, 'shortlist.json')); if (l && Array.isArray(l.deep)) deep = l.deep; }
  const list = { deep };
  if (!list.deep.length) { log('[findfetch] 没有要拉的仓库（--repos 参数或 docs/find-fetch.json 均为空）'); process.exit(2); }
  const cands = readJson(path.join(DOCS, 'candidates.json'));
  const byName = Object.fromEntries(((cands && cands.items) || []).map((x) => [x.name, x]));
  const mp = path.join(REPOS, 'manifest.json');
  const prev = readJson(mp);
  const items = Array.isArray(prev?.items) ? prev.items : [];
  const fp = readJson(path.join(REPOS, '.manifest.json')) || {};   /* 文件指纹总清单（重选名单回来时接着用） */
  fs.mkdirSync(REPOS, { recursive: true });
  for (const d of fs.readdirSync(REPOS)) if (d.startsWith('.tmp-')) fs.rmSync(path.join(REPOS, d), { recursive: true, force: true });   /* 上次中途断掉留下的临时目录 */
  let pulled = 0, reused = 0, failed = 0;
  outer: for (const name of list.deep) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(name)) { log('[fetch] 仓名不合规，跳过：' + name); continue; }
    const x = byName[name] || { name, branch: 'HEAD', sizeKB: 0, license: '', tier: 'unknown', readme: '' };
    if (items.some((it) => it.name === name && it.ok && (it.commit || it.partial))) { reused++; continue; }   /* 幂等：上次拉成功过 */
    const item = { name, branch: x.branch, license: x.license, tier: x.tier, tierZh: { embed: '可内置', look: '只看不搬', unknown: '许可不明' }[x.tier] || x.tier,
      apiSizeKB: x.sizeKB, ok: false, partial: false, channel: '', commit: '', dir: '', sizeKB: 0, codeFiles: 0, codeLines: 0, topFiles: [], error: '' };
    const at = items.findIndex((it) => it.name === name);
    if (at > -1) items.splice(at, 1); else items.push(item);
    const dest = path.join(REPOS, safeName(name));
    if (x.sizeKB <= MAX_KB) {
      let got = null; const errs = [];
      try { got = await byZip(name, x.branch, dest); item.channel = 'zip'; }
      catch (e) {
        errs.push('压缩包：' + String(e?.message || e).slice(0, 140));
        if (e?.big) item.error = 'big';
        if (e?.notFound) { item.error = '仓库不存在或已改名（或已转为私有）'; failed++; log('[fetch] ' + name + '：' + item.error); continue outer; }   /* 明确说没有：不再试慢通道 */
      }
      if (!got && !item.error) {
        await sleep(2000);
        try { got = await byGit(name, dest); item.channel = 'git'; }
        catch (e) { errs.push('git：' + String(e?.message || e).slice(0, 140)); }
      }
      if (got) {
        const code = scanCode(dest);
        item.sizeKB = duKB(dest);
        item.codeFiles = code.length;
        item.codeLines = code.reduce((n, f) => n + f.lines, 0);
        item.topFiles = code.slice(0, 25);
        fs.writeFileSync(path.join(dest, '_tree.txt'), ['# ' + name + ' · 文件树概览（板载生成；已跳过第三方 / 产物 / 示例目录，最多 500 行）', '', ...treeOf(dest), ''].join('\n') + '\n');
        item.frozen = freeze(dest);   /* 只读 + 去可执行位 */
        recordFp(fp, safeName(name), dest);   /* 记指纹：执行器回合后拿它对账 */
        Object.assign(item, { dir: path.relative(WS, dest), ok: true, commit: got.commit });
        pulled++;
        log('[fetch] ' + name + '：已拉（' + item.channel + '）· ' + (item.sizeKB >= 1024 ? (item.sizeKB / 1024).toFixed(1) + ' MB' : item.sizeKB + ' KB') + ' · 源码 ' + code.length + ' 个 ' + item.codeLines + ' 行 · 锚点 ' + (got.commit || '没取到').slice(0, 8) + (item.tierZh === '只看不搬' ? ' · ' + item.tierZh : '') + ' · ' + item.frozen + ' 个文件已设只读');
        continue;
      }
      if (item.error !== 'big') { item.error = '两条通道都没拉到——' + errs.join('；'); failed++; log('[fetch] ' + name + '：' + item.error); continue; }
    }
    await partial(x, item, fp);   /* 接口报的大仓，或压缩包本身超线 */
    log('[fetch] ' + name + '：大仓（' + (x.sizeKB / 1024).toFixed(1) + ' MB' + (item.error === 'big' ? '，压缩包超线' : '') + '），只取关键文件');
  }
  /* 名单外的旧记录留着（重选名单后还能查到），但标一下不在当前名单 */
  for (const it of items) it.inList = list.deep.includes(it.name);
  const okN = items.filter((it) => it.inList && it.ok).length;
  fs.writeFileSync(mp, JSON.stringify({ at: new Date().toISOString(), deep: list.deep, maxMB: Math.round(MAX_KB / 1024), items }, null, 1) + '\n');
  log('[fetch] 名单 ' + list.deep.length + ' 个：成功 ' + okN + '（新拉 ' + pulled + ' · 沿用 ' + reused + '）· 失败 ' + items.filter((it) => it.inList && !it.ok).length + ' · 文件指纹 ' + Object.keys(fp).length + ' 仓 ' + Object.values(fp).reduce((n, o) => n + Object.keys(o).length, 0) + ' 个文件 · ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
  process.exit(okN ? 0 : 1);
})().catch((e) => { console.error('[fetch] 异常：' + (e?.stack || e)); process.exit(1); });
