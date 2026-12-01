#!/usr/bin/env node
/** 自测总入口：一条命令跑完三道关，全绿才算改完。
 *  node tests/run.mjs             契约检查 → 类型检查 → 自测（含回放对比）
 *  node tests/run.mjs --update    同上，并且回放对比的快照以这次为准（行为是有意改的才用） */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanAll } from './contract.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const say = (ok, text) => console.log(`${ok ? '✔' : '✘'} ${text}`);

/* 一：契约检查。不依赖任何工具，哪台机器都跑 */
const bad = scanAll(root);
say(bad.length === 0, bad.length === 0 ? '契约检查：会进游戏的代码里没有禁用的东西' : `契约检查：${bad.length} 处不过`);
for (const b of bad) console.log(`   ${b.file}:${b.line} ${b.what} —— ${b.fix}`);

/* 二：类型检查。本机有 tsc 才跑；没有只是少一道关，不算错 */
let typed = '跳过（本机没有 tsc）';
const tsc = spawnSync('tsc', ['--noEmit', '-p', root], { encoding: 'utf8' });
if (!tsc.error) {
  if (tsc.status === 0) typed = '过';
  else {
    typed = '不过';
    console.log(tsc.stdout.trim());
  }
}
say(tsc !== '不过', `类型检查：${typed}`);

/* 三：自测。四处都收：骨架的 tests/，模块库、样例、技能库里各自的 tests/ 文件夹 */
const files = [];
const collect = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) collect(p);
    else if (/\.test\.(ts|mjs)$/.test(name)) files.push(path.relative(root, p));
  }
};
for (const d of ['tests', 'modules', 'samples', 'skills']) collect(path.join(root, d));
const run = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, GE_UPDATE: process.argv.includes('--update') ? '1' : '' },
});
say(run.status === 0, `自测：${run.status === 0 ? '全过' : '有不过的'}`);

const ok = bad.length === 0 && typed !== '不过' && run.status === 0;
console.log(ok ? '\n全绿。' : '\n没全绿，别提交。');
process.exitCode = ok ? 0 : 1;
