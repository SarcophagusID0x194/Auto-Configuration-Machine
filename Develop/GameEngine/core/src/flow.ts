// 流程：一局分几个阶段，表驱动的状态机。主菜单 → 关卡 → 暂停 → 结算。
import { errData } from './log.ts';
import type { Data, Flow, FlowDef, FlowState, Log, World } from './types.ts';

/** 每次换阶段发一个 flow 事件，数据是 {from, to}。进、出、转移都可能出错：只记日志，不拖垮游戏。 */
export function createFlow(world: World, log: Log, def: FlowDef): Flow {
  let cur = '';
  const stateOf = (name: string): FlowState | undefined => (name === '' ? undefined : def.states[name]);
  const safe = (tag: string, fn: () => void): void => {
    try {
      fn();
    } catch (err) {
      log.error('流程', `${tag}时出错`, errData(err));
    }
  };
  const go = (to: string, data?: Data, force = false): boolean => {
    if (typeof to !== 'string') {
      log.error('流程', '要去的阶段要写成名字');
      return false;
    }
    if (!force && to === cur) return true;
    const next = def.states[to];
    if (!next) {
      log.error('流程', `没有「${to}」这个阶段`);
      return false;
    }
    const from = cur;
    const exit = stateOf(cur)?.exit;
    const enter = next.enter;
    if (exit) safe(`离开${cur}`, () => exit(world));
    cur = to;
    if (enter) safe(`进入${to}`, () => enter(world, data));
    world.events.emit('flow', { from, to });
    return true;
  };
  const flow: Flow = {
    get state() {
      return cur;
    },
    states: () => Object.keys(def.states),
    go: (to, data) => go(to, data),
    reset: () => go(def.initial, undefined, true),
  };
  // 事件转移：某个阶段的 on 里写了「事件名: 去哪个阶段」，事件来了就带走
  const names = new Set<string>();
  for (const s of Object.values(def.states)) for (const e of Object.keys(s.on ?? {})) names.add(e);
  for (const name of names) {
    world.events.on(name, (e) => {
      const to = stateOf(cur)?.on?.[e.name];
      if (to !== undefined) go(to, e.data);
    });
  }
  return flow;
}
