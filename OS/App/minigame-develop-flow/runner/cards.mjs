/* 素材卡索引（双读）：v3 项目卡（2026-11-19 卡随实体——AssetLib 全树各 Cards 目录）+ 旧货架（assetCards 引用，迁移期）。
   卡=轻件（指针+参数级提示），实体沿卡 source 定点快照——运行期只读，挑选全由大脑按单点名。
   v3 协议唯一登记处 = Develop/1-项目开发/游戏素材化/00-游戏素材特征标准.md（三级分类/intent/content/两类卡+工具技能类）。 */
import fs from 'node:fs';
import path from 'node:path';

/** frontmatter 解析：--- 围栏内平铺标量 + 内联数组（[a, b] → a·b 顿号串） */
export function parseCardFront(txt) {
  const m = String(txt).match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const out = {};
  if (!m) return out;
  for (const line of m[1].split(/\r?\n/)) {
    const km = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (!km) continue;
    let v = km[2].trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean).join('·');
    out[km[1]] = v;
  }
  return out;
}

/** v3 项目卡扫描（卡随实体）：走 assetLib 全树，凡 Cards/ 子树内的 .md 都是卡（Cards/ 直下=项目级特征卡，
   Cards/<主类型>/ 下=素材卡）；`_` 前缀与 README 跳过；dedup key=source|父目录|文件名；坏卡跳过不阻塞 */
/** opts.includeTool（2026-11-23 v1.2.0）：true=工具卡/总卡也返回（需求理解师的「工具箱」要点名工具卡） */
export function scanProjectCards(assetLibRoot, opts = {}) {
  const cards = [];
  const seen = new Set();
  const walk = (dir, inCards, depth) => {
    if (depth > 7) return;
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const isCards = path.basename(dir) === 'Cards';
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full, inCards || isCards, depth + 1); continue; }
      if (!(inCards || isCards) || !e.name.endsWith('.md') || e.name === 'README.md') continue;
      try {
        const front = parseCardFront(fs.readFileSync(full, 'utf8'));
        if (!opts.includeTool && (front.card === '工具技能类' || front.card === '资源总卡')) continue; // 能力卡/导航卡不进素材甄选（00 标准 §12+卡种判定表）
        const folder = e.name.startsWith('真源') ? path.basename(path.dirname(full)) : ''; // 文件夹卡：真源.md 所在目录名=卡名
        const key = (front.source || dir) + '|' + path.basename(path.dirname(full)) + '|' + (folder || e.name);
        if (seen.has(key)) continue;
        seen.add(key);
        cards.push({ path: full, ...(folder ? { folder, name: folder } : {}), ...front });
      } catch { /* 坏卡跳过 */ }
    }
  };
  walk(assetLibRoot, false, 0);
  return cards;
}

/** 旧货架扫描（迁移期双读）：一类型一目录，一卡一 .md；协议 = AssetCards/Game/README.md */
export function scanAssetCards(root) {
  const cards = [];
  let types = [];
  try { types = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.') && !d.name.startsWith('_')); } catch { return cards; }
  for (const t of types) {
    let files = [];
    try { files = fs.readdirSync(path.join(root, t.name)).filter((f) => f.endsWith('.md') && !f.startsWith('_') && f !== 'README.md'); } catch { continue; }
    for (const f of files) {
      try {
        const p = path.join(root, t.name, f);
        cards.push({ path: p, type: t.name, ...parseCardFront(fs.readFileSync(p, 'utf8')) });
      } catch { /* 坏卡跳过 */ }
    }
  }
  return cards;
}
