// 带种子的随机数。逻辑里不许用别的随机源。
import type { Rng } from './types.ts';

/** 把一个名字变成一个 32 位的数（FNV-1a）。同名的那一路，种子一样。 */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** 一路随机数（mulberry32）。只用整数运算，哪里跑都一样。 */
export function createRng(seed: number): Rng {
  let a = seed | 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (max) => (max <= 0 ? 0 : Math.floor(next() * max)),
    range: (min, max) => min + next() * (max - min),
    chance: (p) => next() < p,
    pick: <T>(list: readonly T[]): T => {
      if (list.length === 0) throw new Error('rng.pick：列表是空的');
      return list[Math.floor(next() * list.length)] as T;
    },
    state: () => a >>> 0,
    setState: (s) => {
      a = s | 0;
    },
  };
}
