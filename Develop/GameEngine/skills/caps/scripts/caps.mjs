#!/usr/bin/env node
/* 机读能力清单：从代码里读出引擎现在有什么，出一份 JSON（和一份给人看的表）。
   给 AI 看：动手前先查这份清单，知道引擎有什么、没有的才自己写。
   零执行会进游戏的代码：只读源码文本，不 import、不 eval。
   用法：node caps.mjs [--json 输出文件] [--md 输出文件] [--check 另一份清单，比对有没有变少] */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanAll } from '../../../tests/contract.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const textOf = (rel) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/** 出口文件的导出名：既有 export { a, b as c }，也有 export const x */
function exportsOf(rel) {
  const t = textOf(rel);
  const names = new Set();
  for (const m of t.matchAll(/^export\s*\{([^}]*)\}/gm))
    for (const part of m[1].split(',')) {
      const s = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (s && /^[A-Za-z_$][\w$]*$/.test(s)) names.add(s);
    }
  for (const m of t.matchAll(/^export\s+(?:const|function|class|let|var)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  return [...names].sort();
}

const interfacesOf = (rel) => [...textOf(rel).matchAll(/^export\s+interface\s+(\w+)/gm)].map((m) => m[1]);

/** 从源码里抽一个「export const 名字 = [ ... ]」的名单 */
function listOf(expr, name) {
  const m = expr.match(new RegExp(`export const ${name} = \\[([^\\]]*)\\]`));
  return m ? m[1].split(',').map((s) => s.replace(/['"\s]/g, '')).filter(Boolean).sort() : [];
}

/** 一个模块文件夹的档案 */
function moduleOf(rel) {
  const dir = path.join(root, rel);
  if (!fs.existsSync(dir)) return null;
  const yaml = fs.readFileSync(path.join(dir, 'module.yaml'), 'utf8');
  const get = (k) => yaml.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1]?.trim().replace(/^["']|["']$/g, '') ?? '';
  const events = yaml.match(/^events:\s*\{([^}]*)\}/m)?.[1] ?? '';
  const list = (key) => events.match(new RegExp(`${key}:\\s*\\[([^\\]]*)\\]`))?.[1]?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  const decomp = (s) => (s === '[]' ? [] : s.replace(/^\[|\]$/g, '').split(',').map((x) => x.trim()).filter(Boolean));
  return {
    name: get('name'),
    library: get('library'),
    version: get('version'),
    core: get('core'),
    requires: decomp(get('requires')),
    provides: decomp(get('provides')),
    events: { emits: list('emits'), receives: list('receives') },
    status: get('status'),
    entry: get('entry'),
    hasTests: fs.existsSync(path.join(dir, 'tests')) && fs.readdirSync(path.join(dir, 'tests')).some((f) => /\.test\./.test(f)),
    hasReadme: fs.existsSync(path.join(dir, 'README.md')),
  };
}

export function collect() {
  const expr = textOf('core/src/expr.ts');
  const opsBlock = expr.match(/export const OPS[^=]*=\s*\{([\s\S]*?)\n\};/)?.[1] ?? '';
  const dirNames = (d) =>
    fs.existsSync(path.join(root, d))
      ? fs.readdirSync(path.join(root, d), { withFileTypes: true })
          .filter((x) => x.isDirectory() && fs.existsSync(path.join(root, d, x.name, 'README.md')))
          .map((x) => x.name)
          .sort()
      : [];
  return {
    core: {
      version: read('core/src/version.ts').match(/CORE_VERSION\s*=\s*'([^']+)'/)?.[1] ?? '',
      exports: exportsOf('core/src/index.ts'),
      types: interfacesOf('core/src/types.ts').sort(),
      getters: listOf(expr, 'GETTERS'),
      ops: [...opsBlock.matchAll(/^\s{2}([\w]+):/gm)].map((m) => m[1]).sort(),
      pickerOps: listOf(expr, 'PICKERS'),
      builtinActions: [...textOf('core/src/actions.ts').matchAll(/^\s*r\('([\w?]+)'/gm)].map((m) => m[1].replace('?', '')).sort(),
      baseEvents: [...textOf('core/src/world.ts').matchAll(/\['([\w]+)',\s*(?:\[|\undefined)/gm)].map((m) => m[1]).sort(),
    },
    modules: ['render/canvas2d', 'fx/anim', 'ui/kit', 'input/browser', 'combat/gas', 'world/common', 'ai/bt', 'audio/basic', 'save/local', 'save/replay', 'gameplay/quest', 'world/trigger', 'render/three', 'nav/grid', 'net/sim'].map((r) => moduleOf(`modules/${r}`)).filter(Boolean),
    skills: dirNames('skills'),
    samples: dirNames('samples'),
    // 还没做的：给 AI 一份「别自己造」的清单
    missing: [
      '小游戏平台（微信、抖音）的输入与画布适配',
    ],
  };
}

/** 给人看的表 */
export function toMarkdown(c) {
  const L = [
    '# 引擎能力清单（同时有一份机读的 JSON）',
    '',
    `骨架 **${c.core.version}**：导出 ${c.core.exports.length} 样（${c.core.exports.join('、')}），类型 ${c.core.types.length} 个；算子 ${c.core.ops.length} 个（${c.core.ops.join('、')}）；取值 ${c.core.getters.join('、')}；挑对象 ${c.core.pickerOps.join('、')}；自带动作 ${c.core.builtinActions.join('、')}；基本事件 ${c.core.baseEvents.join('、')}。`,
    '',
    '## 模块库',
    '',
    '| 模块 | 库 | 版本 | 适配骨架 | 状态 | 提供 | 自测 | 说明 |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const m of c.modules) L.push(`| ${m.name} | ${m.library} | ${m.version} | ${m.core} | ${m.status} | ${m.provides.join('、')} | ${m.hasTests ? '有' : '无'} | ${m.hasReadme ? '有' : '无'} |`);
  L.push('', '## 技能库', '', c.skills.join('、') || '（空）', '', '## 样例', '', c.samples.join('、') || '（空）', '', '## 还没有的（AI 别自己造一整套，先用现有能力拼）', '');
  for (const m of c.missing) L.push('- ' + m);
  L.push('', '> 「自测通过」只是自己的测试过了；按规矩，「可用」只能由真实产线的 Run 触发。', '');
  return L.join('\n');
}

/** --check：比两份清单，只许增加，不许少 */
export function diff(a, b) {
  const flat = (c) => JSON.stringify(c);
  return flat(a) === flat(b) ? [] : ['清单变了：和上一份不一样。看 --json 的输出逐项比'];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const out = (flag) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? path.resolve(argv[i + 1] ?? '') : null;
  };
  const c = collect();
  const bad = scanAll(root);
  if (bad.length) {
    console.error(`契约检查没过（${bad.length} 处），不出清单。`);
    process.exit(1);
  }
  const json = out('--json');
  const md = out('--md');
  if (json) fs.writeFileSync(json, JSON.stringify(c, null, 2) + '\n');
  if (md) fs.writeFileSync(md, toMarkdown(c));
  const check = out('--check');
  if (check) {
    const before = JSON.parse(fs.readFileSync(check, 'utf8'));
    const d = diff(before, c);
    if (d.length) {
      console.error(d.join('\n'));
      process.exit(2);
    }
    console.log('清单没有少东西。');
  }
  if (!json && !md && !check) console.log(toMarkdown(c));
  else console.log(`清单出了：模块 ${c.modules.length} 件，技能 ${c.skills.length} 件，样例 ${c.samples.length} 个`);
}
