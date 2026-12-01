// 实体和组件。普通对象式存法：每种组件一份名单（组件名 → 编号 → 数据）。
// 对象是编号，组件是纯数据。接口不变的话，以后可以换成定长数组式存法。
import { isJson } from './json.ts';
import type { Data, Entities, EntityId, FieldType, Log } from './types.ts';

export type EntitiesInner = Entities & {
  /** 一步结束：把这一步标死的对象真正清掉 */
  flush(): void;
  clear(): void;
  /** 快照用：编号 → (组件名 → 数据)，只含活着的 */
  dump(): Data;
};

/** gone：一个对象被标死时调一次。它名下的东西（计时）跟着收 */
export function createEntities(log: Log, debug: () => boolean, emit: (name: string, data: Data) => boolean, gone?: (id: EntityId) => void): EntitiesInner {
  const store = new Map<string, Map<EntityId, Data>>(); // 组件名 → (编号 → 数据)
  const own = new Map<EntityId, string[]>(); // 编号 → 身上有哪些组件（按名字排好）
  const schemas = new Map<string, Record<string, FieldType>>();
  const alive = new Set<EntityId>();
  const dying = new Set<EntityId>(); // 这一步标死的：查不到，但数据还读得到
  let last = 0;

  const bucket = (name: string): Map<EntityId, Data> => {
    let m = store.get(name);
    if (!m) store.set(name, (m = new Map()));
    return m;
  };

  // 调试版：组件是纯数据，字段和登记的对得上
  const check = (id: EntityId, name: string, data: Data): boolean => {
    if (!isJson(data)) {
      log.error(`对象:${id}`, `组件 ${name} 不是纯数据（有函数、undefined、NaN 或类实例）`);
      return false;
    }
    const schema = schemas.get(name);
    if (!schema) return true;
    for (const key of Object.keys(data)) {
      const t = schema[key];
      if (t === undefined) log.error(`对象:${id}`, `组件 ${name} 多了一个没登记的字段「${key}」。登记的字段：${Object.keys(schema).join('、')}`);
      else if (t !== 'json' && typeof data[key] !== t) log.error(`对象:${id}`, `组件 ${name} 的「${key}」该是 ${t}`);
    }
    return true;
  };
  const touch = (id: EntityId, name: string, addIt: boolean): void => {
    let names = own.get(id);
    if (!names) {
      names = [];
      own.set(id, names);
    }
    const i = names.indexOf(name);
    if (addIt && i === -1) {
      names.push(name);
      names.sort();
    }
    if (!addIt && i > -1) names.splice(i, 1);
  };

  const add = (id: EntityId, name: string, data: Data): void => {
    if (!alive.has(id)) {
      log.error(`对象:${id}`, `对象不在了，不能再加组件 ${name}`);
      return;
    }
    if (debug() && !check(id, name, data)) return;
    bucket(name).set(id, data);
    touch(id, name, true);
  };

  return {
    create: (components = {}) => {
      const id = ++last;
      alive.add(id);
      if (components !== null && typeof components === 'object') {
        for (const name of Object.keys(components)) add(id, name, components[name] as Data);
      }
      emit('spawn', { id });
      return id;
    },
    destroy: (id) => {
      if (!alive.has(id)) return;
      alive.delete(id);
      dying.add(id);
      emit('destroy', { id });
      if (gone) gone(id);
    },
    alive: (id) => alive.has(id),
    known: (id) => alive.has(id) || dying.has(id),
    add,
    remove: (id, name) => {
      const b = store.get(name);
      if (b) b.delete(id);
      touch(id, name, false);
    },
    get: (id, name) => store.get(name)?.get(id),
    has: (id, name) => store.get(name)?.has(id) === true,
    list: (id) => [...(own.get(id) ?? [])],
    // 只翻最短的那份名单，再对着别的名单核。结果按编号从小到大，顺序固定
    query: (...names) => {
      if (names.length === 0) return [];
      let best: Map<EntityId, Data> | undefined;
      let bestAt = 0;
      for (let i = 0; i < names.length; i++) {
        const m = store.get(names[i]);
        if (!m || m.size === 0) return [];
        if (best === undefined || m.size < best.size) {
          best = m;
          bestAt = i;
        }
      }
      const b = best as Map<EntityId, Data>;
      const out: EntityId[] = [];
      for (const id of b.keys()) {
        if (!alive.has(id)) continue;
        let ok = true;
        for (let i = 0; i < names.length; i++) {
          if (i === bestAt) continue;
          if (!store.get(names[i])?.has(id)) {
            ok = false;
            break;
          }
        }
        if (ok) out.push(id);
      }
      out.sort((x, y) => x - y);
      return out;
    },
    count: () => alive.size,
    define: (name, fields) => {
      schemas.set(name, fields ?? {});
    },
    schemas: () => Object.fromEntries(schemas),
    flush: () => {
      for (const id of dying) {
        for (const name of own.get(id) ?? []) store.get(name)?.delete(id);
        own.delete(id);
      }
      dying.clear();
    },
    clear: () => {
      store.clear();
      own.clear();
      alive.clear();
      dying.clear();
      last = 0;
    },
    dump: () => {
      const out: Data = {};
      for (const id of alive) {
        const o: Data = {};
        for (const name of own.get(id) ?? []) o[name] = store.get(name)?.get(id) ?? null;
        out[String(id)] = o;
      }
      return out;
    },
  };
}
