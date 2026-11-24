#!/usr/bin/env node
/** 素材卡管理员（pickman）· 板载 worker（v1.2.0 · 2026-11-23 厂长拍板「配料留字据」）
 *  接需求理解师的分解结果（契约第三节《最终素材特征表》逐方面一行），逐槽查架，出《配料候选单》：
 *  docs/pick.md（给策划官读）+ docs/pick.json（给 runner 配发卡全文/记账读）。
 *  查架=查词打分（CardStandard/scripts/search-cards.mjs：硬过滤→字段加权→verified 加成）——零 AI、零 token、确定性。
 *  分工：管理员只管出库（给候选）；定案=策划官在 GDD 条目分配表「取自」列填卡 id；无卡可配=缺口，如实上报不凑数。
 *  退出码：0 成功；2 契约缺失或特征表解析不出（上游交付问题，走故障裁决）。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/* 自定位（同 runner.mjs）：本文件在 App/bots/ → APP=上两级；ROOT=OS/App/<app> 上三级 */
const APP = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const ROOT = path.resolve(APP, '..', '..', '..');
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const stageDir = path.resolve(arg('stage') || '.');
const runDir = path.resolve(arg('run') || path.join(stageDir, '..', '..'));
const ws = path.join(runDir, 'WorkSpace');

const MAJORS = ['玩法', '画面资产', '特效', '音频', 'UI', '代码框架', '世界内容', '模型'];
/* 门槛（2026-11-23 对 RUN-1121-016 契约 22 槽实跑标定）：卡的槽分=各查架词贡献的最大值 × 多词加成；
   入候选 ≥0.07；一张都不到线=缺口（此时给同分类型的卡作参照，仍记缺口） */
const MIN = 0.07, CROSS_MIN = 0.22;   /* 同类型卡入候选 ≥0.07；跨类型卡 ≥0.22 或命中 ≥3 个词 */
const RES = path.join(ROOT, 'Develop/Resource');

const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };

/* ── 契约第三节《最终素材特征表》：方面 / 素材类型 / 特征方向 / 档位+温度 / … ── */
const cells = (line) => line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((s) => s.trim());
function featureTable(txt) {
  const lines = txt.split(/\r?\n/);
  const start = lines.findIndex((l) => /^#{1,4}\s/.test(l) && /最终素材特征表/.test(l));
  if (start < 0) return null;
  let header = null;
  const rows = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^#{1,2}\s/.test(l)) break;   /* 下一个大节 */
    if (!/^\s*\|/.test(l) || /^\s*\|[\s:|-]+\|\s*$/.test(l)) continue;
    const c = cells(l);
    if (!header) { header = c; continue; }
    if (c.length >= 3) rows.push(c);
  }
  return header && rows.length ? { header, rows } : null;
}
/* 查询词=方面+特征方向第一分句；去代码引用（`game.js:18`）与括注——那些是证据不是特征 */
const clean = (s) => String(s || '').replace(/`[^`]*`/g, ' ').replace(/（[^）]*）/g, ' ').replace(/\([^)]*\)/g, ' ')
  .replace(/[＊*:：→~≈≥≤\-—|]/g, ' ').replace(/\s+/g, ' ').trim();
/* 查架词：库里检索是给短查询设计的（整句需求丢进去会被稀释——首版 22 槽只配出 2 槽）——每个槽拆成短词分别查，
   再按词的稀有度加权合并。短词=分类型名 + 方面名（泛称除外）+ 特征方向里的短语（长短语再取首尾 2~3 字）。 */
const GENERIC = /^(画面资产|特效|音频|UI|玩法|代码框架|世界内容|技术栈|交互)/;
const STOP = new Set(['P', 'C', '无', '—', '标准浓度', '默认', '的']);
function tokensOf(aspect, sub, need) {
  /* 返回 [{ t, w }]：特征方向里的词 + 长短语机器切出的首尾 2~3 字碎片（碎片是中文长句匹配短词卡的主要手段，不降权）。
     噪声治理放在 searchSlot：跨类型的卡要有更强证据才列（2026-11-23 验证单实录：「主角」槽靠碎片词配出特效卡/音频卡） */
  const out = [];
  const push = (t, w) => {
    t = clean(t);
    if (!t || t.length < 2 || t.length > 10 || STOP.has(t) || t.includes('的') || (/^[a-z]+$/i.test(t) && t.length < 3)) return;
    const has = out.find((x) => x.t === t);
    if (has) { has.w = Math.max(has.w, w); return; }
    out.push({ t, w });
  };
  push(sub, 1);
  if (!GENERIC.test(aspect)) push(aspect, 1);
  for (const ph of clean(need).split(/[\s+＋→~≈≥≤]+|[；;。，,、：:\/「」『』]/)) {
    if (!ph) continue;
    push(ph, 1);
    if (ph.length > 4) for (const n of [2, 3]) { if (n < ph.length) { push(ph.slice(0, n), 1); push(ph.slice(-n), 1); } }
  }
  return out.slice(0, 18);
}

/* ── 主流程 ── */
const contractPath = path.join(ws, 'docs', 'contract.md');
const contract = read(contractPath);
const table = contract ? featureTable(contract) : null;
if (!table) {
  console.error('[pickman] 契约缺失或《最终素材特征表》解析不出：' + contractPath);
  process.exit(2);
}
const { search, buildIndex } = await import(pathToFileURL(path.join(RES, 'CardStandard/scripts/search-cards.mjs')).href);
const index = buildIndex();

const header = table.header;
const col = (re, dflt) => { const i = header.findIndex((h) => re.test(h)); return i >= 0 ? i : dflt; };
const cA = col(/方面/, 0), cT = col(/素材类型|分类型/, 1), cN = col(/特征方向/, 2), cD = col(/档位/, 3);
const tierNote = (tier) => /^[①1]/.test(tier) ? '基底=原资源，卡只作参照' : /^[②③23]/.test(tier) ? '卡可作改进基底' : /^[④⑤45]/.test(tier) ? '卡可直接取用' : '';
const pack = (x) => ({
  id: x.id, label: x.label || x.id, folder: x.folder, major: x.major, sub: x.sub, score: x.score, hits: x.hits, toks: x.toks || [], status: x.status,
  summary: x.summary.slice(0, 120), truth: path.join(RES, x.truth),
});

/* 查架：逐词查（search-cards 三段式）→ 词的稀有度加权（命中卡越多越不值钱：idf=min(1, 3/(1+df))）→ 槽内合并 */
const dfCache = new Map();
const idfOf = (t, kind) => {
  const k = kind + '|' + t;
  if (!dfCache.has(k)) dfCache.set(k, search(t, { kind, index, limit: 400 }).length);
  const df = dfCache.get(k);
  return df ? Math.min(1, 3 / (1 + df)) : 0;
};
/* 卡的显示名：素材卡=id；特征卡五个文件夹同名（游戏特征卡），用所属游戏名区分 */
const labelOf = (r) => r.kind === '特征卡' ? path.basename(path.dirname(path.dirname(path.dirname(r.truth)))) + '·特征卡' : r.id;
function searchSlot(tokens, kind, ownMajor = '') {
  const acc = new Map();
  for (const { t, w } of tokens) {
    const idf = idfOf(t, kind);
    if (!idf) continue;
    for (const r of search(t, { kind, index, limit: 20 })) {
      const s = r.score * idf * w;
      if (s < 0.03) continue;
      const a = acc.get(r.truth) || { r, best: 0, toks: [], hits: [] };
      if (s > a.best) a.best = s;
      if (!a.toks.includes(t)) a.toks.push(t);
      for (const h of r.hits) if (a.hits.length < 4 && !a.hits.includes(h)) a.hits.push(h);
      acc.set(r.truth, a);
    }
  }
  return [...acc.values()]
    .map((a) => ({ ...a.r, toks: a.toks, hits: a.hits, score: Math.min(1, Math.round((a.best * (1 + 0.25 * (a.toks.length - 1))) * 100) / 100) }))
    .filter((x) => !ownMajor || x.major === ownMajor ? x.score >= MIN : (x.score >= CROSS_MIN || x.toks.length >= 3))   /* 跨类型的卡：要更相关才列 */
    .sort((x, y) => y.score - x.score);
}

const slots = [];
table.rows.forEach((r, idx) => {
  const aspect = r[cA] || '', type = r[cT] || '', need = r[cN] || '', tier = r[cD] || '';
  const [major, sub] = type.split(/[\/／]/).map((s) => s.trim());
  const inMajor = MAJORS.includes(major);
  const toks = tokensOf(aspect, sub, need);
  let cands = searchSlot(toks, '素材卡', inMajor ? major : '').slice(0, 4);
  const viaType = !cands.length;
  if (viaType && inMajor && sub) {
    /* 类型级兜底：特征词一张没命中时，给同分类型的卡作参照（标「同类型」）——槽仍算缺口 */
    cands = search(sub, { kind: '素材卡', index, limit: 12 }).filter((x) => x.major === major && x.score >= 0.06).slice(0, 2)
      .map((x) => ({ ...x, label: labelOf(x), toks: ['同类型·' + sub], hits: [] }));
  }
  slots.push({
    n: idx + 1, aspect, major: inMajor ? major : '', sub: sub || '', need: need.slice(0, 240), tier: tier.slice(0, 40), tokens: toks, viaType,
    gap: viaType, note: tierNote(tier), candidates: cands.map(pack),
  });
});

/* 相近范本（特征卡）：拿画面/世界/音频/特效/UI 类各槽的查架词问「哪款已入库的游戏最接近」 */
const LOOK = ['画面资产', '世界内容', '音频', '特效', 'UI'];
const lookToks = [...new Set(table.rows.flatMap((r) => {
  const mj = (r[cT] || '').split(/[\/／]/)[0].trim();
  return LOOK.includes(mj) ? tokensOf(r[cA] || '', (r[cT] || '').split(/[\/／]/)[1] || '', r[cN] || '').slice(0, 6).map((x) => x.t) : [];
}))].slice(0, 24).map((t) => ({ t, w: 1 }));
const features = searchSlot(lookToks, '特征卡').filter((x) => x.score >= MIN).slice(0, 3);

/* 运行期技能（v1.2.1 · 2026-11-23 厂长定调「运行期选的技能只限与游戏内容相关的；角色、专家提前升级好」）：
   只从技能装备表 skills.yaml 的运行期池里选——gate=先决词（如三维类要先出现 3D/three.js/建模），kw=线索词，命中契约才算；
   命中「素材类型/特征方向」两列的分量更重；带先决词的还要「特征里命中一次」或「全文命中两个词」才入选（防三维单里 28 项 Blender 全冒出来）。
   岗位常备技能不在这里选（随角色走，任务书自带）。结果进 pick.md 第五节与 pick.json.skills，runner 按岗配进任务书。 */
const contractLc = contract.toLowerCase();
const featsLc = table.rows.map((r) => clean(r[cT]) + ' ' + clean(r[cN])).join(' ').toLowerCase();
/* 否定/引用语境不算证据（2026-11-23 验证单实录：纯 2D 的纸艺游戏，契约里满是「papertrails 是 WebGL/three.js，只抽参数不迁实现」
   「不引 three.js」「不得把画风改为 3D」——结果选进了 three.js 与 Blender 技能）：
   命中词前 14 字内有 不/非/无/未/只/仅/→ 等，或后 24 字内有「只抽/不迁/不适用/不可/冲突」，就不算 */
const NEG_B = /(不|非|无|勿|禁|未|拒|避免|缺省|只|仅|→|改为|换成|vs)[^。；;|]{0,8}$/;
const NEG_A = /^[^。；]{0,12}(一律只|只抽|只可|只借|只作|只读|不是|并非|不算|不迁|不适用|不可|不引|不用|不采|不纳入|是发明|属发明|冲突|→)/;   /* 「敌人行为是发明」=裁决不加敌人 */
const cleanHit = (text, tok) => {
  let i = 0;
  while ((i = text.indexOf(tok, i)) >= 0) {
    if (!NEG_B.test(text.slice(Math.max(0, i - 14), i)) && !NEG_A.test(text.slice(i + tok.length, i + tok.length + 24))) return true;
    i += tok.length;
  }
  return false;
};
/* 命名先决 3D：只看契约「技术栈/构建/引擎/视角」几行的正面表述（整单到底是不是三维工程） */
const techLc = table.rows.filter((r) => /技术栈|技术|构建|引擎|视角|画幅/.test((r[cA] || '') + ' ' + (r[cT] || ''))).map((r) => r.map((x) => clean(x || '')).join(' ')).join(' ').toLowerCase() || contractLc;
const is3d = ['three.js', 'webgl', 'webgpu', '3d', '三维', 'blender', 'glb', 'gltf'].some((t) => cleanHit(techLc, t));
const appYaml = read(path.join(APP, 'APP.yaml')) || '';
const skillLibs = ((appYaml.match(/^skillLibs:\s*(.*)$/m) || [])[1] || '').replace(/\s+#.*$/, '').trim();
const runSkills = [];
try {
  const { runtimePool } = await import(pathToFileURL(path.join(APP, 'runner/skills.mjs')).href);
  for (const e of runtimePool({ APP, ROOT, skillLibs })) {
    const gated = e.gate.includes('3D');
    if (gated && !is3d) continue;
    const inFeats = e.kw.filter((k) => k.length >= 2 && cleanHit(featsLc, k.toLowerCase()));
    const inAll = e.kw.filter((k) => k.length >= 2 && cleanHit(contractLc, k.toLowerCase()));
    if (!inAll.length) continue;
    if (gated && !inFeats.length && inAll.length < 2) continue;
    runSkills.push({ name: e.name, roles: e.roles, hits: [...new Set([...inFeats, ...inAll])].slice(0, 6), score: inFeats.length * 2 + inAll.length, truth: e.path });
  }
} catch { /* 装备表读不出=本单没有运行期技能 */ }
runSkills.sort((x, y) => y.score - x.score || x.name.localeCompare(y.name));
const skills = runSkills.slice(0, 8);

/* 卡全文索引（去重）——策划官/各岗按 id 开卡 */
const cardMap = {};
for (const s of slots) for (const c of s.candidates) if (!cardMap[c.label]) cardMap[c.label] = c;
const ids = Object.keys(cardMap);
const gaps = slots.filter((s) => s.gap);
const withC = slots.length - gaps.length;

const meta = {};
for (const line of (read(path.join(runDir, 'run.yaml')) || '').split(/\r?\n/)) { const m = line.match(/^([\w-]+)\s*:\s*(.*)$/); if (m && !line.startsWith('#')) meta[m[1]] = m[2].trim(); }

/* ── 配料候选单（md）── */
const fmt = (c) => c.score.toFixed(2) + ' `' + c.label + '`' + (c.status === 'verified' ? '★' : '') + '〔' + (c.toks || []).slice(0, 3).join('/') + '〕';
const md = [
  '# 配料候选单 · ' + path.basename(runDir) + ' 《' + (meta.title || '') + '》', '',
  '> 素材卡管理员（板载 · 查词打分 · 零 AI）对着契约《最终素材特征表》逐槽查架。**候选≠定案**：策划官在 GDD 条目分配表「取自」列填卡 id（可换可弃）；',
  '> 无卡可配的槽写「自创/内置/参考」——空着的槽=缺口，如实上报。各岗只收到「取自」列定案卡的全文（runner 配发）。', '',
  '## 一、逐槽候选（' + slots.length + ' 槽：有候选 ' + withC + ' · 缺口 ' + gaps.length + '）', '',
  '| # | 方面 | 素材类型 | 档位 | 候选卡（分 · id · 命中词） | 备注 |', '|---|---|---|---|---|---|',
  ...slots.map((s) => '| ' + s.n + ' | ' + s.aspect + ' | ' + (s.major ? s.major + '/' + s.sub : '—') + ' | ' + s.tier + ' | '
    + (s.candidates.length ? s.candidates.map((c) => (s.viaType ? '〔同类型·缺口〕' : (c.major && s.major && c.major !== s.major ? '〔跨类型〕' : '')) + fmt(c)).join('；') : '— 无候选') + ' | ' + s.note + ' |'),
  '',
  '## 二、相近范本（特征卡——哪款已入库的游戏最接近，可去它的 Cards/ 翻同类型卡）', '',
  ...(features.length ? features.map((c) => '- ' + fmt(c) + ' `' + c.truth + '`') : ['- （无命中）']), '',
  '## 三、缺口候选（没有卡可配的槽——下一张该做的卡就从这里来）', '',
  ...(gaps.length ? gaps.map((s) => '- #' + s.n + ' ' + s.aspect + '（' + (s.major || '—') + (s.sub ? '/' + s.sub : '') + '）：' + clean(s.need).slice(0, 70)) : ['- 无']), '',
  '## 四、候选卡索引（' + ids.length + ' 张 · 开卡读全文按「真源」路径）', '',
  '| id | 类型 | 状态 | 一句话 | 真源 |', '|---|---|---|---|---|',
  ...ids.map((id) => { const c = cardMap[id]; return '| `' + id + '` | ' + (c.major || '?') + (c.sub ? '/' + c.sub : '') + ' | ' + c.status + ' | ' + c.summary.replace(/\|/g, '／') + ' | `' + c.truth + '` |'; }),
  '',
  '## 五、运行期技能（' + skills.length + ' 项——按本单游戏内容从技能装备表的运行期池里选的；岗位常备技能不在此列，随角色自带）', '',
  ...(skills.length ? skills.map((k) => '- `' + k.name + '` → ' + k.roles.join('/') + '〔线索：' + k.hits.join('/') + '〕｜ `' + k.truth + '`') : ['- 无（本单内容没有对上运行期池里的技能）']), '',
  '',
].join('\n');

fs.mkdirSync(path.join(ws, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ws, 'docs', 'pick.md'), md);
fs.writeFileSync(path.join(ws, 'docs', 'pick.json'), JSON.stringify({
  run: path.basename(runDir), title: meta.title || '', generated: new Date().toISOString(), source: 'docs/contract.md · 三、最终素材特征表',
  thresholds: { min: MIN },
  slots: slots.map((s) => ({ n: s.n, aspect: s.aspect, major: s.major, sub: s.sub, need: s.need, tier: s.tier, gap: s.gap, viaType: s.viaType, tokens: s.tokens,
    candidates: s.candidates.map((c) => ({ id: c.id, label: c.label, folder: c.folder, major: c.major, sub: c.sub, score: c.score, status: c.status, truth: c.truth })) })),
  features: features.map((c) => ({ id: c.id, label: c.label, score: c.score, truth: c.truth })),
  gaps: gaps.map((s) => s.n), skills: skills.map((k) => ({ name: k.name, roles: k.roles, hits: k.hits, score: k.score, truth: k.truth })), cards: cardMap,
}, null, 2));
fs.writeFileSync(path.join(stageDir, 'result.md'), '## 素材卡管理员 · 交付说明\n\n- docs/pick.md + docs/pick.json · ' + slots.length + ' 槽：有候选 ' + withC + ' · 缺口 ' + gaps.length + ' · 候选卡 ' + ids.length + ' 张 · 运行期技能 ' + skills.length + ' 项\n');
console.log('[pickman] 配料候选单：' + slots.length + ' 槽 · 有候选 ' + withC + ' · 缺口 ' + gaps.length + ' · 候选卡 ' + ids.length + ' 张 · 运行期技能 ' + skills.length + ' 项');
process.exit(slots.length ? 0 : 2);
