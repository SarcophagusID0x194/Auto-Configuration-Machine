#!/usr/bin/env node
// CardStandard · SVG 名片渲染器（零依赖）· v1.0（2026-11-22 厂长拍板：名片不是真源）
// 用法: node render-svg.mjs           # 全量重建：AssetLib 各实体 Cards/ 内每张 .md 卡 → 同名 .svg 名片
//       node render-svg.mjs --check   # 只校验：md/svg 数 + hash 脏卡清单，不写（退出码判脏）
// 规格=CardStandard/00-卡片标准总纲.md 第四节；机读层=根节点 data-* 属性（AI 检索界面），人读层=四版式卡面
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const RESOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'); // → Develop/Resource
const ASSET = path.join(RESOURCE, 'AssetLib');
const EXAMPLES = path.resolve(RESOURCE, 'CardStandard', 'examples'); // 文件夹卡试点区（v1.1 一卡一目录）

const MAJOR_COLOR = { 画面资产: '#2f9e44', 特效: '#e8590c', 音频: '#1971c2', 玩法: '#9c36b5', 代码框架: '#15aabf', UI: '#f08c00', 世界内容: '#5f3dc4', 模型: '#e64980' };
const KIND_COLOR = { 特征卡: '#343a40', 工具卡: '#495057', 总卡: '#845ef7', 案例卡: '#868e96' };
const W = 480, H = 640, PAD = 24, INNER = W - PAD * 2;

/* ---------- 解析（与 cards.mjs 同规则） ---------- */
function parseCard(file) {
  const md = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = md.match(/^---\n([\s\S]*?)\n---/);
  const c = { file, md, problems: [] };
  if (m) for (const line of m[1].split('\n')) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    else v = v.replace(/^["']|["']$/g, '');
    c[kv[1]] = v;
  } else c.problems.push('缺 frontmatter');
  c.body = m ? md.slice(m[0].length) : md;
  return c;
}
const kindOf = (c) => (c.card || '').includes('特征卡') ? '特征卡' : (c.card || '').includes('工具技能类') ? '工具卡' : (c.card || '').includes('资源总卡') ? '总卡' : (c.card || '').includes('游戏素材类') ? '素材卡' : '案例卡';
/* traits 特征层（分类型要素的结构化存储）：JSON 真源=traits 对象；md 真源=正文 `## 特征` 节 `- 键: 值` 行 */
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

/* 文件夹卡真源解析（v1.1：真源任意格式——md/json/yaml，卡对外契约=card.svg data-* 层） */
function parseTruthFile(file) {
  const ext = path.extname(file);
  if (ext === '.json') {
    const raw = fs.readFileSync(file, 'utf8');
    const o = JSON.parse(raw);
    const c = { file, md: raw, body: typeof o.body === 'string' ? o.body : '' };
    for (const [k, v] of Object.entries(o)) {
      if (k === 'body') continue;
      c[k] = Array.isArray(v) ? v : (v !== null && typeof v === 'object' ? v : String(v));
    }
    return c;
  }
  if (ext === '.yaml' || ext === '.yml') {
    const t = fs.readFileSync(file, 'utf8');
    const c = { file, md: t, body: '' };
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
  return parseCard(file); // .md 默认
}
/* 文件夹卡收集：<区>/<卡名>/真源.* → 同目录 card.svg */
function collectFolders(root, out = []) {
  let es; try { es = fs.readdirSync(root, { withFileTypes: true }); } catch { return out; }
  for (const e of es) {
    if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const d = path.join(root, e.name);
    const truth = fs.readdirSync(d).find((f) => f.startsWith('真源.'));
    if (truth) out.push({ truth: path.join(d, truth), out: path.join(d, 'card.svg') });
    else collectFolders(d, out);
  }
  return out;
}
/* AssetLib 库内文件夹卡：递归各 item Cards/ 找 真源.* 目录 */
function collectAssetFolders() {
  const out = [];
  const walkItems = (dir) => {
    let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
      const p = path.join(dir, e.name);
      if (!e.isDirectory()) continue;
      if (fs.existsSync(path.join(p, 'meta.yaml'))) {
        const cd = path.join(p, 'Cards');
        if (fs.existsSync(cd)) collectFolders(cd, out);
      } else walkItems(p);
    }
  };
  walkItems(ASSET);
  return out;
}
function allFolderCards() { return [...collectAssetFolders(), ...collectFolders(EXAMPLES)]; }
const arr = (v) => Array.isArray(v) ? v : (v ? String(v).split('/').map((s) => s.trim()).filter(Boolean) : []);
const hash8 = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colorOf = (c, kind) => kind === '素材卡' ? (MAJOR_COLOR[c.major] || '#495057') : (KIND_COLOR[kind] || '#868e96');

/* 中文全角断行：CJK/全角=fs px，其余=fs*0.55 px；超长以 … 截断 */
function wrap(text, maxPx, fs) {
  const out = [];
  for (const raw of String(text ?? '').split('\n')) {
    let line = '', w = 0;
    for (const ch of raw) {
      const cw = ch.charCodeAt(0) > 0x2e7f ? fs * 1.08 : fs * 0.58;
      if (w + cw > maxPx && line) { out.push(line); line = ch; w = cw; }
      else { line += ch; w += cw; }
      if (out.length >= 99) { out[out.length - 1] += '…'; return out; }
    }
    out.push(line);
  }
  return out.length ? out : [''];
}
const cut = (lines, n) => (lines.length > n ? lines.slice(0, n - 1).concat([lines[n - 1].replace(/…?$/, '…')]) : lines);
const para = (body, name) => ((body.match(new RegExp(`^## ${name}\\n([\\s\\S]*?)(?=\\n## |$)`, 'm')) || [])[1] || '').trim();
const bullets = (body, name, n) => para(body, name).split('\n').map((s) => s.replace(/^[-•]\s*/, '').trim()).filter(Boolean).slice(0, n);

/* ---------- SVG 组装 ---------- */
function dataAttrs(c, kind) {
  const d = {
    'data-kind': kind, 'data-card': c.card || '', 'data-id': c.id || path.basename(c.file, '.md'),
    'data-status': c.status || 'candidate', 'data-source': c.source || '', 'data-captured': c.captured || '',
    'data-md': path.basename(c.file), 'data-hash': hash8(c.md),
  };
  if (kind === '素材卡') Object.assign(d, {
    'data-major': c.major || '', 'data-sub': c.sub || '', 'data-intent': arr(c.intent).join('/'),
    'data-content': arr(c.content).join('/'), 'data-tags': arr(c.tags).join('/'), 'data-dim': arr(c.dim).join('/'),
    'data-tech': arr(c.tech).join('/'),
    'data-traits': traitsOf(c).map(([k, v]) => `${k}:${v}`).join('|'),
  });
  if (kind === '特征卡') Object.assign(d, {
    'data-game-style': c.gameStyle || '', 'data-atmosphere': c.atmosphere || '',
    'data-game-types': arr(c.gameTypes).join('/'), 'data-theme': c.theme || '', 'data-tags': arr(c.tags).join('/'),
  });
  if (kind === '工具卡') Object.assign(d, {
    'data-name': c.name || '', 'data-for': arr(c.for).join('/'), 'data-use': c.use || '',
    'data-input': arr(c.input).join('/'), 'data-output': arr(c.output).join('/'), 'data-deps': c.deps || '',
    'data-fits': arr(c.fits).join('/'), 'data-notfor': arr(c.notFor).join('/'),
  });
  if (kind === '总卡') Object.assign(d, {
    'data-item': c.item || c.source || '', 'data-summary': c.summary || '',
    'data-provides': arr(c.provides).join('/'), 'data-reference': c.reference || '',
  });
  return Object.entries(d).map(([k, v]) => `${k}="${esc(v)}"`).join(' ');
}

function svgCard(c, kind) {
  const color = colorOf(c, kind);
  const S = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" ${dataAttrs(c, kind)}>`,
    `<!-- auto:CardStandard/scripts/render-svg.mjs 生成，勿手改；真源=同名 .md -->`,
    `<rect width="${W}" height="${H}" rx="12" fill="#ffffff" stroke="${color}" stroke-width="2"/>`,
    `<path d="M12 0 H${W - 12} A12 12 0 0 1 ${W} 12 V8 H0 V12 A12 12 0 0 1 12 0 Z" fill="${color}"/>`];
  const T = (x, y, s, size, fill, weight) => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}"${weight ? ` font-weight="${weight}"` : ''} font-family="PingFang SC, Hiragino Sans GB, Microsoft YaHei, sans-serif">${esc(s)}</text>`;
  const pill = (x, y, w, h, fill, text, tcolor, fs) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}"/>` + T(x + w / 2, y + h / 2 + fs * 0.36, text, fs, tcolor, 500);
  const wpx = (s, fs) => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e7f ? fs * 1.08 : fs * 0.58), 0);
  let y = 76;
  /* 卡头 */
  const st = c.status === 'verified' ? ['★已验证', '#f1c40f', '#5c4400'] : ['候选', '#e9ecef', '#868e96'];
  S.push(pill(PAD, 24, wpx(kind, 12) + 18, 22, color, kind, '#ffffff', 12));
  S.push(pill(W - PAD - (wpx(st[0], 12) + 18), 24, wpx(st[0], 12) + 18, 22, st[1], st[0], st[2], 12));
  if (kind === '素材卡') S.push(T(PAD, y, `${c.major || '?'} / ${c.sub || '?'}`, 17, color, 700));
  if (kind === '工具卡') S.push(T(PAD, y, arr(c.for).join(' · ') || '—', 14, color, 700));
  if (kind === '总卡') S.push(T(PAD, y, String(c.item || c.source || '').slice(0, 52), 14, color, 700));
  if (kind === '特征卡') S.push(T(PAD, y, '项目整体特征 · 级别锚点', 14, color, 700));
  if (kind === '案例卡') S.push(T(PAD, y, arr(c.dim).join(' / ') || '案例', 14, color, 700));
  y += 8;
  /* 标题（≤2 行） */
  const title = c.id || path.basename(c.file, '.md');
  for (const l of cut(wrap(title, INNER, 19), 2)) S.push(T(PAD, y += 24, l, 19, '#212529', 700));
  S.push(`<line x1="${PAD}" y1="${y += 12}" x2="${W - PAD}" y2="${y}" stroke="#dee2e6"/>`);
  /* 预览区（摘要层：小内容内嵌，大内容 data-md 引用） */
  y += 22;
  const sec = (label, lines, fs, lh, fill) => {
    if (!lines.length) return;
    S.push(T(PAD, y + 4, label, 10.5, '#adb5bd', 700)); y += 18;
    for (const l of lines) { S.push(T(PAD, y += lh, l, fs, fill || '#343a40')); }
    y += 16;
  };
  if (kind === '素材卡') {
    const one = cut(wrap(para(c.body, '一句话') || c.use || '', INNER, 13.5), 4);
    sec('一句话', one, 13.5, 20);
    const its = arr(c.intent);
    if (its.length) {
      let px = PAD;
      S.push(T(PAD, y, '意图', 10.5, '#adb5bd', 700)); y += 15;
      const show = its.slice(0, 4);
      for (const t of show) { const w2 = wpx(t, 11) + 16; S.push(pill(px, y, w2, 20, color + '1a', t, color, 11)); px += w2 + 8; }
      if (its.length > 4) S.push(T(px + 2, y + 14, `+${its.length - 4}`, 11, '#868e96'));
      y += 32;
    }
    const ct = [arr(c.content).slice(0, 6).join(' · '), arr(c.tags).slice(0, 6).join(' · ')].filter(Boolean).join('　|　');
    if (ct) S.push(...cut(wrap(ct, INNER, 11.5), 2).map((l, i) => T(PAD, (y += 16), l, 11.5, '#868e96')));
    y += 16;
    const tr = traitsOf(c).map(([k, v]) => `${k}：${v}`);
    sec('特征', tr.flatMap((l) => cut(wrap(l, INNER, 12.5), 1)).slice(0, 6), 12.5, 19);
    sec('配方点', bullets(c.body, '配方点', 3).flatMap((b) => cut(wrap(b, INNER - 14, 12.5), 2)).map((l) => l).slice(0, 6), 12.5, 19, '#343a40');
  } else if (kind === '特征卡') {
    for (const [k, label] of [['gameStyle', '风格'], ['atmosphere', '氛围'], ['gameTypes', '类型'], ['theme', '题材']]) {
      const v = k === 'gameTypes' ? arr(c[k]).join(' / ') : c[k];
      sec(label, cut(wrap(v || '', INNER, 12.5), 2), 12.5, 19);
    }
  } else if (kind === '工具卡') {
    for (const [k, label] of [['use', '用途'], ['input', '输入'], ['output', '产出'], ['deps', '依赖'], ['fits', '适用'], ['notFor', '勿用']]) {
      const v = k === 'use' ? c.use : arr(c[k] || c[k.replace('notFor', 'notFor')]).join(' / ');
      sec(label, cut(wrap(v || '', INNER, 12.5), 2), 12.5, 19);
    }
  } else if (kind === '总卡') {
    sec('摘要', cut(wrap(c.summary || '', INNER, 12.5), 3), 12.5, 19);
    sec('提供', arr(c.provides).flatMap((b) => cut(wrap(b, INNER - 14, 12.5), 2)).slice(0, 5), 12.5, 19);
    sec('引用', cut(wrap(c.reference || '', INNER, 12.5), 2), 12.5, 19);
  } else {
    const first = c.body.replace(/^[\s#]+/, '').split('\n').filter(Boolean).slice(0, 3).join(' ');
    sec('案例', cut(wrap(first, INNER, 12.5), 6), 12.5, 19);
  }
  /* 页脚 */
  S.push(`<line x1="${PAD}" y1="${H - 52}" x2="${W - PAD}" y2="${H - 52}" stroke="#dee2e6"/>`);
  const src = String(c.source || '');
  S.push(T(PAD, H - 34, src.length > 44 ? src.slice(0, 43) + '…' : src, 11, '#868e96'));
  S.push(T(W - PAD, H - 34, c.captured || '', 11, '#868e96').replace(`x="${W - PAD}"`, `text-anchor="end" x="${W - PAD}"`));
  S.push(T(PAD, H - 16, `真源：${path.basename(c.file)}（大内容见 data-md 引用）`, 10, '#adb5bd'));
  S.push('</svg>');
  return S.join('\n');
}

/* ---------- 走库 ---------- */
function collect() {
  const out = [];
  const walk = (dir) => {
    let es; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
      const p = path.join(dir, e.name);
      if (!e.isDirectory()) continue;
      if (fs.existsSync(path.join(p, 'meta.yaml'))) {
        const cd = path.join(p, 'Cards');
        if (!fs.existsSync(cd)) continue;
        const scan = (d) => {
          const names = fs.readdirSync(d);
          if (names.some((f) => f.startsWith('真源.'))) return; // 文件夹卡目录（v1.1）——非平铺，跳过
          for (const f of names) {
            if (f.startsWith('_') || f.startsWith('.') || f === 'README.md') continue;
            const fp = path.join(d, f);
            const st = fs.statSync(fp);
            if (st.isDirectory()) { scan(fp); continue; }
            if (f.endsWith('.md') && !f.startsWith('真源.')) out.push(fp);
          }
        };
        scan(cd);
      } else walk(p);
    }
  };
  walk(ASSET);
  return out;
}

const argv = process.argv.slice(2);
const mds = collect();
if (argv.includes('--check')) {
  let missing = 0, stale = 0;
  for (const f of mds) {
    const c = parseCard(f);
    const svg = f.replace(/\.md$/, '.svg');
    if (!fs.existsSync(svg)) { console.log('缺 SVG:', path.relative(ASSET, f)); missing++; continue; }
    const txt = fs.readFileSync(svg, 'utf8');
    if (!txt.includes(`data-hash="${hash8(c.md)}"`)) { console.log('脏（md 已改）:', path.relative(ASSET, f)); stale++; }
  }
  for (const { truth, out } of allFolderCards()) {
    const c = parseTruthFile(truth);
    if (!fs.existsSync(out)) { console.log('缺 card.svg:', path.relative(RESOURCE, truth)); missing++; continue; }
    if (!fs.readFileSync(out, 'utf8').includes(`data-hash="${hash8(c.md)}"`)) { console.log('脏（真源已改）:', path.relative(RESOURCE, truth)); stale++; }
  }
  console.log(`check：md ${mds.length} + 文件夹卡 · 缺 ${missing} · 脏 ${stale}`);
  process.exit(missing + stale ? 1 : 0);
}
let ok = 0, fail = 0;
const byProj = new Map();
for (const f of mds) {
  const c = parseCard(f);
  if (c.problems.length) { console.log('✗ 跳过（无 frontmatter）:', path.relative(ASSET, f)); fail++; continue; }
  const kind = kindOf(c);
  try {
    fs.writeFileSync(f.replace(/\.md$/, '.svg'), svgCard(c, kind) + '\n');
    ok++;
    const proj = path.relative(ASSET, path.dirname(path.dirname(path.dirname(f))));
    byProj.set(proj, (byProj.get(proj) || 0) + 1);
  } catch (e) { console.log('✗ 渲染失败:', path.relative(ASSET, f), e.message); fail++; }
}
/* 文件夹卡（v1.1 一卡一目录）：真源任意格式 → card.svg（库内 + 试点区） */
for (const { truth, out } of allFolderCards()) {
  const c = parseTruthFile(truth);
  if (!c.id) c.id = path.basename(path.dirname(truth));
  try {
    fs.writeFileSync(out, svgCard(c, kindOf(c)) + '\n');
    ok++;
    const proj = truth.startsWith(ASSET)
      ? path.relative(ASSET, path.dirname(path.dirname(path.dirname(truth))))
      : 'CardStandard/examples';
    byProj.set(proj, (byProj.get(proj) || 0) + 1);
  } catch (e) { console.log('✗ 渲染失败:', path.relative(RESOURCE, truth), e.message); fail++; }
}
for (const [p, n] of byProj) console.log(`  ${p}（${n}）`);
console.log(`✓ 名片生成 ${ok} 张（缺/坏 ${fail}）→ 各实体 Cards/ 同目录同名 .svg`);
process.exit(fail ? 1 : 0);
