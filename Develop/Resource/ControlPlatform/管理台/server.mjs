#!/usr/bin/env node
// 资源整理 · 管理台 —— 零依赖本地服务
// 用法: node server.mjs [端口]   默认 8930，仅监听 127.0.0.1
// 职责：服务 index.html + 读写本库（../）的 黄页.md / 词表.yaml / 台账.md，不碰其他任何文件。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.resolve(ROOT, '..');
const FILES = {
  huangye: path.join(LIB, '黄页.md'),
  cibiao: path.join(LIB, '词表.yaml'),
  taizhang: path.join(LIB, '台账.md'),
};
const RESOURCE = path.resolve(LIB, '..', 'AssetLib'); // 项目库资产面（类型/条目 两层）
const RESEARCH = path.resolve(LIB, '..', '..', '0-调研'); // 调研临时目录（删除原始的对象）
const AUTO = 'auto:管理台'; // 生成标记：带此标记的文件才会被刷新覆盖
const TYPE_MAP = { '仓库': 'project-snapshot', '规范': 'spec', '方法论': 'playbook', '素材': 'asset', '工具': 'reference', '报道': 'reference' };
const DIMS = new Set(['category', 'form', 'use', 'tech', 'dim', 'style', 'cardType', 'badge']);
const PORT = Number(process.argv[2] || process.env.PORT || 8930);

const read = (p) => fs.readFileSync(p, 'utf8');
function atomicWrite(p, text) {
  const tmp = path.join(path.dirname(p), `.tmp-${process.pid}-${Date.now()}`);
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, p);
}

// 词表行级手术：新增/删除值行，保留所有注释与其他行
function valOf(line) {
  return line.replace(/^\s+-\s+/, '').split('#')[0].trim();
}
function applyCibiaoOps(text, ops) {
  let lines = text.split('\n');
  for (const op of ops) {
    const dim = String(op.dim || '');
    const val = String(op.value == null ? '' : op.value).trim();
    if (!DIMS.has(dim)) throw new Error(`未知维度: ${dim}`);
    if (!val || /[\n\r#]/.test(val)) throw new Error(`非法标签值: ${val}`);
    const i = lines.findIndex((l) => l.startsWith(dim + ':'));
    if (i < 0) throw new Error(`词表中找不到维度: ${dim}`);
    let j = i + 1;
    while (j < lines.length && /^\s+-\s/.test(lines[j])) j++;
    if (op.action === 'add') {
      if (lines.slice(i + 1, j).some((l) => valOf(l) === val)) continue; // 幂等
      lines.splice(j, 0, `  - ${val}`);
    } else if (op.action === 'del') {
      lines = lines.filter((l, idx) => !(idx > i && idx < j && valOf(l) === val));
    } else {
      throw new Error(`未知操作: ${op.action}`);
    }
  }
  return lines.join('\n');
}

// ---------- 刷新项目库：把勾选的黄页条目生成/刷新为 Resource 资源包 ----------
function slug(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[（(][^）)]*[）)]/g, ' ')   // 去括注（如"（调研档）"）
    .replace(/['’"“”]/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
const today = () => new Date().toISOString().slice(0, 10);
function yamlList(arr) { return '[' + arr.map((v) => String(v).replace(/[,\[\]]/g, ' ')).join(', ') + ']'; }
function hasAuto(p) {
  try { return fs.readFileSync(p, 'utf8').includes(AUTO); } catch { return false; }
}
function writeIfNew(p, text) { // 仅缺失时创建；返回是否写入
  if (fs.existsSync(p)) return false;
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, 'utf8'); return true;
}
function writeIfAuto(p, text) { // 存在且带 auto 标记、且内容有变化才覆盖
  if (fs.existsSync(p)) {
    if (!hasAuto(p)) return false;
    if (fs.readFileSync(p, 'utf8') === text) return false;
    fs.writeFileSync(p, text, 'utf8'); return true;
  }
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text, 'utf8'); return true;
}
function buildFiles(row, id) {
  const d = today();
  // 展示标签 = 形态 + 技术轴≤2（不足补用途）；与网络资源库 App 的受控标签方案一致
  const tags = [row.form].concat((row.techs || []).slice(0, 2));
  if (tags.length < 2 && row.uses && row.uses[0]) tags.push(row.uses[0]);
  const uniq = [...new Set(tags.filter(Boolean))];
  const firstChar = (row.name || '?').trim().charAt(0).toUpperCase();
  return {
    'meta.yaml': `# 资源档案 · ${AUTO}生成骨架（手改有效；刷新不覆盖本文件）\nid: ${id}\ntype: ${TYPE_MAP[row.form] || 'reference'}\ncategory: ${row.cat || '未分类'}\nstar: ${Number(row.star) || 0}\ntags: ${yamlList(uniq)}\nversion: "${d}"\nsource:\n  origin: 黄页同步（来源待补）\n  url: 待补 ⚠️\n  license: 未核 ⚠️\nlocation: Snapshot/（实体待归位；本包为页面信息骨架）\nmeaning: |\n  ${String(row.value || row.name).replace(/\s+/g, ' ').trim()}\nused_by: [网络资源库]\nupgrade:\n  upstream_watch: { note: ${AUTO}生成，回访节奏待定, watch: manual, last_checked: "${d}" }\n`,
    'tags.yaml': `# ${AUTO}生成，可手改；带此标记会被刷新覆盖\ntags:\n${uniq.map((t) => `  - ${t}`).join('\n')}\n`,
    'intro.md': `<!-- ${AUTO}生成，可手改；带此标记会被刷新覆盖 -->\n${String(row.value || row.name).replace(/\s+/g, ' ').trim()}\n`,
    'icon.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#2563eb"/><text x="32" y="43" font-size="30" font-family="PingFang SC, sans-serif" fill="#fff" text-anchor="middle">${firstChar}</text></svg>\n`,
    'page.html': `<!doctype html><!-- ${AUTO}骨架（仅缺失时生成；一旦存在刷新不覆盖） -->\n<html lang="zh-CN"><head><meta charset="utf-8"><title>${row.name}</title><style>body{font:14px/1.7 -apple-system,"PingFang SC",sans-serif;color:#1f2328;max-width:720px;margin:32px auto;padding:0 20px}h1{font-size:20px}h2{font-size:15px;border-left:3px solid #2563eb;padding-left:8px;margin-top:28px}td,th{border:1px solid #e5e7eb;padding:4px 10px;font-size:13px}table{border-collapse:collapse}li{margin:4px 0}</style></head><body>\n<h1>${row.name}</h1>\n<h2>是什么</h2><p>${String(row.value || '').replace(/</g, '&lt;')}</p>\n<h2>为什么值得收藏</h2><ul><li>分类：${row.cat}</li><li>形态：${row.form || '—'}</li>${row.uses.map((u) => `<li>用途：${u}</li>`).join('')}${row.techs.map((t) => `<li>技术：${t}</li>`).join('')}</ul>\n<h2>关键事实</h2><table><tr><th>上游</th><td>待补 ⚠️</td></tr><tr><th>许可</th><td>未核 ⚠️</td></tr><tr><th>收录形态</th><td>页面信息骨架（${d} 生成；实体待归位）</td></tr></table>\n<h2>与本项目的关系</h2><p>整理库黄页条目（位置：${row.loc}）。补充上下游与引用关系后本段生效。</p>\n<h2>链接</h2><ul><li><a href="../../../2-资料整理/黄页.md">黄页条目</a></li><li>上游：待补</li></ul>\n</body></html>\n`,
  };
}
const TYPE_DIRS = () => fs.readdirSync(RESOURCE, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_') && d.name !== '暂时存储');
const ITEM_DIRS = () => {
  const out = [];
  for (const t of TYPE_DIRS()) {
    const tp = path.join(RESOURCE, t.name);
    const subs = (t.name === '游戏') ? fs.readdirSync(tp, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')) : [null];
    for (const sub of subs) {
      const sp = sub ? path.join(tp, sub.name) : tp;
      for (const it of fs.readdirSync(sp, { withFileTypes: true })) {
        if (it.isDirectory() && !it.name.startsWith('.')) out.push({ id: it.name, dir: path.join(sp, it.name) });
      }
    }
  }
  return out;
};
const findItemDir = (id) => ITEM_DIRS().find((x) => x.id === id)?.dir || null;
function guessType(row) {
  // 2026-11-26 扁平化：五类+冷区；黄页旧分区名走别名映射（与 resource-sync 同表），黄页分区改完即直连
  const CAT_ALIAS = { 游戏: '游戏素材', 游戏技能库: '游戏技能', 角色库: '开发角色', 技能库: '开发技能', 工具类: '开发结构', 游戏APP: '开发结构', 引擎与管家: '开发结构', 网站记录: '开发结构' };
  return path.join(CAT_ALIAS[row.cat] || row.cat || '开发结构');   // 2026-11-26 暂时存储取消，兜底开发结构
}
function syncRow(row) {
  const id = slug(row.rid || row.name);
  if (!id || id.includes('..')) return { name: row.name, id: '', action: '错误', detail: '无法生成库 id，请在编辑里填写「库 id」' };
  const dir = findItemDir(id) || path.join(RESOURCE, guessType(row), id);
  if (!dir.startsWith(RESOURCE)) return { name: row.name, id, action: '错误', detail: '非法 id' };
  const files = buildFiles(row, id);
  const isNew = !fs.existsSync(dir);
  fs.mkdirSync(path.join(dir, 'Snapshot'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'Cards'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'Icon'), { recursive: true });
  let wrote = 0;
  if (isNew) {
    fs.writeFileSync(path.join(dir, 'meta.yaml'), files['meta.yaml'], 'utf8'); wrote++;
    for (const f of ['tags.yaml', 'intro.md', 'icon.svg', 'page.html']) {
      fs.writeFileSync(path.join(dir, 'Icon', f), files[f], 'utf8'); wrote++;
    }
    return { name: row.name, id, action: '新建', detail: `Resource/${id}/（meta + Icon 四件套；许可待核 ⚠️）` };
  }
  // 已存在：无 meta 先补档；meta 的 category/star（黄页派生字段）随刷新覆写；intro/tags 仅覆盖 auto 生成件；icon/page 仅补缺
  if (!fs.existsSync(path.join(dir, 'meta.yaml'))) {
    fs.writeFileSync(path.join(dir, 'meta.yaml'), files['meta.yaml'], 'utf8'); wrote++;
  }
  if (syncMetaFields(dir, row)) wrote++;
  if (writeIfAuto(path.join(dir, 'Icon', 'intro.md'), files['intro.md'])) wrote++;
  if (writeIfAuto(path.join(dir, 'Icon', 'tags.yaml'), files['tags.yaml'])) wrote++;
  if (writeIfNew(path.join(dir, 'Icon', 'icon.svg'), files['icon.svg'])) wrote++;
  if (writeIfNew(path.join(dir, 'Icon', 'page.html'), files['page.html'])) wrote++;
  return {
    name: row.name, id,
    action: wrote ? '已刷新' : '已存在·跳过',
    detail: wrote ? `同步 ${wrote} 项（分类/星标/auto件/补缺；其余 meta 未动）` : '内容为手写或无变化，未动',
  };
}

// ---------- 删除原始：调研档移入废纸篓（黄页条目由前端移除；Resource 永不动） ----------
function findResearchDirs(slugName) {
  const found = [];
  if (!slugName) return found;
  let tops = [];
  try { tops = fs.readdirSync(RESEARCH, { withFileTypes: true }); } catch { return found; }
  for (const t of tops) {
    if (!t.isDirectory() || t.name.startsWith('_') || t.name.startsWith('.')) continue;
    if (t.name === slugName) found.push(t.name);
    let subs = [];
    try { subs = fs.readdirSync(path.join(RESEARCH, t.name), { withFileTypes: true }); } catch { continue; }
    for (const s of subs) {
      if (s.isDirectory() && s.name === slugName) found.push(`${t.name}/${s.name}`);
    }
  }
  return found;
}

// ---------- 空间占用：条目在 调研库+资源库 的实体目录大小 ----------
function dirSize(p) {
  let total = 0;
  const stack = [p];
  while (stack.length) {
    const cur = stack.pop();
    let entries;
    try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (e.name === '.DS_Store') continue;
      const full = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.isFile()) { try { total += fs.statSync(full).size; } catch {} }
    }
  }
  return total;
}

function hash32(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (((h << 5) + h + s.charCodeAt(i)) >>> 0);
  return h.toString(36);
}
function taizhangAppendRow(text, row) {
  const lines = text.split('\n');
  let last = 0;
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].startsWith('|')) { last = i; break; }
  const cl = (s) => String(s == null ? '' : s).replace(/\|/g, '／');
  lines.splice(last + 1, 0, `| ${cl(row[0])} | ${cl(row[1])} | ${cl(row[2])} | ${cl(row[3])} |`);
  return lines.join('\n');
}

// meta 派生字段同步：category/star 来自黄页条目，随「刷新项目库」覆写（其余 meta 行永不覆盖）
function syncMetaFields(dir, row) {
  const p = path.join(dir, 'meta.yaml');
  if (!fs.existsSync(p)) return false;
  let text = fs.readFileSync(p, 'utf8');
  const before = text;
  const setLine = (key, val) => {
    const re = new RegExp(`^${key}:.*$`, 'm');
    if (re.test(text)) text = text.replace(re, `${key}: ${val}`);
    else if (/^type:.*$/m.test(text)) text = text.replace(/^(type:.*)$/m, `$1\n${key}: ${val}`);
    else text = text.replace(/^(id:.*)$/m, `$1\n${key}: ${val}`);
  };
  setLine('category', row.cat || '未分类');
  setLine('star', Number(row.star) || 0);
  if (text === before) return false;
  fs.writeFileSync(p, text, 'utf8');
  return true;
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const send = (code, body, type = 'application/json; charset=utf-8') => {
    res.writeHead(code, { 'Content-Type': type });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    try {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(read(path.join(ROOT, 'index.html')));
    } catch { return send(500, { ok: false, error: 'index.html 缺失' }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/load') {
    try {
      return send(200, { ok: true, files: {
        huangye: read(FILES.huangye), cibiao: read(FILES.cibiao), taizhang: read(FILES.taizhang),
      } });
    } catch (e) { return send(500, { ok: false, error: String(e.message || e) }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/card-svg') {
    /* 卡墙图源：AssetLib 内 .svg（名片渲染器产物）守卫读取 */
    try {
      const rel = url.searchParams.get('path') || '';
      /* 两个合法根：AssetLib（库内名片）+ CardStandard/examples（文件夹制试点） */
      const base = rel.startsWith('CardStandard/') ? path.resolve(RESOURCE, '..') : RESOURCE;
      const full = path.resolve(base, rel);
      if (!full.startsWith(base + path.sep) || !full.endsWith('.svg') || !fs.existsSync(full)) return send(404, { ok: false, error: 'no card svg' });
      return send(200, read(full), 'image/svg+xml');
    } catch (e) { return send(500, { ok: false, error: String(e.message || e) }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/cards') {
    // 素材卡只读视图（v3 卡随项目）：AssetLib 全树各 Cards/ 子树
    try {
      const cards = [];
      const seen = new Set();
      const getFm = (text) => {
        const fm = text.match(/^---\n([\s\S]*?)\n---/);
        const get = (k) => ((fm && fm[1].match(new RegExp('^' + k + ':\\s*(.*)$', 'm')) || [])[1] || '').trim().replace(/^["']|["']$/g, '');
        const list = (k) => { const v = get(k); return /^\[.*\]$/.test(v) ? v.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean) : (v ? [v] : []); };
        return { get, list };
      };
      const briefOf = (text) => ((text.match(/^## 一句话\n([\s\S]*?)(?=\n## |\n$|$)/m) || [])[1]
        || (text.match(/^## 用法要点\n([\s\S]*?)(?=\n## |\n$|$)/m) || [])[1] || '').trim().replace(/\s+/g, ' ').slice(0, 140);
      /* v3 项目卡：AssetLib 全树，凡 Cards/ 子树内 .md 都是卡（根级=特征卡，主类型子目录=素材卡） */
      const walkCards = (dir, inCards, depth) => {
        if (depth > 7) return;
        let es = []; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        const isCards = path.basename(dir) === 'Cards';
        for (const e of es) {
          if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
          const full = path.join(dir, e.name);
          if (e.isDirectory()) { walkCards(full, inCards || isCards, depth + 1); continue; }
          if (!(inCards || isCards) || !e.name.endsWith('.md') || e.name === 'README.md') continue;
          try {
            const text = read(full) || '';
            const { get, list } = getFm(text);
            const isTruth = e.name.startsWith('真源');
            const fname = isTruth ? path.basename(path.dirname(full)) : e.name.replace(/\.md$/, '');
            const key = get('source') + '|' + path.basename(path.dirname(full)) + '|' + fname;
            if (seen.has(key)) continue;
            seen.add(key);
            const cardK = get('card') || '';
            const isTrait = cardK.includes('特征卡');
            const isTool = cardK.includes('工具技能类');
            const isZong = cardK.includes('资源总卡');
            cards.push({ v3: true, type: isTrait ? '游戏特征卡' : isTool ? '工具技能类' : isZong ? '资源总卡' : get('major') ? (get('major') + '/' + get('sub')) : '自由卡',
              id: ((isTool || isZong) && (get('id') || get('name'))) || fname, status: get('status') || 'candidate', source: get('source'),
              file: path.relative(RESOURCE, full),
              captured: '', tech: list('tags'), brief: briefOf(text),
              intent: get('intent'), content: get('content') });
          } catch { /* 坏卡跳过 */ }
        }
      };
      walkCards(RESOURCE, false, 0);
      return send(200, { ok: true, cards, v3count: cards.filter((c) => c.v3).length });
    } catch (e) { return send(500, { ok: false, error: String(e.message || e) }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/item') {
    try {
      const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
      const dir = findItemDir(slug(id)) || findItemDir(id); // 行名带后缀（如「xx（来源档）」）先 slug 归一
      const out = { ok: true, id, inLib: !!dir };
      if (dir) {
        out.dir = path.relative(path.resolve(LIB, '..'), dir);
        const meta = fs.readFileSync(path.join(dir, 'meta.yaml'), 'utf8');
        const pick = (re) => (meta.match(re) || [])[1] || '';
        const clean = (s) => s.trim().replace(/^["']|["']$/g, '');
        out.type = clean(pick(/^type:\s*(\S+)/m));
        out.category = clean(pick(/^category:\s*(.+)$/m));
        out.version = clean(pick(/^version:\s*"?([^"\n]*)"?\s*$/m));
        out.star = Number(clean(pick(/^star:\s*(\d+)/m))) || 0;
        out.tags = clean(pick(/^tags:\s*\[(.*)\]\s*$/m)).split(',').map((s) => s.trim()).filter(Boolean);
        out.origin = clean(pick(/^\s+origin:\s*(.+)$/m));
        out.url = clean(pick(/^\s+url:\s*(.+)$/m));
        out.license = clean(pick(/^\s+license:\s*(.+)$/m));
        out.location = clean(pick(/^location:\s*(.+)$/m));
        out.used_by = clean(pick(/^used_by:\s*\[(.*)\]\s*$/m)).split(',').map((s) => s.trim()).filter(Boolean);
        const mm = meta.match(/^meaning:\s*\|?[^\n]*\n((?:[ \t]+[^\n]*\n|\n)*)/m);
        out.meaning = mm ? mm[1].replace(/^[ \t]+/gm, '').trim() : clean(pick(/^meaning:\s*(.+)$/m));
        let intro = '';
        try { intro = fs.readFileSync(path.join(dir, 'Icon', 'intro.md'), 'utf8'); } catch { intro = ''; }
        out.intro = intro.replace(/^<!--[^\n]*-->\n?/, '').trim();
        try { out.files = fs.readdirSync(path.join(dir, 'Icon')).filter((f) => !f.startsWith('.')); } catch { out.files = []; }
        try { out.snapBytes = dirSize(path.join(dir, 'Snapshot')); } catch { out.snapBytes = 0; }
        out.hasPage = fs.existsSync(path.join(dir, 'Icon', 'page.html'));
      } else {
        const rd = path.join(RESEARCH, id);
        if (fs.existsSync(rd)) {
          const stack = [rd];
          const files = [];
          while (stack.length && files.length < 60) {
            const cur = stack.pop();
            let es;
            try { es = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
            for (const e of es) {
              if (e.name.startsWith('.')) continue;
              const full = path.join(cur, e.name);
              if (e.isDirectory()) stack.push(full);
              else files.push(path.relative(RESEARCH, full));
            }
          }
          out.dir = '0-调研/' + id;
          out.researchFiles = files;
        } else out.dir = null;
      }
      return send(200, out);
    } catch (e) { return send(500, { ok: false, error: String(e.message || e) }); }
  }
  if (req.method === 'GET' && url.pathname === '/api/item-file') {
    try {
      const rel = (new URL(req.url, 'http://x').searchParams.get('p') || '').replace(/\\/g, '/');
      const target = path.resolve(RESOURCE, rel);
      let ok = false;
      try { ok = /^(?:[^/]+\/){1,3}Icon\//.test(rel) && target.startsWith(RESOURCE + path.sep) && fs.existsSync(target) && fs.statSync(target).isFile(); } catch { ok = false; }
      if (!ok) { res.writeHead(404); return res.end('404'); }
      const IM = { '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.md': 'text/plain; charset=utf-8' };
      res.writeHead(200, { 'content-type': IM[path.extname(target).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
      return res.end(fs.readFileSync(target));
    } catch { res.writeHead(500); return res.end('500'); }
  }
  if (req.method === 'POST' && url.pathname === '/api/sync') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 1024 * 1024) { send(413, { ok: false, error: 'payload 过大' }); req.destroy(); } });
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        if (!Array.isArray(data.rows) || !data.rows.length) throw new Error('rows 为空');
        const results = [];
        const seen = new Set();
        for (const row of data.rows.slice(0, 500)) {
          const id = slug(row.rid || row.name);
          if (id && seen.has(id)) { results.push({ name: row.name, id, action: '错误', detail: '与前面的条目 id 重复' }); continue; }
          if (id) seen.add(id);
          results.push(syncRow(row));
        }
        // 替换语义：Resource = 黄页勾选集。未勾选的包在二次确认后移除。
        let removals = null;
        if (data.replace !== false) {
          let ids = [];
          try { ids = ITEM_DIRS().map((x) => x.id); } catch { /* 无目录 */ }
          const stale = ids.filter((x) => !seen.has(x));
          if (stale.length) {
            const detail = stale.map((id) => {
              let unique = false;
              const dir = findItemDir(id);
              if (dir) {
                const snap = ['Snapshot', 'Origin'].find((n) => fs.existsSync(path.join(dir, n))); // Origin=旧结构兜底
                try { unique = !!snap && fs.readdirSync(path.join(dir, snap), { withFileTypes: true }).filter((e) => !e.name.startsWith('.')).length > 0 && !fs.existsSync(path.join(RESEARCH, id)); } catch { /* 无实体目录 */ }
              }
              return { id, uniqueEntity: unique };
            });
            if (data.confirmRemove === true) {
              // 安全护栏：只允许删除第一阶段探测并回显的精确 id 列表，防止行集漂移导致误删
              const echoed = Array.isArray(data.removeIds) ? data.removeIds.filter((x) => stale.includes(x)) : [];
              const removed = [];
              for (const id of echoed) {
                const p = path.join(RESOURCE, id);
                if (path.dirname(p) !== RESOURCE) continue;
                fs.rmSync(p, { recursive: true, force: true });
                removed.push(id);
              }
              return send(200, { ok: true, results, removed, skippedStale: stale.filter((x) => !removed.includes(x)), resourceRoot: RESOURCE });
            }
            removals = detail;
          }
        }
        send(200, { ok: true, results, removals, resourceRoot: RESOURCE });
      } catch (e) { send(400, { ok: false, error: String((e && e.message) || e) }); }
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/sizes') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 512 * 1024) { send(413, { ok: false, error: 'payload 过大' }); req.destroy(); } });
    req.on('end', () => {
      try {
        const items = JSON.parse(body || '{}').items;
        if (!Array.isArray(items) || items.length > 500) throw new Error('items 格式错误');
        const sizes = items.map((it) => {
          const id = slug(it.rid || it.name);
          let research = null; const researchPaths = id ? findResearchDirs(id) : [];
          for (const rel of researchPaths) research = (research || 0) + dirSize(path.join(RESEARCH, rel));
          let resource = null;
          let usedBy = [];
          if (id) {
            const rp = findItemDir(id);
            if (rp) resource = dirSize(rp);
            try {
              const m = fs.readFileSync(path.join(rp, 'meta.yaml'), 'utf8').match(/^used_by:\s*(.+)$/m);
              if (m) usedBy = m[1].replace(/[\[\]'"{}]/g, '').split(',').map((x) => x.trim()).filter(Boolean);
            } catch { /* 无 meta */ }
          }
          return { research, resource, usedBy };
        });
        send(200, { ok: true, sizes });
      } catch (e) { send(400, { ok: false, error: String((e && e.message) || e) }); }
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/delete-original') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 65536) { send(400, { ok: false, error: 'payload 过大' }); req.destroy(); } });
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const id = slug(data.rid || data.name);
        const matches = findResearchDirs(id);
        if (matches.length > 1) throw new Error(`多个匹配，请手动处理：${matches.join('；')}`);
        const rel = matches[0] || null;
        if (data.dry || !rel) return send(200, { ok: true, rel, deleted: false });
        // 2026-11-17 用户拍板：取消废纸篓，直接永久删除
        fs.rmSync(path.join(RESEARCH, rel), { recursive: true, force: true });
        send(200, { ok: true, rel, deleted: true });
      } catch (e) { send(400, { ok: false, error: String((e && e.message) || e) }); }
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/taizhang/append') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 65536) { send(400, { ok: false, error: 'payload 过大' }); req.destroy(); } });
    req.on('end', () => {
      try {
        const row = JSON.parse(body || '{}').row;
        if (!Array.isArray(row) || row.length < 4) throw new Error('row 格式错误');
        const out = taizhangAppendRow(read(FILES.taizhang), row);
        atomicWrite(FILES.taizhang, out.endsWith('\n') ? out : out + '\n');
        send(200, { ok: true, taizhang: read(FILES.taizhang) });
      } catch (e) { send(400, { ok: false, error: String((e && e.message) || e) }); }
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/save') {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > 4 * 1024 * 1024) { send(413, { ok: false, error: 'payload 过大' }); req.destroy(); }
    });
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const saved = {};
        if (typeof data.huangye === 'string') {
          if (data.huangyeHash && hash32(read(FILES.huangye)) !== data.huangyeHash) {
            throw new Error('黄页已在页面加载后被外部修改，请先点「重载」再保存');
          }
          atomicWrite(FILES.huangye, data.huangye.endsWith('\n') ? data.huangye : data.huangye + '\n');
          saved.huangye = true;
        }
        if (Array.isArray(data.taizhangAppend) && data.taizhangAppend.length) {
          let text = read(FILES.taizhang);
          for (const row of data.taizhangAppend) {
            if (!Array.isArray(row) || row.length < 4) throw new Error('台账行格式错误');
            text = taizhangAppendRow(text, row);
          }
          atomicWrite(FILES.taizhang, text.endsWith('\n') ? text : text + '\n');
          saved.taizhang = true;
        }
        if (Array.isArray(data.cibiaoOps) && data.cibiaoOps.length) {
          const text = applyCibiaoOps(read(FILES.cibiao), data.cibiaoOps);
          atomicWrite(FILES.cibiao, text.endsWith('\n') ? text : text + '\n');
          saved.cibiao = true;
        }
        send(200, { ok: true, saved, cibiao: read(FILES.cibiao), taizhang: read(FILES.taizhang), huangye: read(FILES.huangye) });
      } catch (e) { send(400, { ok: false, error: String((e && e.message) || e) }); }
    });
    return;
  }
  if (req.method === 'GET') {
    // 未知路径一律跳回首页（防地址栏误粘文字导致 404 白页）
    res.writeHead(302, { Location: '/' });
    return res.end();
  }
  send(404, { ok: false, error: 'not found' });
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 被占用，换个端口：node server.mjs <port>`);
    process.exit(1);
  }
  throw e;
});
server.listen(PORT, '127.0.0.1', () => {
  console.log('资源整理 · 管理台');
  console.log(`  http://127.0.0.1:${PORT}`);
  console.log(`  管理文件: 黄页.md / 词表.yaml / 台账.md（目录: ${LIB}）`);
});
