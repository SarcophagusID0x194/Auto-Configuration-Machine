// 规则里的表达式：加载时编译成函数，运行时直接调，不再一行行解释。
// 算子写死一小套；取值只能取登记过的地方：自己的组件、事件的数据、数值表、全局变量、别的对象的组件、时钟、流程阶段。
// 规则里找对象靠「选择器」：{ with: [组件名……], where: 条件 } 算出来是哪些对象，再用 count、first、best、nearest 挑。
// 引擎自己解析，不用 eval。写不了的东西（算法、跨很多步的行为）写成动作或帧处理。
import { setPath, toJson, walk } from './json.ts';
import type { Ctx, Data, EntityId, Place, World } from './types.ts';

/** 编译后的表达式：给一个上下文，算出一个值。 */
export type Val = (c: Ctx) => unknown;

/** 报错：错在哪、怎么改。 */
export interface Reporter {
  (where: string, msg: string, fix?: string): void;
}

export interface Compile {
  where: string;
  rep: Reporter;
}

interface OpDef {
  /** 参数个数：最少、最多 */
  n: readonly [number, number];
  build(a: readonly Val[], k: Compile): Val;
}

/** 取值的写法 */
export const GETTERS = ['self', 'ent', 'event', 'cfg', 'var', 'flow', 'time', 'outer'];
/** 挑对象的算子：参数是一个选择器 */
export const PICKERS = ['count', 'first', 'best', 'worst', 'nearest'];
/** 「对所有」一步里最多对多少个对象做。防一条规则炸开 */
export const FORALL_MAX = 10000;
/** 第一个参数是「放东西的位置」的动作 */
export const PLACE_ACTIONS = ['set', 'inc', 'dec'];
/** 条件里最多嵌套几层。超过就拆成几条规则，或者改成动作 */
export const MAX_DEPTH = 3;

const num = (v: unknown, c: Ctx, op: string): number => {
  if (typeof v === 'number') return v;
  c.fail(`「${op}」收到了不是数的参数`);
  return 0;
};

const calc = (name: string, f: (x: number, y: number) => number): OpDef => ({
  n: [2, 2],
  build: (a) => (c) => f(num(a[0](c), c, name), num(a[1](c), c, name)),
});

// 按某个数挑最大（或最小）的那个对象。选择器里 self 是当前看的对象，所以那个数写 self
const extreme = (a: readonly Val[], max: boolean): Val => (c) => {
  const inner: Ctx = { ...c, outer: c.self };
  let best = 0;
  let bestV = max ? -Infinity : Infinity;
  for (const id of idsOf(a[0](c))) {
    inner.self = id;
    const v = a[1](inner);
    if (typeof v === 'number' && (max ? v > bestV : v < bestV)) {
      bestV = v;
      best = id;
    }
  }
  return best;
};

// 比较的两边不是数（比如对象身上没有这个组件）：结果是不成立，不算错
const cmp = (name: string, f: (x: number, y: number) => boolean): OpDef => ({
  n: [2, 2],
  build: (a) => (c) => {
    const x = a[0](c);
    const y = a[1](c);
    return typeof x === 'number' && typeof y === 'number' ? f(x, y) : false;
  },
});

const pos = (world: World, id: unknown): { x: number; y: number; z: number } | undefined => {
  if (typeof id !== 'number') return undefined;
  const p = world.entities.get(id, 'pos');
  if (p === undefined || typeof p.x !== 'number' || typeof p.y !== 'number') return undefined;
  return { x: p.x, y: p.y, z: typeof p.z === 'number' ? p.z : 0 }; // 高度：没写就是贴地
};
interface Pt {
  x: number;
  y: number;
  z: number;
}
/** 一个点：给对象编号就取它的位置；也给 [x, y] 或 {x, y} */
const pointOf = (world: World, v: unknown): Pt | undefined => {
  if (typeof v === 'number') return pos(world, v);
  if (Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number') return { x: v[0], y: v[1], z: typeof v[2] === 'number' ? v[2] : 0 };
  const o = asObj(v);
  if (o && typeof o.x === 'number' && typeof o.y === 'number') return { x: o.x, y: o.y, z: typeof o.z === 'number' ? o.z : 0 };
  return undefined;
};
/** 名单里只认数字（对象编号） */
export const idsOf = (v: unknown): EntityId[] => (Array.isArray(v) ? (v.filter((x) => typeof x === 'number') as EntityId[]) : []);

/** 算子表。格式统一是 {算子名: [参数……]}。 */
export const OPS: { readonly [name: string]: OpDef } = {
  add: calc('add', (x, y) => x + y),
  sub: calc('sub', (x, y) => x - y),
  mul: calc('mul', (x, y) => x * y),
  div: {
    n: [2, 2],
    build: (a) => (c) => {
      const y = num(a[1](c), c, 'div');
      if (y === 0) {
        c.fail('「div」在除以 0');
        return 0;
      }
      return num(a[0](c), c, 'div') / y;
    },
  },
  min: calc('min', (x, y) => Math.min(x, y)),
  max: calc('max', (x, y) => Math.max(x, y)),
  eq: { n: [2, 2], build: (a) => (c) => a[0](c) === a[1](c) },
  ne: { n: [2, 2], build: (a) => (c) => a[0](c) !== a[1](c) },
  gt: cmp('gt', (x, y) => x > y),
  gte: cmp('gte', (x, y) => x >= y),
  lt: cmp('lt', (x, y) => x < y),
  lte: cmp('lte', (x, y) => x <= y),
  and: { n: [2, 12], build: (a) => (c) => a.every((x) => Boolean(x(c))) },
  or: { n: [2, 12], build: (a) => (c) => a.some((x) => Boolean(x(c))) },
  not: { n: [1, 1], build: (a) => (c) => !a[0](c) },
  // 对象身上有没有这个标签。标签带层级，用点隔开：写了「阵营」，带「阵营.敌人」的也算
  tag: {
    n: [1, 1],
    build: (a) => (c) => {
      const t = a[0](c);
      if (c.self === 0) {
        c.fail('这条规则没写 scope，用不了 tag');
        return false;
      }
      if (typeof t !== 'string') return false;
      const tags = c.world.entities.get(c.self, 'tags');
      if (tags === undefined || !Array.isArray(tags)) return false;
      return tags.some((x) => x === t || (typeof x === 'string' && x.startsWith(t + '.')));
    },
  },
  // 对象身上有没有这个组件
  has: {
    n: [1, 1],
    build: (a) => (c) => {
      if (c.self === 0) {
        c.fail('这条规则没写 scope，用不了 has');
        return false;
      }
      const n = a[0](c);
      return typeof n === 'string' && c.world.entities.has(c.self, n);
    },
  },
  // 两个对象离得近不近（都按 pos 组件算）。默认只比平面上的 x、y；第四个参数写真值时把高度 z 也算进去（3D）
  near: {
    n: [3, 4],
    build: (a) => (c) => {
      const p = pos(c.world, a[0](c));
      const q = pos(c.world, a[1](c));
      const d = num(a[2](c), c, 'near');
      if (p === undefined || q === undefined) return false;
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      const flat = dx * dx + dy * dy;
      if (flat > d * d) return false;
      if (!a[3] || !a[3](c)) return true;
      const dz = p.z - q.z;
      return flat + dz * dz <= d * d;
    },
  },
  // ── 挑对象。参数是一个选择器（算出来是哪些对象）──
  // 有几个
  count: {
    n: [1, 1],
    build: (a) => (c) => idsOf(a[0](c)).length,
  },
  // 编号最小的那个；一个也没有是 0
  first: {
    n: [1, 1],
    build: (a) => (c) => idsOf(a[0](c))[0] ?? 0,
  },
  // 按某个数挑：best 取最大的，worst 取最小的。那个数算不出来的对象不算；打平时编号小的在前
  best: { n: [2, 2], build: (a) => extreme(a, true) },
  worst: { n: [2, 2], build: (a) => extreme(a, false) },
  // 离某个对象（或某个点）最近的。第三个参数可省：最远多远才算
  nearest: {
    n: [2, 3],
    build: (a) => (c) => {
      const from = pointOf(c.world, a[1](c));
      if (from === undefined) return 0;
      const reach = a[2] === undefined ? Infinity : num(a[2](c), c, 'nearest');
      let best = 0;
      let bestD = reach * reach;
      for (const id of idsOf(a[0](c))) {
        const p = pos(c.world, id);
        if (p === undefined) continue;
        const dx = p.x - from.x;
        const dy = p.y - from.y;
        const dz = p.z - from.z;
        const d = dx * dx + dy * dy + dz * dz;
        if (d <= bestD) {
          bestD = d;
          best = id;
        }
      }
      return best;
    },
  },
  // 带种子的随机：走世界的「rules」那一路
  rand: {
    n: [2, 2],
    build: (a) => (c) => c.world.rng('rules').range(num(a[0](c), c, 'rand'), num(a[1](c), c, 'rand')),
  },
  randint: {
    n: [2, 2],
    build: (a) => (c) => {
      const lo = Math.floor(num(a[0](c), c, 'randint'));
      const hi = Math.floor(num(a[1](c), c, 'randint'));
      return lo + c.world.rng('rules').int(Math.max(1, hi - lo + 1));
    },
  },
};

type Key = string | Val; // 路径的一段：写死的名字，或者一个算出名字的表达式
const asObj = (v: unknown): Data | undefined => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : undefined);

/** 一条路径编译成「每一段」。全写死的就是原来的样子；带表达式的那几段运行时才算 */
const pathOf = (v: unknown, k: Compile): Key[] | undefined => {
  if (typeof v === 'string') return [v];
  if (!Array.isArray(v) || v.length === 0) return undefined;
  const out: Key[] = [];
  for (let i = 0; i < v.length; i++) {
    const s = v[i];
    if (typeof s === 'string') out.push(s);
    else if (asObj(s)) out.push(build(s, at(k, `[${i}]`)).val);
    else return undefined;
  }
  return out;
};
const resolve = (c: Ctx, keys: readonly Key[]): readonly string[] => {
  let out: (string | undefined)[] | undefined;
  keys.forEach((x, i) => {
    if (typeof x !== 'string') (out ??= [...keys] as (string | undefined)[])[i] = String(x(c));
  });
  return (out ?? keys) as readonly string[];
};

function readEnt(world: World, id: unknown, keys: readonly string[]): unknown {
  if (typeof id !== 'number') return undefined;
  const comp = world.entities.get(id, keys[0]);
  return comp === undefined ? undefined : walk(comp, keys, 1);
}

function writeEnt(c: Ctx, id: unknown, keys: readonly string[], v: unknown): void {
  const w = c.world;
  if (typeof id !== 'number' || !w.entities.alive(id)) {
    c.fail(`对象 ${String(id)} 不在了，改不了 ${keys.join('.')}`);
    return;
  }
  if (keys.length === 1) {
    // 整个组件：数据就按原样换，不强迫它非得是一组字段（计数的组件本身可以是个数）
    w.entities.add(id, keys[0], v as Data);
    return;
  }
  const comp = w.entities.get(id, keys[0]);
  if (comp === undefined || !setPath(comp, keys, 1, toJson(v))) c.fail(`对象 ${id} 身上没有 ${keys.join('.')}，改不了。先用 put 加上这个组件`);
}

const entPlace = (idOf: (c: Ctx) => unknown, keys: readonly Key[], desc: string, kind: 'self' | 'ent'): Place => ({
  kind,
  desc,
  get: (c) => readEnt(c.world, idOf(c), resolve(c, keys)),
  set: (c, v) => writeEnt(c, idOf(c), resolve(c, keys), v),
});

/** 选择器：{ with: [组件名……], where: 条件 }。带这些组件、又满足条件的对象，编号从小到大。
 *  where 里 self 是当前看的这个对象；规则原来管的那个在 outer 里 */
function selector(comps: unknown, where: unknown, k: Compile): Built | undefined {
  if (!Array.isArray(comps) || comps.length === 0 || !comps.every((s) => typeof s === 'string' && s !== '')) {
    k.rep(`${k.where}.with`, 'with 后面要写组件名，至少一个', "如 { with: ['pos', 'hp'], where: {...} }");
    return undefined;
  }
  const names = comps as string[];
  const cond = where === undefined ? undefined : compile(where, at(k, '.where'));
  return {
    val: (c) => {
      const list = c.world.entities.query(...names);
      if (cond === undefined) return list;
      const inner: Ctx = { ...c, outer: c.self };
      const out: EntityId[] = [];
      for (const id of list) {
        inner.self = id;
        if (cond(inner)) out.push(id);
      }
      return out;
    },
  };
}

interface Built {
  val: Val;
  place?: Place;
}

const at = (k: Compile, suffix: string): Compile => ({ where: k.where + suffix, rep: k.rep });

function build(expr: unknown, k: Compile): Built {
  if (expr === null || typeof expr !== 'object') {
    const v = expr;
    return { val: () => v };
  }
  if (Array.isArray(expr)) {
    const items = expr.map((x, i) => build(x, at(k, `[${i}]`)).val);
    return { val: (c) => items.map((f) => toJson(f(c))) };
  }
  const keys = Object.keys(expr);
  // 选择器：只有 with 和 where 两个键（where 可省）
  if (keys.length > 0 && keys[0] === 'with' && keys.every((x) => x === 'with' || x === 'where')) {
    const got = selector((expr as Data).with, (expr as Data).where, k);
    if (got) return got;
  }
  if (keys.length === 1) {
    const name = keys[0];
    const arg = (expr as Data)[name];
    // {lit: 数据}：原样照抄，不当表达式算。数据里只有一个键、又撞了算子的名字时用它
    if (name === 'lit') {
      const v = arg;
      return { val: () => v };
    }
    const op = OPS[name];
    if (op) {
      const list = (Array.isArray(arg) ? arg : [arg]) as unknown[];
      const a = list.map((x, i) => build(x, at(k, `.${name}[${i}]`)).val);
      return { val: op.build(a, k) };
    }
    const got = getter(name, arg, k);
    if (got) return got;
  }
  // 普通对象：每个值各是一个表达式，算出来还是一组数据
  const fields = keys.map((key) => [key, build((expr as Data)[key], at(k, `.${key}`)).val] as const);
  return {
    val: (c) => {
      const out: Data = {};
      for (const [key, f] of fields) out[key] = toJson(f(c));
      return out;
    },
  };
}

function getter(name: string, arg: unknown, k: Compile): Built | undefined {
  if (name === 'self') {
    // {self: []} 是「自己的编号」
    if (Array.isArray(arg) && arg.length === 0) return { val: (c) => c.self };
    const keys = pathOf(arg, k);
    if (!keys) {
      k.rep(k.where, "self 后面要跟组件名，或者组件名加字段名，如 {self: ['hp', 'cur']}");
      return undefined;
    }
    return { val: (c) => (c.self === 0 ? undefined : readEnt(c.world, c.self, resolve(c, keys))), place: entPlace((c) => c.self, keys, `self.${keys.join('.')}`, 'self') };
  }
  if (name === 'ent') {
    if (!Array.isArray(arg) || arg.length < 2) {
      k.rep(k.where, 'ent 后面要跟 [对象编号, 组件名, 字段名……]');
      return undefined;
    }
    const [idExpr, ...rest] = arg;
    const keys = pathOf(rest, k);
    if (!keys) {
      k.rep(k.where, 'ent 从第二项起要写组件名和字段名');
      return undefined;
    }
    const idOf = build(idExpr, at(k, '.ent[0]')).val;
    return { val: (c) => readEnt(c.world, idOf(c), resolve(c, keys)), place: entPlace(idOf, keys, `ent(${keys.join('.')})`, 'ent') };
  }
  if (name === 'event') {
    const keys = pathOf(arg, k);
    if (!keys) {
      k.rep(k.where, 'event 后面要跟事件里的字段名');
      return undefined;
    }
    return { val: (c) => walk(c.event.data, resolve(c, keys)) };
  }
  if (name === 'cfg') {
    const keys = pathOf(arg, k);
    if (!keys) {
      k.rep(k.where, 'cfg 后面要跟数值表里的字段名');
      return undefined;
    }
    return { val: (c) => walk(c.world.cfg, resolve(c, keys)) };
  }
  if (name === 'var') {
    if (typeof arg !== 'string' || arg === '') {
      k.rep(k.where, 'var 后面要跟变量名，如 {var: 得分}');
      return undefined;
    }
    const key = arg;
    const read = (c: Ctx): unknown => c.world.vars[key];
    return {
      val: read,
      place: {
        kind: 'var',
        desc: `var.${key}`,
        get: read,
        set: (c, v) => {
          c.world.vars[key] = toJson(v);
        },
      },
    };
  }
  if (name === 'flow') {
    if (!Array.isArray(arg) || arg.length !== 0) {
      k.rep(k.where, 'flow 后面不跟东西：{flow: []} 是现在在哪个阶段');
      return undefined;
    }
    return { val: (c) => c.world.flow?.state ?? '' };
  }
  if (name === 'time') {
    if (!Array.isArray(arg) || arg.length > 1 || (arg.length === 1 && arg[0] !== 'step')) {
      k.rep(k.where, "time 写 {time: []}（现在第几秒）或 {time: ['step']}（现在第几步）");
      return undefined;
    }
    return { val: arg.length === 1 ? (c) => c.world.time.stepNo : (c) => c.world.time.now() };
  }
  if (name === 'outer') {
    if (!Array.isArray(arg) || arg.length !== 0) {
      k.rep(k.where, 'outer 后面不跟东西：{outer: []} 是这条规则原来管的那个对象');
      return undefined;
    }
    return { val: (c) => c.outer ?? c.self };
  }
  return undefined;
}

/** 编译一个表达式。校验已经过了才调它；没过的地方算出来是 undefined。 */
export const compile = (expr: unknown, k: Compile): Val => build(expr, k).val;

/** 编译一个「放东西的位置」。不是位置的返回 undefined。 */
export const compilePlace = (expr: unknown, k: Compile): Place | undefined => build(expr, k).place;
