#!/usr/bin/env node
// butler-upgrade 契约冒烟——零依赖；借 OS/Platform/proxy/mcp.mjs（路径 4 上跳=项目根）
// 用法：node smoke.mjs [期望版本]    期望版本可省（省略则只报实测不断版本）
// 断言：health 身份 / engines / MCP 三工具 / 契约锚点（available 位必有顶层 models.default）；
//       busy>0 只 WARN 不 FAIL（冒烟可在空闲时跑，是否可升级由 SKILL.md 第 0 步判）
import { butlerSnapshot } from '../../../../OS/Platform/proxy/mcp.mjs';

const expect = process.argv[2];
const results = [];
const ok = (name, pass, detail) => results.push({ name, pass, detail }) && pass;
const j = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };

// ① health 身份握手
let version = '';
try {
  const h = await j('http://127.0.0.1:8799/api/health');
  version = h.version || '';
  ok('health 身份', h.app === 'openmausbot', `app=${h.app} version=${version} pid=${h.pid}`);
} catch (e) { ok('health 身份', false, String(e.message || e)); }
if (expect) ok('版本一致', version === expect, `期望 ${expect} 实测 ${version || '无'}`);

// ② engines 就绪大脑数
try { const e = await j('http://127.0.0.1:8799/api/health/engines'); ok('engines 口', Number.isFinite(e.engines), `engines=${e.engines}`); }
catch (e) { ok('engines 口', false, String(e.message || e)); }

// ③ MCP 三工具 + 契约锚点
try {
  const s = await butlerSnapshot();
  const bots = s.bots.data?.bots || [];
  const inst = s.models.data?.instances || [];
  ok('MCP list_bots', s.bots.ok && Array.isArray(bots), `${bots.length} 只：${bots.map(b => b.name).join('/')}`);
  ok('MCP list_channels', s.channels.ok, '（team.yaml 无频道定义时空=正常）');
  ok('MCP list_available_models', s.models.ok && Array.isArray(inst), `实例 ${inst.length} 位`);
  const shapeOk = inst.every(i => i.snapshot && typeof i.snapshot.state === 'string');
  const avail = inst.filter(i => i.snapshot?.state === 'available');
  const contractOk = avail.every(i => i.models?.default);           // dispatch.mjs 挑脑依据：顶层 models.default
  ok('契约锚点（state+顶层 models.default）', shapeOk && contractOk,
    `available=${avail.length}：${avail.map(i => `${i.instanceId}:${i.models?.default}`).join(', ')}`);
  const busy = bots.filter(b => b.busy);
  ok('busy 位', true, busy.length ? `WARN busy=${busy.length}（${busy.map(b => b.name).join(',')}）——升级行动手册判` : '全空闲 ✓');
} catch (e) { ok('MCP 快照', false, String(e.message || e)); }

// 汇总
const fail = results.filter(r => !r.pass);
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}  ${r.detail}`);
console.log(fail.length ? `\n✗ ${fail.length} 项挂——查契约漂移，勿静默改我方代码适配，先报差异` : '\n✓ 冒烟全绿');
process.exit(fail.length ? 1 : 0);
