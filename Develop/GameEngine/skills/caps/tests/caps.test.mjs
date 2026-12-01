import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { collect, diff, toMarkdown } from '../scripts/caps.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, '..', 'scripts', 'caps.mjs');

test('清单读得出东西：版本、模块、技能、样例；每项都带自测和说明', () => {
  const c = collect();
  assert.equal(c.core.version, '0.5.0');
  assert.ok(c.core.exports.includes('createWorld') && c.core.exports.includes('validateRules'));
  assert.ok(c.core.getters.join().includes('flow') && c.core.getters.join().includes('time'));
  assert.ok(c.core.pickerOps.join().includes('nearest'));
  assert.ok(c.core.ops.includes('near') && c.core.ops.includes('best') && c.core.ops.includes('count'));
  assert.deepEqual(c.modules.map((m) => m.name), ['canvas2d', 'anim', 'ui', 'browser', 'gas', 'common', 'bt', 'audio', 'save', 'replay', 'quest', 'trigger', 'three', 'grid', 'sim']);
  for (const m of c.modules) {
    assert.ok(m.version && m.core && m.status === 'candidate', `${m.name} 的档案齐全`);
    assert.equal(m.hasTests, true, `${m.name} 有自测`);
    assert.equal(m.hasReadme, true, `${m.name} 有说明`);
  }
  assert.ok(c.skills.includes('bundle') && c.skills.includes('caps'), '技能库两件都扫到了');
  assert.ok(c.samples.includes('hello'));
  assert.ok(!c.missing.some((s) => s.includes('GAS')), 'GAS 已经做了，不在「还没有的」里');
  const md = toMarkdown(c);
  assert.ok(md.includes('| canvas2d |') && md.includes('还没有的'));
});

test('命令行：出表、出 JSON、出 md、比对', () => {
  assert.equal(spawnSync(process.execPath, [script], { encoding: 'utf8' }).status, 0);
  const dir = path.join(here, '..', 'tests', 'tmp');
  fs.mkdirSync(dir, { recursive: true });
  const json = path.join(dir, 'caps.json');
  const md = path.join(dir, 'caps.md');
  const r = spawnSync(process.execPath, [script, '--json', json, '--md', md], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(JSON.parse(fs.readFileSync(json, 'utf8')).core.version);
  assert.ok(fs.readFileSync(md, 'utf8').includes('引擎能力清单'));
  assert.equal(spawnSync(process.execPath, [script, '--check', json], { encoding: 'utf8' }).status, 0);
  const t = JSON.parse(fs.readFileSync(json, 'utf8'));
  t.core.exports.pop();
  assert.ok(diff(t, collect()).length > 0, '少了导出：比对能发现');
  fs.rmSync(dir, { recursive: true, force: true });
});
