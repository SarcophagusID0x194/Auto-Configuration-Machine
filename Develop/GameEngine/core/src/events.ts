// 事件总线。事件是模块之间唯一的联系方式：一个词表，一根总线。
// 事件从不当场处理：发出去就排队。一步里排空两次（开头处理输入，结尾处理其余），先进先出。
import { isJson } from './json.ts';
import { errData } from './log.ts';
import type { Bus, Data, GameEvent, Handler, Log, World } from './types.ts';

interface Sub {
  fn: Handler;
  owner: string;
  /** 退订了：先做记号，清名单时再拿掉。处理途中退订，不会把后面的处理者挤掉 */
  dead: boolean;
}

interface Spec {
  cue: boolean;
  fields?: string[];
}

export type BusInner = Bus & {
  /** 把队列里的事件按先后处理完，或者到上限停下 */
  drain(): void;
  /** 一步开始：这一步的事件计数归零 */
  startStep(): void;
  /** 取走到现在为止的表现提示 */
  takeCues(): GameEvent[];
  /** 丢掉没处理的事件和提示（重开一局用） */
  clear(): void;
};

const CUE_MAX = 256; // 没人取的表现提示最多留这么多条（重放不画画面）

export function createBus(world: World, log: Log, step: () => number, limit: () => number, owner: () => string): BusInner {
  const specs = new Map<string, Spec>();
  const subs = new Map<string, Sub[]>();
  let queue: GameEvent[] = [];
  let head = 0;
  let used = 0;
  let cues: GameEvent[] = [];

  // 一个处理者出错，只记日志，同一个事件的其它处理者照跑
  const deliver = (e: GameEvent): void => {
    if (e.cue) {
      if (cues.length >= CUE_MAX) cues.shift();
      cues.push(e);
    }
    const list = subs.get(e.name);
    if (!list || list.length === 0) return;
    const n = list.length; // 处理途中新订阅的排在后面，不收这一个事件
    let dead = 0;
    for (let i = 0; i < n; i++) {
      const s = list[i];
      if (s.dead) {
        dead++;
        continue;
      }
      try {
        s.fn(e, world);
      } catch (err) {
        log.error(`事件:${e.name}`, `处理者出错：${s.owner || '没署名'}`, errData(err));
      }
    }
    if (dead * 2 > list.length) subs.set(e.name, list.filter((x) => !x.dead)); // 退订的过半了才清名单
  };

  return {
    define: (name, opts) => {
      if (typeof name !== 'string' || name === '') {
        log.error('事件', '事件没有名字');
        return;
      }
      const old = specs.get(name);
      if (old) {
        if (old.cue !== Boolean(opts?.cue)) log.error(`事件:${name}`, '同一个名字，一次登记成逻辑事件、一次登记成表现提示');
        return;
      }
      specs.set(name, { cue: Boolean(opts?.cue), ...(opts?.fields ? { fields: opts.fields } : {}) });
    },
    defined: (name) => specs.has(name),
    names: () => [...specs.keys()].sort(),
    info: (name) => specs.get(name),
    on: (name, fn) => {
      if (typeof fn !== 'function') {
        log.error(`事件:${name}`, '订阅的不是函数');
        return () => {};
      }
      if (!specs.has(name)) log.error(`事件:${name}`, '订阅了一个词表里没有的事件。先 define，再订阅');
      let cur = subs.get(name);
      if (!cur) {
        cur = [];
        subs.set(name, cur);
      }
      const list = cur;
      const sub: Sub = { fn, owner: owner(), dead: false };
      list.push(sub);
      return () => {
        sub.dead = true;
      };
    },
    emit: (name, data = {}) => {
      const spec = specs.get(name);
      if (!spec) {
        log.error(`事件:${name}`, '词表里没有这个事件。先 define，再 emit');
        return false;
      }
      if (world.debug) {
        if (!isJson(data)) {
          log.error(`事件:${name}`, '带的数据不是纯数据（有函数、undefined、NaN 或类实例）');
          return false;
        }
        if (spec.fields) {
          for (const key of Object.keys(data)) {
            if (!spec.fields.includes(key)) log.error(`事件:${name}`, `多带了一个没登记的字段「${key}」。这个事件带的是：${spec.fields.join('、') || '不带数据'}`);
          }
        }
      }
      queue.push({ name, data, step: step(), cue: spec.cue });
      return true;
    },
    drain: () => {
      while (head < queue.length) {
        // 级联上限：一条触发一条，一步里最多追这么多，超过就停下报错
        if (used >= limit()) {
          log.error('事件', `一步里的事件到了上限 ${limit()}，可能有规则绕成了圈。这一步剩下的事件丢掉`, { next: queue[head].name });
          break;
        }
        deliver(queue[head]);
        head++;
        used++;
      }
      queue = [];
      head = 0;
    },
    startStep: () => {
      used = 0;
    },
    takeCues: () => {
      const out = cues;
      cues = [];
      return out;
    },
    clear: () => {
      queue = [];
      head = 0;
      cues = [];
    },
  };
}
