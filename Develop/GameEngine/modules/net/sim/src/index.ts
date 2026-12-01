// 模拟联网：本地几个端，同一套逻辑，交换输入，跑完比快照。
// 分法照虚幻（服务器权威、一套代码单机联网通用），通道先用交换输入（骨架回放的单机版）。
// 不真连服务器：这里在本地把「各端的操作」收集起来、按延迟/乱序发给大家，验证确定性。
// 代价：各端必须算得完全一样。随机数和运算顺序骨架已经管住；这里再验一遍快照逐字相同。
import type { Data, InputRecord, World } from '../../../../core/src/index.ts';

export interface SimInput {
  /** 来自哪个端 */
  from: number;
  /** 第几步的操作 */
  step: number;
  input: InputRecord;
}
export interface SimOptions {
  /** 端数（含服务器那个）。至少 2 */
  peers?: number;
  /** 每帧延迟多少步：0 = 立刻送到；1 = 下一步开头才到 */
  delay?: number;
  /** 打乱同一帧里各端输入的顺序（用固定种子，保证可复现） */
  shuffle?: boolean;
  seed?: number;
}
export interface SimResult {
  /** 各端最终的快照 */
  snaps: string[];
  /** 所有快照一样吗 */
  same: boolean;
  /** 走过的步数 */
  steps: number;
  /** 第一处不同（不一样时） */
  firstDiff: (a: number, b: number) => string | undefined;
}
export interface Sim {
  /** 建 n 个世界（用同一个造世界的函数） */
  worlds: World[];
  /** 一步：收各端这步的输入 → 按延迟排进队列 → 发给每个世界 → 各走一步 */
  step(inputs: InputRecord[][]): void;
  /** 走 n 步，inputs(i, peer) 给第 i 步某端的输入 */
  run(steps: number, inputs: (step: number, peer: number) => InputRecord[]): SimResult;
}

/** 固定种子的洗牌（用世界的 rng 太重，这里自带一个 mulberry32） */
function shuffleInPlace<T>(list: T[], seed: number): T[] {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [list[i], list[j]] = [list[j] as T, list[i] as T];
  }
  return list;
}

/** 造一个模拟器。makeWorld 必须给每个端造出「同种子同规则」的世界 */
export function createSim(makeWorld: (seed: number) => World, opts: SimOptions = {}): Sim {
  const peerCount = Math.max(2, opts.peers ?? 2);
  const delay = Math.max(0, opts.delay ?? 0);
  const seed = opts.seed ?? 1;
  const worlds = Array.from({ length: peerCount }, () => makeWorld(seed));
  /** 待送的输入 due → 记录 */
  const pending = new Map<number, SimInput[]>();
  /** 这一步各端交上来的输入 */
  const submit = (step: number, inputs: InputRecord[][]): void => {
    const list: SimInput[] = [];
    for (let p = 0; p < peerCount; p++) for (const input of inputs[p] ?? []) list.push({ from: p, step, input });
    if (opts.shuffle) shuffleInPlace(list, seed + step);
    const due = step + delay;
    pending.set(due, [...(pending.get(due) ?? []), ...list]);
  };
  const step = (inputs: InputRecord[][]): void => {
    const now = worlds[0]?.time.stepNo ?? 0;
    submit(now, inputs);
    const due = pending.get(now) ?? [];
    pending.delete(now);
    for (const w of worlds) {
      // 每个端收到同样的输入序列（打乱只影响顺序，不影响各端收到的内容）
      w.step(due.map((r) => r.input));
    }
  };
  return {
    worlds,
    step,
    run: (steps, inputs) => {
      for (let i = 0; i < steps; i++) step(Array.from({ length: peerCount }, (_, p) => inputs(i, p)));
      const snaps = worlds.map((w) => w.snapshot());
      const same = snaps.every((s) => s === snaps[0]);
      return {
        snaps,
        same,
        steps,
        firstDiff: (a, b) => {
          const x = snaps[a] ?? '';
          const y = snaps[b] ?? '';
          if (x === y) return undefined;
          let i = 0;
          while (i < x.length && i < y.length && x[i] === y[i]) i++;
          return `第 ${i} 字起不同：端 ${a}「…${x.slice(Math.max(0, i - 20), i + 40)}」，端 ${b}「…${y.slice(Math.max(0, i - 20), i + 40)}」`;
        },
      };
    },
  };
}

/** 「服务器权威」的检查：各端只交输入，结算只在服务器上跑。这里给一个最小的裁决口 */
export function authority(worlds: readonly World[], inputs: InputRecord[][], stepInputs: (w: World, all: InputRecord[]) => void): string {
  const all = inputs.flat();
  for (const w of worlds) stepInputs(w, all); // 每个端用同一批输入、同一套逻辑算，结果必须一样
  return worlds.map((w) => w.snapshot()).join('');
}
