/* 经验回灌（2026-11-24 厂长同意「经验库三件套之②」）——「断掉的环」的去程：
   新单的岗位任务书自动带上「同类游戏踩过的坑」。此前经验库只写不读（8 单事实单、0 份总结、没有任务书读过它）。
   数据源 = 经验库实例夹 Develop/Experience/<app>/<RUN>/{事实单.yaml（脚本写）, 总结.md（开发总结师写；自动触发见 console 的 pg-summary.mjs）}。
   怎么挑：拿本单画像（用户原话 + 配料单选中的卡/技能 + 标题）去比每份旧总结的画像；中文按 2 字切片、英文按整词，
          越少见越重（全部旧单都有的词不算线索），重合度排序取前 N 单；本单自己的总结不回灌。
   怎么摘：按岗位摘旧总结里对口的几节（见 ROLE_SECTIONS），逐节截断、总预算封顶。
   纪律：只读经验库；量不到就返回空——任务书里不出现空章节；任何异常都不阻塞派单。 */
import fs from 'node:fs';
import path from 'node:path';

/** 各岗位看旧总结的哪几节（五节模板序号：一事实 二结果 三调教要点 四建议回存 五缺口与未验证）；
    第四节带去向筛选——「→ 素材卡」是可复用参数（给做游戏的岗）、「→ 库缺口」给定需求的岗、「→ 岗位知识/产线改进」给优化策划；表外岗位不回灌 */
export const ROLE_SECTIONS = {
  analyst: [['二'], ['四', ['素材卡', '库缺口']], ['五']], planner: [['二'], ['三'], ['四', ['素材卡', '库缺口']], ['五']],
  replanner: [['三'], ['四', ['岗位知识', '产线', '库缺口']], ['五']], coder: [['三'], ['四', ['素材卡']], ['五']],
  modular1: [['三'], ['四', ['素材卡']]], modular2: [['三'], ['四', ['素材卡']]], modular3: [['三'], ['四', ['素材卡']]],
  artist: [['三'], ['四', ['素材卡']]], fx: [['三'], ['四', ['素材卡']]], audio: [['三'], ['四', ['素材卡']]], toolman: [['三'], ['四', ['素材卡']]],
};
const SECTION_NAMES = { 一: '事实', 二: '结果', 三: '调教要点', 四: '建议回存', 五: '缺口与未验证' };
const PER_SECTION = 500, PER_RUN = 1500, TOTAL = 3200, MAX_RUNS = 3;   /* 字数预算：回灌是加法，不能挤掉本职内容 */
const STOP = new Set(['游戏', '一个', '可以', '没有', '我们', '这个', '就是', '需要', '如果', '以及', '还是', '不是', '进行', '使用', '通过', '什么', '因为', '所以', '自己', '一样']);

const read = (p, n) => { try { return fs.readFileSync(p, 'utf8').slice(0, n || 1e9); } catch { return ''; } };

/** 词表：中文 2 字切片（权重 1）+ 英文/数字整词（权重 2，更具体，如 papercraft / platformer / canvas2d）→ Map(词 → 权重和) */
export function tokenize(text) {
  const m = new Map();
  const add = (t, w) => m.set(t, (m.get(t) || 0) + w);
  const s = String(text || '').toLowerCase();
  for (const w of s.match(/[a-z][a-z0-9_.-]+|[0-9]+px/g) || []) add('w:' + w, 2);
  for (const seg of s.split(/[^\u4e00-\u9fff]+/)) for (let i = 0; i + 1 < seg.length; i++) { const g = seg.slice(i, i + 2); if (!STOP.has(g)) add('c:' + g, 1); }
  return m;
}

/** 本单画像原文：标题/参数 + 用户原话（refs/*.md 各取开头）+ 配料单选中的卡与技能 + GDD 开头 */
export function profileText(ctx) {
  const parts = [ctx.meta.title || '', ctx.state.params.theme || '', ctx.state.params.difficulty || ''];
  try {
    const rd = path.join(ctx.wsOf('refs'));
    for (const f of fs.readdirSync(rd).filter((x) => /\.md$/i.test(x)).sort().slice(0, 6)) parts.push(read(path.join(rd, f), 800));
  } catch { /* 没有 refs */ }
  try {
    const pj = JSON.parse(fs.readFileSync(ctx.wsOf('docs/pick.json'), 'utf8'));
    for (const s of pj.skills || []) parts.push(typeof s === 'string' ? s : (s.name || s.id || ''));
    for (const s of pj.slots || []) { parts.push(s.aspect || s.slot || ''); for (const c of (s.candidates || []).slice(0, 2)) parts.push(c.label || c.id || c.folder || ''); }
  } catch { /* 没到配料步 */ }
  parts.push(read(ctx.wsOf('docs/gdd.md'), 900));
  return parts.filter(Boolean).join('\n');
}

/** 旧单画像原文：事实单的标题/输入/用过的卡与技能/缺口 + 总结开头 */
function pastText(facts, summary) {
  const lines = facts.split('\n').filter((l) => /^(title|template|difficulty):/.test(l) || /^\s{2,6}- /.test(l) || /^\s+(ref_game|ref_art|note):/.test(l));
  return [lines.join('\n'), summary.slice(0, 600)].join('\n');
}
function factsMeta(t) {
  const g = (k) => { const m = t.match(new RegExp('^' + k + ':\\s*(.*)$', 'm')); return m ? m[1].replace(/^"|"$/g, '').trim() : ''; };
  const mv = t.match(/\nflow:\n\s+version:\s*(.+)/);
  return { title: g('title'), verdict: g('verdict'), status: g('status'), version: mv ? mv[1].replace(/"/g, '').trim() : '' };
}

/** 把 总结.md 切成 { 一: 正文, 二: 正文, … }：只有二级标题开新节（按标题里的序号认，没写序号按节名认）；
    节内的更深小标题是内容——降成【方括号】，不冒充任务书章节（首版把三级小标题当成了新节，整节内容被吃掉） */
export function sectionsOf(md) {
  const secs = {};
  let cur = '';
  for (const line of String(md).split(/\r?\n/)) {
    const m = line.match(/^(#{2,6})\s*(.+)$/);
    if (m && m[1].length === 2) {
      const h = m[2];
      const byName = ['事实', '结果', '调教', '建议', '缺口'].findIndex((k) => h.includes(k));
      cur = (h.match(/[一二三四五]/) || [''])[0] || (byName >= 0 ? '一二三四五'[byName] : '');
      if (cur) secs[cur] = secs[cur] || [];
      continue;
    }
    if (cur) secs[cur].push(line);
  }
  const out = {};
  for (const [k, ls] of Object.entries(secs)) {
    const txt = ls.join('\n').replace(/^#{1,6}\s*(.+)$/gm, '【$1】').replace(/\n{3,}/g, '\n\n').trim();
    if (txt) out[k] = txt;
  }
  return out;
}

/** 第四节按去向筛子条目：以「→」开头的行开一组，后面的缩进行归它；只留去向命中的组，没写去向的自由行保留 */
export function pickGroups(text, keys) {
  const out = [];
  let keep = true;
  for (const line of String(text).split('\n')) {
    const m = line.match(/^\s*(?:[-*]\s*)?→\s*([^：:（(]+)/);
    if (m) keep = keys.some((k) => m[1].includes(k));
    if (keep) out.push(line);
  }
  return out.join('\n').replace(/\n{2,}/g, '\n').trim();
}

/** 经验库里可回灌的旧单（有总结、总结够长）；excludeRun=本单不回灌自己；新的排在前面 */
export function loadPast(root, appId, excludeRun) {
  const base = path.join(root, 'Develop/Experience', appId);
  let dirs = [];
  try { dirs = fs.readdirSync(base, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; }
  const out = [];
  for (const id of dirs) {
    if (id === excludeRun) continue;
    const summary = read(path.join(base, id, '总结.md'));
    if (summary.trim().length < 200) continue;
    const facts = read(path.join(base, id, '事实单.yaml'));
    out.push({ run: id, summary, sections: sectionsOf(summary), meta: factsMeta(facts), profile: tokenize(pastText(facts, summary)) });
  }
  return out.sort((a, b) => (a.run < b.run ? 1 : -1));
}

/** 回灌段（任务书行数组）；没有可用的旧总结返回 [] */
export function expBriefLines(ctx, step, opts = {}) {
  const want = ROLE_SECTIONS[step.bot];
  if (!want) return [];
  const past = loadPast(opts.root || ctx.ROOT, opts.appId || path.basename(ctx.APP || ''), ctx.state.run_id);
  if (!past.length) return [];
  const q = tokenize(profileText(ctx));
  const df = new Map();
  for (const p of past) for (const t of p.profile.keys()) df.set(t, (df.get(t) || 0) + 1);
  const rare = (t) => Math.log(1 + past.length / (df.get(t) || 1));            /* 越少见越重；只出现在这一单里的词不稀释 */
  let tot = 0;
  for (const [t, w] of q) tot += w * rare(t);
  const N = past.length;
  const universal = (t) => N >= 2 && (df.get(t) || 0) === N;                   /* 每一份旧单都有的词=泛词，不算线索 */
  const scored = [];
  for (const p of past) {
    let hit = 0, spec = 0;
    for (const [t, w] of q) if (p.profile.has(t)) { hit += w * rare(t); if (!universal(t)) spec++; }
    scored.push({ p, score: tot ? hit / tot : 0, spec });
  }
  /* 相关门槛三道：最像的那份要有绝对重合度；其余要与最像的同一量级（防偶然撞词）；至少 2 个非泛词对上 */
  const best = scored.reduce((a, s) => Math.max(a, s.score), 0);
  if (best < (opts.minScore == null ? 0.03 : opts.minScore)) return [];
  const rel = scored.filter((s) => s.score >= 0.25 * best && s.spec >= (opts.minSpec == null ? 2 : opts.minSpec))
    .sort((a, b) => b.score - a.score || (a.p.run < b.p.run ? 1 : -1)).slice(0, opts.maxRuns || MAX_RUNS);
  if (!rel.length) return [];
  const lines = ['## 同类游戏的踩坑记录（经验库自动回灌：来自以前的真实单，供参考——与本单任务书冲突时以任务书为准）'];
  let budget = opts.total || TOTAL;
  for (const { p } of rel) {
    if (budget <= 200) { lines.push('- （回灌预算用尽，其余旧单的总结在经验库 Develop/Experience/ 里，按需读）'); break; }
    const concl = p.meta.verdict === 'accept' ? '验收通过' : p.meta.verdict === 'reject' ? '验收驳回' : (p.meta.status ? '状态 ' + p.meta.status : '结论未记');
    const head = '### ' + p.run + '《' + (p.meta.title || '未命名') + '》（流程 ' + (p.meta.version || '?') + ' · ' + concl + '）';
    let used = head.length, ran = false;
    const body = [];
    for (const [n, groups] of want) {
      let t = p.sections[n];
      if (!t) continue;
      if (groups) { t = pickGroups(t, groups); if (t.length < 10) continue; }
      const cap = Math.min(PER_SECTION, PER_RUN - used, budget - used - 60);
      if (cap < 60) break;
      const s = t.length > cap ? t.slice(0, cap).replace(/\s+$/, '') + '…（后有省略）' : t;
      body.push('> **' + SECTION_NAMES[n] + '**', ...s.split('\n').map((l) => '> ' + l));
      used += s.length; ran = true;
    }
    if (!ran) continue;
    lines.push(head, ...body, '');
    budget -= used;
  }
  return lines.length > 1 ? lines : [];
}
