// 碰撞查询与空间分区。塔防、割草都要用；割草的性能卡在这里，不在实体系统本身。
// 只查不算：给「有没有碰到」「谁离得近」，具体打掉多少血还是规则和帧处理的事。
// 形状都按 pos 组件算：圆心是 pos.x/pos.y，半径各对象自己带（r 字段，或 rect 的 w/h）。
import type { Data, EntityId, World } from './types.ts';

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

/** 一个对象在平面上的形状 */
export type Shape =
  | { kind: 'circle'; x: number; y: number; r: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number };

/** 从实体的 pos + 形状组件读出形状。形状组件名默认 shape，也可以自己指定 */
export function shapeOf(world: World, id: EntityId, comp = 'shape'): Shape | undefined {
  const p = world.entities.get(id, 'pos');
  const s = world.entities.get(id, comp);
  if (p === undefined || s === undefined) return undefined;
  const x = num(p.x);
  const y = num(p.y);
  if (s.kind === 'rect' || (s.w !== undefined && s.h !== undefined)) return { kind: 'rect', x, y, w: num(s.w), h: num(s.h) };
  if (s.r !== undefined) return { kind: 'circle', x, y, r: num(s.r) };
  return undefined;
}

/** 两个形状碰不碰 */
export function overlap(a: Shape, b: Shape): boolean {
  if (a.kind === 'circle' && b.kind === 'circle') {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const r = a.r + b.r;
    return dx * dx + dy * dy <= r * r;
  }
  if (a.kind === 'rect' && b.kind === 'rect') return Math.abs(a.x - b.x) * 2 <= a.w + b.w && Math.abs(a.y - b.y) * 2 <= a.h + b.h;
  // 圆和矩形：先把圆心夹到矩形上，再比距离
  const c = a.kind === 'circle' ? a : (b as Extract<Shape, { kind: 'circle' }>);
  const r = a.kind === 'rect' ? a : (b as Extract<Shape, { kind: 'rect' }>);
  const cx = Math.max(r.x - r.w / 2, Math.min(c.x, r.x + r.w / 2));
  const cy = Math.max(r.y - r.h / 2, Math.min(c.y, r.y + r.h / 2));
  const dx = c.x - cx;
  const dy = c.y - cy;
  return dx * dx + dy * dy <= c.r * c.r;
}

/** 一条线段和一个形状碰不碰（射线、弹道）。线段从 (x1,y1) 到 (x2,y2) */
export function segmentHit(a: Shape, x1: number, y1: number, x2: number, y2: number): boolean {
  // 采样：按形状尺寸走 8 步。够小游戏用；要精确射线留到第 7 批 3D 时做
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const p: Shape = a.kind === 'circle' ? { ...a, x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, r: 0 } : { ...a, x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, w: 0, h: 0 };
    if (overlap(a, p)) return true;
  }
  return false;
}

/** 空间格子：把对象按格子分组，查「附近」只翻旁边几格，不两两比。格子大小自己定 */
export interface Grid {
  cell: number;
  clear(): void;
  insert(id: EntityId, x: number, y: number): void;
  /** 附近的对象编号（去重、按编号排） */
  near(x: number, y: number, radius: number): EntityId[];
  cells(): number;
}

export function createGrid(cell = 64): Grid {
  const buckets = new Map<string, EntityId[]>();
  const key = (gx: number, gy: number): string => gx + ',' + gy;
  return {
    cell,
    clear: () => void buckets.clear(),
    insert: (id, x, y) => {
      const k = key(Math.floor(x / cell), Math.floor(y / cell));
      let list = buckets.get(k);
      if (!list) buckets.set(k, (list = []));
      list.push(id);
    },
    near: (x, y, radius) => {
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      const span = Math.ceil(radius / cell);
      const seen = new Set<EntityId>();
      for (let i = gx - span; i <= gx + span; i++)
        for (let j = gy - span; j <= gy + span; j++) for (const id of buckets.get(key(i, j)) ?? []) seen.add(id);
      return [...seen].sort((a, b) => a - b);
    },
    cells: () => buckets.size,
  };
}

/** 从世界里拿带组件的活对象，按 query 的顺序（编号从小到大） */
export function candidates(world: World, withComp: string): EntityId[] {
  return world.entities.query(withComp, 'pos');
}
