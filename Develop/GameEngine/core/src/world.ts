// 世界：一局游戏的容器。把骨架的各件接在一起，对外只露一个 world。
// 一局的顺序：挂模块 → 装规则和数值 → 定流程 → 一步步走（step）或按时间走（tick）→ 每帧画（render）。
import { createActions, registerBuiltin } from './actions.ts';
import { createEntities } from './entities.ts';
import { createBus } from './events.ts';
import { createFlow } from './flow.ts';
import { canonical } from './json.ts';
import { createLog, errData } from './log.ts';
import { createRng, hashString } from './rng.ts';
import { isPersp, pickIn, screenToWorld, sortByLayer, worldToScreen } from './render.ts';
import { createRules } from './rules.ts';
import { createClock, createTimers } from './time.ts';
import { CORE_VERSION, fitsCore } from './version.ts';
import type {
  Actions, Bus, Data, DrawItem, Flow, FlowDef, GameEvent, Handler, InputRecord, InputRecordWithStep, Json, Module, Rng, Rules,
  Services, UpdateFn, World, WorldOptions,
} from './types.ts';

interface Slot {
  dead: boolean;
  off(): void;
}

/** 底座的基本事件表。模块自己收发的事件在 setup 里 define。计时器发的事件带 timer（编号）；别的计时器自己带的数据摊开在后面。 */
const BASE_EVENTS: [string, string[] | undefined][] = [
  ['spawn', ['id']],
  ['destroy', ['id']],
  ['flow', ['from', 'to']],
  ['timer', undefined],
  ['pointer', ['x', 'y', 'phase', 'pick']],
  ['key', ['code', 'phase']],
];

const INPUT_LOG_MAX = 20000;

export function createWorld(opts: WorldOptions = {}): World {
  const debug = opts.debug !== false;
  const dt = opts.step !== undefined && opts.step > 0 ? opts.step : 1 / 60;
  const limit = opts.eventLimit !== undefined && opts.eventLimit > 0 ? opts.eventLimit : 10000;

  const world = {} as World;
  const log = createLog(debug, opts.logSize ?? 400, opts.logSink, () => world.time.stepNo);
  const { clock, advance, reset: resetClock } = createClock(dt);
  let owner = ''; // 现在在挂哪个模块：它登记的东西记在它名下
  const bus = createBus(world, log, () => clock.stepNo, () => limit, () => owner);
  const table = createActions(log, () => owner);
  // 对象没了：它名下的计时跟着收
  const entities = createEntities(log, () => world.debug, bus.emit, (id) => void timers.cancelOf(id));
  const rules = createRules(world, table, log);
  const timers = createTimers(clock, bus.emit, log);

  // 谁登记的东西归谁：模块卸了或装不上，它名下的一起撤掉
  const slots = new Map<string, Slot[]>();
  const track = (o: string, off: () => void): (() => void) => {
    const s: Slot = { dead: false, off };
    let list = slots.get(o);
    if (!list) slots.set(o, (list = []));
    list.push(s);
    return () => {
      if (s.dead) return;
      s.dead = true;
      off();
    };
  };
  const drop = (o: string): number => {
    const list = slots.get(o);
    if (!list) return 0;
    slots.delete(o);
    let n = 0;
    for (const s of list) {
      if (s.dead) continue;
      s.dead = true;
      n++;
      s.off();
    }
    return n;
  };

  const on = (name: string, handler: Handler): (() => void) => track(owner, bus.on(name, handler));
  // 对外的总线：订阅走带署名的 on，模块卸了它的订阅跟着走
  const events: Bus = {
    define: (name, opts) => void bus.define(name, opts),
    defined: (name) => bus.defined(name),
    names: () => bus.names(),
    info: (name) => bus.info(name),
    on,
    emit: (name, data) => bus.emit(name, data),
  };

  // stages：只在哪些流程阶段跑。没写就哪个阶段都跑
  const updates: { fn: UpdateFn; owner: string; dead: boolean; stages?: string[] }[] = [];
  let stale = 0;
  const update = (fn: UpdateFn, stages?: string | string[]): (() => void) => {
    if (typeof fn !== 'function') {
      log.error('帧处理', '登记的不是函数');
      return () => {};
    }
    const list = stages === undefined ? undefined : Array.isArray(stages) ? stages : [stages];
    if (list !== undefined) {
      if (list.length === 0 || list.some((s) => typeof s !== 'string' || s === '')) log.error('帧处理', 'stages 要写流程阶段名，一个或几个');
      else if (world.flow && list.every((s) => !world.flow?.states().includes(s))) log.error('帧处理', `stages 里没有一个在流程里：${list.join('、')}。流程里有：${world.flow.states().join('、')}`);
    }
    const u: (typeof updates)[number] = { fn, owner, dead: false, ...(list === undefined ? {} : { stages: list }) };
    updates.push(u);
    return track(owner, () => {
      if (!u.dead) {
        u.dead = true;
        stale++;
      }
    });
  };

  const actions: Actions = {
    register: (name, params, fn) => track(owner, table.register(name, params, fn)),
    has: table.has,
    params: table.params,
    names: table.names,
  };

  // 模块里装的规则记在模块名下；模块卸了规则跟着走
  const rulesPublic: Rules = {
    load: (r, o) => {
      const who = o ?? owner;
      const issues = rules.load(r, who);
      if (who !== '' && issues.length === 0) track(who, () => void rules.remove(who));
      return issues;
    },
    check: (r) => rules.check(r),
    list: () => rules.list(),
    count: () => rules.count(),
    remove: (o) => rules.remove(o),
  };

  const services = new Map<string, unknown>();
  const svc: Services = {
    provide: (name, service) => {
      if (services.has(name)) log.warn('服务', `「${name}」已经有人提供了，后来者顶掉前面的`);
      services.set(name, service);
      return track(owner, () => {
        if (services.get(name) === service) services.delete(name);
      });
    },
    get: <T>(name: string): T | undefined => services.get(name) as T | undefined,
  };

  const streams = new Map<string, Rng>();
  const rng = (name: string): Rng => {
    let r = streams.get(name);
    if (!r) {
      r = createRng((hashString(name) ^ Math.imul(world.seed, 0x9e3779b1)) >>> 0);
      streams.set(name, r);
    }
    return r;
  };
  const extras = new Map<string, (w: World) => Data>();
  const resets = new Map<string, (w: World) => void>();
  const commands = new Map<string, (w: World, args: Json[]) => void>();

  // 模块：按给的顺序挂。依赖的自动先挂。出错的跳过，并且把它名下登记的东西全撤掉
  const loaded = new Map<string, Module>();
  const load = (m: Module, pool: Map<string, Module>, chain: string[]): boolean => {
    const name = (m as { name?: unknown } | null)?.name;
    if (!m || typeof m !== 'object' || typeof name !== 'string' || name === '') {
      log.error('模块', '模块没有名字');
      return false;
    }
    if (typeof m.setup !== 'function') {
      log.error(`模块:${name}`, '没有 setup 函数');
      return false;
    }
    if (loaded.has(name)) return true;
    if (chain.includes(name)) {
      log.error(`模块:${name}`, `循环依赖：${[...chain, name].join(' → ')}`);
      return false;
    }
    if (m.core !== undefined && !fitsCore(m.core)) {
      log.error(`模块:${name}`, `要骨架 ${m.core}，现在是 ${CORE_VERSION}`);
      return false;
    }
    for (const dep of m.requires ?? []) {
      if (loaded.has(dep)) continue;
      const d = pool.get(dep);
      if (!d) {
        log.error(`模块:${name}`, `依赖的模块「${dep}」没给。装配清单要把它一起列上`);
        return false;
      }
      if (!load(d, pool, [...chain, name])) return false;
    }
    owner = name;
    try {
      m.setup(world);
    } catch (err) {
      owner = '';
      log.error(`模块:${name}`, '初始化出错，这个模块不挂', errData(err));
      drop(name);
      return false;
    }
    owner = '';
    track(name, () => void rules.remove(name));
    const issues = m.rules === undefined ? [] : rules.load(m.rules, name);
    if (world.debug && m.events) {
      for (const e of m.events.emits ?? []) if (!bus.defined(e)) log.error(`模块:${name}`, `它说会发事件「${e}」，可词表里没有。要在 setup 里 define`);
      for (const e of m.events.receives ?? []) if (!bus.defined(e)) log.warn(`模块:${name}`, `它说会收事件「${e}」，可词表里没有`);
    }
    if (issues.length > 0) {
      log.error(`模块:${name}`, '自带的规则没过校验，这个模块不挂');
      drop(name);
      return false;
    }
    loaded.set(name, m);
    return true;
  };
  const use = (mods: Module | Module[]): boolean => {
    const list = Array.isArray(mods) ? mods : [mods];
    const pool = new Map<string, Module>();
    for (const m of list) {
      const n = (m as { name?: unknown } | null)?.name;
      if (m && typeof m === 'object' && typeof n === 'string') pool.set(n, m);
    }
    let ok = true;
    for (const m of list) if (!load(m, pool, [])) ok = false;
    return ok;
  };
  const modules = (): string[] => [...loaded.keys()];
  const unload = (name: string): void => {
    const m = loaded.get(name);
    if (!m) return;
    loaded.delete(name);
    for (const other of loaded.values()) {
      if (other.requires?.includes(name)) log.warn(`模块:${other.name}`, `它依赖的「${name}」被卸了`);
    }
    drop(name);
    if (m.teardown) {
      try {
        m.teardown(world);
      } catch (err) {
        log.error(`模块:${name}`, '收尾出错', errData(err));
      }
    }
  };

  const setFlow = (def: FlowDef): Flow => {
    const f = createFlow(world, log, def);
    world.flow = f;
    f.reset();
    return f;
  };

  // 走一步。事件两处排空：开头处理输入，结尾处理其余的
  const pending: InputRecord[] = [];
  const inputLog: InputRecordWithStep[] = [];
  const feed = (inputs: InputRecord[] | undefined): void => {
    if (!inputs) return;
    for (const inp of inputs) if (inp && typeof inp.name === 'string') pending.push(inp);
  };
  const step = (): void => {
    bus.startStep();
    if (pending.length > 0) {
      const due = pending.slice();
      pending.length = 0;
      for (const inp of due) {
        // 每个输入记在第几步。重放靠它
        if (bus.emit(inp.name, inp.data)) {
          inputLog.push({ step: clock.stepNo, name: inp.name, data: inp.data ?? {} });
          if (inputLog.length > INPUT_LOG_MAX) {
            inputLog.shift();
            log.warn('输入', `输入记录超过 ${INPUT_LOG_MAX} 条，最早的丢掉了（重放就到不了开头）`);
          }
        }
      }
    }
    bus.drain(); // ① 输入
    for (let i = 0; i < updates.length; i++) {
      // ② 帧处理，按登记顺序
      const u = updates[i];
      if (u.dead) continue;
      if (u.stages !== undefined && !u.stages.includes(world.flow?.state ?? '')) continue; // 这个阶段不跑
      try {
        u.fn(world, dt);
      } catch (err) {
        log.error(u.owner ? `帧处理:${u.owner}` : '帧处理', '出错。这一步里它后面的照跑', errData(err));
      }
    }
    if (stale > 0) {
      for (let i = updates.length - 1; i >= 0; i--) if (updates[i].dead) updates.splice(i, 1);
      stale = 0;
    }
    timers.tick(); // ③ 到点的计时器发事件
    bus.drain(); // ④ 这一步其余的事件。规则动作的连锁在这里追完
    entities.flush(); // ⑤ 清掉这一步标死的对象
    advance();
  };

  // 按真实时间走：走几步只看累计过了多少时间，不看来了几帧，所以不会有漂移
  let total = 0;
  const tick = (seconds: number, inputs?: InputRecord[]): number => {
    if (!(seconds > 0) || clock.paused || !(clock.scale > 0)) return 0; // 暂停时不走，输入也不收
    total += seconds * clock.scale;
    feed(inputs);
    // 加一个小到可以忽略的零头：60 帧 × 1/60 秒在浮点里是 0.9999999999999999，也算到了 60 步
    const want = Math.floor(total / dt + 1e-9) - clock.stepNo;
    const n = Math.min(want, clock.maxCatchUp);
    for (let i = 0; i < n; i++) step();
    if (want > n) total = clock.stepNo * dt; // 落后太多：追不上的丢掉，不连着追
    return n;
  };

  let lastItems: DrawItem[] = [];
  // 叠层（界面）的一份清单：按层级排好。出错只记日志，这一帧不画界面，场景照画
  const topItems = (): DrawItem[] => {
    const over = world.overlay;
    if (!over) return [];
    try {
      const items = over(world) ?? [];
      sortByLayer(items);
      return items;
    } catch (err) {
      log.error('界面', '叠层的画面函数出错，这一帧不画界面', errData(err));
      return [];
    }
  };
  const render = (): void => {
    const backend = world.backend;
    const view = world.view;
    if (!backend || (!view && !world.overlay)) return; // 没有后端、也没有画面：不画。重放可以跳过画面
    let items: DrawItem[];
    if (!view) items = [];
    else {
      try {
        items = view(world) ?? [];
      } catch (err) {
        log.error('画面', '画面函数出错，这一帧不画', errData(err));
        return;
      }
    }
    sortByLayer(items);
    lastItems = items;
    const cam = world.camera;
    const top = topItems();
    try {
      backend.begin(cam);
      backend.draw(items, cam);
      // 叠层用恒等相机：屏幕像素就是坐标，不跟世界相机走
      if (top.length > 0) backend.draw(top, { x: cam.w / 2, y: cam.h / 2, zoom: 1, w: cam.w, h: cam.h });
      backend.end();
    } catch (err) {
      log.error(`渲染:${backend.name}`, '画这一帧出错', errData(err));
    }
  };

  const snapshot = (): string => {
    const extra: Data = {};
    for (const [name, fn] of extras) {
      try {
        extra[name] = fn(world) as Json;
      } catch (err) {
        log.error(`快照:${name}`, '模块取自己的状态出错', errData(err));
      }
    }
    const rngStates: Data = {};
    for (const [name, r] of streams) rngStates[name] = r.state();
    return canonical({
      core: CORE_VERSION,
      seed: world.seed,
      step: clock.stepNo,
      flow: world.flow?.state ?? '',
      vars: world.vars,
      entities: entities.dump(),
      rng: rngStates,
      timers: timers.dump(),
      extra,
    } as unknown as Json);
  };

  const reset = (s?: number): void => {
    if (typeof s === 'number') world.seed = s;
    streams.clear();
    entities.clear();
    bus.clear();
    timers.clear();
    resetClock();
    total = 0;
    inputLog.length = 0;
    pending.length = 0;
    lastItems = [];
    world.vars = {};
    // 先恢复模块自己的东西（比如重新上计时器），再进最初的阶段
    for (const [name, fn] of resets) {
      try {
        fn(world);
      } catch (err) {
        log.error(`重开:${name}`, '模块恢复初始状态出错', errData(err));
      }
    }
    world.flow?.reset();
  };

  Object.assign(world, {
    version: CORE_VERSION,
    debug,
    seed: opts.seed ?? 1,
    cfg: opts.cfg !== null && typeof opts.cfg === 'object' ? opts.cfg : {},
    vars: {},
    log,
    time: clock,
    timers,
    events,
    entities,
    actions,
    rules: rulesPublic,
    services: svc,
    flow: null,
    camera: { x: 0, y: 0, zoom: 1, w: 480, h: 640 },
    backend: null,
    view: null,
    overlay: null,
    inputLog,
    rng,
    on,
    update,
    use,
    modules,
    unload,
    setFlow,
    step: (inputs?: InputRecord[]) => {
      feed(inputs);
      step();
    },
    tick,
    render,
    cues: (): GameEvent[] => bus.takeCues(),
    pick: (wx: number, wy: number): number => {
      if (isPersp(world.camera)) {
        log.error('拾取', '透视相机下按世界坐标点不到，改用 pickScreen（屏幕坐标）');
        return 0;
      }
      return pickIn(lastItems, wx, wy);
    },
    pickScreen: (sx: number, sy: number): number => {
      const cam = world.camera;
      if (!isPersp(cam)) {
        const p = screenToWorld(cam, sx, sy);
        return pickIn(lastItems, p.x, p.y);
      }
      const b = world.backend;
      if (!b || !b.pickAt) {
        log.error('拾取', `后端「${b ? b.name : '没有后端'}」没有 pickAt，透视相机下拾取不了`);
        return 0;
      }
      return b.pickAt(sx, sy, lastItems, cam);
    },
    screenToWorld: (sx: number, sy: number): { x: number; y: number } => {
      const cam = world.camera;
      if (!isPersp(cam)) return screenToWorld(cam, sx, sy);
      const b = world.backend;
      if (!b || !b.unproject) {
        log.error('相机', `后端「${b ? b.name : '没有后端'}」没有 unproject，透视相机下换算不了`);
        return { x: cam.x, y: cam.y };
      }
      const p = b.unproject(sx, sy, 0, cam);
      return { x: p.x, y: p.y };
    },
    worldToScreen: (wx: number, wy: number): { x: number; y: number } => {
      const cam = world.camera;
      if (!isPersp(cam)) return worldToScreen(cam, wx, wy);
      const b = world.backend;
      if (!b || !b.project) {
        log.error('相机', `后端「${b ? b.name : '没有后端'}」没有 project，透视相机下换算不了`);
        return { x: cam.w / 2, y: cam.h / 2 };
      }
      return b.project(wx, wy, 0, cam);
    },
    snapshot,
    onSnapshot: (o: string, fn: (w: World) => Data): void => {
      extras.set(o, fn);
    },
    onReset: (o: string, fn: (w: World) => void): void => {
      resets.set(o, fn);
    },
    reset,
    cmd: (name: string, fn: (w: World, args: Json[]) => void): void => {
      if (debug) commands.set(name, fn);
    },
    run: (name: string, args: Json[] = []): boolean => {
      const fn = commands.get(name);
      if (!fn) {
        log.warn('指令', `没有「${name}」这条调试指令（发布版里没有调试指令）`);
        return false;
      }
      try {
        fn(world, args);
      } catch (err) {
        log.error(`指令:${name}`, '出错', errData(err));
      }
      return true;
    },
    dispose: (): void => {
      for (const name of [...loaded.keys()].reverse()) unload(name);
      entities.clear();
      bus.clear();
      timers.clear();
    },
  });

  for (const [name, fields] of BASE_EVENTS) bus.define(name, { fields });
  owner = 'core';
  registerBuiltin(table, log);
  owner = '';
  return world;
}
