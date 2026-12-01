#!/usr/bin/env node
/* 自动入库（2026-11-26 厂长定令：取消入库拍板，产线总结阶段自动入资源库）。
   读提炼件目录（本单 WorkSpace/docs/items/ 的资源对象），放对 AssetLib 类型目录。
   三条护栏：① 一律 candidate（发现 verified 改回 candidate 并记一行）② 不覆盖已有同名 ③ 只写资产库，不碰黄页/词表/台账、不碰 8830。
   用法：node ingest.mjs --from <件目录的父目录> [--run <RUN名>] [--root <仓库根>] [--exp <经验库根>] [--as-type <类型目录前缀>] [--dry]
   说明：--from 下每个带 meta.yaml 的子目录算一件；目标类型从 meta 的「建议落库位置/落库位置/location」取，
         取不到按 type 猜（project-snapshot / standard-piece 都落 游戏素材/），再取不到落 开发结构/。2026-11-26 扁平化：五类+冷区，子分类目录取消。
         --exp 给了就把同一批件也拷一份到 <exp>/<RUN>/自动入库/（经验库留痕）。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const flag = (k) => process.argv.includes('--' + k);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(arg('root') || path.join(HERE, '..', '..', '..', '..', '..', '..')); // scripts→auto-ingest→Tools→Skills→Resource→Develop→根
const ASSET = path.join(ROOT, 'Develop', 'Resource', 'AssetLib');
const FROM = path.resolve(arg('from') || '.');
const RUN = arg('run') || path.basename(FROM);
const EXP = arg('exp') ? path.resolve(arg('exp')) : null;
const DRY = flag('dry');
const AS_TYPE = arg('as-type') || '';   // 显式类型前缀（如 '游戏素材'），优先于 type 猜测

const listDir = (p) => { try { return fs.readdirSync(p, { withFileTypes: true }).filter((e) => !e.name.startsWith('.')).map((e) => e.name); } catch { return []; } };
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };
const yamlVal = (txt, keys) => {
  for (const k of keys) {
    const m = txt.match(new RegExp('^' + k + ':\\s*(.+)$', 'm'));
    if (m) return m[1].trim().replace(/^['"]|['"]$/g, '');
  }
  return '';
};

/** 落哪：meta 的建议位置优先 → type 映射 → 暂时存储兜底 */
function destOf(metaTxt, name) {
  if (AS_TYPE) return path.join(AS_TYPE, name);   // 调用方显式指定（开发线资源对象/模块用）
  const hint = yamlVal(metaTxt, ['建议落库位置', '落库位置', 'location', 'dest']);
  if (hint) {
    const rel = hint.replace(/^.*?AssetLib\//, '').replace(/^\/+/, '').replace(/\/+$/, '');
    if (rel && !rel.includes('..')) return rel;
  }
  const type = yamlVal(metaTxt, ['type']);
  if (/project.?snapshot/i.test(type)) return path.join('游戏素材', name);
  if (/standard.?piece/i.test(type)) return path.join('游戏素材', name);
  return path.join('开发结构', name);   // 2026-11-26 暂时存储类取消，兜底开发结构
}

/** 递归把 md 里的 status: verified 改成 candidate（只在卡真源里改，计数回报） */
function demoteVerified(dir) {
  let n = 0;
  const walk = (d) => {
    for (const name of listDir(d)) {
      const p = path.join(d, name);
      let st; try { st = fs.statSync(p); } catch { continue; }
      if (st.isDirectory()) walk(p);
      else if (/^真源\./.test(name)) {
        const s = read(p);
        if (/^status:\s*verified\s*$/m.test(s)) {
          n++;
          if (!DRY) fs.writeFileSync(p, s.replace(/^status:\s*verified\s*$/m, 'status: candidate'));
        }
      }
    }
  };
  walk(dir);
  return n;
}

const result = { run: RUN, from: path.relative(ROOT, FROM), dry: DRY, items: [], exp: null };
const items = listDir(FROM).filter((n) => {
  try { return fs.statSync(path.join(FROM, n)).isDirectory() && fs.existsSync(path.join(FROM, n, 'meta.yaml')); } catch { return false; }
});
for (const name of items) {
  const src = path.join(FROM, name);
  const metaTxt = read(path.join(src, 'meta.yaml'));
  const rel = destOf(metaTxt, name);
  const dst = path.join(ASSET, rel);
  const exists = fs.existsSync(dst);
  const demoted = demoteVerified(src);
  if (!exists && !DRY) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.cpSync(src, dst, { recursive: true });
  }
  result.items.push({ name, to: path.join('AssetLib', rel), skipped: exists, demoted });
}

/* 经验库留痕：同一批件拷一份（不覆盖已有 RUN 目录里的其它内容） */
if (EXP && items.length && !DRY) {
  const expDir = path.join(EXP, RUN, '自动入库');
  fs.mkdirSync(expDir, { recursive: true });
  for (const name of items) {
    const dst = path.join(expDir, name);
    if (!fs.existsSync(dst)) fs.cpSync(path.join(FROM, name), dst, { recursive: true });
  }
  result.exp = path.relative(ROOT, expDir);
}

result.count = items.length;
result.written = result.items.filter((x) => !x.skipped).length;
result.skipped = result.items.filter((x) => x.skipped).length;
console.log(JSON.stringify(result, null, 2));
process.exit(0);
