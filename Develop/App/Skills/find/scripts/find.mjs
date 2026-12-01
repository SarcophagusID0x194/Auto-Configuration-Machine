#!/usr/bin/env node
/* 「找」入口 · 只读版 v1.0.0（2026-11-25）——引擎、开发流、资源库三块配合的第一根线。
   各岗动手之前先问一句「本地有没有现成的」：资源库的卡、引擎的能力、参考档案、雷达里登记的 GitHub 线索、
   经验库的总结、取料线存下的候选包，一个问法一次查完。
   纪律：零 AI、确定性、只读——不写、不改、不搬任何文件；不上网，GitHub 线索只读雷达里已经登记的。
   「就绪」是厂长 2026-11-25 定的口径：候选卡里，实体在（条目下 Snapshot 或 Source 有文件）并且卡里写明了怎么用
   （有「可复用方式」或「提炼证据」节）。产线可以自动用的是就绪的候选；转正仍只认真实产线 Run（verify-cards）。
   用法：
     node Develop/App/Skills/find/scripts/find.mjs --need "对象冷却、波次刷怪" [--kw 计时器 周期] [--max 5] [--only-ready] [--json]
     node Develop/App/Skills/find/scripts/find.mjs --selftest
   设计在引擎专项方案 §14.3；记录在 Develop/App/Skills/DevLog/。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..', '..', '..');   // scripts → find → Skills → App → Develop → 仓库根
const RES = path.join(ROOT, 'Develop/Resource');
const LIB = path.join(RES, 'AssetLib');
const ENGINE = path.join(ROOT, 'Develop/GameEngine');
const RADAR = path.join(ROOT, 'Develop/0-调研/雷达');
const EXP = path.join(ROOT, 'Develop/Experience');
const ARCHIVE = path.join(LIB, '参考档案');                      // 主类型「参考档案」：第一份档案到了才建目录，这里只认不建

const readText = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };
const listDir = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
const subDirs = (d) => listDir(d).filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name);
/* 一个目录底下有没有文件（算上子目录） */
const hasFile = (dir) => {
  for (const e of listDir(dir)) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory() ? hasFile(path.join(dir, e.name)) : true) return true;
  }
  return false;
};
/* 切词：按标点和空白切，丢掉单字和单字母 */
const splitWords = (s) => String(s || '').toLowerCase()
  .split(/[\s,，。；;、·/|:：()（）[\]【】「」『』“”"'《》<>？?！!]+/).map((w) => w.replace(/^[-_.]+|[-_.]+$/g, '')).filter((w) => w.length >= 2);
const lc = (s) => String(s || '').toLowerCase();
const hitWords = (text, terms) => terms.filter((t) => lc(text).includes(t));
const rank = (x) => x.hits.length;

/* ---------- 就绪判定 ---------- */
const HOWTO = /^#{2,4}\s*(可复用方式|提炼证据)/m;
function readiness(card) {
  if (String(card.status || '').toLowerCase() === 'verified') return { level: '已验证', ready: true, why: '真实 Run 验收通过', item: '' };
  const truthAbs = path.join(RES, card.truth || '');
  let dir = path.dirname(truthAbs), item = '';
  for (let i = 0; i < 6 && dir.startsWith(LIB); i++) {      // 从卡的文件夹往上找条目的 meta.yaml
    if (fs.existsSync(path.join(dir, 'meta.yaml'))) { item = dir; break; }
    dir = path.dirname(dir);
  }
  const entity = item && ['Snapshot', 'Source'].some((d) => hasFile(path.join(item, d)));
  const howto = HOWTO.test(readText(truthAbs));
  const lack = [];
  if (!item) lack.push('不在条目里');
  else if (!entity) lack.push('条目没有实体');
  if (!howto) lack.push('卡里没写怎么用');
  return {
    level: '候选', ready: lack.length === 0, why: lack.length ? '缺：' + lack.join('、') : '实体在，写明了怎么用',
    item: item ? path.relative(ROOT, item) : '',
  };
}

/* ---------- 各处查 ---------- */
async function searchCards(terms) {
  const mod = path.join(RES, 'CardStandard/scripts/search-cards.mjs');
  if (!fs.existsSync(mod)) return { ok: false, note: '查卡脚本不在：' + path.relative(ROOT, mod), cards: [] };
  const { search, buildIndex } = await import(pathToFileURL(mod).href);
  const index = buildIndex();
  const acc = new Map();
  for (const t of terms) {
    for (const r of search(t, { index, limit: 40 })) {
      const key = r.truth || r.id;
      const a = acc.get(key) || { r, best: 0, toks: [], hits: [] };
      if (r.score > a.best) a.best = r.score;
      if (!a.toks.includes(t)) a.toks.push(t);
      for (const h of r.hits || []) if (a.hits.length < 4 && !a.hits.includes(h)) a.hits.push(h);
      acc.set(key, a);
    }
  }
  /* 正文兜底：标签字段没对上、正文里至少对上两个词的卡，也给出来（分数低，排在后面） */
  for (const d of index) {
    const k = d.truth || d.id;
    if (acc.has(k)) continue;
    const h = hitWords(readText(path.join(RES, d.truth || '')), terms);
    if (h.length < 2) continue;
    acc.set(k, { r: d, best: 0.03 * h.length, toks: h, hits: ['正文:' + h.slice(0, 4).join(',')] });
  }
  const key = (c) => (c.level === '已验证' ? 2 : 0) + c.score;   // 已验证的永远排在候选前面
  const cards = [...acc.values()]
    .map((a) => ({
      id: a.r.id || a.r.folder, major: a.r.major || '', sub: a.r.sub || '', status: a.r.status || '', summary: a.r.summary || '',
      truth: path.join(RES, a.r.truth || ''), score: Math.round(Math.min(1, a.best * (1 + 0.25 * (a.toks.length - 1))) * 100) / 100,
      words: a.toks, hits: a.hits, ...readiness(a.r),
    }))
    .filter((c) => c.score >= 0.04)
    .sort((x, y) => key(y) - key(x));
  return { ok: true, note: '', cards };
}

function searchEngine(terms, max) {
  const out = [];
  readText(path.join(ENGINE, 'README.md')).split(/\r?\n/).forEach((l, i) => {
    if (!/^[|#]/.test(l)) return;
    const h = hitWords(l, terms);
    if (h.length) out.push({ where: '引擎总览 README', line: i + 1, hits: h, text: l.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((s) => s.trim()).filter(Boolean).join(' · ').slice(0, 170) });
  });
  readText(path.join(ENGINE, 'docs/01-框架说明书.md')).split(/\r?\n/).forEach((l, i) => {
    if (!l.startsWith('#')) return;
    const h = hitWords(l, terms);
    if (h.length) out.push({ where: '框架说明书', line: i + 1, hits: h, text: l.replace(/^#+\s*/, '').slice(0, 120) });
  });
  return out.sort((a, b) => rank(b) - rank(a)).slice(0, max);
}

function searchArchive(terms, max) {
  if (!fs.existsSync(ARCHIVE)) return { exists: false, items: [] };
  const items = [];
  for (const name of subDirs(ARCHIVE)) {
    const h = hitWords(name + ' ' + readText(path.join(ARCHIVE, name, 'meta.yaml')), terms);
    if (h.length) items.push({ name, hits: h, path: path.relative(ROOT, path.join(ARCHIVE, name)) });
  }
  return { exists: true, items: items.sort((a, b) => rank(b) - rank(a)).slice(0, max) };
}

function searchExperience(terms, max) {
  const out = [];
  for (const app of subDirs(EXP)) {
    for (const run of subDirs(path.join(EXP, app))) {
      const p = path.join(EXP, app, run, '总结.md');
      const body = readText(p);
      if (!body) continue;
      const h = hitWords(body, terms);
      if (h.length) out.push({ app, run, path: path.relative(ROOT, p), hits: h, title: ((body.split(/\r?\n/).find((l) => l.startsWith('# ')) || run).replace(/^#\s*/, '')).slice(0, 80) });
    }
  }
  return out.sort((a, b) => rank(b) - rank(a)).slice(0, max);
}

function searchStash(terms, max) {
  const out = [];
  for (const app of subDirs(EXP)) {
    for (const run of subDirs(path.join(EXP, app))) {
      const base = path.join(EXP, app, run, '回存候选');
      if (!fs.existsSync(base)) continue;
      const visit = (dir, depth) => {
        if (depth > 4) return;
        for (const e of listDir(dir)) {
          const p = path.join(dir, e.name);
          if (e.isDirectory()) visit(p, depth + 1);
          else if (e.name === '选型结论.md') {
            const h = hitWords(readText(p), terms);
            if (h.length) out.push({ path: path.relative(ROOT, p), hits: h });
          }
        }
      };
      visit(base, 0);
    }
  }
  return out.sort((a, b) => rank(b) - rank(a)).slice(0, max);
}

function searchRadar(terms, max) {
  const out = [];
  const table = 'GitHub-好项目登记.md';
  readText(path.join(RADAR, table)).split(/\r?\n/).forEach((l) => {
    if (!/^\|\s*20\d\d/.test(l)) return;
    const h = hitWords(l, terms);
    if (!h.length) return;
    const c = l.split('|').map((s) => s.trim()).filter(Boolean);
    out.push({ kind: '登记表', date: c[0] || '', repo: c[1] || '', stars: c[2] || '', note: (c[3] || '').slice(0, 90), status: c[c.length - 1] || '', hits: h });
  });
  for (const e of listDir(RADAR)) {
    if (!e.isFile() || !e.name.endsWith('.md') || e.name === table) continue;
    const h = hitWords(e.name.replace(/\.md$/, ''), terms);
    if (h.length) out.push({ kind: '单题笔记', date: '', repo: '', stars: '', note: e.name, status: '', hits: h });
  }
  return out.sort((a, b) => rank(b) - rank(a)).slice(0, max);
}

/* ---------- 汇总、出文 ---------- */
export async function find(opts) {
  const terms = [...new Set([...splitWords(opts.need), ...(opts.kw || []).flatMap((k) => splitWords(k))])];
  const max = opts.max || 5;
  const r = { need: opts.need || '', terms, cards: { ok: true, note: '', cards: [] }, engine: [], archive: { exists: false, items: [] }, experience: [], stash: [], radar: [] };
  if (terms.length) {
    r.cards = await searchCards(terms);
    if (opts.onlyReady) r.cards.cards = r.cards.cards.filter((c) => c.ready);
    r.engine = searchEngine(terms, max);
    r.archive = searchArchive(terms, max);
    r.experience = searchExperience(terms, max);
    r.stash = searchStash(terms, max);
    r.radar = searchRadar(terms, max);
  }
  const cs = r.cards.cards;
  r.summary = {
    cards: cs.length,
    ready: cs.filter((c) => c.level === '候选' && c.ready).length,
    unready: cs.filter((c) => c.level === '候选' && !c.ready).length,
    verified: cs.filter((c) => c.level === '已验证').length,
    engine: r.engine.length, archive: r.archive.items.length, experience: r.experience.length, stash: r.stash.length, radar: r.radar.length,
  };
  return r;
}

export function render(r, max) {
  const s = r.summary;
  const L = ['', '# 找：' + r.need, '', '线索词：' + (r.terms.join(' / ') || '（没有两个字的词，给几个短语，用顿号隔开）'), ''];
  if (!r.cards.ok) L.push('（资源库没查成：' + r.cards.note + '）', '');
  L.push('本地命中：资源库的卡 ' + s.cards + ' 张（就绪 ' + s.ready + ' · 未就绪 ' + s.unready + ' · 已验证 ' + s.verified + '）；引擎 ' + s.engine + ' 条；参考档案'
    + (r.archive.exists ? s.archive + ' 条' : '（主类型还没建）') + '；经验总结 ' + s.experience + ' 份；取料线候选包 ' + s.stash + ' 个。', '');
  L.push('GitHub 线索（雷达里已登记的）：' + s.radar + ' 条。', '');
  const head = r.cards.cards.slice(0, max);
  if (head.length) {
    L.push('## 资源库的卡（前 ' + head.length + ' 张，共 ' + s.cards + ' 张；就绪 = 实体在，卡里写明了怎么用）', '',
      '| 分 | 卡 | 类型 | 相关 | 状态说明 |', '|---|---|---|---|---|');
    for (const c of head) L.push('| ' + c.level + (c.level === '候选' ? (c.ready ? ' · 就绪' : ' · 未就绪') : '') + ' | ' + c.id + ' | ' + c.major + (c.sub ? '/' + c.sub : '')
      + ' | ' + c.score + ' | ' + c.why + ' |');
    L.push('');
    for (const c of head) L.push('- `' + path.relative(ROOT, path.dirname(c.truth)) + '/`（对上：' + c.words.join('、') + '）');
    L.push('');
  }
  if (r.engine.length) {
    L.push('## 引擎（骨架的能力、规划、说明书的小节）', '');
    for (const e of r.engine) L.push('- [' + e.where + ' 第 ' + e.line + ' 行] ' + e.text);
    L.push('');
  }
  if (r.archive.exists && r.archive.items.length) {
    L.push('## 参考档案', '');
    for (const a of r.archive.items) L.push('- `' + a.path + '/`');
    L.push('');
  }
  if (r.experience.length) {
    L.push('## 经验库的总结', '');
    for (const e of r.experience) L.push('- ' + e.title + '（`' + e.path + '`）');
    L.push('');
  }
  if (r.stash.length) {
    L.push('## 取料线存下的候选包', '');
    for (const e of r.stash) L.push('- `' + e.path + '`');
    L.push('');
  }
  if (r.radar.length) {
    L.push('## GitHub 线索（雷达里已登记的）', '');
    for (const e of r.radar) L.push('- ' + (e.kind === '登记表' ? e.repo + (e.stars ? '（' + e.stars + '）' : '') + '：' + e.note + '（' + e.status + '）' : e.note));
    L.push('');
  }
  const usable = s.ready + s.verified + s.engine + s.archive + s.experience + s.stash;
  if (!usable && !s.radar) L.push('本地和雷达都没有对上的。可以走取料线：找料 → 初评 → 厂长拍板 → 拉源码 → 深读 → 提炼 → 存候选包。', '');
  L.push('找到的东西留在本单用，在产物里记下用了哪张卡、哪个仓、哪个版本、什么许可。盘点到的东西由总结阶段自动入资源库（candidate、不覆盖），无人工拍板。', '');
  return L.join('\n');
}

/* ---------- 自测：只读跑四个真实问法 ---------- */
async function selftest() {
  const stamp = () => {            // 资源库的「文件数：最新的修改时间」，跑前跑后必须一样
    let n = 0, latest = 0;
    const walk = (d) => { for (const e of listDir(d)) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { n++; latest = Math.max(latest, fs.statSync(p).mtimeMs); } } };
    walk(LIB);
    return n + ':' + latest;
  };
  const key = (c) => (c.level === '已验证' ? 2 : 0) + c.score;
  let fail = 0;
  const check = (name, cond) => { if (!cond) { fail++; console.error('✗ ' + name); } };
  const before = stamp();
  const cases = [['冷却、计时器', []], ['纸艺、折页', ['papercraft']], ['塔防、波次、刷怪', []], ['完全不存在的东西zzqx', ['qqzzxx']]];
  for (const [need, kw] of cases) {
    const r = await find({ need, kw, max: 5 });
    const cs = r.cards.cards;
    check('结构齐全：' + need, r.cards.ok && cs.every((c) => c.truth && c.id) && Array.isArray(r.engine) && Array.isArray(r.radar) && Array.isArray(r.experience) && Array.isArray(r.stash));
    check('每张卡都有分和说明：' + need, cs.every((c) => ['已验证', '候选'].includes(c.level) && typeof c.ready === 'boolean' && c.why && !Number.isNaN(c.score)));
    check('排序：' + need, cs.every((c, i) => !i || key(cs[i - 1]) >= key(c)));
    check('只列就绪：' + need, (await find({ need, kw, max: 5, onlyReady: true })).cards.cards.every((c) => c.ready));
    check('出文不空：' + need, render(r, 5).includes('本地命中'));
  }
  const known = await find({ need: '纸艺、折页', kw: ['papercraft'], max: 20 });
  check('papercraft 的卡查得到', known.cards.cards.some((c) => /papercraft/.test(c.truth)));
  check('没有词就不查、不报错', (await find({ need: '', kw: [], max: 5 })).terms.length === 0);
  check('资源库没被动过', stamp() === before);
  console.log(fail ? '自测：' + fail + ' 项没过' : '自测：全过（只读；四个真实问法；每张卡有分、有分层的说明；排序；只列就绪；出文不空；已知卡查得到）');
  return fail === 0;
}

/* ---------- 入口 ---------- */
function parseArgs(argv) {
  const a = { need: '', kw: [], max: 5, json: false, onlyReady: false, selftest: false };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === '--need') a.need = argv[++i] || '';
    else if (x === '--kw') { while (argv[i + 1] && !argv[i + 1].startsWith('--')) a.kw.push(argv[++i]); }
    else if (x === '--max') a.max = Math.max(1, Math.min(20, parseInt(argv[++i], 10) || 5));
    else if (x === '--json') a.json = true;
    else if (x === '--only-ready') a.onlyReady = true;
    else if (x === '--selftest') a.selftest = true;
  }
  return a;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.selftest) process.exit((await selftest()) ? 0 : 1);
  const r = await find(opts);
  if (!r.terms.length) {
    console.error('用法：node Develop/App/Skills/find/scripts/find.mjs --need "要什么，用顿号隔开短语" [--kw 线索词 …] [--max 5] [--only-ready] [--json]');
    process.exit(2);
  }
  process.stdout.write(opts.json ? JSON.stringify(r, null, 2) + '\n' : render(r, opts.max));
}
