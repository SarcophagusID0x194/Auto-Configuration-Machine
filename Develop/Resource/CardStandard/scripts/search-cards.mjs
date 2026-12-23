#!/usr/bin/env node
// CardStandard · 卡库检索（模拟向量化 · 零依赖）· v1.0（2026-11-22 拍板）
// 规范=CardStandard/10-检索规范.md；卡面契约=card.svg data-*（本脚本解析与之同源字段）
// 用法: node search-cards.mjs "<查询词>" [--kind=素材卡|工具卡|总卡|特征卡|案例卡] [--major=X] [--dim=2d] [--status=verified] [--limit=8] [--json]
// 姿势: ①专业身份查（--kind=总卡/工具卡 + 身份词）②相似度查（自由描述词→intent/content/traits 评分）
// 三段式=硬过滤→字段加权评分(0~1)→verified 加成；禁止纯相似度直出（硬过滤先行）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RESOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSET = path.join(RESOURCE, 'AssetLib');
const EXAMPLES = path.resolve(RESOURCE, 'CardStandard', 'examples');
const WEIGHTS = { intent: 5, traits: 2.5, content: 3, summary: 2, major: 2, sub: 2, tags: 1.5, tech: 1 };
const WSUM = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);

/* ---------- 解析（与 render-svg/cards.mjs 同规则；真源 md/json/yaml 皆可） ---------- */
function parseFm(txt) {
  txt = txt.replace(/\r\n/g, '\n');
  const m = txt.match(/^---\n([\s\S]*?)\n---/);
  const c = { body: m ? txt.slice(m[0].length) : txt, problems: [] };
  if (!m) c.problems.push('缺 frontmatter');
  else for (const line of m[1].split('\n')) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    else v = v.replace(/^["']|["']$/g, '');
    c[kv[1]] = v;
  }
  return c;
}
const para = (body, name) => ((body.match(new RegExp(`^## ${name}\\n([\\s\\S]*?)(?=\\n## |$)`, 'm')) || [])[1] || '').trim();
function parseTruth(file) {
  const ext = path.extname(file);
  if (ext === '.json') {
    const o = JSON.parse(fs.readFileSync(file, 'utf8'));
    const c = { body: typeof o.body === 'string' ? o.body : '' };
    for (const [k, v] of Object.entries(o)) {
      if (k === 'body') continue;
      c[k] = Array.isArray(v) ? v : (v !== null && typeof v === 'object' ? v : String(v));
    }
    return c;
  }
  if (ext === '.yaml' || ext === '.yml') {
    const t = fs.readFileSync(file, 'utf8');
    const c = { body: '' };
    let cur = null, buf = [];
    for (const l of t.split('\n')) {
      const m = l.match(/^([\w-]+):\s*(.*)$/);
      if (m) {
        if (cur === 'body' && buf.length) { c.body = buf.join('\n'); buf = []; }
        cur = m[1];
        if (m[2] === '|' || m[2] === '|-') { buf = []; continue; }
        let v = m[2].trim();
        if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
        else v = v.replace(/^["']|["']$/g, '');
        c[cur] = v;
      } else if (cur === 'body' && l.startsWith('  ')) buf.push(l.slice(2));
    }
    if (cur === 'body' && buf.length) c.body = buf.join('\n');
    return c;
  }
  return parseFm(fs.readFileSync(file, 'utf8'));
}
const arr = (v) => Array.isArray(v) ? v : (v ? String(v).split('/').map((s) => s.trim()).filter(Boolean) : []);
function traitsOf(c) {
  if (c.traits && typeof c.traits === 'object' && !Array.isArray(c.traits)) {
    return Object.entries(c.traits).map(([k, v]) => [k, Array.isArray(v) ? v.join(' / ') : String(v)]);
  }
  const out = [];
  for (const line of para(c.body, '特征').split('\n')) {
    const s = line.replace(/^[-•]\s*/, '').trim();
    if (!s) continue;
    const i = s.indexOf('：') >= 0 ? s.indexOf('：') : s.indexOf(':');
    if (i > 0) out.push([s.slice(0, i).trim(), s.slice(i + 1).trim()]);
  }
  return out;
}
const kindOf = (c) => (c.card || '').includes('特征卡') ? '特征卡' : (c.card || '').includes('工具技能类') ? '工具卡' : (c.card || '').includes('资源总卡') ? '总卡' : (c.card || '').includes('游戏素材类') ? '素材卡' : '案例卡';

/* ---------- 建索引（文件夹卡：真源.* 所在目录=卡文件夹） ---------- */
function collectDirs(root, out) {
  let es; try { es = fs.readdirSync(root, { withFileTypes: true }); } catch { return; }
  for (const e of es) {
    if (e.name.startsWith('.') || e.name.startsWith('_') || e.name === 'README.md') continue;
    const p = path.join(root, e.name);
    if (!e.isDirectory()) continue;
    let inner; try { inner = fs.readdirSync(p); } catch { continue; }
    const truth = inner.find((f) => f.startsWith('真源.'));
    if (truth) { out.push(path.join(p, truth)); continue; }
    collectDirs(p, out);
  }
}
export function buildIndex() {   /* 导出（2026-11-23）：产线素材卡管理员一次建索引多次查，免每查重建 */
  const truths = [];
  const walkItems = (dir) => {
    let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
      const p = path.join(dir, e.name);
      if (!e.isDirectory()) continue;
      if (fs.existsSync(path.join(p, 'meta.yaml'))) {
        const cd = path.join(p, 'Cards');
        if (fs.existsSync(cd)) collectDirs(cd, truths);
      } else walkItems(p);
    }
  };
  walkItems(ASSET);
  collectDirs(EXAMPLES, truths);
  return truths.map((truth) => {
    const c = parseTruth(truth);
    const folder = path.basename(path.dirname(truth));
    return {
      kind: kindOf(c), card: c.card || '', major: c.major || '', sub: c.sub || '',
      id: c.id || folder, folder,
      intent: arr(c.intent), content: arr(c.content), tags: arr(c.tags), tech: arr(c.tech), dim: arr(c.dim),
      traits: traitsOf(c), summary: para(c.body, '一句话'),
      status: c.status || 'candidate', source: c.source || '',
      truth: path.relative(RESOURCE, truth), svg: path.relative(RESOURCE, path.join(path.dirname(truth), 'card.svg')),
      majorLc: String(c.major || '').toLowerCase(), subLc: String(c.sub || '').toLowerCase(),
    };
  });
}

/* ---------- 切分与评分（中文 2-gram 模拟向量） ---------- */
const grams = (s) => {
  const out = new Set();
  for (const tok of String(s ?? '').toLowerCase().split(/[\s,，。；;、·/|:：()\[\]（）]+/).filter(Boolean)) {
    out.add(tok);
    for (let i = 0; i + 2 <= tok.length; i++) if (/[\u4e00-\u9fff]/.test(tok[i])) out.add(tok.slice(i, i + 2));
  }
  return out;
};
const intersect = (a, b) => [...a].filter((x) => b.has(x));

export function search(query, opts = {}) {
  const docs = (opts.index || buildIndex()).filter((d) => opts.includeExamples || !d.truth.startsWith('CardStandard/examples'));
  const segsRaw = String(query).toLowerCase().split(/[\s,，。；;、·/|]+/).filter(Boolean);
  const hard = docs.filter((d) =>
    (!opts.kind || d.kind === opts.kind) &&
    (!opts.major || d.major === opts.major) &&
    (!opts.sub || d.sub === opts.sub) &&
    (!opts.dim || d.dim.includes(opts.dim)) &&
    (!opts.status || d.status === opts.status));
  const scored = hard.map((d) => {
    const f = {
      intent: arr(d.intent).join('/'), content: arr(d.content).join('/'),
      summary: d.summary, major: d.major, sub: d.sub,
      tags: arr(d.tags).join('/'), tech: arr(d.tech).join('/'),
      traits: d.traits.map(([k, v]) => k + ':' + v).join(' '),
    };
    const hits = [];
    let sum = 0;
    for (const [field, w] of Object.entries(WEIGHTS)) {
      const fg = grams(f[field]);
      let strong = 0, weak = 0; const words = [];
      for (const seg of segsRaw) {
        const sg = grams(seg);
        const inter = intersect(sg, fg);
        if (!inter.length) continue;
        if (sg.size && inter.length >= Math.min(sg.size, 2)) { strong++; words.push(seg); }
        else { weak++; words.push(inter[0]); } // 单字弱命中（近义词字面重叠，如 湿滑↔湿漆）
      }
      if (strong + weak) {
        const ratio = segsRaw.length ? Math.min(1, (strong + weak * 0.4) / segsRaw.length) : 0;
        sum += w * ratio;
        hits.push(`${field}:${words.slice(0, 4).join(',')}`);
      }
    }
    let score = sum / WSUM;
    if (d.status === 'verified') score = Math.min(1, score * 1.1);
    return { ...d, score: Math.round(score * 100) / 100, hits };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
  return typeof opts.limit === 'number' ? scored.slice(0, opts.limit) : scored;
}

/* ---------- CLI ---------- */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2);
  const query = argv.find((a) => !a.startsWith('--')) || '';
  const opt = {};
  for (const a of argv.filter((x) => x.startsWith('--'))) {
    const [k, v] = a.slice(2).split('=');
    if (k === 'limit') opt.limit = Number(v) || 8;
    else if (k === 'json') opt.json = true;
    else opt[k] = v;
  }
  const rs = search(query, { ...opt, limit: opt.limit ?? 8 });
  if (opt.json) { console.log(JSON.stringify({ query, count: rs.length, results: rs }, null, 2)); process.exit(0); }
  if (!query) { console.log('用法: node search-cards.mjs "<查询词>" [--kind=] [--major=] [--dim=] [--limit=8] [--json]'); process.exit(0); }
  console.log(`检索「${query}」${opt.kind ? ' · kind=' + opt.kind : ''}${opt.major ? ' · major=' + opt.major : ''} → ${rs.length} 张\n`);
  for (const r of rs) {
    const star = r.status === 'verified' ? '★' : ' ';
    console.log(`${star}${r.score.toFixed(2)} ${r.kind} ${r.major ? r.major + '/' + r.sub : ''} · ${r.folder}`);
    console.log(`     命中: ${r.hits.join(' | ') || '—'}`);
    console.log(`     ${r.svg}`);
  }
  if (!rs.length) console.log('（无命中——放宽过滤或换词；确实没有=如实上报，不凑数）');
}
