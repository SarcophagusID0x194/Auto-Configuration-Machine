/* 资源对象（v1.2.0 · 2026-11-23 厂长定调「每个对象一个文件夹，游戏层引用即可，可任意编辑」）：
   assets/<对象名>/ = meta.yaml（对象档案）+ reference/（参考资源）+ derived/（改进资源）+ codegen/（生成脚本与参数）+ out/（当前生效的那一份）。
   游戏层只用句柄 __ASSETS__['<对象名>']——换级、重生成、改文件都不动游戏代码。
   三级链=契约档位的落地：reference=①原资源 / derived=②③改进 / codegen=④⑤代码生成；当前用哪级写 active。
   旧散件（assets/ 下不带 meta.yaml 的目录与文件）照旧按相对路径工作——两种并存，旧 Run 不追诉。
   本模块被 runner（交付验收/汇总清单）、packer（只认 out/）、bots/事实单 共用；meta 解析自带（注释独立成行，值里不剥 #）。 */
import fs from 'node:fs';
import path from 'node:path';

/** meta.yaml：平铺键值；整行注释跳过；行内注释容错（引号串取到闭合引号，裸值剥「 # …」；null 视为空） */
export function readMeta(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (/^["']/.test(v)) { const end = v.indexOf(v[0], 1); if (end > 0) v = v.slice(1, end); }   /* 引号串取到闭合引号（后面的行内注释丢弃） */
    else v = v.replace(/\s+#.*$/, '');                                                           /* 裸值剥行内注释——AI 常顺手写「值  # 说明」（2026-11-23 验证单实录） */
    if (v === 'null' || v === '~') v = '';
    out[m[1]] = v;
  }
  return out;
}

/** assets/ 下的资源对象 → [{ name, dir, meta }]（没有 meta.yaml 的目录不算；读不出的跳过不阻塞） */
export function objectsOf(ws) {
  const root = path.join(ws, 'assets');
  let es = [];
  try { es = fs.readdirSync(root, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of es) {
    if (!e.isDirectory() || e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const mp = path.join(root, e.name, 'meta.yaml');
    if (!fs.existsSync(mp)) continue;
    try { out.push({ name: e.name, dir: path.join(root, e.name), meta: readMeta(mp) }); } catch { /* 坏 meta 跳过 */ }
  }
  return out;
}

/** 当前生效的文件（相对 WorkSpace，如 assets/hero/out/hero.png）：meta.out 优先；没写就取 out/ 下唯一文件；都没有=undefined */
export function activeFile(obj, ws) {
  if (obj.meta.out && fs.existsSync(path.join(obj.dir, obj.meta.out))) return path.posix.join('assets', obj.name, obj.meta.out);
  try {
    const od = path.join(obj.dir, 'out');
    const fs_ = fs.readdirSync(od).filter((f) => !f.startsWith('.'));
    if (fs_.length === 1 && fs.statSync(path.join(od, fs_[0])).isFile()) return path.posix.join('assets', obj.name, 'out', fs_[0]);
  } catch { /* 无 out/ */ }
  return undefined;
}

/** 对象档案 → manifest 行（与手写的散件行同表：file=对象名） */
export function objectRow(obj, ws) {
  const m = obj.meta;
  return {
    file: obj.name, active: m.active || '', path: activeFile(obj, ws) || '', kind: /\.(png|jpe?g|webp|gif)$/i.test(activeFile(obj, ws) || '') ? 'image' : 'code',   /* image=内联成句柄；code=代码生素材，源码并入 */
    source: m.source || '', origin: m.origin || '', card: m.card || '', usage: m.usage || '', calibration: m.calibration || '',
    entry: m.entry || '', access: m.access || '',   /* 条目号；代码形态对象给程序岗的调用说明（美术官会写） */
    chain: { reference: m.reference || '', derived: m.derived || '', codegen: m.codegen || '' },
  };
}

/** 把对象档案汇总进 assets/manifest.json（手写的散件行保留；对象行覆盖同 file 的旧行）→ 返回对象行数 */
export function syncObjectManifest(ctx) {
  const objs = objectsOf(ctx.WS);
  if (!objs.length) return 0;
  const mp = ctx.wsOf('assets/manifest.json');
  let doc = { assets: [] };
  try { const j = JSON.parse(fs.readFileSync(mp, 'utf8')); if (j && typeof j === 'object') doc = j; } catch { /* 无旧清单 */ }
  const names = new Set(objs.map((o) => o.name));
  /* 手写清单里属于某个对象夹的旧行（file 写成「对象名」或「对象名/out/draw.js」）都让位给对象行——否则美术官自己写的清单行会和我们汇总的重复一遍 */
  const owner = (f) => objs.find((o) => f === o.name || f.startsWith(o.name + '/'));
  doc.assets = (Array.isArray(doc.assets) ? doc.assets : []).filter((a) => a && a.file && !owner(String(a.file)));
  for (const o of objs) doc.assets.push(objectRow(o, ctx.WS));
  doc.objects = objs.length;
  fs.mkdirSync(path.dirname(mp), { recursive: true });
  fs.writeFileSync(mp, JSON.stringify(doc, null, 2) + '\n');
  return objs.length;
}
