/* 轻量解析（与 flow.yaml 格式约束配套：单行内联映射列表 + 平铺标量）——纯函数，无上下文依赖 */
import fs from 'node:fs';

/** assets.yaml 的 references 列表解析（格式同 parseFlow 内联映射；独立小解析器不动 parseFlow） */
export function parseAssets(text) {
  const out = []; let on = false;
  for (const line of String(text).split(/\r?\n/)) {
    if (/^references:\s*$/.test(line)) { on = true; continue; }
    if (!on) continue;
    if (/^\S/.test(line)) break;
    const m = line.match(/^\s*-\s*\{(.*)\}\s*$/);
    if (!m) continue;
    const item = {};
    for (const kv of m[1].split(/,(?=\s*[\w-]+\s*:)/)) {
      const p = kv.trim().match(/^([\w-]+)\s*:\s*(.*)$/);
      if (p) item[p[1]] = p[2].trim().replace(/^['"]|['"]$/g, '');
    }
    out.push(item);
  }
  return out;
}

/** flow.yaml：标量 + bots/steps/lanes/edges 四列表（单行内联映射项） */
export function parseFlow(text) {
  const scalars = {};
  const lists = { bots: [], steps: [], lanes: [], edges: [] };
  let cur = null;
  for (const line of String(text).split(/\r?\n/)) {
    if (/^\s*#/.test(line)) continue;
    const sm = line.match(/^([\w-]+):\s*(\S.*)$/);
    if (sm && !line.startsWith(' ')) { scalars[sm[1]] = sm[2].trim(); cur = null; continue; }
    const km = line.match(/^([\w-]+):\s*$/);
    if (km && !line.startsWith(' ')) { cur = lists[km[1]] !== undefined ? km[1] : null; continue; }
    const im = line.match(/^\s*-\s*\{(.*)\}\s*$/);
    if (im && cur) {
      const item = {};
      for (const kv of im[1].split(/,(?=\s*[\w-]+\s*:)/)) {
        const p = kv.trim().match(/^([\w-]+)\s*:\s*(.*)$/);
        if (p) item[p[1]] = p[2].trim().replace(/^['"]|['"]$/g, '');
      }
      lists[cur].push(item);
    }
  }
  return { ...scalars, ...lists };
}

/** 平铺标量 yaml（run.yaml / APP.yaml / bot 卡）——键值行，# 行跳过，行内 ` #注释` 剥离（APP.yaml 有行内注释） */
export function parseFlat(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const clean = line.replace(/\s+#.*$/, '');
    const m = clean.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m && !line.startsWith('#')) out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}
