import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { bundle, toHtml } from '../scripts/bundle.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const engine = path.resolve(here, '..', '..', '..');
const script = path.join(here, '..', 'scripts', 'bundle.mjs');

/** 在干净的上下文里跑产物，拿到入口交出来的东西 */
const run = (code) => {
  const ctx = vm.createContext({ console });
  vm.runInContext(`globalThis.entry = ${code}`, ctx, { filename: 'bundle.js' });
  return ctx.entry;
};

test('内联后再跑：和直接 import 一模一样（固定种子走 400 步，快照相同）', async () => {
  const { code, files } = bundle(path.join(engine, 'tests', 'scenario.ts'));
  assert.ok(files.length >= 6, `收齐了：${files.length} 个文件`);
  assert.ok(files.indexOf(path.join(engine, 'core', 'src', 'version.ts')) < files.indexOf(path.join(engine, 'core', 'src', 'world.ts')), '被引的在前面');
  const entry = run(code);
  const direct = await import(path.join(engine, 'tests', 'scenario.ts'));
  const a = entry.runScenario(400, 7);
  const b = direct.runScenario(400, 7);
  assert.equal(a.snapshot, b.snapshot, '内联前后算得一样');
  assert.equal(a.core, (await import(path.join(engine, 'core', 'src', 'version.ts'))).CORE_VERSION);
  assert.equal(a.trace.join('|'), b.trace.join('|'), '路上三个检查点也一样');
});

test('再导出、具名导出都拿得到', async () => {
  const live = await import(path.join(engine, 'core', 'src', 'index.ts'));
  const entry = run(bundle(path.join(engine, 'core', 'src', 'index.ts')).code);
  assert.equal(typeof entry.createWorld, 'function');
  assert.equal(entry.CORE_VERSION, live.CORE_VERSION);
  assert.equal([...entry.GETTERS].join(), [...live.GETTERS].join(), '取值的写法：内联前后一样');
  assert.equal(entry.hitTest({ id: 1, kind: 'rect', layer: 0, x: 0, y: 0, w: 10, h: 10 }, 3, 3), true, '再导出的函数能用');
  const make = () => {
    const w = entry.createWorld({ seed: 3 });
    w.entities.create({ pos: { x: 1, y: 2 } });
    for (let i = 0; i < 10; i++) w.step();
    return w.snapshot();
  };
  assert.equal(make(), make(), '内联出来的骨架照样是确定的');
});

test('不认识的写法、禁用的东西：拦住不出包', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-'));
  const write = (name, text) => {
    const f = path.join(dir, name);
    fs.writeFileSync(f, text);
    return f;
  };
  const def = write('a.ts', 'export default function go() {}\n');
  assert.throws(() => bundle(def), /不认识/);
  const lib = write('b.ts', "import fs from 'node:fs';\nexport const x = 1;\n");
  assert.throws(() => bundle(lib), /不认识/);
  const rand = write('c.ts', 'export const x = (): number => Math.random();\n');
  assert.throws(() => bundle(rand), /禁用的东西「Math.random」/);
  const missing = write('d.ts', "import { x } from './不在.ts';\nexport { x };\n");
  assert.throws(() => bundle(missing), /找不到文件/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('包成网页：一块画布居中；代码里的结束标签转义掉', () => {
  const html = toHtml('(function () { const s = "</script><b>"; })();', { title: '点点 <方块>', width: 320, height: 480 });
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes('<title>点点 <方块></title>'));
  assert.ok(html.includes('<canvas id="game" width="320" height="480"></canvas>'));
  assert.ok(html.includes('<\\/script><b>'), '不转义的话，网页里的脚本会在这里被截断');
  assert.ok(!html.slice(html.indexOf('<script>')).includes('</script><b>'));
});

test('命令行：出 js 和出 html，语法关都过', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-cli-'));
  const js = spawnSync(process.execPath, [script, path.join(engine, 'tests', 'scenario.ts'), '--out', path.join(dir, 'game.js')], { encoding: 'utf8' });
  assert.equal(js.status, 0, js.stderr);
  assert.ok(fs.statSync(path.join(dir, 'game.js')).size > 1000);
  assert.ok(js.stdout.includes('内联完成'));
  const html = spawnSync(process.execPath, [script, path.join(engine, 'tests', 'scenario.ts'), '--html', '--title', '试一下', '--out', path.join(dir, 'game.html')], { encoding: 'utf8' });
  assert.equal(html.status, 0, html.stderr);
  assert.ok(fs.readFileSync(path.join(dir, 'game.html'), 'utf8').includes('<title>试一下</title>'));
  const none = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(none.status, 2, '没给入口：提示用法');
  fs.rmSync(dir, { recursive: true, force: true });
});
