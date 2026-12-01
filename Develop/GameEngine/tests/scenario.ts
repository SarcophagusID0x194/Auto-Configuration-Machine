// 一局最小的戏，专给快照和回放对比用。
// 两个模块（刷怪、移动）、五条规则：定时刷怪、怪往下走、出界消失；每隔几步点一只，打一下。
import type { InputRecord, Module, World } from '../core/src/index.ts';
import { createWorld, num } from './helpers.ts';

export function buildScenario(seed = 7): World {
  const w = createWorld({ step: 0.05, seed, cfg: { w: 100, h: 60, speed: 40, every: 0.5 } });

  const mover: Module = {
    name: 'mover',
    setup: (world) => {
      world.update((w, dt) => {
        for (const id of w.entities.query('pos', 'vel')) {
          const p = w.entities.get(id, 'pos');
          const v = w.entities.get(id, 'vel');
          if (p === undefined || v === undefined) continue;
          p.y = num(p.y) + num(v.vy) * dt;
          if (num(p.y) > num(w.cfg.h)) w.entities.destroy(id);
        }
      });
    },
  };
  const spawner: Module = {
    name: 'spawner',
    requires: ['mover'],
    setup: (world) => {
      world.events.define('wave', { fields: ['timer'] });
      // 上计时器。重开一局计时器会清空，所以登记成「重开时再上一遍」
      const arm = (w: World): void => void w.timers.every(num(w.cfg.every), 'wave');
      arm(world);
      world.onReset('spawner', arm);
    },
  };

  w.events.define('hit', { fields: ['src', 'dst', 'damage'] });
  w.events.define('fx_gone', { cue: true });
  w.use([spawner, mover]);
  w.rules.load([
    { id: 'wave_spawn', on: 'wave', do: [{ spawn: { pos: { x: { rand: [0, { cfg: 'w' }] }, y: 0 }, vel: { vx: 0, vy: { cfg: 'speed' } }, hp: { cur: 3, max: 3 }, tags: ['怪'] } }] },
    { id: 'lucky', on: 'spawn', scope: 'id', if: { and: [{ tag: '怪' }, { lt: [{ rand: [0, 1] }, 0.3] }] }, do: [{ put: [{ self: [] }, 'lucky', { lit: {} }] }] },
    { id: 'hit_hurts', on: 'hit', scope: 'dst', if: { gt: [{ self: ['hp', 'cur'] }, 1] }, do: [{ set: [{ self: ['hp', 'cur'] }, { sub: [{ self: ['hp', 'cur'] }, { event: 'damage' }] }] }] },
    { id: 'hit_kills', on: 'hit', scope: 'dst', if: { lte: [{ self: ['hp', 'cur'] }, 1] }, do: [{ destroy: [{ self: [] }] }] },
    { id: 'count_gone', on: 'destroy', scope: 'id', if: { tag: '怪' }, do: [{ inc: [{ var: 'gone' }, 1] }, { cue: 'fx_gone' }] },
  ]);
  return w;
}

/** 第 i 步该给的输入：从第 13 步起，每 7 步点一下排在最前面的那只怪。 */
export function inputAt(w: World, i: number): InputRecord[] {
  if (i < 13 || (i - 13) % 7 !== 0) return [];
  const first = w.entities.query('pos')[0];
  return first === undefined ? [] : [{ name: 'hit', data: { src: 0, dst: first, damage: 1 } }];
}

/** 走 steps 步，返回骨架版本、最后的快照、路上三个 checkpoint 的样子。 */
export function runScenario(steps: number, seed = 7): { core: string; snapshot: string; trace: string[] } {
  const w = buildScenario(seed);
  const trace: string[] = [];
  for (let i = 0; i < steps; i++) {
    w.step(inputAt(w, i));
    if (i === 50 || i === 150 || i === steps - 1) trace.push(`第 ${i} 步：对象 ${w.entities.count()}，消失 ${w.vars.gone}`);
  }
  return { core: w.version, snapshot: w.snapshot(), trace };
}
