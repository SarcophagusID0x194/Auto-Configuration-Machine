/** 契约检查。自测跑它；以后整合台打包前，也拿它查 AI 写的游戏代码。
 *  查两样：
 *  ① 逻辑里不许出现破坏确定性的东西（随机数、系统时间、定时器、动态执行代码）；
 *  ② 模块不许伸手拿别的模块的内部：只许拿自己文件夹里的，和骨架的出口。
 *  文件头三行内写「允许：名字」可以放行某一样，比如平台驱动那一支文件要用自己的帧循环。 */
import fs from 'node:fs';
import path from 'node:path';

export const FORBIDDEN = [
  { re: /Math\.random\b/, what: 'Math.random', fix: '随机数只能用世界给的：world.rng(用途名)' },
  { re: /\bDate\b|\bperformance\.now\b/, what: '系统时间', fix: '计时只能用世界时钟：world.time、world.timers' },
  { re: /\bsetTimeout\b|\bsetInterval\b|\brequestAnimationFrame\b|\bqueueMicrotask\b/, what: '定时器', fix: '计时只能用世界时钟：world.timers' },
  { re: /\beval\s*\(|\bnew Function\b/, what: '动态执行代码', fix: '规则里的表达式由引擎解析，不用 eval' },
];

/** 去掉注释，行号不变（块注释里的换行留着）。字符串里的 // 不当注释。 */
export function stripComments(code) {
  let out = '';
  let i = 0;
  let quote = '';
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    const nx = code[i + 1];
    if (quote) {
      out += ch;
      if (ch === '\\') {
        out += nx ?? '';
        i += 2;
        continue;
      }
      if (ch === quote) quote = '';
      i++;
      continue;
    }
    if (ch === '/' && nx === '/') {
      while (i < n && code[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && nx === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      for (let j = i; j < stop; j++) if (code[j] === '\n') out += '\n';
      i = stop;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    out += ch;
    i++;
  }
  return out;
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** 查一段代码里有没有禁用的东西。返回 [{line, what, fix}]，按行号排。 */
export function scanText(code) {
  const head = code.split('\n').slice(0, 3).join('\n');
  const allow = new Set((head.match(/允许：([^\n]+)/)?.[1] ?? '').split(/[\s、,，]+/).filter(Boolean));
  const text = stripComments(code);
  const out = [];
  for (const f of FORBIDDEN) {
    if (allow.has(f.what)) continue;
    for (const m of text.matchAll(new RegExp(f.re.source, 'g'))) out.push({ line: lineOf(text, m.index), what: f.what, fix: f.fix });
  }
  return out.sort((a, b) => a.line - b.line);
}

/** 查一个模块文件的 import：每一句只能指向模块自己的文件夹，或者骨架的出口。返回 [{line, spec, fix}]。 */
export function scanImports(file, code, moduleRoot, coreEntry) {
  const text = stripComments(code);
  const out = [];
  const re = /(?:import|export)\s[^;]*?\sfrom\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]|(?:^|[\s;}])import\s*['"]([^'"]+)['"]/g;
  for (const m of text.matchAll(re)) {
    const spec = m[1] ?? m[2] ?? m[3];
    let ok = false;
    if (spec.startsWith('.')) {
      const to = path.resolve(path.dirname(file), spec);
      ok = to === coreEntry || to.startsWith(moduleRoot + path.sep);
    }
    if (!ok) out.push({ line: lineOf(text, m.index), spec, fix: `模块只能拿自己文件夹（${path.basename(moduleRoot)}/）里的东西，和骨架出口 core/src/index.ts；要别的模块的能力，走事件或服务` });
  }
  return out;
}

function walk(dir, out) {
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** 查整个引擎里会进游戏的代码：骨架、模块和样例的源码（不含测试、不含纯类型的声明文件）。返回不过的地方，每处 {file, line, what, fix}。 */
export function scanAll(root) {
  const bad = [];
  const coreEntry = path.join(root, 'core/src/index.ts');
  const dirs = ['core/src', 'modules', 'samples'].map((d) => path.join(root, d)).filter((d) => fs.existsSync(d));
  for (const f of walkDirs(dirs)) {
    if (!/\.(ts|js|mjs)$/.test(f) || f.endsWith('.d.ts')) continue; // 纯类型的声明文件不进游戏
    // 测试不是会进游戏的代码：模块和样例自己的 tests/，和 *.test.* 。它们为了等页面、造场景，可以用定时器和真实时间
    if (/(^|\/)tests?\//.test(path.relative(root, f)) || /\.test\.[a-z]+$/.test(f)) continue;
    const code = fs.readFileSync(f, 'utf8');
    const file = path.relative(root, f);
    for (const b of scanText(code)) bad.push({ file, ...b });
    const m = f.match(/^(.*\/modules\/[^/]+\/[^/]+)\/(src|vendor)\//);
    if (m) {
      for (const i of scanImports(f, code, m[1], coreEntry)) bad.push({ file, line: i.line, what: `伸手拿了 ${i.spec}`, fix: i.fix });
    }
  }
  return bad;
}

function walkDirs(dirs) {
  const out = [];
  for (const d of dirs) walk(d, out);
  return out;
}
