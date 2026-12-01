import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scanAll, scanImports, scanText, stripComments } from './contract.mjs';

test('禁用扫描：注释里提到的不算，代码里出现才报；行号对得上', () => {
  const bad = scanText(['// 这里说 Math.random 不能用', 'const x = 1;', 'const t = setTimeout(f, 1); /* new Function(x) */', 'const d = Date.now();'].join('\n'));
  assert.deepEqual(
    bad.map((b) => [b.line, b.what]),
    [
      [3, '定时器'],
      [4, '系统时间'],
    ],
  );
});

test('禁用扫描：字符串里写着不算注释；文件头写了允许的放行', () => {
  assert.equal(scanText("const s = '// 不是注释'; const t = Math.random();").length, 1);
  assert.equal(scanText('// 允许：定时器\nrequestAnimationFrame(loop);').length, 0);
  assert.equal(scanText('// 允许：定时器\nconst t = setTimeout(f, 1);\nconst d = performance.now();').map((b) => b.what).join(), '系统时间');
  assert.equal(stripComments('a; /* 一\n二 */ b; // 三\nc;').split('\n').length, 3, '块注释里的换行留着，行号不变');
});

test('模块伸手检查：只许拿自己文件夹里的和骨架出口', () => {
  const root = '/eng/modules/render/canvas2d';
  const core = '/eng/core/src/index.ts';
  const file = root + '/src/index.ts';
  const bad = scanImports(
    file,
    [
      "import { draw } from './draw.ts';",
      "import lib from '../vendor/lib.js';",
      "import type { World } from '../../../../core/src/index.ts';",
      "import { path } from '../../../nav/path/src/index.ts';",
      "import fs from 'node:fs';",
      "export { x } from './x.ts';",
    ].join('\n'),
    root,
    core,
  );
  assert.deepEqual(
    bad.map((b) => [b.line, b.spec]),
    [
      [4, '../../../nav/path/src/index.ts'],
      [5, 'node:fs'],
    ],
  );
  assert.ok(bad[0].fix.includes('走事件或服务'));
});

test('整个引擎扫一遍：只查会进游戏的代码。测试、纯类型的声明文件不查', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ge-scan-'));
  const put = (rel, text) => {
    const f = path.join(root, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  };
  put('core/src/a.ts', 'export const a = (): number => Math.random();\n');
  put('core/src/b.d.ts', 'declare function requestAnimationFrame(cb: unknown): number;\n');
  put('modules/render/x/src/index.ts', 'export const ok = 1;\n');
  put('modules/render/x/src/dom.d.ts', 'declare const performance: unknown;\n');
  put('modules/render/x/tests/x.test.ts', 'test("等页面", () => setTimeout(() => {}, 10));\n');
  put('samples/hello/src/main.ts', 'export const go = (): void => void requestAnimationFrame(go);\n');
  put('samples/hello/tests/e2e.test.mjs', 'eval("1");\n');
  const bad = scanAll(root);
  fs.rmSync(root, { recursive: true, force: true });
  assert.deepEqual(bad.map((b) => b.file), ['core/src/a.ts', 'samples/hello/src/main.ts'], '骨架里那个随机数、样例源码里那个帧回调要报；测试和声明文件不报');
});
