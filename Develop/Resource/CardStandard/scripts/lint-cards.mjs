#!/usr/bin/env node
// CardStandard · 卡库体检（lint）· v1.0（2026-11-24 厂长同意「素材卡字段统一」）
// 依据 = 00-卡片标准总纲 第三节字段表 + Develop/1-项目开发/游戏素材化/00-游戏素材特征标准.md §二（主类型/分类型枚举）。
// 按卡种逐张核对——四种卡各有各的必填字段，不搞一刀切重写。
// 用法: node lint-cards.mjs [--json] [--kind=素材卡|工具卡|特征卡|总卡|案例卡] [--all] [--fix] [--resource=<Develop/Resource 目录>]
//   --fix = 只机械补齐素材卡的 id 与 captured 两项必填（见下方 fixCard），其余一概不改；补完名片要重建：node render-svg.mjs
// 只读不改。两级结论：
//   错   = 必填缺失 / status 或 major 枚举外 / id 重号 / 回指路径不存在——产线会读错或读不到
//   提醒 = 推荐字段缺失 / 历史遗留字段（style、dim 旧值）/ 分类型枚举外 / 卡种未登记在总纲 / 正文缺节
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const argv = process.argv.slice(2);
const arg = (k, d) => { const p = argv.find((a) => a.startsWith('--' + k + '=')); return p ? p.slice(k.length + 3) : d; };
const has = (k) => argv.includes('--' + k);
const RESOURCE = path.resolve(arg('resource', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')));
const ASSET = path.join(RESOURCE, 'AssetLib');
const JSON_OUT = has('json');

/* 主类型 → 分类型枚举（真源=00 标准 §二；「模型」为 2026-11-22 增补） */
const MAJORS = {
  '画面资产': ['贴图', '图标', 'UI 卡', '背景', '角色', '字体描边规范', '调色板', '材质语言'],
  '特效': ['粒子', 'shader', '后处理', '屏幕效果'],
  '音频': ['音效', '背景音乐', '音景'],
  '玩法': ['核心循环', '机制', '数值结构', '关卡与波次', '判定与惩罚'],
  '代码框架': ['架构分层', '渲染层', '主循环', '工具函数', '构建方式'],
  'UI': ['布局结构', '交互流程', 'HUD 编排'],
  '世界内容': ['世界结构', '关卡地图', '叙事包装', '关键词表'],
  '模型': ['参数化工厂', 'GLB 静态道具', '骨骼角色', '场景资产', 'Blender 产物'],
};
/* 必填（总纲 第三节字段表）与推荐 */
const REQ = {
  '素材卡': ['card', 'major', 'sub', 'id', 'intent', 'content', 'source', 'status', 'captured'],
  '特征卡': ['card', 'gameStyle', 'atmosphere', 'gameTypes', 'theme', 'source', 'status'],
  '工具卡': ['card', 'name', 'for', 'use', 'input', 'output', 'deps', 'fits', 'notFor', 'source', 'status'],
  '总卡': ['source', 'status'],
  '案例卡': ['source', 'status'],
};
const REC = { '素材卡': ['tags', 'dim', 'tech', 'evidence'], '特征卡': ['tags', 'dim'], '工具卡': ['tags'] };

/* ---------- 枚举与解析（与 search-cards.mjs 同规则：真源 .md/.json/.yaml 皆可；文件夹卡=真源所在目录） ---------- */
function parseFm(txt) {
  const m = txt.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const c = { body: m ? txt.slice(m[0].length) : txt, keys: {} };
  if (!m) return c;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    else v = v.replace(/^["']|["']$/g, '');
    c[kv[1]] = v; c.keys[kv[1]] = true;
  }
  return c;
}
function loadTruth(file) {
  const ext = path.extname(file);
  if (ext === '.json') { const o = JSON.parse(fs.readFileSync(file, 'utf8')); const c = { body: typeof o.body === 'string' ? o.body : '', keys: {} }; for (const [k, v] of Object.entries(o)) { if (k !== 'body') { c[k] = v; c.keys[k] = true; } } return c; }
  return parseFm(fs.readFileSync(file, 'utf8'));
}
function collectDirs(root, out) {
  let es; try { es = fs.readdirSync(root, { withFileTypes: true }); } catch { return; }
  for (const e of es) {
    if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const p = path.join(root, e.name);
    if (!e.isDirectory()) continue;
    let inner; try { inner = fs.readdirSync(p); } catch { continue; }
    const truth = inner.find((f) => f.startsWith('真源.'));
    if (truth) { out.push(path.join(p, truth)); continue; }
    collectDirs(p, out);
  }
}
function allTruths() {
  const out = [];
  const walkItems = (dir) => {
    let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
      const p = path.join(dir, e.name);
      if (!e.isDirectory()) continue;
      if (fs.existsSync(path.join(p, 'meta.yaml'))) collectDirs(path.join(p, 'Cards'), out); else walkItems(p);
    }
  };
  walkItems(ASSET);
  if (has('examples') || has('all')) collectDirs(path.join(RESOURCE, 'CardStandard', 'examples'), out);
  return out;
}
const kindOf = (c) => (c.card || '').includes('特征卡') ? '特征卡' : (c.card || '').includes('工具技能类') ? '工具卡' : (c.card || '').includes('资源总卡') ? '总卡' : (c.card || '').includes('游戏素材类') ? '素材卡' : '案例卡';
const arr = (v) => Array.isArray(v) ? v : (v ? String(v).split('/').map((s) => s.trim()).filter(Boolean) : []);
const hasSection = (body, name) => new RegExp('^#{2,3} ' + name, 'm').test(body || '');

/* ---------- 体检 ---------- */
function lint() {
  const cards = allTruths().map((truth) => {
    let c; try { c = loadTruth(truth); } catch (e) { c = { body: '', keys: {}, __err: String(e.message || e) }; }
    return { truth, rel: path.relative(RESOURCE, truth), folder: path.basename(path.dirname(truth)), c, kind: kindOf(c) };
  });
  const issues = [];
  const add = (level, rule, card, msg) => issues.push({ level, rule, kind: card.kind, id: String(card.c.id || card.folder), truth: card.rel, msg });
  const byId = new Map();
  for (const card of cards) {
    const id = String(card.c.id || '');
    if (id) byId.set(id, [...(byId.get(id) || []), card]);
  }
  for (const card of cards) {
    const c = card.c;
    if (c.__err) { add('err', '读取失败', card, c.__err); continue; }
    if (!c.keys.card && card.kind === '案例卡' && !has('all')) { /* 无 card 键=案例卡豁免格式，只查 source/status */ }
    if (card.kind === '总卡') add('warn', '卡种未登记', card, '「资源总卡」不在总纲四卡种内（素材卡/特征卡/工具卡/案例卡）——要么登记要么归并');
    for (const k of REQ[card.kind] || []) if (!c.keys[k]) add('err', '必填缺失', card, '缺 ' + k);
    for (const k of REC[card.kind] || []) if (!c.keys[k]) add('warn', '推荐字段缺失', card, '缺 ' + k);
    if (c.keys.status && !['candidate', 'verified'].includes(String(c.status))) add('err', 'status 枚举外', card, 'status=' + c.status + '（只认 candidate｜verified）');
    if (card.kind === '素材卡') {
      if (c.keys.captured && !/^\d{4}-\d{2}-\d{2}$/.test(String(c.captured))) add('err', 'captured 格式', card, 'captured=' + c.captured + '（应为 YYYY-MM-DD）');
      if (c.keys.major && !MAJORS[String(c.major)]) add('err', 'major 枚举外', card, 'major=' + c.major);
      else if (c.keys.sub && c.keys.major) { const s = String(Array.isArray(c.sub) ? c.sub.join(' ') : c.sub); if (!MAJORS[String(c.major)].some((x) => s.includes(x))) add('warn', 'sub 枚举外', card, 'sub=' + s + '（枚举外须评审增补）'); }
      if (c.keys.intent && !arr(c.intent).length) add('warn', 'intent 为空', card, '意图场景词是空的——检索时这张卡永远排不到前面');
      if (c.keys.id && c.id !== card.folder) add('info', 'id≠文件夹名', card, 'id=' + c.id + ' ≠ ' + card.folder + '（产线两种键都认：c.id || c.folder）');
      for (const d of arr(c.dim)) if (!['2d', '3d'].includes(String(d))) add('warn', 'dim 旧值', card, 'dim 含 ' + d + '（只认 2d｜3d）');
      if (c.keys.style) add('warn', '冻结字段', card, 'style 自 2026-11-22 起冻结（语义并入 tags），不再新增');
      if (c.keys.type && c.keys.major && String(c.type) !== String(c.major)) add('info', 'type 与 major 不一致', card, 'type=' + c.type + '｜major=' + c.major + '（type 是历史字段，产线只读 major）');
      for (const sec of ['提炼证据', '可复用方式']) if (!hasSection(c.body, sec)) add('warn', '正文缺节', card, '缺「## ' + sec + '」');
    }
  }
  for (const [id, list] of byId) if (list.length > 1) for (const card of list) add('err', 'id 重号', card, 'id=' + id + ' 被 ' + list.length + ' 张卡共用：' + list.map((x) => x.rel).join('；'));
  for (const card of cards) {
    const src = String(card.c.source || '');
    if (card.c.keys.source && /^AssetLib\//.test(src) && !fs.existsSync(path.join(RESOURCE, src))) add('err', '回指路径不存在', card, 'source=' + src);
  }
  return { cards, issues };
}

/* ---------- 机械补齐（--fix）：只补两种有据可查、不需要判断的必填项 ----------
   素材卡的 id（=文件夹名；总纲「id=文件名」，产线用法账本来就按文件夹名记账，补上后账目不变）
   素材卡的 captured（=文件建立日期）。补了什么在卡的「提炼证据」节记一行出处。
   拿不准的字段（tags / tech / dim / evidence）一律不碰——留给提炼入库时按卡补。可重复跑。 */
const localDate = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function fixCard(card) {
  const p = path.join(RESOURCE, card.rel);
  const txt = fs.readFileSync(p, 'utf8');
  const m = txt.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return '无 frontmatter，未补';
  const nl = txt.includes('\r\n') ? '\r\n' : '\n';
  const fm = m[1].split(/\r?\n/);
  const did = [];
  if (!card.c.keys.id) {
    const i = fm.findIndex((l) => /^sub:/.test(l));
    if (i < 0) return '缺锚点 sub 行，未补 id';
    fm.splice(i + 1, 0, 'id: ' + card.folder); did.push('id=文件夹名');
  }
  if (!card.c.keys.captured) {
    const i = fm.findIndex((l) => /^status:/.test(l));
    const d = fs.statSync(p).birthtime;
    if (i < 0 || !(d instanceof Date) || isNaN(d)) return '缺锚点 status 行或读不到文件建立日期，未补 captured';
    fm.splice(i + 1, 0, 'captured: ' + localDate(d)); did.push('captured=文件建立日期 ' + localDate(d));
  }
  if (!did.length) return null;
  let body = txt.slice(m.index + m[0].length);
  const note = '- ' + localDate(new Date()) + ' 卡库体检补录：' + did.join('；') + '（CardStandard/scripts/lint-cards.mjs --fix）';
  const hm = body.match(/^## 提炼证据[^\n]*$(\r?\n)/m);
  if (hm) {
    const at = hm.index + hm[0].length, after = body.slice(at), nx = after.search(/^## /m), cut = nx < 0 ? after.length : nx;
    body = body.slice(0, at) + after.slice(0, cut).replace(/(\r?\n)*$/, nl) + note + nl + nl + after.slice(cut);
  } else body = body.replace(/\s*$/, nl) + nl + '## 提炼证据' + nl + nl + note + nl;
  fs.writeFileSync(p, txt.slice(0, m.index) + '---' + nl + fm.join(nl) + nl + '---' + body);
  return did.join('、');
}

let { cards, issues } = lint();
const fixes = [];
if (has('fix')) {
  const bad = new Set(issues.filter((i) => i.level === 'err' && i.rule === '必填缺失' && i.kind === '素材卡' && ['缺 id', '缺 captured'].includes(i.msg)).map((i) => i.truth));
  for (const rel of bad) { const card = cards.find((c) => c.rel === rel); const r = fixCard(card); if (r) fixes.push(rel + '  ' + r); }
  if (fixes.length) ({ cards, issues } = lint());
}
const only = arg('kind', '');
const shown = cards.filter((c) => !only || c.kind === only);
const mine = new Set(shown.map((c) => c.rel));   // issues 里记的是相对路径（首版这里用了绝对路径去比，问题全被滤掉、报了假「全部合规」）
const vis = issues.filter((i) => mine.has(i.truth));
const errs = vis.filter((i) => i.level === 'err'), warns = vis.filter((i) => i.level === 'warn'), infos = vis.filter((i) => i.level === 'info');
if (JSON_OUT) {
  console.log(JSON.stringify({ resource: RESOURCE, total: cards.length, byKind: shown.reduce((a, c) => (a[c.kind] = (a[c.kind] || 0) + 1, a), {}),
    verified: shown.filter((c) => c.c.status === 'verified').length, errors: errs.length, warnings: warns.length, notes: infos.length, issues: vis }, null, 1));
} else {
  const kinds = shown.reduce((a, c) => (a[c.kind] = (a[c.kind] || 0) + 1, a), {});
  console.log('卡库体检 · ' + shown.length + ' 张（' + Object.entries(kinds).map(([k, n]) => k + ' ' + n).join(' · ') + '）· verified ' + shown.filter((c) => c.c.status === 'verified').length + ' 张');
  console.log('错 ' + errs.length + ' · 提醒 ' + warns.length + ' · 备注 ' + infos.length);
  if (fixes.length) { console.log('\n【已补 ' + fixes.length + ' 张（--fix）】'); for (const f of fixes) console.log('  ' + f); }
  const count = (list) => Object.entries(list.reduce((a, i) => (a[i.rule] = (a[i.rule] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]);
  if (errs.length) { console.log('\n【错 · 产线会读错或读不到】'); for (const [r, n] of count(errs)) console.log('  ' + r + ' ×' + n); if (has('all') || has('verbose')) for (const i of errs) console.log('    - ' + i.truth + '  ' + i.msg); }
  if (warns.length) { console.log('\n【提醒】'); for (const [r, n] of count(warns)) console.log('  ' + r + ' ×' + n); if (has('all') || has('verbose')) for (const i of warns) console.log('    - ' + i.truth + '  ' + i.msg); }
  if (infos.length) { console.log('\n【备注】'); for (const [r, n] of count(infos)) console.log('  ' + r + ' ×' + n); }
  if (!errs.length && !warns.length) console.log('全部合规。');
  if (!has('all') && !has('verbose') && (errs.length || warns.length)) console.log('\n（看逐张明细：加 --all）');
}
process.exitCode = errs.length ? 1 : 0;   // 不用 process.exit：它会在管道输出没写完时就退出，--json 的大输出会被截断
