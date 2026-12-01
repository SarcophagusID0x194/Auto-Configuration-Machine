/* 界面稿机检（2026-11-27 二期B · 界面专项 v2；2026-11-28 v3 硬闸修复——审查记录遗留项全部收口）：
   docs/ui/ 的 SVG 契约校验 + ui.json 汇出。
   契约（厂长 11-22「UI 画面一律 SVG + 逐元素标注」+ LGUI 三态教训 + 还原度六维）：
   - 每页一张 <page>.svg + flow.svg（页面与跳转关系图）+ anatomy.md（六维解剖——「待填」=骨架未设计=硬问题）
   - 每个组件包在 <g data-id="…" data-name="…" data-kind="…" data-parent="…" data-states="…" data-action="…" data-source="…">
   - 词表：可交互=button/toggle/touch/choice（必 pressed；toggle/choice 加 selected）；静态=panel/text/bar/sprite/row/col/page；
     词表外的 kind 按可交互对待（防拼错漏检）
   - 「写了必须画」：声称 pressed 的组件，页面里必须有 data-state="pressed" 状态画面层
   - 跳转：按元素解析 {from,to,trigger}，起、终点都必须是存在的页面文件（治「ghost 页永远存在」）
   机检只守底线；配得像不像由对照环（score.json 五维分）与验收驳回判断。
   零依赖：正则解析 data-* 属性（SVG 由板载骨架或 AI 生成，形状可控）。 */
import fs from 'node:fs';
import path from 'node:path';

const INTERACTIVE = new Set(['button', 'toggle', 'touch', 'choice']);
const INTERACTIVE_SELECTED = new Set(['toggle', 'choice']);
const NON_INTERACTIVE = new Set(['panel', 'text', 'bar', 'sprite', 'row', 'col', 'page']);

/** 解析一张 SVG：组件清单（带原始标签供 data-maxlen/data-fontsize/data-w 估溢出）+ 跳转边（按元素配对）+ 色值 */
export function parseUiSvg(text) {
  const out = { components: [], edges: [], colors: [] };
  for (const m of String(text).matchAll(/<(path|line|polyline|rect|circle|g)\b[^>]*>/g)) {
    const tag = m[0];
    const attr = (k) => { const a = tag.match(new RegExp('data-' + k + '="([^"]*)"')); return a ? a[1].trim() : ''; };
    if (tag.startsWith('<g')) {
      const a = (k) => { const x = tag.match(new RegExp('data-' + k + '="([^"]*)"')); return x ? x[1].trim() : ''; };
      if (a('id')) out.components.push({ id: a('id'), name: a('name'), kind: a('kind') || 'panel', parent: a('parent'), states: a('states').split(/[|,，]/).map((s) => s.trim()).filter(Boolean), action: a('action'), source: a('source'), raw: tag });
    }
    const from = attr('from'), to = attr('to');
    if (from || to) out.edges.push({ from, to, trigger: attr('trigger') });
  }
  out.endpoints = out.edges.flatMap((e) => [e.from, e.to].filter(Boolean));   /* 兼容旧形状 */
  for (const m of String(text).matchAll(/#[0-9a-fA-F]{6}\b/g)) out.colors.push(m[0].toLowerCase());
  return out;
}

/** 全量审计：{ ok, problems[]（硬）, warnings[]（软）, pages[], components[], edges[], endpoints[], stateMissing, overflowChecked } */
export function uiAudit(ws) {
  const problems = [], warnings = [], pages = [], components = [], edges = [], colorUse = new Map();
  const pageTexts = new Map();
  const dir = path.join(ws, 'docs', 'ui');
  let flowText = null;
  try {
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.svg')) continue;
      if (f === 'flow.svg') { flowText = fs.readFileSync(path.join(dir, f), 'utf8'); continue; }
      pages.push(f.replace(/\.svg$/, ''));
      pageTexts.set(f.replace(/\.svg$/, ''), fs.readFileSync(path.join(dir, f), 'utf8'));
    }
  } catch { problems.push('docs/ui/ 不存在（界面稿没交——契约 out 是 docs/ui/）'); }
  if (!pages.length) problems.push('docs/ui/ 无页面 SVG（每页一张，HUD 也是一页）');
  if (!flowText) problems.push('docs/ui/flow.svg 缺（页面与跳转关系图——箭头带 data-from/data-to/data-trigger）');
  /* anatomy（六维解剖单）= 契约交付件；「待填」是板载骨架的未完成标记——写实设计必须消掉（读不出写「缺口（原因）」） */
  let anatomyText = null;
  try { anatomyText = fs.readFileSync(path.join(dir, 'anatomy.md'), 'utf8'); }
  catch { if (pages.length) problems.push('docs/ui/anatomy.md 缺（六维解剖单——画风/比例/布局/动画/节奏/状态逐项带出处）'); }
  if (anatomyText) {
    const todo = (anatomyText.match(/待填/g) || []).length;
    if (todo >= 3) problems.push('界面稿是未设计的板载骨架（anatomy.md 有 ' + todo + ' 处「待填」）——界面设计师按六维写实解剖与图纸后再交（绑管家引擎重跑本步）；读不出的维度写「缺口（原因）」，不要写「待填」');
  }
  for (const p of pages) {
    const raw = pageTexts.get(p) || '';
    let parsed;
    try { parsed = parseUiSvg(raw); } catch (e) { problems.push('页面 ' + p + '.svg 读不了：' + String(e.message || e).slice(0, 60)); continue; }
    if (!parsed.components.length) problems.push('页面 ' + p + '.svg 没有任何带 data-id 的组件（逐元素标注是契约——元素名：作用）');
    const drawn = new Set([...raw.matchAll(/data-state="([^"]+)"/g)].map((x) => x[1].trim()));
    const interactive = [];
    for (const c of parsed.components) {
      const dup = components.find((x) => x.id === c.id);
      if (dup) problems.push('组件 id 重复：' + c.id + '（' + dup.page + ' 与 ' + p + '）');
      const item = { ...c, page: p };
      components.push(item);
      const known = INTERACTIVE.has(c.kind) || NON_INTERACTIVE.has(c.kind);
      const isInteractive = !NON_INTERACTIVE.has(c.kind);   /* 词表外按可交互对待——拼错 kind 不再漏检 */
      if (!known) warnings.push('组件 ' + c.id + ' 的 kind "' + c.kind + '" 不在词表（可交互：button/toggle/touch/choice；静态：panel/text/bar/sprite/row/col/page）——已按可交互对待，若它是静态件请改用词表词');
      if (isInteractive) {
        interactive.push(c);
        if (!c.states.includes('pressed')) problems.push('可交互组件 ' + c.id + '（' + c.kind + '）缺按下态 pressed（LGUI 教训：丢反馈件=丢手感）');
        else if (!drawn.has('pressed')) problems.push('组件 ' + c.id + ' 声称 pressed 态但页面里没有任何 data-state="pressed" 的状态画面层（写了必须画）');
        if (INTERACTIVE_SELECTED.has(c.kind)) {
          if (!c.states.includes('selected')) problems.push('可切换组件 ' + c.id + '（' + c.kind + '）缺选中态 selected');
          else if (!drawn.has('selected')) warnings.push('组件 ' + c.id + ' 声称 selected 但未见 data-state="selected" 画面层');
        }
        if (!c.states.includes('normal') && !c.states.includes('disabled')) warnings.push('组件 ' + c.id + ' 只标了 pressed——补 normal 与（可用的）disabled');
        if (c.states.includes('disabled') && !drawn.has('disabled')) warnings.push('组件 ' + c.id + ' 声称 disabled 但未见 data-state="disabled" 画面层');
      }
      if (!c.source) warnings.push('组件 ' + c.id + ' 没写 data-source（出处：锚图/参考工程文件/假设）');
    }
    if (!interactive.length && !/^hud/i.test(p)) warnings.push('页面 ' + p + '.svg 没有任何可交互组件（按钮/开关全漏画？文件名 hud 开头=HUD 页豁免）');
    edges.push(...parsed.edges);
    for (const c of parsed.colors) colorUse.set(c, 1 + (colorUse.get(c) || 0));
  }
  /* flow.svg 的跳转边：按元素解析（属性顺序无关），起、终点都对页面文件名单验 */
  const flowParsed = flowText ? parseUiSvg(flowText) : { edges: [], colors: [], endpoints: [] };
  edges.push(...flowParsed.edges);
  const pageSet = new Set(pages);
  for (const e of edges) {
    if (e.to && !pageSet.has(e.to)) problems.push('跳转终点不是存在的页面：' + e.to + '（flow.svg' + (e.trigger ? ' · 触发 ' + e.trigger : '') + '）');
    if (e.from && !pageSet.has(e.from)) problems.push('跳转起点不是存在的页面：' + e.from + '（flow.svg）');
  }
  for (const c of flowParsed.colors) colorUse.set(c, 1 + (colorUse.get(c) || 0));
  /* scene-map 对账（软）：规划过的 UI 节点应出现在界面稿 */
  try {
    const sm = JSON.parse(fs.readFileSync(path.join(ws, 'docs', 'scene-map.json'), 'utf8'));
    const uiIds = (sm.nodes || []).filter((n) => n.group === 'UI').map((n) => n.id);
    const have = new Set(components.map((c) => c.id));
    const gone = uiIds.filter((id) => !have.has(id));
    if (gone.length) warnings.push('scene-map 规划的 UI 节点不在界面稿：' + gone.join('、'));
  } catch { /* 无 scene-map（老单）不追 */ }
  /* 色板对账（软）：spec.json 有色板时，稿外用色点名 */
  try {
    const spec = JSON.parse(fs.readFileSync(path.join(ws, 'docs', 'spec.json'), 'utf8'));
    const pal = new Set((spec.palette || []).map((x) => String(x.hex || x).toLowerCase()));
    if (pal.size) {
      const out = [...colorUse.keys()].filter((c) => !pal.has(c));
      if (out.length) warnings.push('界面稿用色不在 spec 色板（' + out.length + ' 种）：' + out.slice(0, 6).join('、'));
    }
  } catch { /* 无 spec.json（二期A 未跑）不追 */ }
  /* 页面级状态清单（threejs-game-ui-designer 七态法，软项） */
  const STATE_PAGES = [['pause', '暂停'], ['result|over|win', '结算/胜利'], ['fail|lose|dead', '失败/重试'], ['loading', '加载'], ['settings', '设置']];
  const pageBlob = pages.join('|').toLowerCase();
  const compBlob = components.map((c) => (c.id + ' ' + (c.name || '') + ' ' + c.states.join('|')).toLowerCase());
  const missingStates = [];
  for (const [re, label] of STATE_PAGES) {
    const hit = new RegExp('(^|\\|)' + re, 'i').test(pageBlob) || compBlob.some((b) => new RegExp(re).test(b));
    if (!hit) missingStates.push(label);
  }
  if (missingStates.length) warnings.push('页面状态缺稿（threejs-game-ui-designer 七态法）：' + missingStates.join('、') + '——同名页面稿或组件 data-states 标注其一即可；本单用不到的状态可如实忽略');
  /* 文字按最长值算溢出（软项） + 触控热区底线（软项） */
  let overflowChecked = 0;
  for (const c of components) {
    const tag = c.raw || '';
    const ml = tag.match(/data-maxlen="(\d+)"/), fsz = tag.match(/data-fontsize="(\d+)"/), w2 = tag.match(/data-w="(\d+(?:\.\d+)?)"/);
    if (ml && fsz && w2) {
      overflowChecked++;
      const need = Number(ml[1]) * Number(fsz[1]);
      if (need > Number(w2[1])) warnings.push('文字可能溢出：' + c.id + '（最长 ' + ml[1] + ' 字 × 字号 ' + fsz[1] + ' ≈ ' + need + 'px > 宽 ' + w2[1] + 'px——加大宽度或缩字号/截断）');
    }
    if (INTERACTIVE.has(c.kind) && w2 && Number(w2[1]) < 44) warnings.push('触控热区偏小：' + c.id + '（宽 ' + w2[1] + 'px < 44px 底线——iOS 44pt / Android 48dp；放大热区或加透明热区层）');
  }
  return { ok: !problems.length, problems, warnings, pages, components, edges, endpoints: edges.flatMap((e) => [e.from, e.to].filter(Boolean)), stateMissing: missingStates, overflowChecked };
}

/** 从 SVG 标注汇出 docs/ui/ui.json（板载生成——不让 AI 手写第二份，避免两张嘴）；transitions=结构化边 */
export function deriveUiJson(ws) {
  const a = uiAudit(ws);
  const out = {
    generatedAt: new Date().toISOString(),
    pages: a.pages,
    components: a.components.map((c) => ({ id: c.id, name: c.name, kind: c.kind, parent: c.parent, page: c.page, states: c.states, action: c.action, source: c.source })),
    transitions: a.edges,
    audit: { ok: a.ok, problems: a.problems, warnings: a.warnings },
  };
  const dir = path.join(ws, 'docs', 'ui');
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, 'ui.json');
  fs.writeFileSync(dest, JSON.stringify(out, null, 1) + '\n');
  return dest;
}
