// 自测公用的小工具。
import type { Data, World } from '../core/src/index.ts';

export { createWorld } from '../core/src/index.ts';

export const num = (v: unknown): number => v as number;

/** 挂一个收集器：登记事件，把它每次带来的数据收进一个数组。 */
export function tap(world: World, name: string, fields?: string[], cue = false): Data[] {
  world.events.define(name, { cue, fields });
  const got: Data[] = [];
  world.events.on(name, (e) => void got.push(e.data));
  return got;
}

/** 日志里的出错，拼成「谁 说了什么」。 */
export const errors = (world: World): string[] => world.log.recent().filter((e) => e.level === 'error').map((e) => `${e.tag} ${e.msg}`);

/** 比两份快照。不一样时说出第一处不同的位置和两边的样子，不把两长串都打出来。 */
export function sameSnapshot(a: string, b: string, what: string): void {
  if (a === b) return;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  throw new Error(`${what}：快照不一致，第 ${i} 个字起不同\n  这边：…${a.slice(Math.max(0, i - 40), i + 60)}\n  那边：…${b.slice(Math.max(0, i - 40), i + 60)}`);
}

/** 拿一份输入记录重放：走 steps 步，每一步把记录里记在这一步的输入喂进去。 */
export function replayInputs(world: World, log: readonly { step: number; name: string; data?: Data }[], steps: number): void {
  for (let i = 0; i < steps; i++) world.step(log.filter((r) => r.step === i).map((r) => ({ name: r.name, data: r.data })));
}
