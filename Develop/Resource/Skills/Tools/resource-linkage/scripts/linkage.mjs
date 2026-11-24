#!/usr/bin/env node
// resource-linkage · 资源使用登记扫描 + 升级联动清单
// 用法: node linkage.mjs              # 全景：消费方 × 资源 × 版本差异（🔵待联动）
//       node linkage.mjs --who <id>   # 反查：谁在用该资源
//       node linkage.mjs --unused     # 从未被任何消费方登记的资源
// 只读不写。登记制约定见 Skills/Flows/resource-ops/SKILL.md：
//   消费方拷贝使用份时在其目录登记 uses.yaml（id/version/copied/into/note）；
//   活读型消费方（不拷贝、实时读全库）写 `uses: all`。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', '..', '..'); // 项目根（scripts→asset-carding…→Skills→Resource→Develop→根）
const ASSET = path.join(ROOT, 'Develop', 'Resource', 'AssetLib');
const CONSUMER_ROOTS = [
  { label: 'OS/App', dir: path.join(ROOT, 'OS', 'App') },
  { label: 'OS/Engine', dir: path.join(ROOT, 'OS', 'Engine') },
];

/* AssetLib 条目清单：含 meta.yaml 的目录=条目，否则下钻（游戏/子类/条目） */
function items() {
  const out = {};
  const walk = (dir) => {
    let es;
    try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_')) continue;
      const p = path.join(dir, e.name);
      if (fs.existsSync(path.join(p, 'meta.yaml'))) {
        let version = '';
        try { version = (fs.readFileSync(path.join(p, 'meta.yaml'), 'utf8').match(/^version:\s*"?([^"\n]*)"?\s*$/m) || [])[1] || ''; } catch { /* 忽略 */ }
        out[e.name] = { dir: p, version };
      } else walk(p);
    }
  };
  walk(ASSET);
  return out;
}

/* 解析 uses.yaml：`uses: all` = 活读全库；否则 - id/version/copied/into/note 列表 */
function readUses(dir) {
  const p = path.join(dir, 'uses.yaml');
  if (!fs.existsSync(p)) return null;
  const text = fs.readFileSync(p, 'utf8');
  if (/^\s*uses:\s*all\s*$/m.test(text)) return { all: true, list: [] };
  const list = [];
  let cur = null;
  for (const line of text.split('\n')) {
    const id = line.match(/^\s*-\s+id:\s*(\S+)/);
    if (id) { cur = { id: id[1] }; list.push(cur); continue; }
    if (!cur) continue;
    const kv = line.match(/^\s+(version|copied|into|note):\s*(.*)$/);
    if (kv) cur[kv[1]] = kv[2].split(/\s+#/)[0].trim().replace(/^["']|["']$/g, '');
  }
  return { all: false, list };
}

const registry = [];
for (const root of CONSUMER_ROOTS) {
  let es;
  try { es = fs.readdirSync(root.dir, { withFileTypes: true }); } catch { continue; }
  for (const e of es) {
    if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const uses = readUses(path.join(root.dir, e.name));
    if (uses) registry.push({ consumer: `${root.label}/${e.name}`, ...uses });
  }
}

const lib = items();
const argv = process.argv.slice(2);
const whoIdx = argv.indexOf('--who');

/* --who <id> 反查 */
if (whoIdx >= 0) {
  const id = argv[whoIdx + 1];
  if (!id || !lib[id]) { console.error(`资源不存在：${id}（AssetLib 无此条目）`); process.exit(1); }
  console.log(`${id}（现版本 ${lib[id].version || '—'}）被引用：`);
  let n = 0;
  for (const r of registry) {
    if (r.all) { console.log(`  · ${r.consumer}  （活读全库 uses: all）`); n++; continue; }
    for (const u of r.list) {
      if (u.id !== id) continue;
      const stale = u.version && u.version !== lib[id].version;
      console.log(`  · ${r.consumer}  锚点 ${u.version || '—'}${stale ? ` → 现 ${lib[id].version}  🔵待联动` : '  ✓一致'}${u.into ? ` · into ${u.into}` : ''}`);
      n++;
    }
  }
  if (!n) console.log('  （无登记消费者）');
  process.exit(0);
}

/* --unused 从未登记的资源 */
if (argv.includes('--unused')) {
  const used = new Set();
  for (const r of registry) { if (r.all) continue; for (const u of r.list) used.add(u.id); }
  const unused = Object.keys(lib).filter((id) => !used.has(id));
  console.log(`未被登记的资源 ${unused.length}/${Object.keys(lib).length}：`);
  for (const id of unused) console.log(`  - ${id}  （${lib[id].version || '无版本'}）`);
  process.exit(0);
}

/* 默认全景 */
console.log(`消费方 ${registry.length} 个 · AssetLib 条目 ${Object.keys(lib).length} 个\n`);
let stale = 0;
for (const r of registry) {
  console.log(`■ ${r.consumer}${r.all ? '  （活读全库）' : ''}`);
  if (r.all) continue;
  if (!r.list.length) { console.log('  （空登记）'); continue; }
  for (const u of r.list) {
    const item = lib[u.id];
    if (!item) { console.log(`  - ${u.id}  ⚠️ 资源不存在（已被移除？）`); continue; }
    if (!u.version) { console.log(`  - ${u.id}  （未记锚点）现 ${item.version || '—'}`); continue; }
    if (u.version === item.version) console.log(`  - ${u.id}  ✓ ${u.version}`);
    else { console.log(`  - ${u.id}  🔵 待联动：用时 ${u.version} → 现 ${item.version}`); stale++; }
  }
}
console.log(`\n${stale ? `🔵 待联动 ${stale} 条——拍板后逐个：重拷使用份 + bump uses.yaml version + 台账记一行` : '全部一致，无待联动'}`);
