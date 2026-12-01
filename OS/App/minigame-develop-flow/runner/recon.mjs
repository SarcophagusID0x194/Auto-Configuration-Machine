/* 素材对账（2026-11-27 一期 · 厂长批准「画面真值线」）：参考工程素材 vs 工作区——
   「技术基线：跟随参考」的单子，参考件的贴图/模型必须真的进了工作区
   （018 实录：原型 19 件 18.8MB 进包 0 件，白卡树一路放行到人工验收）。
   纯函数零依赖：runner/steps.mjs（pack 硬闸）与 bots/autoplay.mjs（报告行）共用同一把尺。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const sha1 = (buf) => crypto.createHash('sha1').update(buf).digest('hex');

/** 参考工程的素材根：refs/input.json 的 proto 路径 + Snapshot/public；无参考工程/无 public 返回 null（不适用） */
export function protoPublicOf(ws) {
  let proto = '';
  try {
    const raw = fs.readFileSync(path.join(ws, 'refs', 'input.json'), 'utf8');
    proto = (JSON.parse(raw).proto?.text || '').match(/[^\s「」]*AssetLib[^\s「」]*/)?.[0] || '';
  } catch { /* 无 input.json（老 Run） */ }
  if (!proto) return null;
  const pub = path.join(proto, 'Snapshot', 'public');
  return fs.existsSync(pub) ? pub : null;
}

/** 遍历目录 → [{ rel, abs, hash }]（跳隐藏文件；读不了的文件跳过不炸） */
function tree(dir, rel, out) {
  let es = []; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of es) {
    if (e.name.startsWith('.')) continue;
    const a = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) tree(a, r, out);
    else { try { out.push({ rel: r, abs: a, hash: sha1(fs.readFileSync(a)) }); } catch { /* 读不了=跳过 */ } }
  }
  return out;
}

/** 对账：参考件 public/ 每文件内容哈希，在工作区（public/、dist/、assets/ 三处树）任一对上即算进场。
    返回 { proto, total, hit, ratio, missing[] }；不适用返回 null。 */
export function reconCoverage(ws) {
  const proto = protoPublicOf(ws);
  if (!proto) return null;
  const protoFiles = tree(proto, '', []);
  if (!protoFiles.length) return null;
  const wsHashes = new Set();
  for (const dir of ['public', 'dist', 'assets']) tree(path.join(ws, dir), '', []).forEach((f) => wsHashes.add(f.hash));
  const missing = protoFiles.filter((f) => !wsHashes.has(f.hash));
  const hit = protoFiles.length - missing.length;
  return { proto, total: protoFiles.length, hit, ratio: hit / protoFiles.length, missing: missing.map((f) => f.rel) };
}
