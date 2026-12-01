#!/usr/bin/env node
// resource-sync · 黄页勾选集 → Develop/Resource 项目库
// 用法: node sync.mjs          # dry 预览（不写文件）
//       node sync.mjs --yes    # 执行（含移除未勾选包）
// 独立实现，无服务依赖。规则与 管理台/server.mjs /api/sync 保持一致。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..'); // Resource 根（scripts→resource-sync→Tools→Skills→Resource）
const LIB = path.join(RES, 'ControlPlatform');
const HUANGYE = path.join(LIB, '黄页.md');
const RESOURCE = path.join(RES, 'AssetLib');
const RESEARCH = path.join(RES, '..', '0-调研');
const AUTO = 'auto:管理台';
const YES = process.argv.includes('--yes');
const TYPE_MAP = { '仓库': 'project-snapshot', '规范': 'spec', '方法论': 'playbook', '素材': 'asset', '工具': 'reference', '报道': 'reference' };

const slug = (n) => String(n || '').toLowerCase()
  .replace(/[（(][^）)]*[）)]/g, ' ').replace(/['’"“”]/g, '')
  .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const today = () => new Date().toISOString().slice(0, 10);
const yamlList = (a) => '[' + a.map((v) => String(v).replace(/[,\[\]]/g, ' ')).join(', ') + ']';
const hasAuto = (p) => { try { return fs.readFileSync(p, 'utf8').includes(AUTO); } catch { return false; } };
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };
const writeNew = (p, t) => { if (fs.existsSync(p)) return false; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); return true; };
const writeAuto = (p, t) => {
  if (fs.existsSync(p)) { if (!hasAuto(p) || read(p) === t) return false; fs.writeFileSync(p, t); return true; }
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); return true;
};

/* 解析黄页（8 列） */
function parse(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length && !/^## /.test(lines[i])) i++;
  const out = [];
  while (i < lines.length) {
    const title = (lines[i].match(/^## (.+)$/) || [])[1] || '';
    i++;
    while (i < lines.length && !/^## /.test(lines[i])) {
      const line = lines[i++];
      if (!line.startsWith('|')) continue;
      const c = line.split('|').slice(1, -1).map((x) => x.trim());
      if (c.length < 7 || c[0] === '条目' || /^-+$/.test(c[0])) continue;
      if (/^综合报告/.test(title)) continue;
      const list = (s) => (s && s !== '—') ? s.split(/[,，]/).map((x) => x.trim()).filter(Boolean) : [];
      const loc = (c[5] || '').split('·').map((x) => x.trim());
      out.push({ name: c[0] === '—' ? '' : c[0], form: c[1] === '—' ? '' : c[1], uses: list(c[2]), techs: list(c[3]), value: c[4] === '—' ? '' : c[4], loc: loc[0] || '调研库', badges: loc.slice(1), inLib: c[6] === '✓', star: (c[7] || '').match(/★/g)?.length || 0, cat: title.replace(/^\d+\s*·\s*/, '') });
    }
  }
  return out;
}

function buildFiles(row, id) {
  const d = today();
  const tags = [row.form].concat((row.techs || []).slice(0, 2));
  if (tags.length < 2 && row.uses && row.uses[0]) tags.push(row.uses[0]);
  const uniq = [...new Set(tags.filter(Boolean))];
  const ch = (row.name || '?').trim().charAt(0).toUpperCase();
  const value = String(row.value || row.name).replace(/\s+/g, ' ').trim();
  return {
    meta: `# 资源档案 · ${AUTO}生成骨架（手改有效；刷新不覆盖本文件）\nid: ${id}\ntype: ${TYPE_MAP[row.form] || 'reference'}\ncategory: ${row.cat || '未分类'}\nstar: ${row.star || 0}\ntags: ${yamlList(uniq)}\nversion: "${d}"\nsource:\n  origin: 黄页同步（来源待补）\n  url: 待补 ⚠️\n  license: 未核 ⚠️\nlocation: Snapshot/（实体待归位；本包为页面信息骨架）\nmeaning: |\n  ${value}\nused_by: [网络资源库]\nupgrade:\n  upstream_watch: { note: ${AUTO}生成，回访节奏待定, watch: manual, last_checked: "${d}" }\n`,
    'tags.yaml': `# ${AUTO}生成，可手改；带此标记会被刷新覆盖\ntags:\n${uniq.map((t) => `  - ${t}`).join('\n')}\n`,
    'intro.md': `<!-- ${AUTO}生成，可手改；带此标记会被刷新覆盖 -->\n${value}\n`,
    'icon.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#2563eb"/><text x="32" y="43" font-size="30" font-family="PingFang SC, sans-serif" fill="#fff" text-anchor="middle">${ch}</text></svg>\n`,
    'page.html': `<!doctype html><!-- ${AUTO}骨架（仅缺失时生成；一旦存在刷新不覆盖） -->\n<html lang="zh-CN"><head><meta charset="utf-8"><title>${row.name}</title><style>body{font:14px/1.7 -apple-system,"PingFang SC",sans-serif;color:#1f2328;max-width:720px;margin:32px auto;padding:0 20px}h1{font-size:20px}h2{font-size:15px;border-left:3px solid #2563eb;padding-left:8px;margin-top:28px}td,th{border:1px solid #e5e7eb;padding:4px 10px;font-size:13px}table{border-collapse:collapse}li{margin:4px 0}</style></head><body>\n<h1>${row.name}</h1>\n<h2>是什么</h2><p>${value.replace(/</g, '&lt;')}</p>\n<h2>为什么值得收藏</h2><ul><li>分类：${row.cat}</li><li>形态：${row.form || '—'}</li>${row.uses.map((u) => `<li>用途：${u}</li>`).join('')}${row.techs.map((t) => `<li>技术：${t}</li>`).join('')}</ul>\n<h2>关键事实</h2><table><tr><th>上游</th><td>待补 ⚠️</td></tr><tr><th>许可</th><td>未核 ⚠️</td></tr><tr><th>收录形态</th><td>页面信息骨架（${d} 生成；实体待归位）</td></tr></table>\n<h2>与本项目的关系</h2><p>整理库黄页条目（位置：${row.loc}）。</p>\n<h2>链接</h2><ul><li>上游：待补</li></ul>\n</body></html>\n`,
  };
}

function setMetaLine(text, key, val) {
  const re = new RegExp(`^${key}:.*$`, 'm');
  if (re.test(text)) return text.replace(re, `${key}: ${val}`);
  if (/^type:.*$/m.test(text)) return text.replace(/^(type:.*)$/m, `$1\n${key}: ${val}`);
  return text.replace(/^(id:.*)$/m, `$1\n${key}: ${val}`);
}

function syncRow(row) {
  const id = slug(row.rid || row.name);
  if (!id) return { name: row.name, action: '错误', detail: '无法生成 id' };
  // 2026-11-26 扁平化：五类+冷区；黄页旧分区名走别名映射，厂长在管理台改完分区即走直连
  const CAT_ALIAS = { 游戏: '游戏素材', 游戏技能库: '游戏技能', 角色库: '开发角色', 技能库: '开发技能', 工具类: '开发结构', 游戏APP: '开发结构', 引擎与管家: '开发结构', 网站记录: '开发结构' };
  const cat = CAT_ALIAS[row.cat] || row.cat || '开发结构';   // 2026-11-26 暂时存储类取消，兜底落开发结构
  const dir = findItem(id) || path.join(RESOURCE, cat, id);
  const f = buildFiles(row, id);
  if (!fs.existsSync(dir)) {
    if (!YES) return { name: row.name, id, action: '将新建' };
    fs.mkdirSync(path.join(dir, 'Snapshot'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'Cards'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'meta.yaml'), f.meta);
    for (const n of ['tags.yaml', 'intro.md', 'icon.svg', 'page.html']) fs.writeFileSync(path.join(dir, 'Icon', n), f[n]);
    return { name: row.name, id, action: '新建', detail: 'meta + Icon 四件套' };
  }
  if (!YES) return { name: row.name, id, action: '将刷新', detail: '（dry 不写）' };
  let wrote = 0;
  const metaPath = path.join(dir, 'meta.yaml');
  if (!fs.existsSync(metaPath)) { fs.writeFileSync(metaPath, f.meta); wrote++; }
  else {
    let t = read(metaPath); const before = t;
    t = setMetaLine(t, 'category', row.cat || '未分类');
    t = setMetaLine(t, 'star', String(row.star || 0));
    if (t !== before) { fs.writeFileSync(metaPath, t); wrote++; }
  }
  if (writeAuto(path.join(dir, 'Icon', 'intro.md'), f['intro.md'])) wrote++;
  if (writeAuto(path.join(dir, 'Icon', 'tags.yaml'), f['tags.yaml'])) wrote++;
  if (writeNew(path.join(dir, 'Icon', 'icon.svg'), f['icon.svg'])) wrote++;
  if (writeNew(path.join(dir, 'Icon', 'page.html'), f['page.html'])) wrote++;
  return { name: row.name, id, action: wrote ? '已刷新' : '已存在·跳过', detail: wrote ? `同步 ${wrote} 项` : '' };
}

/* 主流程 */
const checked = parse(read(HUANGYE)).filter((r) => r.inLib && r.name);
if (!checked.length) { console.error('黄页无勾选条目'); process.exit(1); }
const ids = checked.map((r) => slug(r.rid || r.name));
let existing = [];
const TYPE_DIRS = () => fs.readdirSync(RESOURCE, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_') && d.name !== '暂时存储');
const ITEM_DIRS = () => {
  // item 判定=目录直接含 meta.yaml；否则视为子层递归（深度≤2）——2026-11-26 扁平化后正常都是 2 级，递归只兜历史三层旧档
  const out = [];
  const walk = (dir, depth) => {
    if (depth > 2) return;
    for (const it of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!it.isDirectory() || it.name.startsWith('.') || it.name.startsWith('_')) continue;
      const p = path.join(dir, it.name);
      if (fs.existsSync(path.join(p, 'meta.yaml'))) out.push({ id: it.name, dir: p });
      else walk(p, depth + 1);
    }
  };
  for (const t of TYPE_DIRS()) walk(path.join(RESOURCE, t.name), 0);
  return out;
};
const findItem = (id) => ITEM_DIRS().find((x) => x.id === id)?.dir || null;
try { existing = ITEM_DIRS().map((x) => x.id); } catch { /* 无目录 */ }
const stale = existing.filter((x) => !ids.includes(x));

console.log(`黄页勾选 ${checked.length} 条；Resource 现有 ${existing.length} 包`);
const results = checked.map(syncRow);
for (const r of results) console.log(`  [${r.action}] ${r.name}${r.id ? ' → ' + r.id : ''}${r.detail ? ' · ' + r.detail : ''}`);
if (stale.length) {
  console.log(`待移除（未勾选）${stale.length} 个:`);
for (const id of stale) {
  let unique = false;
  const d = findItem(id);
  if (d) {
    const snap = ['Snapshot', 'Origin'].find((n) => fs.existsSync(path.join(d, n))); // Origin=旧结构兜底
    try { unique = !!snap && fs.readdirSync(path.join(d, snap), { withFileTypes: true }).filter((e) => !e.name.startsWith('.')).length > 0 && !fs.existsSync(path.join(RESEARCH, id)); } catch { /* 无实体目录 */ }
  }
  console.log(`  - ${id}${unique ? '  ⚠️仅存实体（删除后不可恢复）' : ''}`);
}
} else console.log('无待移除');

if (!YES) { console.log('\n-- dry 预览结束。确认无误后加 --yes 执行。'); process.exit(0); }
const removed = [];
for (const id of stale) { const d = findItem(id); if (d) { fs.rmSync(d, { recursive: true, force: true }); removed.push(id); } }
if (removed.length) console.log(`\n已移除 ${removed.length} 个: ${removed.join('、')}`);
console.log(`\n完成。Resource = ${checked.length} 包（与黄页勾选集一致）`);
