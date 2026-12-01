// 检查「改过的副本」：搭一个临时 App 目录（runner.mjs 与改过的文件用副本，其余软链到正式目录），跑 dry 看任务书。
// 注意 runner.mjs 必须用拷贝——Node 会把软链解析成真实路径，那样临时副本就失效了（2026-11-24 自己踩过）。
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const APP = '/Users/dongchunguang/DCG/Work/XX_MiniGame2/OS/App/minigame-feed-flow';
const TMP = '/tmp/pg-s2/stage-check';
const NEW = '/tmp/pg-s2/next-app';   // 改过的副本：runner/brief.mjs、references/taste.md、references/seeds.yaml
fs.rmSync(TMP, { recursive: true, force: true });
const SUBS = ['', 'runner', 'references', 'bots', 'console', 'icon', 'build/openmausbot', 'build/openmausbot/souls'];
for (const sub of SUBS) fs.mkdirSync(TMP + '/' + sub, { recursive: true });
const changed = new Set(['runner/brief.mjs', 'references/taste.md', 'references/seeds.yaml']);   // 改过的三个：取副本
const copied = new Set(['runner.mjs', 'references/asks.md']);                                  // 没改但要拷贝的：入口（软链会被解析成真实路径）与新文件
const place = (rel) => {
  const dst = TMP + '/' + rel;
  if (changed.has(rel)) fs.copyFileSync(NEW + '/' + rel, dst);
  else if (copied.has(rel)) fs.copyFileSync(APP + '/' + rel, dst);
  else fs.symlinkSync(APP + '/' + rel, dst);
};
for (const sub of SUBS) for (const f of fs.readdirSync(APP + '/' + sub, { withFileTypes: true })) if (f.isFile()) place(sub ? sub + '/' + f.name : f.name);

let bad = 0;
const t = (name, ok, x) => { console.log((ok ? '  ✓ ' : '  ✗ ') + name + (x ? '   ' + String(x).slice(0, 220) : '')); if (!ok) bad++; };
const { parseSeeds } = await import(TMP + '/runner/yamlmini.mjs');
const seeds = parseSeeds(fs.readFileSync(TMP + '/references/seeds.yaml', 'utf8'));
const g = seeds.groups.find((x) => x.id === 'render');
t('种子名录：7 组，渲染管线组 7 个仓库 + 3 个搜索串', seeds.groups.length === 7 && !!g && g.repos.length === 7 && g.queries.length === 3, seeds.groups.map((x) => x.id).join(' '));
const topic = '框架选型深读：ECS / 事件与响应式 / GAS 技能系统 / 2D 小引擎 / WebGPU 与 three 生态 / 调试小件';
const hit = seeds.groups.filter((x) => x.match.some((m) => topic.toLowerCase().includes(m.toLowerCase()))).map((x) => x.id);
t('首单那道题对上的组没变（不多出渲染管线）', hit.join(' ') === 'ecs reactive gas engine2d webgpu devtools', hit.join(' '));
const on = (q) => seeds.groups.filter((x) => x.match.some((m) => q.toLowerCase().includes(m.toLowerCase()))).some((x) => x.id === 'render');
t('渲染的题目能对上渲染组', ['matcap 深读', '风格化渲染', '渲染管线：PBR'].every(on));

const r = spawnSync(process.execPath, [TMP + '/runner.mjs', '--run', '/tmp/pg-s2/run-t01', '--dry'], { encoding: 'utf8' });
t('副本的执行器能跑 dry（三种任务书、四份都装配出来）', r.status === 0 && (r.stdout.match(/\[dry\]/g) || []).length === 4, r.stdout.trim().split('\n').map((l) => l.replace(/^.*→ /, '').replace(/\/tmp\/pg-s2\/run-t01\//, '')).join(' | ') + (r.stderr ? ' ' + r.stderr.slice(0, 200) : ''));
const asks = fs.readFileSync(APP + '/references/asks.md', 'utf8').trim().replace(/^(#{1,2}) /gm, '####$1 ');   // 内联时标题降两级
for (const [f, want] of [['screen/brief.dry.md', false], ['read/brief.dry-1.md', true], ['read/brief.dry-2.md', true], ['refine/brief.dry.md', true]]) {
  const p = '/tmp/pg-s2/run-t01/stages/' + f;
  if (!fs.existsSync(p)) { t(f + ' 生成了', false); continue; }
  const b = fs.readFileSync(p, 'utf8');
  t(f + '：' + (want ? '带着' : '不带') + '三条硬要求全文 · 无拼接错误 · ' + b.length + ' 字', b.includes(asks) === want && !/undefined|\[object|NaN/.test(b));
}
const rb = fs.readFileSync('/tmp/pg-s2/run-t01/stages/read/brief.dry-1.md', 'utf8');
t('深读任务书里三条要求排在「纪律」之前、契约要点之后', rb.indexOf('与我们契约对照') < rb.indexOf('厂长对框架的三条硬要求') && rb.indexOf('厂长对框架的三条硬要求') < rb.indexOf('## 纪律'));
const sb = fs.readFileSync('/tmp/pg-s2/run-t01/stages/screen/brief.dry.md', 'utf8');
t('初评的口味表补上了三条要求（以后的单用得上）', /厂长对框架的三条硬要求/.test(sb));
fs.rmSync(TMP, { recursive: true, force: true });
console.log('\n通过 ' + (9 - bad) + ' / 失败 ' + bad);
process.exitCode = bad ? 1 : 0;
