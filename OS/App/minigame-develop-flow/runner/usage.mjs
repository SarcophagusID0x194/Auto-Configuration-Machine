/* 用法账（v1.2.0 · 2026-11-23 厂长拍板「找卡留字据」）：这一单用了哪些卡/技能、花了多少 token——记进 Run 账本 state.usage。
   三个来源分开记，账本里能看出「岗位说用了」和「产物里真有」是不是一回事：
     ① 岗位自报（self）：交付说明末行「用法：卡=[…] 技能=[…]」——AI 自己写的，reported 标明报没报
     ② 产物字据（evidence）：GDD 条目分配表「取自」列 + 各 manifest 的 source/origin——机器可查，不信嘴
     ③ token（tokens）：管家用量账本（见 tokenUsage）
   verified 晋升不在这里做——账本只出候选（final.cards），晋升仍由厂长在资源库侧点头。 */
import fs from 'node:fs';
import path from 'node:path';
import { ev, save } from './ledger.mjs';
import { scanProjectCards } from './cards.mjs';
import { parseGddPicks } from './pick.mjs';

const list = (s) => String(s || '').split(/[,，、\s]+/).map((x) => x.trim().replace(/^["'`]+|["'`]+$/g, '')).filter(Boolean);

/** 交付说明里的用法行 → { cards:[], skills:[] }；没写返回 null */
export function parseUsageLine(txt) {
  const m = String(txt || '').match(/用法\s*[：:]\s*卡\s*=\s*\[([^\]]*)\][\s\S]{0,40}?技能\s*=\s*\[([^\]]*)\]/);
  return m ? { cards: list(m[1]), skills: list(m[2]) } : null;
}

const bump = (m, k, v) => { m[k] = m[k] || []; if (!m[k].includes(v)) m[k].push(v); return m; };

/** 一步收工：记该岗自报（没报也记一笔 reported:false——不报不算过） */
export function recordUsage(ctx, stepId, replyText) {
  const u = ctx.state.usage = ctx.state.usage || { steps: {}, self: { cards: {}, skills: {} }, evidence: { cards: {}, skills: {} } };
  u.self = u.self || { cards: {}, skills: {} };
  const p = parseUsageLine(replyText);
  const prev = u.steps[stepId] || {};
  u.steps[stepId] = { attempts: (prev.attempts || 0) + 1, reported: !!p, cards: p ? p.cards : (prev.cards || []), skills: p ? p.skills : (prev.skills || []) };
  for (const c of (p ? p.cards : [])) u.self.cards[c] = (u.self.cards[c] || 0) + 1;
  for (const s of (p ? p.skills : [])) u.self.skills[s] = (u.self.skills[s] || 0) + 1;
}

/** 产物字据：GDD「取自」列 + manifest 来源 → evidence.cards = { 卡id: [出处…] }；返回认得出的卡数 */
export function collectEvidence(ctx) {
  const u = ctx.state.usage = ctx.state.usage || { steps: {}, self: { cards: {}, skills: {} }, evidence: { cards: {}, skills: {} } };
  u.evidence = { cards: {}, skills: {} };
  u.gaps = [];
  const lib = path.join(ctx.ROOT, 'Develop/Resource/AssetLib');
  const cards = fs.existsSync(lib) ? scanProjectCards(lib, { includeTool: true }) : [];
  const byKey = new Map();
  for (const c of cards) {
    const k = c.id || c.folder || c.name;
    if (k) byKey.set(String(k).trim(), c);
    if (c.folder) byKey.set(c.folder, c);
  }
  const read = (p) => { try { return fs.readFileSync(ctx.wsOf(p), 'utf8'); } catch { return null; } };
  const isFree = (t) => /^(内置|参考|自创|原型|—|-|无|原资源|素材库)$/.test(t);

  /* ① GDD 取自列 */
  let gdd = read('docs/gdd.md');
  if (!gdd) { try { gdd = fs.readFileSync(ctx.S('stages/plan/work/docs/gdd.md'), 'utf8'); } catch { /* 旧布局也没有 */ } }
  const p = gdd ? parseGddPicks(gdd) : { found: false, picks: [] };
  u.gdd_pick_column = p.found;
  if (p.found) {
    for (const k of p.picks) {
      const c = byKey.get(k.token);
      if (c) bump(u.evidence.cards, c.id || c.folder, 'gdd:取自');
      else if (isFree(k.token) && k.token === '自创') u.gaps.push({ where: 'gdd:取自', entry: k.entry, slot: k.slot, note: '策划官标「自创」——库里没配上的槽' });
    }
  }
  /* ② 配料候选单的缺口槽 */
  try {
    const pj = JSON.parse(read('docs/pick.json') || 'null');
    for (const n of (pj && pj.gaps) || []) {
      const s = (pj.slots || []).find((x) => x.n === n);
      if (s) u.gaps.push({ where: 'pick', entry: s.aspect, slot: s.major + '/' + s.sub, note: '查架无卡可配' });
    }
  } catch { /* 无候选单 */ }
  /* ③ manifest：source=recipe/library 时 origin 是卡 id */
  for (const [rel, tag] of [['assets/manifest.json', 'manifest:art'], ['assets/fx-manifest.json', 'manifest:fx'], ['assets/audio-manifest.json', 'manifest:audio'], ['assets/tool-manifest.json', 'manifest:tool']]) {
    try {
      const m = JSON.parse(read(rel)) || JSON.parse(read('assets/tool/manifest.json'));   /* 工具师清单两处都认（同 steps.mjs toolManifestOk）；别的 tag 第二处读不到=null */
      for (const a of (m && m.assets) || []) {
        if (!a || !a.origin) continue;
        for (const t of [...list(a.origin), ...list(a.card)]) { const c = byKey.get(t); if (c) bump(u.evidence.cards, c.id || c.folder, tag); }
      }
    } catch { /* 该 manifest 不存在 */ }
  }
  return Object.keys(u.evidence.cards).length;
}

/** 汇总（到人工验收闸 / 发布时各算一次）：final=字据 ∪ 自报；写一条事件留痕 */
export function finalizeUsage(ctx) {
  const u = ctx.state.usage = ctx.state.usage || { steps: {}, self: { cards: {}, skills: {} }, evidence: { cards: {}, skills: {} } };
  collectEvidence(ctx);
  const cards = [...new Set([...Object.keys(u.evidence.cards), ...Object.keys(u.self.cards)])].sort();
  const skills = [...new Set(Object.keys(u.self.skills))].sort();
  const onlySelf = cards.filter((c) => !u.evidence.cards[c]);
  u.final = { cards, skills, only_self: onlySelf, gaps: u.gaps || [], at: new Date().toISOString(), verdict: ctx.state.verdict || null };
  const unreported = Object.entries(u.steps).filter(([, s]) => !s.reported).map(([k]) => k);
  const tk = u.tokens && u.tokens.available ? ' · token ' + (u.tokens.total.input + u.tokens.total.output) : '';
  const note = '用法账汇总：卡 ' + cards.length + ' 张（字据 ' + Object.keys(u.evidence.cards).length + ' · 仅自报 ' + onlySelf.length + '）· 技能 ' + skills.length + ' 项 · 缺口 ' + (u.gaps || []).length + ' 槽' + (unreported.length ? ' · 未报用法岗 ' + unreported.join('/') : '') + tk;
  ev(ctx, { kind: 'note', text: note });
  save(ctx);
  return u.final;
}

/** 任务书字数（输入侧的确定量）：每步开单时记——token 拿不到时，这是唯一量得出的输入规模 */
export function noteBrief(ctx, stepId, brief) {
  const u = ctx.state.usage = ctx.state.usage || { steps: {}, self: { cards: {}, skills: {} }, evidence: { cards: {}, skills: {} } };
  u.brief_chars = u.brief_chars || {};
  u.brief_chars[stepId] = String(brief || '').length;
}

/** 管家账本：按 Run 号认领痕迹（任务书首行带「Run：RUN-xxx」）→ 逐步汇总 回合/步数/工具调用/时长。
 *  实情（2026-11-23 查账）：管家对本机大脑（deepseekAgent 驱动）拿不到 token——账本行 input/output=0、usageStatus=unavailable，
 *  月账本 118 行 0 行有数。所以这里记的是「工作量计数」，不是 token；哪天供应商报数了 input/output 自然有值（available=true）。
 *  只读 GET /api/usage/traces（管家 8799，日粒度范围，每页 ≤100）。管家不可达=记原因，不阻塞产线。 */
export async function attachButlerUsage(ctx) {
  const u = ctx.state.usage = ctx.state.usage || { steps: {}, self: { cards: {}, skills: {} }, evidence: { cards: {}, skills: {} } };
  const run = String(ctx.state.run_id || '');
  const port = Number(process.env.OMB_PORT || process.env.OGB_PORT || 8799);
  const day = (d) => d.toISOString().slice(0, 10);
  const from = ctx.state.started_at ? new Date(ctx.state.started_at) : new Date(Date.now() - 7 * 86400000);
  if (!(from instanceof Date) || isNaN(from)) { u.tokens = { available: false, reason: 'Run 无 started_at' }; return u.tokens; }
  try {
    const base = 'http://127.0.0.1:' + port + '/api/usage/traces?from=' + day(from) + '&to=' + day(new Date()) + '&limit=100&offset=';
    const roots = [];
    for (let offset = 0; offset < 3000; offset += 100) {
      const res = await fetch(base + offset, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error('usage/traces HTTP ' + res.status);
      const j = await res.json();
      roots.push(...(j.roots || []));
      if ((j.roots || []).length < 100) break;
    }
    const mine = roots.filter((r) => run && String(r.title || '').includes(run));
    const nameToId = Object.fromEntries(ctx.flow.steps.map((s) => [s.name, s.id]));
    const by = {};
    const bumpStep = (key, r) => {
      const b = by[key] = by[key] || { traces: 0, steps: 0, tools: 0, errors: 0, durationMs: 0, input: 0, output: 0 };
      b.traces++; b.steps += r.steps || 0; b.tools += r.tools || 0; b.errors += r.errors || 0; b.durationMs += r.durationMs || 0;
      b.input += r.input || 0; b.output += r.output || 0;
    };
    for (const r of mine) {
      const t = String(r.title || '');
      const m = t.match(/任务书 · ([^（(]+)/);
      if (m && nameToId[m[1].trim()]) bumpStep(nameToId[m[1].trim()], r);
      else if (/调改工/.test(t)) bumpStep('调改台', r);
      else bumpStep('其他', r);
    }
    const total = Object.values(by).reduce((a, b) => ({ traces: a.traces + b.traces, steps: a.steps + b.steps, tools: a.tools + b.tools, errors: a.errors + b.errors, durationMs: a.durationMs + b.durationMs, input: a.input + b.input, output: a.output + b.output }),
      { traces: 0, steps: 0, tools: 0, errors: 0, durationMs: 0, input: 0, output: 0 });
    const tokens = total.input + total.output;
    u.tokens = {
      available: tokens > 0, usage_status: mine.length ? (mine[mine.length - 1].usageStatus || 'unknown') : 'no-traces',
      fetched_at: new Date().toISOString(), window: [day(from), day(new Date())], by, total,
      brief_chars: Object.values(u.brief_chars || {}).reduce((a, b) => a + b, 0),
      note: tokens > 0 ? '' : '管家账本对本机大脑拿不到 token 数（账本标 unavailable）——这里只有工作量计数；任务书字数见 brief_chars',
    };
  } catch (e) {
    u.tokens = { ...(u.tokens || {}), available: false, error: String(e?.message || e) };
  }
  const t = u.tokens.total;
  ev(ctx, { kind: 'note', text: t
    ? '管家账本：' + t.traces + ' 回合 · 模型步数 ' + t.steps + ' · 工具调用 ' + t.tools + ' · 耗时 ' + Math.round(t.durationMs / 60000) + ' 分' + (u.tokens.available ? '' : '（token 拿不到：管家账本对本机大脑不报数）')
    : '管家账本：未认领到本 Run 的痕迹（' + (u.tokens.error || u.tokens.reason || u.tokens.usage_status) + '）' });
  save(ctx);
  return u.tokens;
}
