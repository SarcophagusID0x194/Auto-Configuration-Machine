// 快照恢复与对比：把快照存成几份，随时比、随时回到某一刻。
// 恢复靠「同种子重放到那一步」，不原地热改——这是方案定的做法（调试和重放都在同一台机器同一个浏览器里）。
import type { Data, Module, World } from '../../../../core/src/index.ts';

export interface Shot { step: number; seed: number; snap: string; inputs: Data[] }
export interface ReplayModule extends Module {
  mark(world: World, label: string): void;
  compare(world: World, label: string): string;
  back(world: World, label: string): boolean;
  names(): string[];
  diff(a: string, b: string): string | undefined;
}
export function createReplay(): ReplayModule {
  const shots = new Map<string, Shot>();
  /** 两份定式快照的第一处不同，格式化成好读的样子 */
  const diff = (a: string, b: string): string | undefined => {
    if (a === b) return undefined;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    return `第 ${i} 字起不同\n  这边：…${a.slice(Math.max(0, i - 30), i + 50)}\n  那边：…${b.slice(Math.max(0, i - 30), i + 50)}`;
  };
  const module: ReplayModule = {
    name: 'replay',
    version: '0.1.0',
    core: '0.5',
    events: { emits: ['restored'] },
    diff,
    names: () => [...shots.keys()].sort(),
    mark: (world, label) => {
      shots.set(label, {
        step: world.time.stepNo,
        seed: world.seed,
        snap: world.snapshot(),
        inputs: world.inputLog.map((r) => ({ step: r.step, name: r.name, ...(r.data === undefined ? {} : { data: r.data }) })),
      });
    },
    compare: (world, label) => {
      const s = shots.get(label);
      if (s === undefined) return `没有「${label}」这个快照`;
      return diff(s.snap, world.snapshot()) ?? '一样';
    },
    back: (world, label) => {
      const s = shots.get(label);
      if (s === undefined) {
        world.log.error('回放', `没有「${label}」这个快照`);
        return false;
      }
      // 同种子从头重放：把所有记下来的输入喂回去，走到存快照那一步
      world.reset(s.seed);
      for (let i = 0; i < s.step; i++) {
        const inputs = s.inputs.filter((r) => Number(r.step) === i).map((r) => ({ name: String(r.name), data: r.data as Data | undefined }));
        world.step(inputs);
      }
      world.events.emit('restored', { label, step: s.step });
      return true;
    },
    setup: (world) => void world.events.define('restored', { fields: ['label', 'step'] }),
  };
  return module;
}
