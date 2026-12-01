// 校验器：规则写得对不对，进游戏前就查出来。错在哪、怎么改，一条一条说清。
// AI 改不对，多半是报错没说清。所以每条错都带 where（位置）和 fix（怎么改）。
import { GETTERS, MAX_DEPTH, OPS, PLACE_ACTIONS } from './expr.ts';
import type { Reporter } from './expr.ts';
import { isJson } from './json.ts';
import type { Data, Issue } from './types.ts';

/** 校验时要知道的外部情况：词表、动作表、流程有哪些阶段。 */
export interface Env {
  event(name: string): { cue: boolean; fields?: string[] } | undefined;
  action(name: string): readonly string[] | undefined;
  flowStates?(): readonly string[] | undefined;
}

const isObj = (v: unknown): v is Data => v !== null && typeof v === 'object' && !Array.isArray(v);
const FIELDS = ['id', 'on', 'scope', 'if', 'do', 'stages', 'note'];
const SETTERS = ['self', 'ent', 'var'];
/** 一条取值路径：每一段是写死的名字，或者一个算出名字的表达式 */
const pathOk = (v: unknown): boolean => typeof v === 'string' || (Array.isArray(v) && v.length > 0 && v.every((s) => typeof s === 'string' || isObj(s)));

/** 路径里带表达式的那几段也是表达式，走一遍 */
function walkPath(arg: unknown, where: string, depth: number, scope: boolean, rep: Reporter): void {
  if (!Array.isArray(arg)) return;
  arg.forEach((s, i) => void (isObj(s) && walk(s, `${where}[${i}]`, depth + 1, scope, rep)));
}

/** 一个动作调用：{动作名: 参数}，或者只写动作名（不带参数）。写得不像动作：报错，返回 undefined。 */
export function splitAction(item: unknown, rep: Reporter, where: string): { name: string; arg: unknown } | undefined {
  if (typeof item === 'string') return { name: item, arg: [] };
  if (!isObj(item) || Object.keys(item).length !== 1) {
    rep(where, '一个动作要写成 {动作名: 参数}，只带一个键');
    return undefined;
  }
  const name = Object.keys(item)[0];
  return { name, arg: item[name] };
}

/** 把参数摆成按位置的数组。三种写法都行：
 *  按位置（数组）；按名字（对象，并且每个键都是这个动作的参数名）；只有一个必填参数时，直接给那个值（对象也行，比如 spawn 的组件表）。 */
export function argList(arg: unknown, params: readonly string[], name: string, rep: Reporter, where: string): unknown[] | undefined {
  const names = params.map((p) => p.replace(/^\?/, ''));
  const need = params.filter((p) => !p.startsWith('?')).length;
  const bad = (n: number): undefined => {
    rep(where, `「${name}」要 ${need === params.length ? params.length : `${need} 到 ${params.length}`} 个参数，现在是 ${n} 个`, `按位置：[${names.join(', ')}]`);
    return undefined;
  };
  if (Array.isArray(arg)) return arg.length >= need && arg.length <= params.length ? arg : bad(arg.length);
  if (isObj(arg)) {
    const keys = Object.keys(arg);
    if (keys.length > 0 && keys.every((k) => names.includes(k))) {
      // 按名字给：必填的都得有
      return names.filter((n) => !params[names.indexOf(n)]?.startsWith('?')).every((n) => n in arg) ? names.map((k) => arg[k]) : bad(keys.length);
    }
    if (need === 1) return [arg];
  }
  if (need === 1) return [arg];
  rep(where, `「${name}」的参数要写成数组（按位置），或者对象（按名字）`, `按位置：[${names.join(', ')}]`);
  return undefined;
}

const checkGetter = (name: string, arg: unknown, where: string, scope: boolean, depth: number, rep: Reporter): void => {
  if (name === 'self') {
    if (Array.isArray(arg) && arg.length === 0) return; // {self: []} 是自己的编号
    if (!pathOk(arg)) rep(where, "self 后面要跟组件名，或者组件名加字段名，如 {self: ['hp', 'cur']}");
    walkPath(arg, where, depth, scope, rep);
    return;
  }
  if (name === 'ent') {
    if (!Array.isArray(arg) || arg.length < 2 || !pathOk(arg.slice(1))) rep(where, 'ent 要写成 {ent: [对象编号, 组件名, 字段名……]}');
    else {
      walk(arg[0], `${where}.ent[0]`, depth + 1, scope, rep);
      walkPath(arg.slice(1), `${where}.ent`, depth, scope, rep);
    }
    return;
  }
  if (name === 'event' || name === 'cfg') {
    if (!pathOk(arg)) rep(where, `{${name}} 后面要跟字段名，可以一级一级往下写`);
    walkPath(arg, where, depth, scope, rep);
    return;
  }
  if (name === 'var' && (typeof arg !== 'string' || arg === '')) rep(where, 'var 后面要跟变量名，如 {var: 得分}');
  if (name === 'flow' && (!Array.isArray(arg) || arg.length !== 0)) rep(where, 'flow 后面不跟东西：{flow: []} 是现在在哪个阶段');
  if (name === 'outer' && (!Array.isArray(arg) || arg.length !== 0)) rep(where, 'outer 后面不跟东西：{outer: []} 是这条规则原来管的那个对象');
  if (name === 'time' && (!Array.isArray(arg) || arg.length > 1 || (arg.length === 1 && arg[0] !== 'step')))
    rep(where, "time 写 {time: []}（现在第几秒）或 {time: ['step']}（现在第几步）");
};

/** 选择器 { with: [...], where: 条件 }：里面 self 是当前看的对象，所以不用规则写 scope */
function checkSelector(e: Data, where: string, depth: number, rep: Reporter): void {
  if (!Array.isArray(e.with) || e.with.length === 0 || !e.with.every((s) => typeof s === 'string' && s !== ''))
    rep(`${where}.with`, 'with 后面要写组件名，至少一个', "如 { with: ['pos', 'hp'], where: {...} }");
  if (depth + 1 > MAX_DEPTH) rep(where, `嵌套超过 ${MAX_DEPTH} 层`, '拆成几条规则，或者改成动作');
  // 选择器的 where 是在运行期对「另一个对象」算的，自己从 0 起算深度。不然 count 套选择器再套条件就被外层深度冤枉了
  if (e.where !== undefined) walk(e.where, `${where}.where`, 0, true, rep);
}

/** 「对所有」：{ forall: { with: [...], where: 条件, do: [动作……], limit: 最多几个 } }。with、do 必写 */
function checkForall(arg: unknown, where: string, env: Env, rep: Reporter): void {
  if (!isObj(arg)) {
    rep(where, 'forall 要写成 { forall: { with: [...], do: [...] } }', 'with 是带哪些组件的对象；where 可省，是条件；do 是对每个对象做的事');
    return;
  }
  for (const key of Object.keys(arg)) if (!['with', 'where', 'do', 'limit'].includes(key)) rep(`${where}.${key}`, `forall 里不认识「${key}」`, '只有 with、where、do、limit 四个');
  if (!Array.isArray(arg.with) || arg.with.length === 0 || !arg.with.every((s) => typeof s === 'string' && s !== ''))
    rep(`${where}.with`, 'with 后面要写组件名，至少一个', "如 with: ['pos', 'hp']");
  if (arg.where !== undefined) walk(arg.where, `${where}.where`, 0, true, rep);
  if (!Array.isArray(arg.do) || arg.do.length === 0) rep(`${where}.do`, 'do 里至少写一个动作');
  else arg.do.forEach((item: unknown, j: number) => checkAction(item, `${where}.do[${j}]`, true, env, rep));
  if (arg.limit !== undefined && (typeof arg.limit !== 'number' || arg.limit < 0)) rep(`${where}.limit`, 'limit 是最多对多少个对象做，要是不小于 0 的数');
}

/** 把表达式走一遍：算子认不认、参数个数对不对、嵌套深不深、没写 scope 的用没用 self。 */
function walk(e: unknown, where: string, depth: number, scope: boolean, rep: Reporter): void {
  if (Array.isArray(e)) {
    e.forEach((x, i) => walk(x, `${where}[${i}]`, depth, scope, rep));
    return;
  }
  if (!isObj(e)) return; // 字面量
  const keys = Object.keys(e);
  // 选择器：只有 with 和 where 两个键（where 可省）
  if (keys.length > 0 && keys[0] === 'with' && keys.every((x) => x === 'with' || x === 'where')) {
    checkSelector(e, where, depth, rep);
    return;
  }
  if (keys.length === 1) {
    const name = keys[0];
    const arg = e[name];
    if (name === 'lit') return;
    const op = OPS[name];
    if (op) {
      if (depth + 1 > MAX_DEPTH) rep(where, `嵌套超过 ${MAX_DEPTH} 层`, '拆成几条规则，或者改成动作');
      const list = Array.isArray(arg) ? arg : [arg];
      if (list.length < op.n[0] || list.length > op.n[1]) rep(where, `「${name}」要 ${op.n[0]} 到 ${op.n[1]} 个参数，现在是 ${list.length} 个`);
      // 挑对象的算子：参数里的 self 指选择器正在看的那个对象，不需要规则写 scope
      const inPicker = ['count', 'first', 'best', 'worst', 'nearest'].includes(name);
      list.forEach((x, i) => walk(x, `${where}.${name}[${i}]`, depth + 1, inPicker ? true : scope, rep));
      if ((name === 'tag' || name === 'has') && !scope && !inPicker) rep(where, `这条规则没写 scope，用不了「${name}」`, 'scope 写事件里代表「谁」的字段，如 scope: dst');
      return;
    }
    if (GETTERS.includes(name)) {
      checkGetter(name, arg, where, scope, depth, rep);
      if (name === 'self' && !scope) rep(where, '这条规则没写 scope，用不了 self', 'scope 写事件里代表「谁」的字段，如 scope: dst');
      return;
    }
  }
  // 普通对象：每个值各是一个表达式
  for (const key of keys) walk(e[key], `${where}.${key}`, depth, scope, rep);
}

function checkAction(item: unknown, where: string, scope: boolean, env: Env, rep: Reporter): void {
  const split = splitAction(item, rep, where);
  if (!split) return;
  if (split.name === 'forall') {
    checkForall(split.arg, where, env, rep); // 它不在动作表里：是规则引擎自己认的
    return;
  }
  const params = env.action(split.name);
  if (!params) {
    rep(where, `没有登记过「${split.name}」这个动作`, '用 world.actions.register 登记，或者改用已有的动作');
    return;
  }
  const args = argList(split.arg, params, split.name, rep, where);
  if (!args) return;
  if (PLACE_ACTIONS.includes(split.name)) {
    const first = args[0];
    const ok = isObj(first) && Object.keys(first).length === 1 && SETTERS.includes(Object.keys(first)[0]);
    if (!ok) rep(`${where}[0]`, `「${split.name}」的第一个参数要写一个放东西的位置`, "如 {self: ['hp', 'cur']}、{var: 得分}、{ent: [{event: 'id'}, 'hp']}");
  }
  if ((split.name === 'emit' || split.name === 'cue') && typeof args[0] === 'string') {
    const spec = env.event(args[0]);
    const cue = split.name === 'cue';
    if (!spec) rep(`${where}[0]`, `事件「${args[0]}」不在词表里`, '先 define 这个事件，才能发它');
    else if (spec.cue !== cue) rep(`${where}[0]`, `「${args[0]}」是${cue ? '逻辑事件' : '表现提示'}，要用 ${cue ? 'emit' : 'cue'} 发`);
  }
  if (split.name === 'goto' && typeof args[0] === 'string' && env.flowStates) {
    const states = env.flowStates();
    if (states && !states.includes(args[0])) rep(`${where}[0]`, `流程里没有「${args[0]}」这个阶段`, `有的是：${states.join('、')}`);
  }
  args.forEach((a, i) => {
    // 挑对象的算子：参数里的 self 指的是选择器正在看的那个对象，不需要规则写 scope
    const inside = ['count', 'first', 'best', 'worst', 'nearest'].includes(split.name) ? true : scope;
    walk(a, `${where}[${i}]`, 1, inside, rep);
  });
}

/** 查一批规则。taken 是已经用掉的规则 id。全过返回空数组。 */
export function validateRules(rules: unknown, env: Env, taken: Set<string>): Issue[] {
  const out: Issue[] = [];
  const rep: Reporter = (where, msg, fix) => void out.push({ level: 'error', where, msg, ...(fix ? { fix } : {}) });
  if (!Array.isArray(rules)) {
    rep('rules', '规则要写成一个数组，一条规则一个对象');
    return out;
  }
  rules.forEach((r: unknown, i: number) => {
    const at = `rules[${i}]`;
    if (!isObj(r)) {
      rep(at, '一条规则要是一个对象');
      return;
    }
    for (const key of Object.keys(r)) if (!FIELDS.includes(key)) rep(`${at}.${key}`, `不认识字段「${key}」`, `一条规则只有这几个字段：${FIELDS.join('、')}`);
    // on：触发
    let spec: { cue: boolean; fields?: string[] } | undefined;
    if (typeof r.on !== 'string') rep(`${at}.on`, '缺 on：这条规则听哪个事件');
    else {
      spec = env.event(r.on);
      if (!spec) rep(`${at}.on`, `事件「${r.on}」不在词表里`, '先在模块的 setup 里 define 这个事件，或者用底座的基本事件');
      else if (spec.cue) rep(`${at}.on`, '规则不能听表现提示', '表现提示只给画面和声音用。要触发规则，逻辑里发逻辑事件');
    }
    // scope：管谁
    let scope = false;
    if (r.scope !== undefined) {
      if (typeof r.scope !== 'string') rep(`${at}.scope`, 'scope 要写事件里的一个字段名');
      else {
        scope = true;
        if (spec?.fields && !spec.fields.includes(r.scope)) rep(`${at}.scope`, `事件「${r.on}」没有带「${r.scope}」这个字段`, spec.fields.length > 0 ? `它带的是：${spec.fields.join('、')}` : '它不带数据');
      }
    }
    // id
    if (typeof r.id !== 'string' || r.id === '') rep(`${at}.id`, '缺 id：给这条规则起个名字');
    else if (taken.has(r.id)) rep(`${at}.id`, `id「${r.id}」重了`, '一条规则一个 id');
    else taken.add(r.id);
    // stages：只在哪些阶段生效。流程定了，阶段名就得对得上
    if (r.stages !== undefined) {
      const list = Array.isArray(r.stages) ? r.stages : [r.stages];
      if (list.length === 0 || !list.every((s) => typeof s === 'string' && s !== ''))
        rep(`${at}.stages`, 'stages 要写流程阶段名，一个或几个', "如 stages: 'play' 或 stages: ['play', 'paused']");
      else if (env.flowStates) {
        const states = env.flowStates();
        if (states && list.every((s) => !states.includes(s as string)))
          rep(`${at}.stages`, `stages 里没有一个在流程里：${list.join('、')}`, `流程里有：${states.join('、')}`);
      }
    }
    // if：条件
    if (r.if !== undefined) walk(r.if, `${at}.if`, 0, scope, rep);
    // do：动作
    if (!Array.isArray(r.do) || r.do.length === 0) {
      rep(`${at}.do`, '缺 do：至少写一个动作');
      return;
    }
    r.do.forEach((item: unknown, j: number) => checkAction(item, `${at}.do[${j}]`, scope, env, rep));
  });
  return out;
}

/** 查数值表：只能是纯数据。 */
export function validateConfig(cfg: unknown): Issue[] {
  return isJson(cfg) ? [] : [{ level: 'error', where: 'cfg', msg: '数值表只能是纯数据（有函数、undefined、NaN 或类实例）' }];
}

/** 数值表引用检查：把规则里所有 {cfg: 路径} 拎出来，查这个路径在表里存在不存在。
 *  AI 写一百条内容，错一个名字当场拦住，不用等到运行期才发现。 */
export function checkCfgRefs(rules: unknown, cfg: unknown): Issue[] {
  const out: Issue[] = [];
  const rep = (where: string, msg: string, fix?: string): void => void out.push({ level: 'error', where, msg, ...(fix ? { fix } : {}) });
  const walkCfg = (e: unknown, where: string): void => {
    if (Array.isArray(e)) {
      e.forEach((x, i) => walkCfg(x, `${where}[${i}]`));
      return;
    }
    if (!isObj(e)) return;
    const keys = Object.keys(e);
    if (keys.length === 1 && keys[0] === 'cfg') {
      const arg = e.cfg;
      const path = typeof arg === 'string' ? [arg] : Array.isArray(arg) && arg.length > 0 && arg.every((s) => typeof s === 'string') ? (arg as string[]) : null;
      if (path === null) {
        rep(where, 'cfg 后面要跟字段名');
        return;
      }
      let cur: unknown = cfg;
      for (const k of path) {
        if (cur === null || typeof cur !== 'object' || !(k in (cur as object))) {
          rep(where, `数值表里没有「${path.join('.')}」`, `在 cfg 里加这个字段：${path.join(' → ')}`);
          return;
        }
        cur = (cur as { [k: string]: unknown })[k];
      }
      return;
    }
    for (const k of keys) walkCfg(e[k], `${where}.${k}`);
  };
  if (!Array.isArray(rules)) return out;
  rules.forEach((r, i) => {
    if (!isObj(r)) return;
    if (r.if !== undefined) walkCfg(r.if, `rules[${i}].if`);
    if (Array.isArray(r.do)) r.do.forEach((a, j) => walkCfg(a, `rules[${i}].do[${j}]`));
  });
  return out;
}
