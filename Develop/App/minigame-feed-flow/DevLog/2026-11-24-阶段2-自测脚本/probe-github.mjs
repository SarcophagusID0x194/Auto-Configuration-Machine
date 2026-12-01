// 阶段 2 开工前的「找料通道」探针（只读 GitHub 公开接口，结果打到屏幕）。四段：
//   ① 限额   ② 关键词搜（10 个搜索串，各取星数前 50）  ③ 按名单直取元数据  ④ 简介原始通道与源码压缩包通道的可达性
// 跑法：node probe-github.mjs            未登录限额：搜索 10 次/分钟、其它 60 次/小时——整份跑一遍约用 20 次其它额度
// 结论留档（2026-11-24）：只靠关键词搜会漏掉大半已知名库；简介与压缩包两个通道不占接口限额；git 通道时通时不通。
const H = { 'user-agent': 'minigame-factory-feed', accept: 'application/vnd.github+json', ...(process.env.GITHUB_TOKEN ? { authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {}) };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const j = async (p) => (await fetch('https://api.github.com' + p, { headers: H })).json();
const rl = await j('/rate_limit');
console.log('① 限额：搜索 ' + rl.resources.search.remaining + '/' + rl.resources.search.limit + ' · 其它 ' + rl.resources.core.remaining + '/' + rl.resources.core.limit);
const QS = ['ecs game javascript', 'entity component system typescript', 'gameplay ability system', 'webgpu game engine', 'signals reactive state library', 'js13k game engine', 'event emitter library javascript', 'three.js helpers tools', 'html5 game framework', 'lil gui debug panel javascript'];
const found = new Map();
for (const q of QS) {
  const t0 = Date.now(); const r = await j('/search/repositories?q=' + encodeURIComponent(q) + '&sort=stars&order=desc&per_page=50');
  for (const it of r.items || []) found.set(it.full_name, it);
  console.log('② 「' + q + '」命中 ' + r.total_count + ' · ' + (Date.now() - t0) + 'ms'); await sleep(7000);
}
console.log('   合并去重 ' + found.size + ' 个');
const NAMES = ['pmndrs/koota', 'NateTheGreatt/bitECS', 'kutuluk/js13k-ecs', 'mayakwd/tick-knock', 'ddmills/geotic', 'LastOliveGames/becsy', 'preactjs/signals', 'nanostores/nanostores', 'ai/nanoevents', 'verekia/manapotion', 'tranek/GASDocumentation', 'No78Vino/gameplay-ability-system-for-unity', 'MaiKuraki/UnityStarter', 'KilledByAPixel/LittleJS', 'kaplayjs/kaplay', 'litecanvas/game-engine', 'greggman/wgpu-matrix', 'threlte/three-inspect', 'georgealways/lil-gui', 'mrdoob/stats.js'];
let miss = 0;
for (const n of NAMES) {
  const r = await j('/repos/' + n); await sleep(400);
  if (!r.full_name) { console.log('③ ✗ ' + n + ' → ' + (r.message || '').slice(0, 40)); miss++; continue; }
  console.log('③ ' + String(r.stargazers_count).padStart(6) + ' ★ ' + (r.license?.spdx_id || '无').padEnd(10) + ' ' + (r.language || '-').padEnd(11) + ' 搜得到=' + (found.has(r.full_name) ? '是' : '否') + '  ' + r.full_name);
}
console.log('   名单 ' + NAMES.length + ' 个：没搜到 ' + (NAMES.filter((n) => !found.has(n)).length) + ' 个，直取失败 ' + miss + ' 个');
for (const n of NAMES.slice(0, 5)) {
  const r = await j('/repos/' + n); const b = r.default_branch || 'HEAD'; const t0 = Date.now();
  const rd = await fetch('https://raw.githubusercontent.com/' + n + '/' + b + '/README.md', { headers: { 'user-agent': H['user-agent'] } });
  const z = await fetch('https://codeload.github.com/' + n + '/zip/refs/heads/' + b, { headers: { 'user-agent': H['user-agent'] } });
  const buf = Buffer.from(await z.arrayBuffer());
  let sha = ''; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 0x05 && buf[i + 3] === 0x06) { sha = buf.slice(i + 22, i + 22 + buf.readUInt16LE(i + 20)).toString().slice(0, 8); break; }
  console.log('④ ' + n + '：简介 HTTP ' + rd.status + ' · 压缩包 HTTP ' + z.status + ' ' + (buf.length / 1024).toFixed(0) + 'KB ' + (Date.now() - t0) + 'ms · 尾注里的版本号 ' + (sha || '无'));
}
