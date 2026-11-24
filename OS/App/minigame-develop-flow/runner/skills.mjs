/* 技能库索引（S1 · 2026-11-19）：扫本地技能库（App 池 / 单 App 专属 / AssetLib 技能库 item），
   凡目录含 SKILL.md 即一技能——frontmatter 自动提 name+description 出索引（零人工兜底；
   工具技能卡=点名精修层，见 00 标准第十二节）。运行期只读。
   2026-11-23 v1.2.1 起任务书不再注入全量索引（172 项曾占 ~3.3 万字/份）——改按 skills.yaml 装备表给（见文件末尾）。 */
import fs from 'node:fs';
import path from 'node:path';

function frontOf(txt) {
  const m = String(txt).match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const out = {};
  if (!m) return out;
  const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const km = lines[i].match(/^([\w-]+)\s*:\s*(.*)$/);
    if (!km) continue;
    let v = km[2].trim();
    if (/^[>|]-?$/.test(v)) {   /* 块标量（>/|-）：收后续非键行拼接 */
      const buf = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (/^([\w-]+)\s*:/.test(lines[j])) { i = j - 1; break; }
        buf.push(lines[j].trim());
      }
      v = buf.join(' ');
    }
    out[km[1]] = v;
  }
  return out;
}

/** 扫描多个技能库根（绝对路径数组）：返回 [{ dir, name, desc }]；坏技能跳过不阻塞 */
export function scanSkillIndex(roots) {
  const skills = [];
  const seen = new Set();
  const walk = (dir, depth) => {
    if (depth > 8) return;
    let es = [];
    try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    if (es.some((e) => e.isFile() && e.name === 'SKILL.md')) {
      try {
        const front = frontOf(fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8'));
        const key = path.resolve(dir);
        if (!seen.has(key)) {
          seen.add(key);
          skills.push({ dir, name: front.name || path.basename(dir), desc: (front.description || '').replace(/\s+/g, ' ').slice(0, 90) });
        }
        return;   /* 技能目录不再下钻（技能不嵌套技能） */
      } catch { /* 坏技能跳过 */ }
    }
    for (const e of es) {
      if (e.name.startsWith('.') || e.name.startsWith('_') || e.name === 'node_modules') continue;
      if (e.isDirectory()) walk(path.join(dir, e.name), depth + 1);
    }
  };
  for (const r of roots || []) walk(r, 0);
  return skills;
}

/* ── 技能装备表（v1.2.1 · 2026-11-23 厂长定调「每个岗位的技能提前选定；运行期选的只限与游戏内容相关的」）──
   App 根 skills.yaml 两层：standing=岗位常备（项目本身的装备，随角色走，每单都带，不在运行期挑）；
   runtime=运行期池（只放与游戏内容对口的），由素材卡管理员配料时按本单契约挑，结果落 pick.json.skills。
   本文件只管「读表 + 按名解析成技能路径」；挑哪些运行期技能归 bots/pickman.mjs。 */
const listOf = (s) => String(s || '').replace(/^\[|\]$/g, '').split(/[,，|]+/).map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);

/** 读 skills.yaml → { standing: { bot: [name…] }, runtime: [{ name, roles, kw, gate }] }；没有这张表=空表（任务书不带技能） */
export function loadRoster(appDir) {
  const out = { standing: {}, runtime: [] };
  let txt = '';
  try { txt = fs.readFileSync(path.join(appDir, 'skills.yaml'), 'utf8'); } catch { return out; }
  let sec = null;
  for (const line of txt.split(/\r?\n/)) {
    if (!line.trim() || /^\s*#/.test(line)) continue;
    const sm = line.match(/^([\w-]+):\s*$/);
    if (sm && !line.startsWith(' ')) { sec = sm[1]; continue; }
    if (sec === 'standing') {
      const m = line.match(/^\s+([\w-]+)\s*:\s*(.*)$/);
      if (m) out.standing[m[1]] = listOf(m[2]);
    } else if (sec === 'runtime') {
      const m = line.match(/^\s*-\s*\{(.*)\}\s*$/);
      if (!m) continue;
      const item = {};
      for (const kv of m[1].split(/,(?=\s*[\w-]+\s*:)/)) { const p = kv.trim().match(/^([\w-]+)\s*:\s*(.*)$/); if (p) item[p[1]] = p[2].trim(); }
      if (item.name) out.runtime.push({ name: item.name, roles: listOf(item.roles), kw: listOf(item.kw), gate: listOf(item.gate) });
    }
  }
  return out;
}

function skillRoots(ctx) {
  return String(ctx.skillLibs || '').split('|').map((s) => s.trim()).filter(Boolean)
    .map((r) => path.resolve(ctx.ROOT, r)).filter((r) => { try { return fs.statSync(r).isDirectory(); } catch { return false; } });
}
function skillsByName(ctx) {
  const byName = new Map();
  for (const s of scanSkillIndex(skillRoots(ctx))) if (!byName.has(s.name)) byName.set(s.name, s);
  return byName;
}
const packSkill = (byName, name, via, hits) => {
  const s = byName.get(name);
  return s ? { name, desc: s.desc, path: path.join(s.dir, 'SKILL.md'), via, hits: hits || [] } : { name, missing: true, via, hits: hits || [] };
};

/** 运行期池全表（需求理解师点工具、素材卡管理员选技能都用它）→ [{ name, desc, path, roles, kw, gate }]；表里写错的名字不带 */
export function runtimePool(ctx) {
  const byName = skillsByName(ctx);
  return loadRoster(ctx.APP).runtime.filter((e) => byName.has(e.name)).map((e) => ({ ...packSkill(byName, e.name, '运行期'), roles: e.roles, kw: e.kw, gate: e.gate }));
}

/** 某岗在本单的技能装备：standing（按表）+ runtime（pick.json.skills 里 roles 含本岗的，去掉与常备重复的） */
export function skillEquip(ctx, bot) {
  const byName = skillsByName(ctx);
  const roster = loadRoster(ctx.APP);
  const standing = (roster.standing[bot] || []).map((n) => packSkill(byName, n, '常备'));
  const runtime = [];
  try {
    const pj = JSON.parse(fs.readFileSync(ctx.wsOf('docs/pick.json'), 'utf8'));
    for (const k of pj.skills || []) if (Array.isArray(k.roles) && k.roles.includes(bot) && !standing.some((s) => s.name === k.name)) runtime.push(packSkill(byName, k.name, '运行期', k.hits));
  } catch { /* 没有配料候选单=没有运行期技能 */ }
  return { standing, runtime };
}
