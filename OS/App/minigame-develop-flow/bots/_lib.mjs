/**
 * bots/_lib —— 板载 workers 共享库（游戏工厂产线的「手艺」：调色板 / 像素图 / 任务书 / 打包）
 * 零 npm 依赖：PNG 编码用 node:zlib + 手写 chunk；zip 用 store 法（不压缩，本地交付足够）。
 * 被 planner/coder/artist/packer/reworker/publisher 共同 import；runner 不依赖本文件。
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

/* ── 主题调色板（色板即品牌：三套主题 × 难度微调）──────────────────── */
export const THEMES = {
  墨绿: { bg: [24, 32, 26], grid: [32, 44, 36], main: [88, 200, 128], sub: [56, 128, 88], food: [235, 87, 20], text: [238, 244, 236], accent: [255, 179, 71] },
  橙红: { bg: [32, 22, 18], grid: [44, 30, 24], main: [255, 122, 46], sub: [178, 74, 28], food: [94, 200, 160], text: [248, 240, 232], accent: [255, 205, 106] },
  海蓝: { bg: [16, 26, 38], grid: [22, 36, 52], main: [82, 170, 255], sub: [46, 104, 178], food: [255, 199, 88], text: [232, 242, 250], accent: [140, 224, 196] },
};
export const DIFF = { 简单: 0.8, 普通: 1, 困难: 1.35 };   // 难度系数（作用在速度上）
const hex = (rgb) => '#' + rgb.map((n) => n.toString(16).padStart(2, '0')).join('');

/** 游戏运行配置（coder 注入模板 / 前端展示共用同一真源；meta.grid 为返工回灌的网格覆盖） */
export function gameConfig({ title, genre, difficulty = '普通', theme = '墨绿', grid }) {
  const t = THEMES[theme] || THEMES['墨绿'];
  const k = DIFF[difficulty] ?? 1;
  const cell = genre === 'snake' ? (Number(grid) > 0 && 480 % Number(grid) === 0 ? Number(grid) : 24) : 40;
  return {
    title: title || '妙想小游戏', genre, difficulty, theme,
    palette: { bg: hex(t.bg), grid: hex(t.grid), main: hex(t.main), sub: hex(t.sub), food: hex(t.food), text: hex(t.text), accent: hex(t.accent) },
    speed: Math.round((genre === 'snake' ? 130 : 260) / k),   // snake=帧间隔 ms；catch=下落一格 ms
    grid: cell,
  };
}

/* ── PNG 编码（RGBA8 → PNG，bitDepth 8 / colorType 6 / 非隔行）────── */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
export function pngEncode(w, h, rgba) {
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (stride + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ── 像素画布 + 精灵生成（确定性像素美术：无随机、同参数同图）──────── */
export function canvas(w, h) { return { w, h, d: new Uint8Array(w * h * 4) }; }
export function px(c, x, y, [r, g, b, a = 255]) { if (x < 0 || y < 0 || x >= c.w || y >= c.h) return; const i = (y * c.w + x) * 4; c.d[i] = r; c.d[i + 1] = g; c.d[i + 2] = b; c.d[i + 3] = a; }
function rect(c, x, y, w, h, col) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px(c, i, j, col); }
function disc(c, cx, cy, r, col) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r - r * 0.4) px(c, cx + i, cy + j, col); }

/** 各玩法资产清单（美术官按单生产；名字即契约——coder/packer 按名取图） */
export function assetList(genre) {
  return genre === 'catch'
    ? [['gem.png', 16, 16], ['basket.png', 24, 16], ['bg.png', 48, 48], ['logo.png', 120, 24]]
    : [['apple.png', 16, 16], ['head.png', 16, 16], ['bg.png', 48, 48], ['logo.png', 120, 24]];
}
/** 确定性生成全部资产 → { 名: Buffer(png) } */
export function makeAssets({ genre, theme = '墨绿' }) {
  const t = THEMES[theme] || THEMES['墨绿'];
  const out = {};
  const edge = [...t.bg, 255], glow = [...t.grid, 255];
  if (genre === 'snake') {
    const a = canvas(16, 16); disc(a, 8, 9, 6, [...t.food, 255]); disc(a, 6, 7, 2, [255, 255, 255, 255]); rect(a, 8, 2, 2, 4, [t.food[0] ? 60 : 60, 120, 50, 255]); out['apple.png'] = pngEncode(16, 16, a.d);
    const hd = canvas(16, 16); rect(hd, 2, 3, 12, 10, [...t.main, 255]); rect(hd, 3, 4, 10, 3, [...t.sub, 255]); rect(hd, 10, 6, 3, 3, [20, 24, 22, 255]); rect(hd, 4, 6, 2, 2, [250, 250, 250, 255]); out['head.png'] = pngEncode(16, 16, hd.d);
  } else {
    const g = canvas(16, 16); for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const dx = Math.abs(i - 8), dy = Math.abs(j - 8); if (dx + dy <= 7) px(g, i, j, [...(dx + dy <= 3 ? [255, 255, 255] : t.food), 255]); } out['gem.png'] = pngEncode(16, 16, g.d);
    const b = canvas(24, 16); rect(b, 2, 2, 20, 3, [...t.main, 255]); rect(b, 4, 5, 16, 2, [...t.sub, 255]); rect(b, 6, 7, 12, 6, [...t.main.map((n) => Math.max(0, n - 30)), 255]); rect(b, 10, 9, 4, 3, [20, 24, 22, 255]); out['basket.png'] = pngEncode(24, 16, b.d);
  }
  const bg = canvas(48, 48);
  for (let j = 0; j < 48; j++) for (let i = 0; i < 48; i++) px(bg, i, j, (i >> 3) % 2 === (j >> 3) % 2 ? edge : glow);
  rect(bg, 0, 0, 48, 1, [...t.grid, 255]); rect(bg, 0, 47, 48, 1, [...t.grid, 255]);
  out['bg.png'] = pngEncode(48, 48, bg.d);
  const lg = canvas(120, 24), frame = [...t.main, 255];
  rect(lg, 0, 0, 120, 24, [0, 0, 0, 0]);
  for (let i = 0; i < 120; i++) { px(lg, i, 0, frame); px(lg, i, 23, frame); }
  for (let j = 0; j < 24; j++) { px(lg, 0, j, frame); px(lg, 119, j, frame); }
  for (let j = 4; j < 20; j++) for (let i = 6; i < 16; i++) if ((i + j) % 3) px(lg, i, j, [...t.accent, 255]);
  for (let j = 5; j < 19; j++) for (let i = 24; i < 112; i++) if ((i % 4 === 0 && j < 8) || (j === 11 && i > 22)) px(lg, i, j, [...t.text, 255]);
  out['logo.png'] = pngEncode(120, 24, lg.d);
  return out;
}

/* ── 文档与参数 ──────────────────────────────────────────────────── */
export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

/** 策划官的 GDD（游戏设计文档）——玩法/操作/数值/美术清单/验收标准 */
export function gddText({ title, templateName, genre, difficulty, theme, cfg }) {
  const rules = genre === 'snake'
    ? ['吃到苹果身体 +1 节、得分 +10，每 5 个苹果提速一档', '撞墙或撞到自己身体即判负', '暂停：空格；方向：↑↓←→ / WASD']
    : ['宝石下落，左右移动篮子接住：+10 分并连击加成', '漏接 3 颗判负；接住同色 5 连有彩蛋加速度', '移动：←→ / A D / 鼠标跟随'];
  const arts = assetList(genre).map(([n, w, h]) => '- `' + n + '` ' + w + '×' + h + '（主题 ' + theme + '）').join('\n');
  return ['# ' + title + ' · 游戏设计文档（GDD）',
    '',
    '- 玩法模板：' + templateName + '（' + genre + '）',
    '- 难度：' + difficulty + '（速度系数 ×' + (DIFF[difficulty] ?? 1) + '）',
    '- 主题：' + theme,
    '',
    '## 一句话', '单文件 HTML5 小游戏：打开即玩、零依赖、断网可玩，像素风。',
    '',
    '## 玩法规则', ...rules.map((r) => '- ' + r),
    '',
    '## 数值表',
    '- 帧间隔/落速：' + cfg.speed + 'ms（难度联动）',
    '- 网格：' + cfg.grid + 'px（画布 ' + (genre === 'snake' ? 480 : 480) + '×' + (genre === 'snake' ? 480 : 560) + '）',
    '- 调色板：' + Object.entries(cfg.palette).map(([k, v]) => k + '=' + v).join(' '),
    '',
    '## 美术清单（美术官按单生产）', arts,
    '',
    '## 验收标准（厂长）',
    '- output/game.html 双击可玩（单文件、无网络请求）',
    '- 资产与配色符合清单；计分/判负逻辑正确',
    '- build.zip 内含 src/ + assets/ + docs/gdd.md（可追溯重 build）',
    ''].join('\n');
}

/** 返工修正手：驳回原因 → 参数修正（关键词规则，确定性） */
export function reviseParams(params, reason) {
  const r = String(reason || '');
  const p = JSON.parse(JSON.stringify(params));
  const hits = [];
  const has = (...ws) => ws.some((w) => r.includes(w));
  if (has('难', '快', '手残')) { p.difficulty = p.difficulty === '困难' ? '普通' : '简单'; hits.push('难度→' + p.difficulty); }
  else if (has('慢', '无聊', '简单', '没意思')) { p.difficulty = p.difficulty === '简单' ? '普通' : '困难'; hits.push('难度→' + p.difficulty); }
  if (has('颜色', '配色', '丑', '画面', '好看')) { const order = Object.keys(THEMES); p.theme = order[(order.indexOf(p.theme) + 1) % order.length]; hits.push('主题→' + p.theme); }
  if (has('小', '字', '看不清')) { p.grid = Math.round((p.grid || 24) * 1.25); hits.push('网格→' + p.grid); }
  if (!hits.length) { p.difficulty = p.difficulty === '困难' ? '普通' : '简单'; hits.push('默认微调：难度→' + p.difficulty); }
  p.revision_note = '按驳回原因「' + r.slice(0, 40) + '」修正：' + hits.join('；');
  return p;
}

/* ── zip（store 法：本地交付，不压缩，保持零依赖）────────────────── */
export function zipStore(entries) {   // entries: [{name, data:Buffer}]
  const parts = []; const central = []; let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8'); const crc = crc32(e.data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(0, 8);
    lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0, 12); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(e.data.length, 18); lh.writeUInt32LE(e.data.length, 22); lh.writeUInt16LE(name.length, 26);
    parts.push(lh, name, e.data);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(0, 8); cd.writeUInt16LE(0, 10);
    cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(e.data.length, 20); cd.writeUInt32LE(e.data.length, 24);
    cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += 30 + name.length + e.data.length;
  }
  const cdBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cdBuf, eocd]);
}

/** 递归收集目录文件 → [{name(相对), data}]（打包用） */
export function collectDir(dir, prefix = '') {
  const out = [];
  for (const f of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) out.push(...collectDir(p, prefix + f + '/'));
    else out.push({ name: prefix + f, data: fs.readFileSync(p) });
  }
  return out;
}
export const writeFiles = (dir, files) => { for (const [name, data] of Object.entries(files)) { const p = path.join(dir, name); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); } };
