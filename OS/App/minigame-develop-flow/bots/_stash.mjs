/* 收档（2026-11-25）：归档发布时顺手做两件「只核算、不改库」的事。
   厂长当晚认的两条：发布时出「入库候选」清单；验收一出结论就核算转正。
   为什么挂在归档发布：发布在验收通过之后，而发布官是每次新起的板载脚本，改完存盘即生效，不用重启控制台（8830）。
   纪律（2026-11-26 取消入库拍板）：只读本单；写本单 output/ 两份文件 + 自动把新资源对象/模块入资源库（candidate、不覆盖）与经验库。
        自动入走 Develop/Resource/Skills/Tools/auto-ingest，不经控制台 8830；转正仍只由真实产线 Run 触发（verify-cards.mjs --apply），这里不转正。
   被 bots/publisher.mjs 调用；出错由调用方兜住，不许影响发布。 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseGddPicks } from '../runner/pick.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..'); // bots → App → App 目录 → OS → 仓库根
const INGEST = path.join(ROOT, 'Develop/Resource/Skills/Tools/auto-ingest/scripts/ingest.mjs');
const readText = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };
const listDir = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
/** 占位词：策划官在「取自」列写它，表示这一格没有用库里的卡 */
const PLACEHOLDER = new Set(['内置', '参考', '自创']);

/** 这一单新做出来的东西：资源对象（一对象一夹，夹里有 meta.yaml）、模块工写的模块。 */
export function stashList(wsDir) {
  const out = [];
  const walk = (dir, depth) => {
    if (depth > 4) return;
    for (const e of listDir(dir)) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (fs.existsSync(path.join(p, 'meta.yaml'))) out.push({ kind: '资源对象', name: e.name, where: path.relative(wsDir, p), to: '资源库（放对主类型目录）' });
      else walk(p, depth + 1);
    }
  };
  walk(path.join(wsDir, 'assets'), 0);
  for (const e of listDir(path.join(wsDir, 'src', 'modules'))) {
    if (e.isFile() && /\.(m?js|ts)$/.test(e.name)) out.push({ kind: '程序模块', name: e.name, where: path.relative(wsDir, path.join(wsDir, 'src', 'modules', e.name)), to: '引擎的功能库（包壳、自测后），或资源库的代码框架' });
  }
  return out;
}

/** 这一单定案用过的卡：GDD「取自」列里的卡（过滤掉占位词）。 */
export function usedCards(wsDir) {
  const p = parseGddPicks(readText(path.join(wsDir, 'docs', 'gdd.md')));
  if (!p.found) return [];
  const seen = new Set();
  const out = [];
  for (const k of p.picks) {
    if (PLACEHOLDER.has(k.token) || seen.has(k.token)) continue;
    seen.add(k.token);
    out.push({ id: k.token, entry: k.entry || k.slot || '' });
  }
  return out;
}

/** 转正核算：跑资源库现成的核算脚本，默认只核算、不改卡。把全文带回来。 */
export function verifyReport(root = ROOT) {
  const script = path.join(root, 'Develop/Resource/CardStandard/scripts/verify-cards.mjs');
  if (!fs.existsSync(script)) return { ok: false, text: '（转正核算脚本不在：' + path.relative(root, script) + '）', proven: 0, up: 0 };
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8', timeout: 120000, cwd: root });
  const text = (String(r.stdout || '') + (r.stderr ? '\n' + r.stderr : '')).trim();
  const num = (re) => { const m = text.match(re); return m ? Number(m[1]) : 0; };
  return {
    ok: r.status === 0, text,
    proven: num(/【有实证[^\n]*】\s*(\d+)/),
    up: num(/【可晋 verified 的候选】\s*(\d+)/),
  };
}

export function renderStash(list, picks, round) {
  const L = ['# 入库候选（第 ' + round + ' 轮验收通过后，归档发布时出）', '',
    '这一单做完，新做出来的东西列在下面。**总结阶段已自动入资源库（candidate、不覆盖）与经验库，无人工点名**（2026-11-26 取消入库拍板）。', ''];
  if (list.length) {
    L.push('| 是什么 | 名字 | 在哪 | 建议去处 |', '|---|---|---|---|');
    for (const x of list) L.push('| ' + x.kind + ' | ' + x.name + ' | `' + x.where + (x.kind === '资源对象' ? '/' : '') + '` | ' + x.to + ' |');
  } else L.push('这一单没有新做出来的资源对象或程序模块。');
  L.push('');
  if (picks.length) {
    L.push('这一单定案用过的卡（在 GDD「取自」列里定的；它们是「用过」，不是入库候选）：', '');
    for (const c of picks) L.push('- ' + c.id + (c.entry ? '（用在：' + c.entry + '）' : ''));
    L.push('', '这一单验收通过之后，这些卡里在用法账上有产物字据的，转正核算里会算成「有实证」。');
  } else L.push('这一单没有定案用库里的卡。');
  return L.join('\n') + '\n';
}

export function renderVerify(v, runId) {
  return ['# 转正核算（' + runId + ' 归档发布时跑的；只核算，不改卡）', '',
    '规矩：已验证只能由真实产线 Run 触发。某一单厂长验收通过，并且这张卡在这一单有产物字据，才算有实证。',
    '核算只出候选；转正由厂长点头后才跑 `node Develop/Resource/CardStandard/scripts/verify-cards.mjs --apply`。', '',
    v.text, ''].join('\n');
}

/** 归档发布时调一次：写 output/入库候选.md 和 output/转正核算.md，返回一行摘要和要追加进报告的两行。 */
export function wrapUp({ runDir, outDir, round, runId, root }) {
  const ws = path.join(runDir, 'WorkSpace');
  const list = stashList(ws);
  const picks = usedCards(ws);
  fs.writeFileSync(path.join(outDir, '入库候选.md'), renderStash(list, picks, round));
  const v = verifyReport(root);
  fs.writeFileSync(path.join(outDir, '转正核算.md'), renderVerify(v, runId));

  /* 自动入资源库（2026-11-26 取消拍板）：资源对象（assets/ 下一对象一夹）与模块（src/modules/*.js）→ AssetLib，candidate、不覆盖 */
  let ingestInfo = null;
  try {
    const stageDir = path.join(runDir, 'stages', 'publish');
    const packBase = path.join(stageDir, 'auto-ingest');
    fs.rmSync(packBase, { recursive: true, force: true });
    fs.mkdirSync(packBase, { recursive: true });
    for (const x of list) {
      if (x.kind === '资源对象') {
        const src = path.join(ws, x.where);
        const dst = path.join(packBase, 'objects', x.name);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.cpSync(src, dst, { recursive: true });
      } else {
        const src = path.join(ws, x.where);
        const dst = path.join(packBase, 'modules', path.basename(x.where, path.extname(x.where)));
        fs.mkdirSync(dst, { recursive: true });
        fs.copyFileSync(src, path.join(dst, path.basename(x.where)));
        fs.writeFileSync(path.join(dst, 'meta.yaml'), '# ' + x.name + ' · 自动入库（开发线模块）\nid: ' + x.name.replace(/\W/g, '-') + '\ntype: standard-piece\n');
      }
    }
    const expDir = path.join(root, 'Develop', 'Experience', 'minigame-develop-flow');
    const run = spawnSync(process.execPath, [INGEST, '--from', path.join(packBase, 'objects'), '--root', root, '--run', runId, '--exp', expDir, '--as-type', '游戏素材'], { encoding: 'utf8', timeout: 120000 });
    const run2 = spawnSync(process.execPath, [INGEST, '--from', path.join(packBase, 'modules'), '--root', root, '--run', runId, '--exp', expDir, '--as-type', '游戏素材'], { encoding: 'utf8', timeout: 120000 });   // 2026-11-26 扁平化：模块同落游戏素材（卡 major=代码框架）；引擎级模块由厂长点名迁 GameEngine
    const j = (r) => { try { return JSON.parse(r.stdout); } catch { return null; } };
    ingestInfo = { objects: j(run), modules: j(run2) };
  } catch (e) { ingestInfo = { error: String(e?.message || e).slice(0, 120) }; }
  const line = '收档：入库候选 ' + list.length + ' 件（自动入资源库 ' + ((ingestInfo?.objects?.written || 0) + (ingestInfo?.modules?.written || 0)) + ' 件）；转正核算：有实证 ' + v.proven + ' 张、可晋 ' + v.up + ' 张';
  return {
    line,
    report: ['## 收档（归档发布时顺手做的，只核算、不改库）', '',
      '- 入库候选：`入库候选.md`（新做出来的 ' + list.length + ' 件；已自动入资源库 candidate、不覆盖）',
      '- 转正核算：`转正核算.md`（有实证 ' + v.proven + ' 张、可晋 ' + v.up + ' 张；转正由厂长点头后才跑 `--apply`）', ''].join('\n'),
  };
}
