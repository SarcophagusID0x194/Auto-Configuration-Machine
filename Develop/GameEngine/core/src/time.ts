// 时间：固定步长的时钟，和只能靠世界时钟的计时器。
import type { Clock, Data, EntityId, Json, Log, Timers } from './types.ts';

/** 固定步长的时钟。逻辑每步固定走 dt 秒，不随帧率变。 */
export function createClock(dt: number): { clock: Clock; advance(): void; reset(): void } {
  let stepNo = 0;
  const clock: Clock = {
    get stepNo() {
      return stepNo;
    },
    dt,
    paused: false,
    scale: 1,
    maxCatchUp: 8,
    now: () => stepNo * dt,
  };
  return { clock, advance: () => void stepNo++, reset: () => void (stepNo = 0) };
}

interface Timer {
  id: number;
  /** 第几步到期 */
  due: number;
  /** 每隔几步再来一次；0 = 只来一次 */
  period: number;
  name: string;
  data?: Data;
  /** 挂在哪个对象上。对象没了，它自动取消 */
  owner?: EntityId;
}

/** 计时器。逻辑里要「过一会儿再做」只能用它，不许用定时器函数。
 *  到点发事件，数据是 {timer: 编号, ...带的数据}；挂在对象上的多带一个 owner。 */
export function createTimers(clock: Clock, emit: (name: string, data: Data) => boolean, log: Log): Timers & { tick(): void; dump(): Json } {
  const buckets = new Map<number, Timer[]>(); // 哪一步到期 → 那一步要发的，按登记先后
  const live = new Map<number, Timer>();
  const owned = new Map<EntityId, Set<number>>(); // 对象 → 它名下的计时
  let seq = 0;
  const steps = (seconds: number): number => Math.max(1, Math.round(seconds / clock.dt));
  const arm = (t: Timer): void => {
    let list = buckets.get(t.due);
    if (!list) buckets.set(t.due, (list = []));
    list.push(t);
  };
  const add = (seconds: number, name: string, data: Data | undefined, period: number, owner?: EntityId): number => {
    if (!(seconds > 0)) {
      log.error('计时', `时长要是正数，现在是 ${seconds}。按一步算`);
      seconds = clock.dt;
    }
    const id = ++seq;
    const t: Timer = { id, due: clock.stepNo + steps(seconds), period, name, ...(data === undefined ? {} : { data }), ...(owner === undefined ? {} : { owner }) };
    arm(t);
    live.set(id, t);
    if (owner !== undefined) {
      let set = owned.get(owner);
      if (!set) owned.set(owner, (set = new Set()));
      set.add(id);
    }
    return id;
  };
  return {
    after: (seconds, name, data) => add(seconds, name, data, 0),
    every: (seconds, name, data) => add(seconds, name, data, steps(seconds)),
    afterOn: (owner, seconds, name, data) => add(seconds, name, data, 0, owner),
    everyOn: (owner, seconds, name, data) => add(seconds, name, data, steps(seconds), owner),
    cancel: (id) => {
      live.delete(id);
    },
    cancelOf: (owner) => {
      const set = owned.get(owner);
      if (!set) return 0;
      for (const id of set) live.delete(id);
      owned.delete(owner);
      return set.size;
    },
    clear: () => {
      buckets.clear();
      live.clear();
      owned.clear();
      seq = 0;
    },
    // 每步调一次：到点的按登记先后发事件
    tick: () => {
      const list = buckets.get(clock.stepNo);
      if (!list) return;
      buckets.delete(clock.stepNo);
      for (const t of list) {
        if (!live.has(t.id)) continue;
        // 带的数据摊开：{...带的数据, timer: 编号, owner}。timer、owner 是系统字段，放在后面：带的数据里同名也盖不掉
        const base: Data = t.owner === undefined ? { timer: t.id } : { timer: t.id, owner: t.owner };
        emit(t.name, t.data === undefined ? { ...base } : { ...t.data, ...base });
        if (t.period > 0) {
          t.due = clock.stepNo + t.period;
          arm(t);
        } else {
          live.delete(t.id);
          if (t.owner !== undefined) owned.get(t.owner)?.delete(t.id);
        }
      }
    },
    // 快照用：还活着的计时器 [编号, 哪一步到期, 每隔几步]，挂在对象上的多一项 [……, 对象]
    dump: () => [...live.values()].map((t) => (t.owner === undefined ? [t.id, t.due, t.period] : [t.id, t.due, t.period, t.owner])),
  };
}
