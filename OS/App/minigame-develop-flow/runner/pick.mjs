/* 配料（v1.2.0 · 2026-11-23 厂长拍板「配料留字据」）：GDD「取自」列解析 + 定案卡全文配发。
   链路：素材卡管理员（板载 pickman）对着契约逐槽查架出候选单 docs/pick.md → 策划官定案，
   把卡 id 写进 GDD 条目分配表「取自」列 → 本模块按岗把定案卡的全文配发进任务书（各岗不必自己翻 100+ 张的目录）。
   取自列写法：卡 id（多张用 + 分隔）；无卡写 内置 / 参考 / 自创 之一。
   策划官没写这一列时回落配料候选单的首选（标「候选」）——留痕不骗人：是定案还是回落，任务书里写明。 */
import fs from 'node:fs';
import path from 'node:path';
import { scanProjectCards } from './cards.mjs';

/** 各岗领哪些主类型的卡（卡 major/type；其余类型不配发给本岗） */
export const ROLE_MAJORS = {
  artist: ['画面资产', 'UI'],
  fx: ['特效'],
  audio: ['音频'],
  coder: ['代码框架', '玩法', '世界内容', 'UI'],
};
/** 全文预算：单卡 ≤2200 字、单份任务书 ≤7000 字（token 纪律：配发是加法，不能比原来 109 行目录贵太多） */
const PER_CARD = 2200, PER_BRIEF = 7000;

/** 把 md 里的表格全部切出来：[{ header: [格…], rows: [[格…]…] }] */
export function tablesOf(txt) {
  const out = [];
  let cur = null;
  for (const line of String(txt || '').split(/\r?\n/)) {
    if (!/^\s*\|.*\|\s*$/.test(line)) { cur = null; continue; }   /* 表格中断 */
    if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue;               /* 分隔行：跳过但不中断（首版在此重置了表头→读不到取自列） */
    const cells = line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((s) => s.trim());
    if (!cur) { cur = { header: cells, rows: [] }; out.push(cur); } else cur.rows.push(cells);
  }
  return out;
}

/** GDD 条目分配表的「取自」列 → [{ token, slot, entry }]；没有这一列返回 found:false */
export function parseGddPicks(txt) {
  for (const t of tablesOf(txt)) {
    const ci = t.header.findIndex((h) => /取自/.test(h));
    if (ci < 0) continue;
    const mi = t.header.findIndex((h) => /素材槽|分类型/.test(h));
    const picks = [];
    for (const r of t.rows) {
      for (const token of String(r[ci] || '').replace(/`/g, '').split(/[\s+＋、,，;；|]+/).map((s) => s.trim()).filter(Boolean)) {
        picks.push({ token, slot: mi >= 0 ? (r[mi] || '') : '', entry: r[0] || '' });
      }
    }
    return { found: true, picks };
  }
  return { found: false, picks: [] };
}

/** 本岗应得的卡：[{ card, slot, via }]——via='取自'（策划官定案）| '候选'（回落配料候选单首选） */
export function resolvePicks(ctx, bot) {
  const majors = ROLE_MAJORS[bot] || [];
  if (!majors.length) return { found: false, cards: [] };
  const lib = path.join(ctx.ROOT, 'Develop/Resource/AssetLib');
  const cards = fs.existsSync(lib) ? scanProjectCards(lib) : [];
  const byKey = new Map();
  for (const c of cards) {
    const mj = c.major || c.type || '';
    if (!majors.includes(mj)) continue;
    if (c.id) byKey.set(String(c.id).trim(), c);
    if (c.folder) { byKey.set(c.folder, c); byKey.set(c.name || c.folder, c); }
  }
  const byPath = (p) => cards.find((c) => c.path === p || c.path.endsWith('/' + p.replace(/^\.\//, '')));
  const pickOf = (token) => byKey.get(token) || (token.includes('/') ? byKey.get(token.split('/').filter(Boolean).pop()) : undefined)
    || (token.endsWith('.md') ? byPath(token) : undefined);

  let gdd = '';
  try { gdd = fs.readFileSync(ctx.wsOf('docs/gdd.md'), 'utf8'); } catch { /* 无 GDD（旧 Run/未到策划） */ }
  const p = parseGddPicks(gdd);
  const out = [];
  const seen = new Set();
  if (p.found) {
    for (const k of p.picks) {
      const c = pickOf(k.token);
      if (c && !seen.has(c.path)) { seen.add(c.path); out.push({ card: c, slot: k.slot, entry: k.entry, via: '取自' }); }
    }
    return { found: true, cards: out };
  }
  /* 回落：配料候选单里本岗类型的首选（仅真候选，缺口槽的同类型兜底不算） */
  try {
    const pj = JSON.parse(fs.readFileSync(ctx.wsOf('docs/pick.json'), 'utf8'));
    for (const s of pj.slots || []) {
      if (s.gap) continue;
      const c0 = (s.candidates || [])[0];
      if (!c0 || c0.score < 0.2) continue;
      const c = byKey.get(c0.label || c0.id) || byKey.get(c0.folder) || byPath(c0.truth || '');
      if (!c || seen.has(c.path)) continue;
      if (!majors.includes(c.major || c.type || '')) continue;   /* 回落也只发本岗类型的卡（首版漏了这道：玩法卡发给了美术官） */
      seen.add(c.path); out.push({ card: c, slot: s.aspect, entry: s.aspect, via: '候选' });
      if (out.length >= 4) break;
    }
  } catch { /* 无候选单 */ }
  return { found: false, cards: out };
}

/** 配发段（任务书行数组）；没卡返回 [] */
export function pickBriefLines(ctx, bot) {
  const r = resolvePicks(ctx, bot);
  if (!r.cards.length) return [];
  const lines = ['## 取用卡全文（' + (r.found
    ? '策划官在 GDD「取自」列定案的卡——按卡参数执行；偏离要在交付说明写理由'
    : '策划官未填「取自」列——以下是配料候选单的首选，属**候选**：合用就按它做，不合用在交付说明里写明弃用') + '）'];
  let budget = PER_BRIEF;
  for (const { card, slot, entry, via } of r.cards) {
    if (budget <= 0) { lines.push('- （全文预算用尽，其余卡见「素材卡索引」自行打开）'); break; }
    let body = '';
    try { body = fs.readFileSync(card.path, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---/, '').trim(); } catch { /* 读不到就只给路径 */ }
    /* 卡正文自带 ## 小节——降两级挂到本卡的 ### 标题下，否则会在任务书里冒充平级章节 */
    body = body.replace(/^(#{1,4})\s/gm, (m, h) => '#'.repeat(h.length + 2) + ' ').slice(0, Math.min(PER_CARD, budget));
    budget -= body.length;
    const name = card.id || card.folder || card.name || path.basename(card.path);
    lines.push('### ' + name + '（' + (card.major || card.type || '?') + ' · ' + (card.status || 'candidate') + ' · ' + via + ' · 用在：' + (entry || slot || '—') + '）');
    if (body) lines.push(body, '');
    else lines.push('（读不到卡文件：' + card.path + '）', '');
  }
  lines.push('');
  return lines;
}
