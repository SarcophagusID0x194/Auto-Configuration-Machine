// 动作：给规则调用的代码函数，逐个登记。规则里只能调登记过的动作。这里带底座自带的一批。
import type { ActionFn, Actions, Data, EntityId, Log, Place, World } from './types.ts';

export interface ActionSpec {
  fn: ActionFn;
  params: readonly string[];
  owner: string;
}

export type ActionTable = Actions & { get(name: string): ActionSpec | undefined };

export function createActions(log: Log, owner: () => string): ActionTable {
  const table = new Map<string, ActionSpec>();
  return {
    register: (name, params, fn) => {
      if (typeof name !== 'string' || name === '') {
        log.error('动作', '动作没有名字');
        return () => {};
      }
      if (typeof fn !== 'function') {
        log.error(`动作:${name}`, '登记的不是函数');
        return () => {};
      }
      if (table.has(name)) log.error(`动作:${name}`, '这个名字的动作登记过了，后登记的顶掉前面的');
      const spec: ActionSpec = { fn, params, owner: owner() };
      table.set(name, spec);
      return () => {
        if (table.get(name) === spec) table.delete(name);
      };
    },
    has: (name) => table.has(name),
    params: (name) => table.get(name)?.params,
    names: () => [...table.keys()].sort(),
    get: (name) => table.get(name),
  };
}

const obj = (v: unknown): Data => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {});
const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
const id = (v: unknown): EntityId => (typeof v === 'number' ? v : 0);
const place = (a: unknown): Place => a as Place;

/** 底座自带的动作。参数名前带 ? 的可以省。 */
export function registerBuiltin(table: ActionTable, log: Log): void {
  const r = table.register;
  // 改东西：位置 = {self: [...]}、{ent: [...]}、{var: 名字}
  r('set', ['place', 'value'], (w, c, a) => {
    place(a[0]).set(c, a[1]);
  });
  r('inc', ['place', 'delta'], (w, c, a) => {
    const p = place(a[0]);
    p.set(c, num(p.get(c)) + num(a[1]));
  });
  r('dec', ['place', 'delta'], (w, c, a) => {
    const p = place(a[0]);
    p.set(c, num(p.get(c)) - num(a[1]));
  });
  // 发事件：emit 发逻辑事件，cue 发表现提示
  r('emit', ['name', '?data'], (w, c, a) => {
    w.events.emit(String(a[0]), obj(a[1]));
  });
  r('cue', ['name', '?data'], (w, c, a) => {
    w.events.emit(String(a[0]), obj(a[1]));
  });
  // 对象：生成、销毁、加组件、去组件
  r('spawn', ['components'], (w, c, a) => {
    w.entities.create(obj(a[0]));
  });
  r('destroy', ['id'], (w, c, a) => {
    w.entities.destroy(id(a[0]));
  });
  r('put', ['id', 'name', 'data'], (w, c, a) => {
    w.entities.add(id(a[0]), String(a[1]), obj(a[2]));
  });
  r('drop', ['id', 'name'], (w, c, a) => {
    w.entities.remove(id(a[0]), String(a[1]));
  });
  // 流程和计时。after、every 的第四个参数写了对象编号，就是挂在那个对象上的计时（对象没了自动取消）
  r('goto', ['state', '?data'], (w, c, a) => {
    if (w.flow) w.flow.go(String(a[0]), a[1] === undefined ? undefined : obj(a[1]));
    else log.error('动作:goto', '这一局没有流程，去不了');
  });
  r('after', ['seconds', 'name', '?data', '?owner'], (w, c, a) => {
    const data = a[2] === undefined ? undefined : obj(a[2]);
    if (typeof a[3] === 'number') w.timers.afterOn(a[3], num(a[0]), String(a[1]), data);
    else w.timers.after(num(a[0]), String(a[1]), data);
  });
  r('every', ['seconds', 'name', '?data', '?owner'], (w, c, a) => {
    const data = a[2] === undefined ? undefined : obj(a[2]);
    if (typeof a[3] === 'number') w.timers.everyOn(a[3], num(a[0]), String(a[1]), data);
    else w.timers.every(num(a[0]), String(a[1]), data);
  });
  r('cancel', ['id'], (w, c, a) => {
    w.timers.cancel(id(a[0]));
  });
  r('log', ['msg', '?data'], (w, c, a) => {
    w.log.info('规则', String(a[0]), obj(a[1]));
  });
}
