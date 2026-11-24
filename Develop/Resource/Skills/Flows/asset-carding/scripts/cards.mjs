#!/usr/bin/env node
// asset-carding · 素材卡索引与体检（只读）· v3 双读版
// 用法: node cards.mjs            # 全景索引：项目内 Cards/（v3 三级分类）
//       node cards.mjs --lint     # 协议体检：v3 缺 major/sub/source/status·status 非法·source 不存在；旧协议同旧规
//       node cards.mjs --by <主类型>  # 只看某主类型（v3）
//       node cards.mjs --write    # 生成索引清单 AssetLib/_cards-index.md（生成物不手改）
// 协议真源=Develop/1-项目开发/游戏素材化/00-游戏素材特征标准.md（v3 卡随项目：AssetLib/**/<项目>/Cards/<主类型>/）
// 旧协议货架已退役（2026-11-20 目录删除；scanShelf 容错自然落空）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RESOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..'); // Resource 根（scripts→asset-carding→Flows→Skills→Resource）
const SHELF = path.join(RESOURCE, 'AssetCards', 'Game'); // 已退役（2026-11-20 删除；下方扫描 try/catch 落空）
const ASSET = path.join(RESOURCE, 'AssetLib');
const PROJ = path.resolve(RESOURCE, '..', '..');            // 仓根（工具卡 source 多为 ROOT 相对）
const APPPOOL = path.join(PROJ, 'Develop', 'App');          // App 技能池（工具卡随库：池根/单 App Skills/Cards/）
const V3_INDEX = path.join(ASSET, '_cards-index.md');
const MAJORS = ['画面资产', '特效', '音频', '玩法', '代码框架', 'UI', '世界内容', '模型'];

/* AssetLib 全部项目（含 meta.yaml 的目录）与 item id 集 */
function libItems() {
  const ids = new Set();
  const walk = (dir) => {
    let es;
    try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_')) continue;
      const p = path.join(dir, e.name);
      if (fs.existsSync(path.join(p, 'meta.yaml'))) ids.add(e.name);
      else walk(p);
    }
  };
  walk(ASSET);
  return ids;
}

/* 解析 frontmatter（新旧协议共用解析，字段要求分检）；文件夹卡传 folderName=卡文件夹名 */
function parseCard(file, kind, group, folderName) {
  const text = fs.readFileSync(file, 'utf8');
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  const card = { file, kind, group, problems: [] };
  if (folderName) card.folder = folderName;
  if (!m) { card.problems.push('缺 frontmatter'); return card; }
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    else v = v.replace(/^["']|["']$/g, '');
    card[kv[1]] = v;
  }
  if (kind === 'tool' || (kind === 'v3' && card.card === '工具技能类')) {
    /* 工具技能类（00 标准第十二节）：卡随库平铺——AssetLib 技能库/游戏APP item Cards/ 与 App 池/单 App Skills/Cards/ */
    kind = 'tool';
    if (card.card !== '工具技能类') card.problems.push('card 应为 工具技能类');
    for (const f of ['name', 'for', 'use', 'source', 'status']) {
      if (!card[f] || (Array.isArray(card[f]) && !card[f].length)) card.problems.push(`缺 ${f}`);
    }
  } else if (kind === 'v3') {
    /* 协议自识别：总卡/特征卡/major 卡走 v3 检；只有 type/id 的旧卡（迁移期共存的旧协议卡）按旧规宽松检 */
    const isZong = card.card === '资源总卡';
    const isV3 = isZong || card.major || card.card === '游戏特征卡' || card.card === '游戏素材类';
    if (isV3) {
      const isFeature = card.card === '游戏特征卡';
      const need = isFeature ? ['card', 'source', 'status'] : isZong ? ['card', 'item', 'summary', 'provides', 'reference', 'status'] : ['card', 'major', 'sub', 'source', 'status'];
      for (const f of need) {
        if (!card[f] || (Array.isArray(card[f]) && !card[f].length)) card.problems.push(`缺 ${f}`);
      }
      if (!isFeature && !isZong && card.major && !MAJORS.includes(card.major)) card.problems.push(`major 非法: ${card.major}（枚举外须评审增补）`);
    } else {
      /* 自由格式卡（如 threejs-cc 案例卡：source/dim/tech）——只要求 status，不套 v3/旧协议硬字段 */
      card.free = !card.type && !card.id;
    }
  } else {
    for (const f of ['id', 'type', 'source', 'status', 'captured']) {
      if (!card[f] || (Array.isArray(card[f]) && !card[f].length)) card.problems.push(`缺 ${f}`);
    }
    if (card.type && card.type !== group) card.problems.push(`type(${card.type})≠目录(${group})`);
  }
  if (card.status && !['candidate', 'verified'].includes(card.status)) card.problems.push(`status 非法: ${card.status}`);
  return card;
}

/* v3 扫描（文件夹卡制 v1.1）：AssetLib 全树 <项目>/Cards/** 的 <卡名>/真源.* 文件夹卡（平铺 .md 留迁移期防御） */
function scanV3() {
  const out = [];
  const headOf = (p) => (fs.readFileSync(p, 'utf8').match(/^---\n([\s\S]{0,600})/) || ['', ''])[1];
  const walkProjects = (dir) => {
    let es;
    try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_')) continue;
      const p = path.join(dir, e.name);
      const cardsDir = path.join(p, 'Cards');
      if (fs.existsSync(path.join(p, 'meta.yaml')) && fs.existsSync(cardsDir)) {
        const scanCards = (cd) => {
          let ces;
          try { ces = fs.readdirSync(cd, { withFileTypes: true }); } catch { return; }
          for (const e2 of ces) {
            if (e2.name.startsWith('.') || e2.name.startsWith('_')) continue;
            const p2 = path.join(cd, e2.name);
            if (e2.isDirectory()) {
              let inner; try { inner = fs.readdirSync(p2); } catch { continue; }
              const truth = inner.find((f) => f.startsWith('真源.'));
              if (truth) {
                const tp = path.join(p2, truth);
                const isTool = /^card:\s*工具技能类/m.test(headOf(tp));
                out.push(parseCard(tp, isTool ? 'tool' : 'v3', '（文件夹卡）', e2.name));
                continue; // 卡文件夹内部不再下钻（assets/ 非卡）
              }
              scanCards(p2); // 主类型层继续下钻
            } else if (e2.name.endsWith('.md') && e2.name !== 'README.md') {
              /* 平铺遗留（迁移期防御） */
              const isTool = /^card:\s*工具技能类/m.test(headOf(p2));
              out.push(parseCard(p2, isTool ? 'tool' : 'v3', '（平铺遗留）'));
            }
          }
        };
        scanCards(cardsDir);
      } else walkProjects(p);
    }
  };
  walkProjects(ASSET);
  return out;
}

/* 旧货架扫描（迁移期双读，批次四退役） */
function scanShelf() {
  const out = [];
  let types;
  try { types = fs.readdirSync(SHELF, { withFileTypes: true }); } catch { return out; }
  for (const t of types) {
    if (!t.isDirectory() || t.name.startsWith('_') || t.name.startsWith('.')) continue;
    let files;
    try { files = fs.readdirSync(path.join(SHELF, t.name)); } catch { continue; }
    for (const f of files) {
      if (!f.endsWith('.md') || f.startsWith('_') || f.startsWith('.')) continue;
      out.push(parseCard(path.join(SHELF, t.name, f), 'legacy', t.name));
    }
  }
  return out;
}

/* 工具技能卡扫描（S6 · 2026-11-19 卡随库）：App 池根 Cards/ + 各单 App Skills/Cards/（AssetLib 技能库
   item 的 Cards/ 已被 scanV3 覆盖，无需另扫）；平铺一卡一 md，_ 前缀与 README 跳过 */
function scanToolCards() {
  const out = [];
  const roots = [path.join(APPPOOL, 'Skills', 'Cards')];
  let apps = [];
  try { apps = fs.readdirSync(APPPOOL, { withFileTypes: true }); } catch { return out; }
  for (const a of apps) {
    if (!a.isDirectory() || a.name.startsWith('.') || a.name.startsWith('_')) continue;
    roots.push(path.join(APPPOOL, a.name, 'Skills', 'Cards'));
  }
  for (const dir of roots) {
    let files;
    try { files = fs.readdirSync(dir); } catch { continue; }
    for (const f of files) {
      if (!f.endsWith('.md') || f.startsWith('_') || f.startsWith('.') || f === 'README.md') continue;
      out.push(parseCard(path.join(dir, f), 'tool', '工具技能类'));
    }
  }
  return out;
}

const argv = process.argv.slice(2);
const byIdx = argv.indexOf('--by');
const scanned = scanV3();
const v3 = scanned.filter((c) => c.kind !== 'tool');          // 素材卡/特征卡/自由案例卡
const toolLib = scanned.filter((c) => c.kind === 'tool');      // AssetLib 平铺工具卡（卡随库）
const legacy = scanShelf();
const tool = [...toolLib, ...scanToolCards()];
let cards = [...v3, ...legacy, ...tool];
if (byIdx >= 0) cards = cards.filter((c) => (c.kind === 'v3' ? c.major === argv[byIdx + 1] : c.type === argv[byIdx + 1]));
const lib = libItems();

const srcExists = (c) => {
  if (!c.source) return false;
  if (c.source.startsWith('http')) return true;
  if (c.kind === 'v3') return fs.existsSync(path.join(RESOURCE, c.source));
  if (c.kind === 'tool') return fs.existsSync(path.join(RESOURCE, c.source)) || fs.existsSync(path.join(PROJ, c.source));
  return lib.has(c.source.split('/')[0]);
};

/* --lint 体检 */
if (argv.includes('--lint')) {
  const seen = new Map();
  const problems = [];
  for (const c of cards) {
    const rel = path.relative(RESOURCE, c.file);
    for (const p of c.problems) problems.push(`${rel} · ${p}`);
    if (c.source && !srcExists(c)) problems.push(`${rel} · source 指向不存在: ${c.source}`);
    const key = c.kind === 'v3'
      ? (c.source || '?') + '/' + path.basename(path.dirname(c.file)) + '/' + path.basename(c.file, '.md')
      : c.kind === 'tool'
        ? (c.name || '?') + '@' + (c.source || '?')
        : c.id;
    if (key && key !== 'null') {
      if (seen.has(key)) problems.push(`标识重复: ${key}（${seen.get(key)} 与 ${rel}）`);
      seen.set(key, rel);
    }
  }
  if (!problems.length) console.log(`✓ 体检通过：v3 ${v3.length} 张 + 工具卡 ${tool.length} 张 + 旧货架 ${legacy.length} 张，协议无问题`);
  else { console.log(`✗ ${problems.length} 个问题：`); for (const p of problems) console.log('  - ' + p); }
  process.exit(problems.length ? 1 : 0);
}

/* --write 索引清单（生成物不手改） */
if (argv.includes('--write')) {
  const rel = (c) => path.relative(ASSET, c.file);
  const lines = ['# 素材卡索引（cards.mjs --write 生成，勿手改）', '', `> v3 ${v3.length} 张（项目内 Cards/）· 工具卡 ${tool.length} 张（卡随库平铺）· 旧货架 ${legacy.length} 张（迁移期）`, ''];
  const byProj = new Map();
  const disp = (c) => c.folder || path.basename(c.file, '.md');
  for (const c of v3) {
    const key = c.folder
      ? path.dirname(path.dirname(c.file))                       // <卡名>/ 的上层（主类型层或 Cards 根）
      : path.dirname(c.file);
    if (!byProj.has(key)) byProj.set(key, { proj: path.relative(ASSET, path.dirname(key)), list: [] });
    byProj.get(key).list.push(c);
  }
  lines.push('## 项目内 Cards（v3 · 文件夹卡）', '');
  for (const [, { proj, list }] of byProj) {
    lines.push(`### ${proj}（${list.length}）`);
    for (const c of list) {
      const name = c.card === '游戏特征卡' ? '游戏特征卡'
        : c.card === '资源总卡' ? (c.id || disp(c))
        : c.major ? (c.major + '/' + (c.sub || '?') + ' · ' + disp(c))
        : disp(c);
      lines.push(`- ${name}  ${c.status === 'verified' ? '★已验证' : '候选'}${c.gameTypes?.length ? ' · 适合:' + c.gameTypes.join('/') : ''}`);
    }
    lines.push('');
  }
  if (tool.length) {
    lines.push('## 工具技能卡（卡随库平铺）', '');
    const byLib = new Map();
    for (const c of tool) {
      const inAsset = c.file.startsWith(ASSET);
      const lib = inAsset
        ? path.relative(ASSET, path.dirname(path.dirname(c.file)))
        : path.relative(PROJ, path.dirname(c.file));
      if (!byLib.has(lib)) byLib.set(lib, []);
      byLib.get(lib).push(c);
    }
    for (const [lib, list] of byLib) {
      lines.push(`### ${lib}（${list.length}）`);
      for (const c of list) {
        const f = Array.isArray(c.for) ? c.for.join('/') : (c.for || '—');
        lines.push(`- ${c.name || path.basename(c.file, '.md')}  ${c.status === 'verified' ? '★已验证' : '候选'} · for=${f} · ${c.use || ''}`);
      }
      lines.push('');
    }
  }
  if (legacy.length) {
    lines.push('## 旧货架 AssetCards/Game（已退役遗留）', '');
    const byType = new Map();
    for (const c of legacy) { if (!byType.has(c.type)) byType.set(c.type, []); byType.get(c.type).push(c); }
    for (const [type, list] of byType) {
      lines.push(`### ${type}（${list.length}）`);
      for (const c of list) lines.push(`- ${c.id || path.basename(c.file, '.md')}  ${c.status === 'verified' ? '★已验证' : '候选'} · source=${c.source || '—'}`);
      lines.push('');
    }
  }
  fs.writeFileSync(V3_INDEX, lines.join('\n') + '\n');
  console.log('✓ 索引清单已生成：' + path.relative(RESOURCE, V3_INDEX) + `（v3 ${v3.length} + 工具 ${tool.length} + 旧 ${legacy.length}）`);
  process.exit(0);
}

/* 默认全景索引 */
const flagOf = (c) => (c.status === 'verified' ? '★已验证' : '候选');
if (v3.length) {
  const byProj = new Map();
  const disp = (c) => c.folder || path.basename(c.file, '.md');
  for (const c of v3) {
    const key = c.folder ? path.dirname(path.dirname(c.file)) : path.dirname(c.file);
    if (!byProj.has(key)) byProj.set(key, { proj: path.relative(ASSET, c.folder ? path.dirname(key) : key), list: [] });
    byProj.get(key).list.push(c);
  }
  console.log(`项目内素材卡（v3 卡随项目 · 文件夹卡）· ${v3.length} 张\n`);
  for (const [, { proj, list }] of byProj) {
    console.log(`■ ${proj}（${list.length}）`);
    for (const c of list) {
      const name = c.card === '游戏特征卡' ? '游戏特征卡·整体' : c.card === '资源总卡' ? (c.id || disp(c)) : c.major ? (c.major + '/' + c.sub) : disp(c);
      console.log(`  - ${disp(c)}  ${flagOf(c)} · ${name}${c.intent?.length ? ' · 意图:' + c.intent.join('/') : ''}`);
    }
    console.log('');
  }
}
if (legacy.length) {
  const byType = new Map();
  for (const c of legacy) { if (!byType.has(c.type)) byType.set(c.type, []); byType.get(c.type).push(c); }
  console.log(`旧货架 AssetCards/Game（迁移期）· ${legacy.length} 张\n`);
  for (const [type, list] of byType) {
    console.log(`■ ${type}（${list.length}）`);
    for (const c of list) {
      console.log(`  - ${c.id || path.basename(c.file, '.md')}  ${flagOf(c)} · source=${c.source || '—'}${c.tech?.length ? ` · ${c.tech.join('/')}` : ''}`);
    }
    console.log('');
  }
}
if (tool.length) {
  console.log(`工具技能卡（卡随库）· ${tool.length} 张\n`);
  for (const c of tool) {
    console.log(`  - ${c.name || path.basename(c.file, '.md')}  ${flagOf(c)} · for=${Array.isArray(c.for) ? c.for.join('/') : c.for || '—'} · ${c.use || ''} · source=${c.source || '—'}`);
  }
  console.log('');
}
if (!cards.length) console.log('（无卡——先按 Skills/Flows/asset-carding 做素材化整理）');
