// 本机没有装 @types/node（仓库零 npm 依赖，也不打算装）。自测只用下面这几个，手写最小的类型声明。
declare module 'node:test' {
  export function test(name: string, fn: () => void): void;
}

declare module 'node:assert/strict' {
  interface Assert {
    equal(a: unknown, b: unknown, message?: string): void;
    notEqual(a: unknown, b: unknown, message?: string): void;
    deepEqual(a: unknown, b: unknown, message?: string): void;
    notDeepEqual(a: unknown, b: unknown, message?: string): void;
    ok(v: unknown, message?: string): void;
    match(s: string, re: RegExp, message?: string): void;
  }
  const assert: Assert;
  export default assert;
}

declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function writeFileSync(path: string, data: string): void;
  export function mkdirSync(path: string, opts: { recursive: boolean }): void;
}

interface ImportMeta {
  readonly url: string;
}

declare const process: { argv: string[]; execPath: string; exitCode?: number; env: Record<string, string | undefined> };
