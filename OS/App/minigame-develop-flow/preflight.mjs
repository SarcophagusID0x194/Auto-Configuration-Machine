#!/usr/bin/env node
/* 发单前 preflight（2026-11-27 A 组#4 · 厂长批准）：一键体检流水线就绪度——固定规律活归脚本。
   用法：node preflight.mjs [--quiet]   ·   exit 0=就绪  1=有 ✗
   查：契约真源 / Chrome / 管家引擎位 / 磁盘余量 / 孤儿 runner（state=running 但进程已死）/ App 必备件 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CHROME_CANDIDATES } from './bots/_eyes.mjs';
import { loadContracts } from './runner/contracts.mjs';

const APP = path.dirname(fileURLToPath(import.meta.url));            /* OS/App/minigame-develop-flow */
const ROOT = path.resolve(APP, '..', '..', '..');
const quiet = process.argv.includes('--quiet');
const rows = [];
const ok = (name, detail) => { rows.push(['✓', name, detail]); return true; };
const bad = (name, detail) => { rows.push(['✗', name, detail]); return false; };

let allOk = true;

/* 1) 契约真源 */
const contracts = loadContracts(true);
const nContracts = Object.keys(contracts).length;
allOk &= nContracts >= 8 ? ok('契约真源', 'contracts/contract.yaml · ' + nContracts + ' 条')
  : bad('契约真源', '条数 ' + nContracts + '（<8——文件缺失或被裁剪？）');

/* 2) Chrome（动态体检/画了没检测的引擎位） */
const chrome = CHROME_CANDIDATES.find((p) => p && fs.existsSync(p));
allOk &= chrome ? ok('Chrome', chrome) : bad('Chrome', '未找到（动态体检不可用；可设 CHROME_PATH）');

/* 3) 管家引擎位与数据位 */
const engOk = fs.existsSync(path.join(ROOT, 'OS/Engine/OpenMausBot'));
const dataOk = fs.existsSync(path.join(process.env.HOME || '', '.openmausbot'));
allOk &= engOk && dataOk ? ok('管家引擎位', 'OS/Engine/OpenMausBot + ~/.openmausbot')
  : bad('管家引擎位', '引擎目录 ' + (engOk ? '在' : '缺') + ' · 数据目录 ' + (dataOk ? '在' : '缺'));

/* 4) 磁盘余量（≥2GB） */
try {
  const st = fs.statfsSync(ROOT);
  const freeGB = (st.bavail * st.bsize) / 1024 ** 3;
  allOk &= freeGB >= 2 ? ok('磁盘余量', freeGB.toFixed(1) + ' GB') : bad('磁盘余量', freeGB.toFixed(1) + ' GB（<2GB——打包/快照会写不下）');
} catch (e) { rows.push(['-', '磁盘余量', '查不到：' + String(e.message || e).slice(0, 60)]); }

/* 5) 孤儿 runner：state=running 但 runner_pid 进程已死 */
const tasksDir = path.join(ROOT, 'Runtime/tasks');
const orphans = [];
try {
  for (const app of fs.readdirSync(tasksDir)) {
    const appDir = path.join(tasksDir, app);
    if (!fs.statSync(appDir).isDirectory()) continue;
    for (const run of fs.readdirSync(appDir)) {
      const sp = path.join(appDir, run, 'state.json');
      try {
        const st = JSON.parse(fs.readFileSync(sp, 'utf8'));
        if (st.status !== 'running') continue;
        let alive = false;
        try { process.kill(st.runner_pid, 0); alive = true; } catch { alive = false; }
        if (!alive) orphans.push(app + '/' + run + '（pid ' + st.runner_pid + ' 已死）');
      } catch { /* 无 state 或坏文件跳过 */ }
    }
  }
} catch { /* 无 Runtime 目录（首次发单前）——跳过不算失败 */ }
allOk &= orphans.length ? bad('孤儿 Run', orphans.join('；') + '——用控制台重试/删除收尾') : ok('孤儿 Run', '无');

/* 6) App 必备件 */
for (const f of ['runner.mjs', 'flow.yaml', 'bots/_eyes.mjs', 'bots/packer.mjs', 'contracts/golden-examples.md']) {
  const inApp = fs.existsSync(path.join(APP, f));
  allOk &= inApp ? ok('必备件 ' + f, '') : bad('必备件 ' + f, '缺失');
}

/* 输出 */
if (!quiet) {
  for (const [mark, name, detail] of rows) console.log(mark + ' ' + name + (detail ? ' · ' + detail : ''));
  console.log(allOk ? '\n就绪 ✓（可以发单）' : '\n未就绪 ✗（先处理 ✗ 项）');
}
process.exit(allOk ? 0 : 1);
