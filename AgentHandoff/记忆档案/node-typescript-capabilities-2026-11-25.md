---
name: node-typescript-capabilities-2026-11-25
description: 本机 Node 22.23.2 的 TypeScript 能力实测（2026-11-25）——不加参数直接跑
  .ts、内置擦除接口行号不变、哪些写法被拒、tsc 全局 6.0.3、仓库零 npm 依赖
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_e7a81fc8-7fe4-4674-99d0-c7e2341ef585
---

**2026-11-25 在厂长本机实测（为「游戏引擎用不用 TS」这个决定量的）**：

- Node **v22.23.2**。`.ts` 文件不加任何参数 `node x.ts` **直接跑成功**（凭我的了解这是 22.18 / 23.6 起默认打开的；别的机器以实测为准）。
- **能直接跑的写法**：类型标注、`interface`、`type`、泛型、`as const`、`satisfies`（都属「可擦除」语法）。
- **被拒的写法**：`enum` 报 `SyntaxError [ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX]: TypeScript enum is not supported in strip-only mode`；构造函数参数属性同样报错。namespace、装饰器按同一道理不能用（没单独测）。
- **内置接口 `require('node:module').stripTypeScriptTypes(code)`**：把类型换成空白，**行号一比一不变**，注释保留（实测 6 行进 6 行出）→ 打包出来的 JS 不用 sourcemap 就能对回源码行号。在 22 上调用会打一条 `ExperimentalWarning`。
- **`tsc` 全局装着**：`/opt/homebrew/bin/tsc`，Version 6.0.3；`esbuild` 没有。
- **仓库里零 npm 依赖、无构建链**：`XX_MiniGame2` 下没有 node_modules（OpenMausBot 那套除外，它是外部件，自带 package.json / tsconfig）。

**怎么用**：如果决定用 TS，走「类型当检查器、擦除当打包」这条路——`tsc --noEmit` 只查不出文件，打包靠 Node 自带擦除，不往仓库引任何 npm 包。前提是 Node ≥ 22.18；擦除接口在 22 上是实验特性，退路是让 `tsc` 自己出文件。

**2026-11-25 晚补测（建 `Develop/GameEngine` 骨架时摸到的）**：

- `.ts` 的 ES 模块不放 `package.json` 也能直接跑（靠语法探测），22.23.2 上不报警告；`.mts` 也行。
- `node --test` 默认认 `*.test.ts`、`*.test.mts`；带引号的通配 `"*.test.ts"` 也能当参数。
- 仓库不装 `@types/node` 时，`tsc` 查到 `import ... from 'node:test'` 会报找不到类型。办法是给自测手写一份最小的 `.d.ts`（`declare module 'node:test' {…}`，全局脚本式、不带 import/export）。`import.meta.url` 要 `lib` 里有 dom，或者自己补 `interface ImportMeta { url: string }`。
- 没有 `package.json` 的 `"type": "module"` 时，`tsc` 用 `module: nodenext` 会把 `.ts` 当 CommonJS，开着 `verbatimModuleSyntax` 就报「ESM syntax is not allowed in a CommonJS module」。用 `module: esnext` + `moduleResolution: bundler` 就都按 ES 模块算。
- `erasableSyntaxOnly: true` 在类型检查这一关就拦住 `enum`、参数属性，和 Node 直接跑的限制对齐。
- `tsc … | head` 后面接 `echo $?` 拿到的是 `head` 的退出码，不是 tsc 的。

现成的一份：`Develop/GameEngine/tsconfig.json` 和 `tests/node.d.ts`。

关联 [[minigame-upgrade-roadmap-2026-11-24]]（引擎专项：TS 的建议与代价在 V0.11 条）、[[game-engine-build-state]]。
