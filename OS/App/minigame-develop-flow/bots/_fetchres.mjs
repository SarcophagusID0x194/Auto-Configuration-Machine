#!/usr/bin/env node
/* 找料帮手（2026-11-27 二期C · 厂长「找料立强行规则，一定找到相关素材」）：按游戏名从应用商店公开接口
   取官方资料——简介/厂商/评分/类型/截图落 refs/。AI 岗位没有联网搜索工具（2026-11-27 实测），
   上网抓资料这一步由产线板载做；确定性脚本、零 token。抓过即跳过（幂等，.done 记时间）。
   模块用法：fetchStore(runDir, name, country)；CLI：node bots/_fetchres.mjs --run <runDir> --name "<游戏名>" [--country cn]
   纪律：只抓公开接口（itunes.apple.com/search，无需密钥）；抓不到如实写失败原因，不虚构。 */
import fs from 'node:fs';
import path from 'node:path';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 商店截图扩展名按 content-type 定（jpeg→.jpg 其余→.png），内容原样落盘 */
async function saveImg(url, base) {
  const ir = await fetch(url, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0 (minigame-factory; find-materials)' } });
  if (!ir.ok) throw new Error('HTTP ' + ir.status);
  const ct = String(ir.headers.get('content-type') || '');
  const img = base + (ct.includes('jpeg') ? '.jpg' : ct.includes('webp') ? '.webp' : '.png');
  fs.writeFileSync(img, Buffer.from(await ir.arrayBuffer()));
  return img;
}

/** 抓取主入口：runDir=Run 目录；name=游戏名（玩法参考格的《名》或短文本）；幂等；失败抛错（调用方留痕不阻塞） */
export async function fetchStore(runDir, name, country = 'cn') {
  const ws = path.join(runDir, 'WorkSpace');
  const refsDir = path.join(ws, 'refs');
  fs.mkdirSync(refsDir, { recursive: true });
  const slug = String(name).replace(/[^\w\u4e00-\u9fff-]+/g, '').replace(/^[-]+|[-]+$/g, '').slice(0, 24) || 'game';
  const md = path.join(refsDir, 'store-' + slug + '.md');
  const done = path.join(refsDir, 'store-' + slug + '.done');
  if (fs.existsSync(done)) return { skip: true, md, shots: [] };

  const api = 'https://itunes.apple.com/search?term=' + encodeURIComponent(name) + '&country=' + country + '&entity=software&limit=5';
  const res = await fetch(api, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'Mozilla/5.0 (minigame-factory; find-materials)' } });
  if (!res.ok) throw new Error('商店接口 HTTP ' + res.status);
  const d = await res.json();
  const results = d.results || [];
  if (!results.length && country === 'cn') return fetchStore(runDir, name, 'us');   /* 国区没有→美区再试一次 */

  const lines = ['# 商店资料 · ' + name + '（板载抓取）', '',
    '> 来源 itunes.apple.com/search（country=' + (results.length ? country : 'us') + '）· 抓取时间 ' + new Date().toISOString() + '。',
    '> 同名近似游戏可能混在结果里——用哪个由契约/总单裁决；没抓到的字段如实写「无」，不得虚构。', ''];
  const shots = [];
  let i = 0;
  for (const app of results.slice(0, 3)) {
    i++;
    lines.push('## 候选 ' + i + '：' + (app.trackName || '?') + '（' + (app.sellerName || '?') + '）', '',
      '- 评分：' + (app.averageUserRating != null ? app.averageUserRating : '?') + '（' + (app.userRatingCount || 0) + ' 评） · 类型：' + (app.primaryGenreName || '?') + ' · id ' + (app.trackId || '?'), '');
    const desc = String(app.description || '').replace(/\s+/g, ' ').trim();
    if (desc) lines.push('**简介**：' + desc.slice(0, 1200) + (desc.length > 1200 ? '…' : ''), '');
    let n = 0;
    for (const u of (app.screenshotUrls || []).slice(0, 5)) {
      n++;
      try {
        const img = await saveImg(u, path.join(refsDir, 'store-' + slug + '-' + i + '-' + n));
        shots.push(img);
        lines.push('- 官方截图' + n + '：' + img);
      } catch (e) { lines.push('- 截图' + n + ' 抓取失败：' + String(e?.message || e).slice(0, 80)); }
      await sleep(150);
    }
    lines.push('');
  }
  if (!results.length) lines.push('（接口无结果——换了美区也没有。把搜索词与结论写进 find.md，缺口如实上报。）', '');
  fs.writeFileSync(md, lines.join('\n') + '\n');
  fs.writeFileSync(done, new Date().toISOString() + '\n');
  return { ok: true, md, shots, candidates: results.length };
}

/* CLI 入口（板载/人工都能点） */
if (import.meta.url === 'file://' + process.argv[1] || process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
  const runDir = path.resolve(arg('run') || '.');
  const name = arg('name');
  if (!name) { console.error('usage: node bots/_fetchres.mjs --run <runDir> --name "<游戏名>" [--country cn]'); process.exit(1); }
  fetchStore(runDir, name, arg('country') || 'cn')
    .then((r) => { console.log('[fetchres] ' + (r.skip ? '已有（幂等跳过）：' + r.md : (r.candidates || 0) + ' 个候选 · 截图 ' + (r.shots || []).length + ' 张 → ' + r.md)); })
    .catch((e) => { console.error('[fetchres] 失败：' + String(e?.message || e)); process.exit(2); });
}
