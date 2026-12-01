#!/usr/bin/env node
/* 内联器：把入口文件和它引到的所有东西（骨架、模块、游戏代码）拼成一个文件。
   这是以后整合台的雏形：整合台照装配清单从引擎取代码内联进 game.html，用的是同一个办法。
   做法：每个文件包成一个立即执行的小盒子，盒子里只有自己的名字，所以各文件内部的私有名字不会互相撞。
   骨架的两条约定让这件事很简单：只有具名的导入和导出，没有默认导出；类型只用 import type 拿。
   用法：
     node bundle.mjs <入口.ts> [--out 输出文件] [--html] [--title 标题] [--width 480 --height 640] [--scale 2]
   不写 --out：输出到入口旁边的 game.js（加 --html 是 game.html）。
   纪律：打包前先查一遍禁用的东西（随机数、系统时间、定时器、动态执行代码），查到就不出包。 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { scanText } from '../../../tests/contract.mjs';

/** 一句 import / export 里的名字：{a, b as c} → [['a', 'a'], ['b', 'c']]（原来的名字，本地叫的名字） */
function names(list) {
  return list
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [a, b] = s.split(/\s+as\s+/).map((x) => x.trim());
      return [a, b ?? a]; // 没起别名：本地就叫原名
    });
}

/** 把一个文件的代码改成「盒子」：去掉 import、export，记下它引了谁、交出什么。
 *  交出去的记成「对外叫什么 → 盒子里对应什么」：自己写的就是名字，再导出的是 __need(路径).名字。 */
function wrap(file, src) {
  const js = stripTypeScriptTypes(src, { mode: 'strip' });
  const deps = [];
  const exported = new Map();
  let code = js
    // import { a, b as c } from './x.ts'：从依赖的盒子里拿，本地起名
    .replace(/^[ \t]*import\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"];?[ \t]*$/gm, (_m, list, spec) => {
      const dep = path.resolve(path.dirname(file), spec);
      deps.push(dep);
      return `/* from ${spec} */ ` + names(list).map(([a, b]) => `const ${b} = __need(${JSON.stringify(dep)}).${a};`).join(' ');
    })
    // export { a, b as c } from './x.ts'：再导出。本地不起名
    .replace(/^[ \t]*export\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"];?[ \t]*$/gm, (_m, list, spec) => {
      const dep = path.resolve(path.dirname(file), spec);
      deps.push(dep);
      for (const [a, b] of names(list)) exported.set(b, `__need(${JSON.stringify(dep)}).${a}`);
      return `/* re-export from ${spec} */`;
    })
    // export { a, b as c }：交出本文件的东西
    .replace(/^[ \t]*export\s*\{([^}]*)\};?[ \t]*$/gm, (_m, list) => {
      for (const [a, b] of names(list)) exported.set(b, a);
      return '';
    })
    // export const x = …、export function f(…) { …：去掉 export，记下名字
    .replace(/^[ \t]*export\s+(const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm, (_m, kw, name) => {
      exported.set(name, name);
      return `${kw} ${name}`;
    });
  // 非标准的写法一律拦住：剩下的 import / export 说明有没见过的形式（比如默认导出、引三方库）
  const left = code.match(/^[ \t]*(import|export)\b.*$/m);
  if (left)
    throw new Error(
      `${path.relative(process.cwd(), file)}：这句 import / export 我不认识，内联不了 →\n  ${left[0].trim()}\n  骨架的约定：只有具名的导入和导出，没有默认导出；类型只用 import type 拿`,
    );
  return { file, code, deps, exported: [...exported] };
}

/** 从入口出发，把引到的东西全收齐，拼成一个脚本。被引的在前面，引它的在后面。
 *  返回 { code, files }：拼好的脚本（一段自成一体的立即执行），和收进来的文件按先后排 */
export function bundle(entry) {
  entry = path.resolve(entry);
  const seen = new Set();
  const order = [];
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (!fs.existsSync(file)) throw new Error(`找不到文件：${file}`);
    const src = fs.readFileSync(file, 'utf8');
    // 打包前先过契约检查：禁用的东西不进包
    for (const bad of scanText(src)) throw new Error(`${path.relative(process.cwd(), file)}:${bad.line} 有禁用的东西「${bad.what}」—— ${bad.fix}`);
    const m = wrap(file, src);
    for (const d of m.deps) visit(d);
    order.push(m);
  };
  visit(entry);
  const no = new Map(order.map((m, i) => [m.file, i]));
  // 盒子的编号从 1 数：0 号留给入口，读产物时一眼看得出
  const idOf = (m) => `__m${no.get(m.file) === order.length - 1 ? 0 : no.get(m.file) + 1}`;
  // __need(路径) 换成那个盒子的名字
  const link = (text) => text.replace(/__need\("([^"]+)"\)/g, (_all, dep) => `__m${no.get(dep) === order.length - 1 ? 0 : no.get(dep) + 1}`);
  const lines = ['(function () {', "'use strict';"];
  for (const m of order) {
    lines.push(``, `// ── ${path.relative(path.dirname(entry), m.file)} ──`, `const ${idOf(m)} = (() => {`);
    lines.push(link(m.code));
    lines.push(link(`return { ${m.exported.map(([out, inner]) => (out === inner ? out : `${out}: ${inner}`)).join(', ')} };`), `})();`);
  }
  // 整段的结果是入口交出来的东西：在网页里当脚本跑，这个值没人接，不碍事；在自测里能拿到它做对比
  lines.push(`return ${idOf(order[order.length - 1])};`, '})();', '');
  return { code: lines.join('\n'), files: order.map((m) => m.file) };
}

/** 包成一个网页：一块画布，居中，按比例缩放到窗口 */
export function toHtml(code, { title = 'game', width = 480, height = 640 } = {}) {
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">',
    `<title>${title}</title>`,
    '<style>',
    '  html, body { margin: 0; height: 100%; background: #14161a; }',
    '  body { display: flex; align-items: center; justify-content: center; }',
    `  canvas { width: min(100vw, calc(100vh * ${width} / ${height})); height: auto; aspect-ratio: ${width} / ${height}; touch-action: none; }`,
    '</style>',
    '</head>',
    '<body>',
    `<canvas id="game" width="${width}" height="${height}"></canvas>`,
    '<script>',
    code.replace(/<\/script/gi, '<\\/script'),
    '</script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        out[k] = next;
        i++;
      } else out[k] = true;
    } else out._.push(a);
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const entry = args._[0];
  if (!entry) {
    console.error('用法：node bundle.mjs <入口.ts> [--out 输出文件] [--html] [--title 标题] [--width 480] [--height 640]');
    process.exit(2);
  }
  try {
    const { code, files } = bundle(entry);
    let text = code;
    if (args.html) text = toHtml(code, { title: String(args.title ?? 'game'), width: Number(args.width ?? 480), height: Number(args.height ?? 640) });
    // 语法关：拼出来的东西必须是一段合法的脚本
    new vm.Script(args.html ? text.match(/<script>([\s\S]*)<\/script>/)[1] : text, { filename: 'bundle.js' });
    const out = args.out ? path.resolve(String(args.out)) : path.join(path.dirname(path.resolve(entry)), args.html ? 'game.html' : 'game.js');
    fs.writeFileSync(out, text);
    console.log(`内联完成：${files.length} 个文件 → ${path.relative(process.cwd(), out)}（${(text.length / 1024).toFixed(1)} KB）`);
    for (const f of files) console.log(`  ${path.relative(process.cwd(), f)}`);
  } catch (err) {
    console.error(`内联失败：${err.message}`);
    process.exit(1);
  }
}

