// 存档：快照字符串进/出。骨架有 snapshot()/reset()，这里加「存哪、读回来」。
// 存档内容只能是纯数据；序列化用 JSON，不碰 localStorage（平台适配层接）。
import type { Data, Module, World } from '../../../../core/src/index.ts';

export interface SaveSlot { title: string; when: number; data: string }
export interface SaveModule extends Module {
  save(world: World, key: string, title?: string): boolean;
  load(world: World, key: string): boolean;
  list(): Data[];
  raw(): Data;
}
export function createSave(): SaveModule {
  const slots = new Map<string, SaveSlot>();
  const module: SaveModule = {
    name: 'save',
    version: '0.1.0',
    core: '0.5',
    events: { emits: ['saved', 'loaded'] },
    save: (world, key, title = '') => {
      slots.set(key, { title, when: world.time.now(), data: world.snapshot() });
      world.events.emit('saved', { key });
      return true;
    },
    load: (world, key) => {
      const s = slots.get(key);
      if (s === undefined) {
        world.log.error('存档', `没有「${key}」这个存档`);
        return false;
      }
      // 只支持「同种子重放到存档那一步」：这里记下步数和输入，实际恢复由 reset + replay 完成
      const parsed = JSON.parse(s.data) as Data;
      world.reset(Number(parsed.seed));
      world.events.emit('loaded', { key, step: parsed.step });
      return true;
    },
    list: () => [...slots.entries()].map(([key, s]) => ({ key, title: s.title, when: s.when })),
    raw: () => Object.fromEntries([...slots.entries()].map(([k, s]) => [k, s.data])),
    setup: (world) => {
      world.events.define('saved', { fields: ['key'] });
      world.events.define('loaded', { fields: ['key', 'step'] });
    },
  };
  return module;
}
