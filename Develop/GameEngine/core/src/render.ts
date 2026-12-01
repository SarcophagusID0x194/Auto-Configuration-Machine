// 渲染接口的底座部分：清单怎么排、点到谁。后端（Canvas 2D、WebGL、three.js）在模块里。
import type { Camera, DrawItem, EntityId } from './types.ts';

const SIZE = 16; // 没写尺寸的东西，拾取时按 16×16 算

/** 一帧的清单按层级排；同层的按编号。排出来就是画的先后。原地排，返回同一个数组。 */
export function sortByLayer(items: DrawItem[]): DrawItem[] {
  return items.sort((a, b) => a.layer - b.layer || a.id - b.id);
}

/** 世界坐标 (wx, wy) 有没有落在这一个东西上。 */
export function hitTest(it: DrawItem, wx: number, wy: number): boolean {
  const k = it.scale ?? 1;
  const w = (it.w ?? (it.r !== undefined ? it.r * 2 : SIZE)) * k;
  const h = (it.h ?? (it.r !== undefined ? it.r * 2 : SIZE)) * k;
  let dx = wx - it.x;
  let dy = wy - it.y;
  if (it.rot) {
    const c = Math.cos(it.rot);
    const s = Math.sin(it.rot);
    const x = dx * c + dy * s;
    dy = -dx * s + dy * c;
    dx = x;
  }
  return Math.abs(dx) <= w / 2 && Math.abs(dy) <= h / 2;
}

/** 从最上面往下找：点到了哪个对象。清单要是排好顺序的（画的先后）。没点到返回 0。 */
export function pickIn(items: readonly DrawItem[], wx: number, wy: number): EntityId {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    if (it.id !== 0 && hitTest(it, wx, wy)) return it.id;
  }
  return 0;
}

/** 是不是透视相机（3D）。是的话，坐标换算和拾取要问后端。 */
export const isPersp = (cam: Camera): boolean => cam.mode === 'persp';

/** 屏幕坐标 → 世界坐标（正交相机：中心点加缩放）。 */
export function screenToWorld(cam: Camera, sx: number, sy: number): { x: number; y: number } {
  return { x: (sx - cam.w / 2) / cam.zoom + cam.x, y: (sy - cam.h / 2) / cam.zoom + cam.y };
}

/** 世界坐标 → 屏幕坐标。 */
export function worldToScreen(cam: Camera, wx: number, wy: number): { x: number; y: number } {
  return { x: (wx - cam.x) * cam.zoom + cam.w / 2, y: (wy - cam.y) * cam.zoom + cam.h / 2 };
}
