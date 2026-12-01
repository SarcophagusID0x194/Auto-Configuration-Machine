import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/* 契约真源加载器（2026-11-27 一期）：contracts/contract.yaml 的单一读取口——
   brief.mjs 生成契约行、steps.mjs 验收校验、下游引用，三处共用这一份数据（018「三张嘴」漂移的根治件）。
   解析沿用 flow.yaml 轻解析器的行格式：段名行 + 「- { k: v, ... }」单行内联映射（值内英文逗号若后跟「键名:」会被误切，
   故样例 JSON 必须带引号键——引号开头的值不会被切分器命中）。 */

const HERE = path.dirname(fileURLToPath(import.meta.url));           /* runner/ */
const CONTRACTS_PATH = path.join(HERE, '..', 'contracts', 'contract.yaml');

let cache = null;

export function loadContracts(force = false) {
  if (cache && !force) return cache;
  const byId = {};
  let cur = null;
  try {
    const text = fs.readFileSync(CONTRACTS_PATH, 'utf8');
    for (const line of String(text).split(/\r?\n/)) {
      if (/^\s*#/.test(line)) continue;
      const km = line.match(/^([\w-]+):\s*$/);
      if (km && !line.startsWith(' ')) { cur = km[1] === 'contracts' ? km[1] : null; continue; }
      const im = cur && line.match(/^\s*-\s*\{(.*)\}\s*$/);
      if (im) {
        const item = {};
        for (const kv of im[1].split(/,(?=\s*[\w-]+\s*:)/)) {
          const p = kv.trim().match(/^([\w-]+)\s*:\s*(.*)$/);
          if (p) item[p[1]] = p[2].trim().replace(/^['"]|['"]$/g, '');
        }
        if (item.id) byId[item.id] = item;
      }
    }
  } catch { /* 契约文件缺失=byId 空：调用方须退回旧硬编码并留痕（见 steps.mjs 各调用点），不得静默当没这回事 */ }
  cache = byId;
  return byId;
}

export function getContract(id) { return loadContracts()[id] || null; }

/* 金样例（2026-11-27 B 组第一刀）：contracts/golden-examples.md 按 id 取节——brief 里给「照这个写」的真实对照。
   maxLines 截断防膨胀（样例要短）。缺节=返回 null（调用方不加金样例行，不阻塞） */
export function golden(id, maxLines = 14) {
  try {
    const text = fs.readFileSync(path.join(HERE, '..', 'contracts', 'golden-examples.md'), 'utf8');
    const m = text.match(new RegExp('## ' + id + '\\n([\\s\\S]*?)(?=\\n## |$)'));
    if (!m) return null;
    const lines = m[1].trim().split('\n');
    return lines.length > maxLines ? lines.slice(0, maxLines).join('\n') + '\n…' : m[1].trim();
  } catch { return null; }
}

/* 「a|b|c」多值字段拆分（剥掉 yaml 数组的外括号） */
export function listPaths(spec) { return String(spec || '').replace(/^\[|\]$/g, '').split('|').map((s) => s.trim()).filter(Boolean); }

/* 契约驱动校验：给 step 的 manifest 族交付做「路径×顶层键×逐件必填」三查。
   返回 null=契约真源缺失（调用方退回旧硬编码）；true/false=契约判定 */
export function manifestCheck(ctx, id) {
  const c = getContract(id);
  if (!c || c.kind !== 'manifest') return null;
  for (const rel of listPaths(c.path)) {
    let m = null;
    try { m = JSON.parse(fs.readFileSync(ctx.wsOf(rel), 'utf8')); } catch { continue; }   /* 该路径没交/坏 → 试下一候选路径 */
    const list = listPaths(c.topKeys).map((k) => (Array.isArray(m[k]) ? m[k] : null)).find(Boolean) || [];
    const req = listPaths(c.required);
    if (list.length > 0 && list.every((a) => a && req.every((k) => a[k]))) return true;
  }
  return false;
}

/* 契约驱动缺件人话（诚实三分：没交=给样例；顶层键不对=指出实际键；逐件缺=点名）——没契约时返回 null */
export function manifestWhy(ctx, id) {
  const c = getContract(id);
  if (!c || c.kind !== 'manifest') return null;
  const paths = listPaths(c.path);
  const rel = paths[0];
  let m = null;
  for (const p of paths) { try { m = JSON.parse(fs.readFileSync(ctx.wsOf(p), 'utf8')); break; } catch { /* 试下一路径 */ } }
  const topKeys = listPaths(c.topKeys).join(' 或 ');
  const reqArr = listPaths(c.required);
  const req = reqArr.join('+');
  const rec = listPaths(c.recommended).join('+');
  if (!m) return '`' + rel + '`（没交。固定形状：`' + (c.sample || '') + '`，顶层键 ' + topKeys + ' 数组，逐件 ' + req + ' 必填' + (rec ? '（建议带 ' + rec + '）' : '') + '——开工先落盘一行再逐件补）';
  const list = listPaths(c.topKeys).map((k) => (Array.isArray(m[k]) ? m[k] : null)).find(Boolean) || null;
  if (!list || !list.length) return '`' + rel + '` 已在但形状不对：顶层要是 ' + topKeys + ' 的**数组**且逐件带 ' + req + '（验收只认这些顶层键）——你现在的顶层键是 ' + Object.keys(m).join('、');
  const bad = list.filter((a) => !a || reqArr.some((k) => !a[k])).length;
  return '`' + rel + '` 已在但有 ' + bad + ' 件缺 ' + req + '（逐件必填，验收按它对账）';
}

/* 契约任务书行（manifest 族）：brief 生成用——契约在=按真源生成；不在=返回 null（调用方退回手写行） */
export function manifestBriefLine(id, labelMap) {
  const c = getContract(id);
  if (!c || c.kind !== 'manifest') return null;
  const paths = listPaths(c.path);
  const fixed = paths.length > 1 ? paths[0] + '（备用路径 ' + paths.slice(1).join('、') + ' 也认）' : paths[0];
  const topKeys = listPaths(c.topKeys).join(' 或 ');
  const req = listPaths(c.required).join('+');
  const rec = listPaths(c.recommended).join('+');
  const label = (labelMap && labelMap[id]) || '';
  return '- manifest **固定写在 `' + fixed + '`**' + (label ? '（' + label + '）' : '') + '，形状固定：`' + (c.sample || '') + '`——顶层键 ' + topKeys + ' 且必须是**数组**（别自创别的顶层键名），逐件 ' + req + (rec ? '（建议带 ' + rec + '）' : '') + ' 缺一不可，验收按它对账；';
}

/** spec.json 软检（2026-11-27 二期A · 画面真值线）：段齐 + source 处数——先软观察（events 留痕），攒一单真数据再升硬闸。
    "gap" 是合法出处（读不出如实写）；返回 { problems[], sources } */
export function specCheck(ws) {
  let spec = null;
  try { spec = JSON.parse(fs.readFileSync(path.join(ws, 'docs', 'spec.json'), 'utf8')); }
  catch { return { problems: ['docs/spec.json 缺或不是合法 JSON（研究步的画面参数表）'], sources: 0 }; }
  const problems = [];
  for (const s of ['meta', 'keyMoment', 'palette', 'camera', 'light', 'render', 'assets', 'ui']) if (!(s in spec)) problems.push('缺段 ' + s);
  const srcRaw = JSON.stringify(spec).match(/"source"\s*:/g);
  const sources = srcRaw ? srcRaw.length : 0;
  if (sources < 5) problems.push('带出处的项太少（' + sources + ' 处 source——每项都要有出处，读不出写 "gap"）');
  return { problems, sources };
}
