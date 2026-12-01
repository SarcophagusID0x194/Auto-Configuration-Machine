// 纯数据的判定、定式序列化、按路径取值和改值。骨架里到处要用。
import type { Json } from './types.ts';

/** 是不是纯数据：能原样转成 JSON。函数、undefined、NaN、日期、类实例都不算。 */
export function isJson(v: unknown, depth = 0): v is Json {
  if (v === null) return true;
  const t = typeof v;
  if (t === 'number') return Number.isFinite(v);
  if (t === 'string' || t === 'boolean') return true;
  if (depth > 40) return false;
  if (Array.isArray(v)) return v.every((x) => isJson(x, depth + 1));
  if (typeof v === 'object') {
    const proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) return false;
    return Object.values(v).every((x) => isJson(x, depth + 1));
  }
  return false;
}

/** undefined 不算数据，落到数据里当 null。 */
export function toJson(v: unknown): Json {
  return v === undefined ? null : (v as Json);
}

/** 定式序列化：对象的键按名字排序。同一个状态，什么时候序列化出来都一样。快照和回放对比靠它。 */
export function canonical(v: Json): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  const obj = v as { [k: string]: Json };
  return '{' + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ':' + canonical(obj[k])).join(',') + '}';
}

/** 沿着路径取值。中间哪一层不是对象，返回 undefined。 */
export function walk(obj: unknown, keys: readonly string[], from = 0): unknown {
  let cur = obj;
  for (let i = from; i < keys.length; i++) {
    if (cur === null || typeof cur !== 'object') return undefined;
    cur = (cur as { [k: string]: unknown })[keys[i]];
  }
  return cur;
}

/** 沿着路径改最后一个键的值。中间断了返回 false（不自动补，报错更清楚）。 */
export function setPath(obj: unknown, keys: readonly string[], from: number, value: unknown): boolean {
  const last = keys.length - 1;
  let cur = obj;
  for (let i = from; i < last; i++) {
    if (cur === null || typeof cur !== 'object') return false;
    cur = (cur as { [k: string]: unknown })[keys[i]];
  }
  if (cur === null || typeof cur !== 'object') return false;
  (cur as { [k: string]: unknown })[keys[last]] = value;
  return true;
}
