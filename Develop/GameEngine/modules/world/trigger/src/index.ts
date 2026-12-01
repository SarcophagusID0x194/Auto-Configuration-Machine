// 区域触发：对象进出某个区域（圆或矩形）时发事件。区域是数据，挂在世界里。
import type { Data, Module, World } from '../../../../core/src/index.ts';

export interface Zone {
  id: string;
  shape: { r: number } | { w: number; h: number };
  x: number;
  y: number;
  /** 哪些组件的对象才会触发。不写就是所有带 pos 的 */
  with?: string[];
}
export interface TriggerModule extends Module {
  add(world: World, zone: Zone): void;
  remove(world: World, id: string): void;
}
export function createTrigger(): TriggerModule {
  const zones = new Map<string, Zone>();
  const inside = new Map<string, Set<number>>(); // 区域 → 上一帧在里面的人
  const hit = (z: Zone, x: number, y: number): boolean => {
    if ('r' in z.shape) {
      const dx = x - z.x;
      const dy = y - z.y;
      return dx * dx + dy * dy <= z.shape.r * z.shape.r;
    }
    return Math.abs(x - z.x) * 2 <= z.shape.w && Math.abs(y - z.y) * 2 <= z.shape.h;
  };
  const module: TriggerModule = {
    name: 'trigger',
    version: '0.1.0',
    core: '0.5',
    events: { emits: ['zone_in', 'zone_out'] },
    add: (world, zone) => {
      zones.set(zone.id, zone);
      inside.set(zone.id, new Set());
      world.vars['zones'] = { ...((world.vars['zones'] as Data) ?? {}), [zone.id]: zone as unknown as Data };
    },
    remove: (world, id) => {
      zones.delete(id);
      inside.delete(id);
      const all = (world.vars['zones'] as Data) ?? {};
      delete all[id];
      world.vars['zones'] = all;
    },
    setup: (world) => {
      world.events.define('zone_in', { fields: ['id', 'who'] });
      world.events.define('zone_out', { fields: ['id', 'who'] });
      world.update((w) => {
        for (const z of zones.values()) {
          const was = inside.get(z.id) as Set<number>;
          const now = new Set<number>();
          const ids = z.with !== undefined && z.with.length > 0 ? w.entities.query(...z.with, 'pos') : w.entities.query('pos');
          for (const id of ids) {
            const p = w.entities.get(id, 'pos');
            if (p === undefined) continue;
            if (hit(z, Number(p.x), Number(p.y))) {
              now.add(id);
              if (!was.has(id)) w.events.emit('zone_in', { id: z.id, who: id });
            }
          }
          for (const id of was) if (!now.has(id)) w.events.emit('zone_out', { id: z.id, who: id });
          inside.set(z.id, now);
        }
      });
    },
  };
  return module;
}
