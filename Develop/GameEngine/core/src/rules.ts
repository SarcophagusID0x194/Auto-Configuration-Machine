// 规则引擎：读规则脚本，按事件找到规则，判条件，执行动作。
// 加载时做两件事：按触发事件建索引（事件来了只查挂在那里的几条）；把条件和动作编译成函数。
// 规则的动作里再发事件，不当场往下追：排进队列，按先后处理（见 events.ts）。
import { FORALL_MAX, PLACE_ACTIONS, compile, compilePlace, idsOf } from './expr.ts';
import type { Compile, Val } from './expr.ts';
import { errData } from './log.ts';
import { argList, splitAction, validateRules } from './validate.ts';
import type { Env } from './validate.ts';
import type { ActionSpec, ActionTable } from './actions.ts';
import type { ActionFn, Ctx, GameEvent, Issue, Log, Place, Rule, Rules, World } from './types.ts';

/** 动作串里的一步：调一个动作，或者「对所有满足条件的对象做一遍」 */
interface Call {
  name: string;
  fn: ActionFn;
  args: (Val | Place)[];
}
interface Each {
  /** 挑出对象名单 */
  pick: Val;
  steps: Step[];
  /** 最多对多少个对象做 */
  limit: number;
}
type Step = { call: Call } | { each: Each };

interface Compiled {
  def: Rule;
  owner: string;
  /** 没写 scope 是空串 */
  scope: string;
  /** 只在哪些阶段生效；没写是 undefined */
  stages?: string[];
  cond?: Val;
  steps: Step[];
}

export type RulesInner = Rules & { dispatch(e: GameEvent): void };

const quiet = (): void => {};

export function createRules(world: World, table: ActionTable, log: Log): RulesInner {
  const all: Compiled[] = [];
  const index = new Map<string, Compiled[]>(); // 触发索引：事件名 → 挂在那里的规则，按加载先后
  const env: Env = {
    event: (name) => world.events.info(name),
    action: (name) => table.get(name)?.params,
    flowStates: () => (world.flow ? world.flow.states() : undefined),
  };
  const check = (rules: unknown): Issue[] => validateRules(rules, env, new Set(all.map((r) => r.def.id)));

  // 一串动作按先后做。一个出错：记日志，这一串后面的不跑。返回 false = 出过错
  const run = (steps: readonly Step[], c: Ctx, rule: string): boolean => {
    for (const s of steps) {
      if ('each' in s) {
        // 对所有满足条件的对象做一遍。名单先定下来：做的途中生出来的不在这批里
        const list = idsOf(s.each.pick(c));
        const inner: Ctx = { ...c, outer: c.self };
        const n = Math.min(list.length, s.each.limit);
        for (let i = 0; i < n; i++) {
          const id = list[i] as number;
          if (!world.entities.alive(id)) continue; // 前面的动作可能已经把它销毁了
          inner.self = id;
          run(s.each.steps, inner, rule); // 这一个出错只停它自己（日志记过了），接着做下一个
        }
        continue;
      }
      try {
        s.call.fn(world, c, s.call.args.map((a) => (typeof a === 'function' ? a(c) : a)));
      } catch (err) {
        log.error(`规则:${rule}`, `动作 ${s.call.name} 出错。这条规则后面的动作不跑，别的规则照跑`, errData(err));
        return false;
      }
    }
    return true;
  };

  // 校验已经过了才走到这里。编译不下去的地方记错，那一步不跑
  const compileStep = (item: unknown, k: Compile): Step | undefined => {
    const split = splitAction(item, quiet, k.where);
    if (!split) return undefined;
    if (split.name === 'forall') {
      // { forall: { with, where?, do, limit? } }：挑对象是一个选择器，做的事是一串动作
      const o = split.arg as { with: unknown; where?: unknown; do?: unknown; limit?: unknown };
      const pick = compile({ with: o.with, ...(o.where === undefined ? {} : { where: o.where }) }, at(k, '.with'));
      const steps: Step[] = [];
      const list = Array.isArray(o.do) ? o.do : [];
      for (let i = 0; i < list.length; i++) {
        const s = compileStep(list[i], { where: `${k.where}.do[${i}]`, rep: k.rep });
        if (s) steps.push(s);
      }
      const limit = typeof o.limit === 'number' && o.limit >= 0 ? Math.floor(o.limit) : FORALL_MAX;
      return { each: { pick, steps, limit } };
    }
    const spec: ActionSpec | undefined = table.get(split.name);
    if (!spec) return undefined;
    const exprs = argList(split.arg, spec.params, split.name, quiet, k.where) ?? [];
    const placeFirst = PLACE_ACTIONS.includes(split.name);
    const args = exprs.map((e, i): Val | Place => {
      const at: Compile = { where: `${k.where}[${i}]`, rep: k.rep };
      if (placeFirst && i === 0) {
        const p = compilePlace(e, at);
        if (p) return p;
      }
      return compile(e, at);
    });
    return { call: { name: split.name, fn: spec.fn, args } };
  };
  const at = (k: Compile, suffix: string): Compile => ({ where: k.where + suffix, rep: k.rep });
  const compileRule = (def: Rule, owner: string): Compiled => {
    const issues: Issue[] = [];
    const rep = (where: string, msg: string, fix?: string): void => void issues.push({ level: 'error', where, msg, ...(fix ? { fix } : {}) });
    const stages = def.stages === undefined ? undefined : Array.isArray(def.stages) ? def.stages : [def.stages];
    const c: Compiled = { def, owner, scope: def.scope ?? '', ...(stages === undefined ? {} : { stages }), steps: [] };
    if (def.if !== undefined) c.cond = compile(def.if, { where: `${def.id}.if`, rep });
    for (const item of def.do) {
      const s = compileStep(item, { where: `${def.id}.do`, rep });
      if (s) c.steps.push(s);
    }
    for (const i of issues) log.error('规则', `${i.where}：${i.msg}`);
    return c;
  };
  const rebuild = (): void => {
    index.clear();
    for (const c of all) {
      const list = index.get(c.def.on);
      if (list) list.push(c);
      else index.set(c.def.on, [c]);
    }
  };

  // 事件来了：只查挂在这个事件上的规则。一条出错只停这一条，后面的照跑
  const dispatch = (e: GameEvent): void => {
    const list = index.get(e.name);
    if (!list) return;
    const stage = world.flow?.state ?? '';
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (r.stages !== undefined && !r.stages.includes(stage)) continue; // 这个阶段这条规则不管
      let self = 0;
      if (r.scope !== '') {
        const v = e.data[r.scope];
        // 事件里这个字段不是对象（或者对象已经清掉了）：这条规则不管
        if (typeof v !== 'number' || !world.entities.known(v)) continue;
        self = v;
      }
      const c: Ctx = { world, event: e, self, fail: (msg) => world.log.error(`规则:${r.def.id}`, msg, { event: e.name }) };
      if (r.cond !== undefined && !r.cond(c)) continue;
      // 命中日志：调试版记，发布版不记
      world.log.debug(`规则:${r.def.id}`, '命中', { event: e.name, self });
      run(r.steps, c, r.def.id);
    }
  };

  return {
    check,
    dispatch,
    load: (rules, owner = '') => {
      const issues = check(rules);
      if (issues.some((i) => i.level === 'error')) {
        for (const i of issues) log.error('规则', `${i.where}：${i.msg}${i.fix ? `。${i.fix}` : ''}`);
        return issues; // 有错一条不收
      }
      for (const i of issues) log.warn('规则', `${i.where}：${i.msg}${i.fix ? `。${i.fix}` : ''}`);
      if (!Array.isArray(rules)) return issues;
      const fresh = new Set<string>();
      for (const raw of rules) {
        const c = compileRule(raw as Rule, owner);
        all.push(c);
        const list = index.get(c.def.on);
        if (list) list.push(c);
        else {
          index.set(c.def.on, [c]);
          fresh.add(c.def.on);
        }
      }
      for (const name of fresh) world.events.on(name, dispatch);
      return issues;
    },
    list: () => all.map((c) => c.def),
    count: () => all.length,
    remove: (owner) => {
      let n = 0;
      for (let i = all.length - 1; i >= 0; i--) {
        if (all[i].owner === owner) {
          all.splice(i, 1);
          n++;
        }
      }
      if (n > 0) rebuild();
      return n;
    },
  };
}
