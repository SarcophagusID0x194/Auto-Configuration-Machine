// 骨架对外的类型。这份文件是说明书的机读版：接口一变，这里先变，版本号跟着升。
// 只有类型，没有代码。模块和游戏用 import type 拿它，不带一行运行期的东西。

/** 纯数据：能原样转成 JSON 的东西。组件、事件数据、规则、数值表都只能是它。 */
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** 带名字的一组数据：组件、事件数据、数值表都长这样。 */
export interface Data {
  [k: string]: Json;
}

/** 实体编号。一个世界从 1 往上编；0 表示「没有对象」。 */
export type EntityId = number;

export interface WorldOptions {
  /** 每步多少秒。默认 1/60 */
  step?: number;
  /** 随机种子。默认 1 */
  seed?: number;
  /** 调试版：多查、多记。默认 true；发布版传 false */
  debug?: boolean;
  /** 一步里最多处理多少个事件。默认 10000 */
  eventLimit?: number;
  /** 日志留多少条。默认 400 */
  logSize?: number;
  /** 日志往外送的口：打印到控制台、送上屏 */
  logSink?: (entry: LogEntry) => void;
  /** 数值表。规则里用 {cfg: ...} 取 */
  cfg?: Data;
}

/** 一个输入：做了什么。重放 = 同种子 + 每一步的输入记录 + 走同样多的步。 */
export interface InputRecord {
  name: string;
  data?: Data;
}

export interface InputRecordWithStep extends InputRecord {
  /** 这个输入记在第几步 */
  step: number;
}

export type Level = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: Level;
  /** 谁说的：模块名、规则名、事件名 */
  tag: string;
  msg: string;
  data?: Data;
  step: number;
}

export interface Log {
  debug(tag: string, msg: string, data?: Data): void;
  info(tag: string, msg: string, data?: Data): void;
  warn(tag: string, msg: string, data?: Data): void;
  error(tag: string, msg: string, data?: Data): void;
  /** 最近的记录，旧的在前 */
  recent(): LogEntry[];
  errorCount(): number;
}

/** 一路带种子的随机数。不同的用途各用一路，互不影响。 */
export interface Rng {
  /** [0, 1) */
  next(): number;
  /** [0, max) 的整数 */
  int(max: number): number;
  range(min: number, max: number): number;
  chance(p: number): boolean;
  pick<T>(list: readonly T[]): T;
  state(): number;
  setState(s: number): void;
}

/** 固定步长的时钟。逻辑每步固定走 dt 秒，不随帧率变。 */
export interface Clock {
  /** 走到第几步，从 0 数 */
  readonly stepNo: number;
  /** 每步多少秒 */
  readonly dt: number;
  /** 调试暂停：暂停时不走步，输入也不收 */
  paused: boolean;
  /** 时间倍速：1 正常，2 加速，0 等于暂停 */
  scale: number;
  /** 一帧里最多补几步。卡了一下之后不连着追，追不上的丢掉 */
  maxCatchUp: number;
  /** 游戏里过了多少秒 */
  now(): number;
}

/** 计时器。逻辑里要「过一会儿再做」只能用它。到点发一个事件。 */
export interface Timers {
  /** 过 n 秒发一次事件。返回计时器编号 */
  after(seconds: number, name: string, data?: Data): number;
  /** 每 n 秒发一次事件 */
  every(seconds: number, name: string, data?: Data): number;
  /** 对象自己的节拍：过 n 秒发一次事件，数据里带 owner（这个对象）。对象没了，计时自动取消 */
  afterOn(owner: EntityId, seconds: number, name: string, data?: Data): number;
  /** 对象自己的节拍：每 n 秒发一次，数据里带 owner。对象没了，计时自动取消 */
  everyOn(owner: EntityId, seconds: number, name: string, data?: Data): number;
  /** 取消一个对象名下的全部计时。返回取消了几个 */
  cancelOf(owner: EntityId): number;
  cancel(id: number): void;
  clear(): void;
}

export interface GameEvent {
  name: string;
  data: Data;
  /** 发出去的时候是第几步 */
  step: number;
  /** 表现提示：只给画面和声音看，不改状态 */
  cue: boolean;
}

export type Handler = (e: GameEvent, world: World) => void;

/** 词表里一个事件长什么样：是不是表现提示，带哪些字段。 */
export interface EventSpec {
  cue: boolean;
  fields?: string[];
}

/** 事件总线。事件从不当场处理：发出去就排队，一步里排空两次。 */
export interface Bus {
  /** 登记词表。同名的重复登记不改原先的 */
  define(name: string, opts?: { cue?: boolean; fields?: string[] }): void;
  defined(name: string): boolean;
  info(name: string): EventSpec | undefined;
  /** 订阅。同一事件按订阅顺序处理。返回退订函数 */
  on(name: string, handler: Handler): () => void;
  /** 入队。词表里没有的：记错、丢弃、返回 false */
  emit(name: string, data?: Data): boolean;
  /** 词表里全部事件名，按名字排 */
  names(): string[];
}

export type FieldType = 'number' | 'string' | 'boolean' | 'json';

/** 实体和组件。对象是编号，组件是纯数据。 */
export interface Entities {
  /** 生成一个对象，带上组件（组件名 → 数据）。发 spawn 事件 */
  create(components?: Data): EntityId;
  /** 标死。当步就算死、查不到；数据留到这一步结束才清。发 destroy 事件 */
  destroy(id: EntityId): void;
  alive(id: EntityId): boolean;
  /** 还读得到它的组件吗（活着的，和这一步刚标死的） */
  known(id: EntityId): boolean;
  /** 加一个组件，或者换掉同名的 */
  add(id: EntityId, name: string, data: Data): void;
  remove(id: EntityId, name: string): void;
  /** 拿到的数据可以直接改。改了就是改了状态 */
  get(id: EntityId, name: string): Data | undefined;
  has(id: EntityId, name: string): boolean;
  /** 这个对象身上有哪些组件，按名字排 */
  list(id: EntityId): string[];
  /** 带这些组件的活着的对象，编号从小到大 */
  query(...names: string[]): EntityId[];
  count(): number;
  /** 登记一种组件的字段。调试版按它查，检视器按它出表 */
  define(name: string, fields?: Record<string, FieldType>): void;
  schemas(): Record<string, Record<string, FieldType>>;
}

export interface FlowState {
  enter?: (world: World, data?: Data) => void;
  exit?: (world: World) => void;
  /** 事件名 → 去哪个阶段 */
  on?: { [event: string]: string };
}

/** 一局分几个阶段。表驱动：主菜单、关卡、暂停、结算…… */
export interface FlowDef {
  initial: string;
  states: { [name: string]: FlowState };
}

export interface Flow {
  readonly state: string;
  states(): string[];
  /** 去某个阶段：先走出旧阶段，再进入新阶段。去不了（没这个阶段）记错、返回 false */
  go(to: string, data?: Data): boolean;
  /** 回到最初的阶段（重开一局用） */
  reset(): void;
}

/** 规则里的表达式：也是纯数据。算子写死一小套，引擎自己解析，不用 eval。 */
export type Expr = Json;

/** 一条规则跑起来时手上的东西。 */
export interface Ctx {
  world: World;
  event: GameEvent;
  /** 这条规则管的对象；没写 scope 就是 0。在选择器、「对所有」的里面，它是当前看的那个对象 */
  self: EntityId;
  /** 只在选择器、「对所有」的里面才有：规则原来管的那个对象 */
  outer?: EntityId;
  /** 表达式算不下去时喊一声：记出错日志 */
  fail(msg: string): void;
}

/** 能放东西的位置：自己的组件、别的对象的组件、全局变量。 */
export interface Place {
  readonly kind: 'self' | 'ent' | 'var';
  readonly desc: string;
  get(c: Ctx): unknown;
  set(c: Ctx, v: unknown): void;
}

export type ActionFn = (world: World, c: Ctx, args: unknown[]) => void;

export interface Actions {
  /** 登记一个动作。参数名前面带 ? 的是可省的。返回取消登记的函数 */
  register(name: string, params: readonly string[], fn: ActionFn): () => void;
  has(name: string): boolean;
  params(name: string): readonly string[] | undefined;
  /** 登记过的全部动作名，按名字排 */
  names(): string[];
}

/** 一条规则：听哪个事件、管谁、什么条件下、做什么。 */
export interface Rule {
  id: string;
  on: string;
  /** 事件里代表「谁」的字段名。写了它，条件和动作里才用得了 self、tag、has */
  scope?: string;
  if?: Expr;
  /** 每项一个动作：{动作名: 参数}，或者只写动作名 */
  do: (Data | string)[];
  /** 只在这些流程阶段生效（阶段名，一个或几个）。不写就哪个阶段都生效 */
  stages?: string | string[];
  note?: string;
}

export interface Issue {
  level: 'error' | 'warn';
  /** 错在哪：rules[2].do[0][1] 这样的位置 */
  where: string;
  msg: string;
  /** 怎么改 */
  fix?: string;
}

export interface Rules {
  /** 先校验，全过才收；有错一条不收，错处记进日志 */
  load(rules: unknown, owner?: string): Issue[];
  /** 只查不收 */
  check(rules: unknown): Issue[];
  list(): Rule[];
  count(): number;
  remove(owner: string): number;
}

/** 服务：模块之间共享系统级能力的正道（寻路、存档、分块加载）。 */
export interface Services {
  provide(name: string, service: unknown): () => void;
  get<T>(name: string): T | undefined;
}

/** 一个模块。模块之间只走事件和服务，不许 import 别的模块的内部。 */
export interface Module {
  name: string;
  version?: string;
  /** 至少要哪个骨架版本，如 '0.1'。主版本要相同，次版本不能比骨架新 */
  core?: string;
  /** 依赖哪些模块。装配时它们自动先挂；没给，这个模块不挂 */
  requires?: string[];
  /** 收发哪些事件。调试版按它对词表 */
  events?: { emits?: string[]; receives?: string[] };
  /** 自带的局部规则。没过校验，这个模块不挂 */
  rules?: unknown;
  /** 挂上的时候调：在这里登记事件、帧处理、动作、服务、组件 */
  setup(world: World): void;
  teardown?(world: World): void;
}

export type DrawKind = 'rect' | 'circle' | 'line' | 'text' | 'sprite' | 'mesh';

/** 相机。2D 用正交：中心点加缩放。3D 用透视：mode 写 'persp'，另给 eye 和 fov。
 *  约定：3D 的地面是 x-y 平面，高度是 z，和 2D 的 x、y 是同一对轴，所以 2D 的东西放进 3D 就是贴地。
 *  正交相机在 3D 里就是从上往下看。 */
export interface Camera {
  /** 正交：画面的中心点。透视：看向的点。世界坐标 */
  x: number;
  y: number;
  /** 正交：缩放，1 = 不放大不缩小。透视下不用 */
  zoom: number;
  /** 画面多大，像素 */
  w: number;
  h: number;
  /** 'persp' = 透视（3D）。不写就是正交 */
  mode?: 'persp';
  /** 透视：相机在哪，世界坐标。透视下必填 */
  eye?: { x: number; y: number; z: number };
  /** 透视：视角，度。不写是多少由后端定 */
  fov?: number;
}

/** 清单里的一项：画什么。只说有什么，不说怎么画。 */
export interface DrawItem {
  /** 是哪个对象；0 = 不是对象（背景、界面），点不到 */
  id: EntityId;
  kind: DrawKind;
  /** 小的先画，压在下面 */
  layer: number;
  /** 中心点，世界坐标 */
  x: number;
  y: number;
  /** 离地高度（3D）。不写就是 0；2D 后端不用它，叠放靠 layer */
  z?: number;
  /** 朝向，弧度。2D 是平面旋转；3D 是绕竖直轴（z 轴） */
  rot?: number;
  /** 3D：绕水平轴的朝向，弧度。rotX 绕 x 轴，rotY 绕 y 轴 */
  rotX?: number;
  rotY?: number;
  /** rect 的宽高；sprite、text 的点击范围 */
  w?: number;
  h?: number;
  /** circle 的半径；rect 的圆角半径（不写就是直角） */
  r?: number;
  /** line 的终点 */
  x2?: number;
  y2?: number;
  text?: string;
  /** 文字的字号，像素。不写由后端定（一般是 16） */
  size?: number;
  /** 文字怎么对着 x：left 的左边缘在 x，center 以 x 为中心，right 的右边缘在 x。不写就是 center。竖直方向总以 y 为中心 */
  align?: 'left' | 'center' | 'right';
  /** sprite 的资源句柄名；mesh 的模型句柄名 */
  asset?: string;
  /** 材质意图：填什么色、描什么边。2D 画法由后端翻译 */
  fill?: string;
  stroke?: string;
  /** 3D：材质意图的名字，如 'matcap-卡通'、'pbr-金属'。由渲染管线翻译成具体实现 */
  material?: string;
  /** 等比缩放，正数。不写就是 1 */
  scale?: number;
  /** 帧动画：第几帧，从 0 数。图集里第几格由资源对象说 */
  frame?: number;
  /** 翻转：'x' 左右翻，'y' 上下翻 */
  flip?: 'x' | 'y';
  /** 透明度，0 到 1。不写就是不透明 */
  alpha?: number;
}

/** 渲染后端。底下可换：Canvas 2D、自写 WebGL、three.js。 */
export interface Backend {
  name: string;
  /** 一帧开始：清屏。一帧只调一次 */
  begin(camera: Camera): void;
  /** 画一份清单，已经按层级、编号排好。一帧里可以调多次，每次带自己的相机：先画场景，再画界面（屏幕相机） */
  draw(items: readonly DrawItem[], camera: Camera): void;
  end(): void;
  /** 透视相机下：屏幕坐标点到了哪个对象（3D 是从相机发一条射线）。不写就不能在透视下拾取 */
  pickAt?(sx: number, sy: number, items: readonly DrawItem[], camera: Camera): EntityId;
  /** 透视相机下：屏幕坐标 → 高度 planeZ 那个平面上的世界坐标。不写就不能在透视下换算 */
  unproject?(sx: number, sy: number, planeZ: number, camera: Camera): { x: number; y: number; z: number };
  /** 透视相机下：世界坐标 → 屏幕坐标。不写就不能在透视下换算 */
  project?(wx: number, wy: number, wz: number, camera: Camera): { x: number; y: number };
}

/** 画面函数：从状态里收出这一帧要画的东西。 */
export type ViewFn = (world: World) => DrawItem[];

/** 帧处理：每步按登记顺序调。连续的规律（移动、跟随、旋转）写在这里。 */
export type UpdateFn = (world: World, dt: number) => void;

/** 一局游戏的世界。一局一个。 */
export interface World {
  readonly version: string;
  debug: boolean;
  seed: number;
  /** 数值表 */
  cfg: Data;
  /** 全局变量：得分、波次这一类。规则里用 {var: ...} 取和改 */
  vars: Data;
  log: Log;
  time: Clock;
  timers: Timers;
  events: Bus;
  entities: Entities;
  actions: Actions;
  rules: Rules;
  services: Services;
  flow: Flow | null;
  camera: Camera;
  backend: Backend | null;
  view: ViewFn | null;
  /** 叠在场景上面的一层：界面。清单用屏幕像素写（相机恒等：坐标就是屏幕上的位置），不受 world.camera 影响。
   *  每帧在场景之后画；这一层里的东西 id 写 0，场景的拾取不找它们 */
  overlay: ViewFn | null;
  /** 每个输入记在第几步。重放用的就是它 */
  readonly inputLog: InputRecordWithStep[];
  /** 拿一路随机数。同一路同一个数列；换一路互不影响 */
  rng(name: string): Rng;
  /** 订阅事件。在模块的 setup 里调，就记在这个模块名下 */
  on(name: string, handler: Handler): () => void;
  /** 登记帧处理。stages 写了就只在这些流程阶段跑（结算页不再推进、暂停菜单、买枪阶段禁枪）。返回取消函数 */
  update(fn: UpdateFn, stages?: string | string[]): () => void;
  /** 挂模块。按给的顺序挂；依赖的自动先挂；出错的跳过。全部挂上返回 true */
  use(modules: Module | Module[]): boolean;
  modules(): string[];
  unload(name: string): void;
  setFlow(def: FlowDef): Flow;
  /** 走一步。这一步的输入先处理 */
  step(inputs?: InputRecord[]): void;
  /** 按真实时间走零到几步。返回走了几步 */
  tick(seconds: number, inputs?: InputRecord[]): number;
  /** 画一帧。没有后端或没有画面函数就不画（重放可以跳过画面） */
  render(): void;
  /** 取走到现在为止的表现提示 */
  cues(): GameEvent[];
  /** 正交相机下：世界坐标 (wx, wy) 点到了哪个对象。没点到返回 0。透视相机下用 pickScreen */
  pick(wx: number, wy: number): EntityId;
  /** 屏幕坐标点到了哪个对象。正交下换算成世界坐标再点；透视下问后端，后端没有 pickAt 就记错、返回 0 */
  pickScreen(sx: number, sy: number): EntityId;
  /** 屏幕坐标 → 世界坐标。正交按中心点加缩放算；透视问后端（落在高度 0 的平面上），后端没有就记错、返回看向的点 */
  screenToWorld(sx: number, sy: number): { x: number; y: number };
  /** 世界坐标 → 屏幕坐标。正交自己算；透视问后端（按高度 0），后端没有就记错、返回画面中心 */
  worldToScreen(wx: number, wy: number): { x: number; y: number };
  /** 这一刻的完整状态，定式序列化。同种子同输入，走到同一步，字符串一样 */
  snapshot(): string;
  /** 模块自己存在外面的状态，想进快照就登记一个取的函数 */
  onSnapshot(owner: string, fn: (world: World) => Data): void;
  /** 登记一个「重开一局时要做的」：把模块自己的计时、状态恢复到刚挂上的时候 */
  onReset(owner: string, fn: (world: World) => void): void;
  /** 重开一局：清空对象、事件、计时、变量，再调各模块登记的重置。模块和规则留着 */
  reset(seed?: number): void;
  /** 登记一条调试指令。发布版里是空操作，不进正式包 */
  cmd(name: string, fn: (world: World, args: Json[]) => void): void;
  run(name: string, args?: Json[]): boolean;
  dispose(): void;
}
