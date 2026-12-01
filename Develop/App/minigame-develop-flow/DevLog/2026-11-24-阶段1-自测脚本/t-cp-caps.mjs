// 回滚点两个上限的验证（测试实例 8833 + 测试单 RUN-1124-T02）：经回滚接口触发「回滚前快照」来看新档装了什么。
import fs from 'node:fs';
import path from 'node:path';
const B = 'http://127.0.0.1:8833', T = '/Users/dongchunguang/DCG/Work/XX_MiniGame2/Runtime/tasks/minigame-develop-flow-RUN-1124-T02';
const junk = T + '/WorkSpace/assets/_junk', cps = T + '/checkpoints';
let pass = 0, fail = 0; const t = (n, c, x) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (x ? '   ' + x : '')); };
const rb = async () => (await fetch(B + '/api/playground-rollback?app=minigame-develop-flow&run=RUN-1124-T02', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: 'minigame-develop-flow', run: 'RUN-1124-T02', cp: 1 }) })).json();
const reset = () => { for (const d of fs.readdirSync(cps)) if (/^cp-\d+$/.test(d) && d !== 'cp-1') fs.rmSync(path.join(cps, d), { recursive: true, force: true }); fs.rmSync(junk, { recursive: true, force: true }); };
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
const newest = () => { const n = Math.max(...fs.readdirSync(cps).map((d) => Number(d.slice(3)) || 0)); return path.join(cps, 'cp-' + n); };
const look = () => { const p = newest(), m = JSON.parse(fs.readFileSync(p + '/meta.json', 'utf8')), all = walk(p).filter((f) => !f.endsWith('meta.json')); let bytes = 0; for (const f of all) bytes += fs.statSync(f).size;
  return { n: m.n, files: m.files, truncated: m.truncated, mb: bytes / 1048576, count: all.length, big: all.some((f) => /big\.bin/.test(f)), junk: all.filter((f) => /_junk/.test(f)).length, src: all.filter((f) => /\/WorkSpace\/src\//.test(f)).length, assets: all.filter((f) => /\/WorkSpace\/assets\//.test(f)).length }; };
const put = (name, mb) => { fs.mkdirSync(junk, { recursive: true }); fs.writeFileSync(junk + '/' + name, Buffer.alloc(Math.round(mb * 1048576))); };

reset(); put('big.bin', 9);   /* 情形 1 */
let r = await rb(); let a = look();
t('情形 1：9MB 的单个大文件不进档（> 8MB）', r.ok && !a.big && a.files === a.count, JSON.stringify(a));
t('情形 1：其余照常整目录进档、不截断', a.truncated === false && a.src >= 2 && a.assets >= 100, 'src ' + a.src + ' · assets ' + a.assets);
reset(); for (let i = 1; i <= 14; i++) put('mid' + i + '.bin', 5);   /* 情形 2 */
r = await rb(); a = look();
t('情形 2：合计超 64MB → 截断，meta.json 记 truncated=true', r.ok && a.truncated === true && a.mb <= 64.01, JSON.stringify(a));
t('情形 2：先装的 src/ 与 assets/ 原件都在，丢的是后面超限的填充文件', a.src >= 2 && a.assets - a.junk >= 100, 'src ' + a.src + ' · 非 _junk 的 assets ' + (a.assets - a.junk) + ' · 进档的填充 ' + a.junk + '/14');
reset(); r = await rb(); a = look();
t('清掉填充文件后：不截断、文件数对得上', r.ok && a.truncated === false && a.files === a.count && a.files > 100 && a.mb < 5, JSON.stringify(a));
reset();
console.log('\n通过 ' + pass + ' / 失败 ' + fail);
