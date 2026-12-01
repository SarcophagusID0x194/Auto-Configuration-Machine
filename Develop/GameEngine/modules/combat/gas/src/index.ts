// GAS 薄版：属性叠加、状态效果、技能包。做成可选模块，挂上才带上；箭头消除用不上就不挂。
// 只管「状态」：算当前属性、推进效果到期、查代价和冷却。具体做什么靠发事件让规则接手——模块之间只走事件和服务。
// 所有状态都是纯数据组件，自己进快照、重开一局跟着清。
import type { Data, EntityId, Module, World } from '../../../../core/src/index.ts';

export type AttrOp = 'add' | 'mul' | 'override';

export interface AttrMod {
  attr: string;
  op: AttrOp;
  value: number;
  /** 从哪来。算当前值时按它排序，保证顺序固定 */
  src: string;
}

export interface EffectDef {
  /** 持续几秒 */
  duration: number;
  /** 改哪些属性。多层时每层乘层数 */
  mods?: AttrMod[];
  tags?: string[];
  /** 同名效果最多叠几层；policy=refresh 刷新时长，extend 累加时长。不写就是 1 层 */
  stack?: { max: number; policy: 'refresh' | 'extend' };
  /** 每几秒发一次 effect_tick（周期效果，如中毒） */
  period?: number;
  cue?: string;
}

export interface AbilityDef {
  /** 代价：发动时扣这个属性 */
  cost?: { attr: string; value: number };
  /** 冷却秒数 */
  cooldown?: number;
  cue?: string;
}

export interface GasOptions {
  /** 对象的初始属性表 */
  attrs?: Record<string, number>;
  effects?: Record<string, EffectDef>;
  abilities?: Record<string, AbilityDef>;
}

export interface GasModule extends Module {
  /** 算一个对象某属性的当前值：基础 + 所有 add，再乘所有 mul，有 override 就用它。同名来源排序，顺序固定 */
  attr(world: World, id: EntityId, name: string): number;
  /** 给对象上一个效果。返回成不成功 */
  apply(world: World, id: EntityId, effect: string): boolean;
  /** 发动一个能力：查冷却、扣代价、进冷却、发 ability_done。返回成不成功 */
  ability(world: World, id: EntityId, name: string): boolean;
}

interface Active {
  id: string;
  t: number;
  stacks: number;
  nextTick: number;
}

const obj = (v: unknown): Data => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {});
const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function createGAS(opts: GasOptions): GasModule {
  const attrs = opts.attrs ?? {};
  const effects = opts.effects ?? {};
  const abilities = opts.abilities ?? {};

  /** 所有来源摊平、排序：加法、乘法、覆盖各算各的 */
  const calc = (w: World, id: EntityId, name: string): number => {
    const c = w.entities.get(id, 'attrs');
    if (c === undefined) return num(attrs[name]);
    const base = num(c.base && obj(c.base)[name]);
    const mods = arr(c.mods).map(obj).filter((m) => m.attr === name).sort((a, b) => String(a.src).localeCompare(String(b.src))) as Data[];
    let sum = 0;
    let mul = 1;
    let over: number | undefined;
    for (const m of mods) {
      const v = num(m.value);
      if (m.op === 'add') sum += v;
      else if (m.op === 'mul') mul *= v;
      else if (m.op === 'override') over = v;
    }
    return over !== undefined ? over : (base + sum) * mul;
  };

  /** 重建对象的 mods：基础属性不动，把所有活动效果带来的 mod 摊平 */
  const rebuild = (w: World, id: EntityId): void => {
    const c = w.entities.get(id, 'attrs');
    if (c === undefined) return;
    const list = arr(w.entities.get(id, 'effects')?.list).map(obj);
    const mods: Data[] = [];
    const tags = new Set<string>();
    for (const a of list) {
      const def = effects[String(a.id)];
      if (def === undefined) continue;
      const stacks = Math.max(1, num(a.stacks));
      for (const m of def.mods ?? []) mods.push({ attr: m.attr, op: m.op, value: m.value * stacks, src: `${a.id}#${m.src}` });
      for (const t of def.tags ?? []) tags.add(t);
    }
    // 还没撤销的能力花费也算作一个 mod
    const spent = w.entities.get(id, 'gasSpent') ?? {};
    for (const k of Object.keys(spent)) {
      const e = obj(spent[k]);
      if (typeof e.attr === 'string') mods.push({ attr: e.attr, op: 'add', value: -num(e.value), src: `cost:${k}` });
    }
    // 效果标签写进 gasTags 组件：检视器能看；骨架的 tag 算子读的是 tags，这里另外放，不混
    w.entities.add(id, 'gasTags', { list: [...tags].sort() });
    w.entities.add(id, 'attrs', { ...c, mods });
  };

  const apply = (w: World, id: EntityId, effect: string): boolean => {
    const def = effects[effect];
    if (def === undefined) {
      w.log.error('GAS', `没有「${effect}」这个效果`, { id });
      return false;
    }
    if (!w.entities.alive(id)) {
      w.log.error('GAS', `对象 ${id} 不在了，上不了效果`);
      return false;
    }
    const comp = w.entities.get(id, 'effects') ?? { list: [] };
    const list = arr(comp.list).map(obj) as unknown as Data[];
    const cur = list.find((x) => x.id === effect);
    const max = def.stack?.max ?? 1;
    if (cur !== undefined) {
      cur.stacks = Math.min(max, num(cur.stacks) + 1);
      if (def.stack?.policy === 'extend') cur.t = num(cur.t) + def.duration;
      else cur.t = def.duration; // 默认刷新时长
      cur.nextTick = def.period ?? 0;
    } else {
      list.push({ id: effect, t: def.duration, stacks: 1, nextTick: def.period ?? 0 });
    }
    w.entities.add(id, 'effects', { list });
    rebuild(w, id);
    if (def.cue !== undefined) w.events.emit(def.cue, { id, effect });
    return true;
  };

  const module: GasModule = {
    name: 'gas',
    version: '0.1.0',
    core: '0.3',
    events: {
      emits: ['ability_done', 'effect_end', 'effect_tick'],
      receives: [],
    },
    attr: calc,
    apply,
    ability: (w, id, name) => {
      const def = abilities[name];
      if (def === undefined) {
        w.log.error('GAS', `没有「${name}」这个能力`, { id });
        return false;
      }
      if (!w.entities.alive(id)) {
        w.log.error('GAS', `对象 ${id} 不在了，发动不了`);
        return false;
      }
      const cds = w.entities.get(id, 'cds') ?? {};
      if (num(cds[name]) > 0) {
        w.log.debug('GAS', `「${name}」还在冷却`, { id });
        return false;
      }
      if (def.cost !== undefined && calc(w, id, def.cost.attr) < def.cost.value) {
        w.log.debug('GAS', `「${name}」代价不够`, { id });
        return false;
      }
      if (def.cost !== undefined) {
        // 代价记成「花费」组件，和 cds 一起在帧处理里随时间撤销。这样代价值算进属性，又不会永久留着
        const spent = w.entities.get(id, 'gasSpent') ?? {};
        w.entities.add(id, 'gasSpent', { ...spent, [name]: { attr: def.cost.attr, value: def.cost.value, left: def.cooldown ?? 0 } });
      }
      const next = { ...cds, [name]: def.cooldown ?? 0 };
      w.entities.add(id, 'cds', next);
      if (def.cost !== undefined) rebuild(w, id);
      w.events.emit('ability_done', { id, ability: name });
      if (def.cue !== undefined) w.events.emit(def.cue, { id, ability: name });
      return true;
    },
    setup: (world) => {
      world.entities.define('attrs', { base: 'json', mods: 'json' });
      world.entities.define('effects', { list: 'json' });
      world.entities.define('gasTags', { list: 'json' });
      // cds、gasSpent 的字段名是能力名，动态的，不登记 schema（登记了调试版会把每个能力名当成多出来的字段）
      world.events.define('ability_done', { fields: ['id', 'ability'] });
      world.events.define('effect_end', { fields: ['id', 'effect'] });
      world.events.define('effect_tick', { fields: ['id', 'effect'] });

      // 规则里也能用：{ apply: [对象, 效果] }、{ ability: [对象, 能力] }、{ attr: [对象, 属性, 值, 操作?] }
      world.actions.register('apply', ['id', 'effect'], (w, _c, a) => {
        if (typeof a[0] === 'number' && typeof a[1] === 'string') apply(w, a[0], a[1]);
      });
      world.actions.register('ability', ['id', 'name'], (w, _c, a) => {
        if (typeof a[0] === 'number' && typeof a[1] === 'string') module.ability(w, a[0], a[1]);
      });
      world.actions.register('attr', ['id', 'name', 'value', '?op'], (w, _c, a) => {
        if (typeof a[0] !== 'number' || typeof a[1] !== 'string') return;
        const c = w.entities.get(a[0], 'attrs') ?? { base: {}, mods: [] };
        const base = { ...obj(c.base) };
        base[a[1]] = num(a[2]);
        w.entities.add(a[0], 'attrs', { ...c, base });
      });

      // 帧处理：效果倒计时、周期、能力冷却。都是纯数据，所以能进快照
      world.update((w, dt) => {
        for (const id of w.entities.query('effects')) {
          const c = w.entities.get(id, 'effects');
          if (c === undefined) continue;
          const list = arr(c.list).map(obj);
          const gone: string[] = [];
          let changed = false;
          for (const raw of list) {
            const effect = String(raw.id);
            const def = effects[effect];
            if (def === undefined) {
              gone.push(effect);
              continue;
            }
            raw.t = num(raw.t) - dt;
            if (def.period !== undefined && def.period > 0) {
              raw.nextTick = num(raw.nextTick) - dt;
              if (raw.nextTick <= 0) {
                raw.nextTick += def.period;
                w.events.emit('effect_tick', { id, effect });
              }
            }
            if (raw.t <= 0) {
              gone.push(effect);
              w.events.emit('effect_end', { id, effect });
              if (def.cue !== undefined) w.events.emit(def.cue, { id, effect });
            }
          }
          if (gone.length > 0) {
            w.entities.add(id, 'effects', { list: list.filter((x) => !gone.includes(String(x.id))) });
            changed = true;
          } else if (list.some((x) => num(x.t) <= 0)) changed = true;
          if (changed) rebuild(w, id);
        }
        for (const id of w.entities.query('cds')) {
          const c = w.entities.get(id, 'cds');
          if (c === undefined) continue;
          const next: Data = {};
          let anyLeft = false;
          for (const k of Object.keys(c)) {
            const left = num(c[k]) - dt;
            next[k] = left > 0 ? left : 0;
            if (left > 0) anyLeft = true;
          }
          w.entities.add(id, 'cds', next); // 每步都写回：冷却在走就得减
          void anyLeft;
          // 冷却结束时撤销那笔花费，并重建属性
          const spent = w.entities.get(id, 'gasSpent') ?? {};
          const still: Data = {};
          let spentChanged = false;
          for (const k of Object.keys(spent)) {
            const e = obj(spent[k]);
            const left = num(e.left) - dt;
            if (left > 0) still[k] = { ...e, left };
            else spentChanged = true;
          }
          if (spentChanged) {
            w.entities.add(id, 'gasSpent', still);
            rebuild(w, id);
          }
        }
      });
    },
  };
  return module;
}
