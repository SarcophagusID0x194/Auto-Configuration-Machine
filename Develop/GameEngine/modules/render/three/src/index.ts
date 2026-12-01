// 3D 渲染包壳：不内嵌 three.js（仓库零依赖），只做与骨架渲染接口对接的「壳」和数学。
// 真要画的时候，游戏侧把 three.js 的场景对象通过 setRenderer 交给这个壳；换引擎只换适配器。
// 这里把骨架 Camera 的透视字段换算成投影矩阵需要的参数，并提供射线（拾取、瞄准）和相机控制器。
// 约定（骨架定的）：地面是 x-y 平面，高度是 z；眼睛 eye 看向 (x, y, 0)。
import type { Backend, Camera, DrawItem, EntityId } from '../../../../core/src/index.ts';

export interface Vec3 { x: number; y: number; z: number }
export interface Ray { origin: Vec3; dir: Vec3 }

const v = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
const sub = (a: Vec3, b: Vec3): Vec3 => v(a.x - b.x, a.y - b.y, a.z - b.z);
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Vec3): number => Math.sqrt(dot(a, a));
const norm = (a: Vec3): Vec3 => {
  const l = len(a);
  return l === 0 ? v() : v(a.x / l, a.y / l, a.z / l);
};
const cross = (a: Vec3, b: Vec3): Vec3 => v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);

/** 相机朝向：从 eye 看向 (cam.x, cam.y, 0)。返回 forward/right/up 三个正交单位向量 */
export function axes(cam: Camera): { forward: Vec3; right: Vec3; up: Vec3 } {
  const eye = cam.eye ?? v(cam.x, cam.y, 100);
  const forward = norm(sub(v(cam.x, cam.y, 0), eye));
  const worldUp = v(0, 0, 1);
  const right = norm(cross(forward, worldUp));
  const up = norm(cross(right, forward));
  return { forward, right, up };
}

/** 屏幕坐标 → 世界射线。给后端实现 pickAt 用，也给 3D 拾取、瞄准 */
export function rayFromScreen(sx: number, sy: number, cam: Camera): Ray {
  const { forward, right, up } = axes(cam);
  const fov = ((cam.fov ?? 60) * Math.PI) / 180;
  const aspect = cam.w / Math.max(1, cam.h);
  const tan = Math.tan(fov / 2);
  // 把屏幕位置变成相机空间的方向：右 * 横向，上 * 纵向，再加前
  const nx = ((sx - cam.w / 2) / (cam.w / 2)) * tan * aspect;
  const ny = ((cam.h / 2 - sy) / (cam.h / 2)) * tan;
  const dir = norm(v(
    forward.x + right.x * nx + up.x * ny,
    forward.y + right.y * nx + up.y * ny,
    forward.z + right.z * nx + up.z * ny,
  ));
  return { origin: cam.eye ?? v(cam.x, cam.y, 100), dir };
}

/** 射线落到高度 planeZ 的平面上，返回世界坐标。给 unproject 用 */
export function rayToPlane(ray: Ray, planeZ: number): Vec3 | undefined {
  if (Math.abs(ray.dir.z) < 1e-9) return undefined;
  const t = (planeZ - ray.origin.z) / ray.dir.z;
  if (t < 0) return undefined;
  return v(ray.origin.x + ray.dir.x * t, ray.origin.y + ray.dir.y * t, planeZ);
}

/** 世界坐标 → 屏幕坐标。给 project 用 */
export function project(wx: number, wy: number, wz: number, cam: Camera): { x: number; y: number } {
  const eye = cam.eye ?? v(cam.x, cam.y, 100);
  const { forward, right, up } = axes(cam);
  const d = sub(v(wx, wy, wz), eye);
  const z = dot(d, forward);
  if (z <= 0) return { x: cam.w / 2, y: cam.h / 2 };
  const fov = ((cam.fov ?? 60) * Math.PI) / 180;
  const f = cam.h / 2 / Math.tan(fov / 2);
  return { x: cam.w / 2 + (dot(d, right) / z) * f, y: cam.h / 2 - (dot(d, up) / z) * f };
}

/** 射线打到轴对齐包围盒（AABB）。返回距离，没打到返回 undefined */
export function rayBox(ray: Ray, center: Vec3, half: Vec3): number | undefined {
  let tmin = -Infinity;
  let tmax = Infinity;
  for (const axis of ['x', 'y', 'z'] as const) {
    const o = ray.origin[axis];
    const d = ray.dir[axis];
    const lo = center[axis] - half[axis];
    const hi = center[axis] + half[axis];
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return undefined;
      continue;
    }
    let t1 = (lo - o) / d;
    let t2 = (hi - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return undefined;
  }
  return tmin >= 0 ? tmin : tmax >= 0 ? tmax : undefined;
}

/** 屏幕拾取：拿一份清单，找射线最先打到的对象。给后端的 pickAt 用 */
export function pickRay(sx: number, sy: number, items: readonly DrawItem[], cam: Camera): EntityId {
  const ray = rayFromScreen(sx, sy, cam);
  let best = 0;
  let bestT = Infinity;
  for (const it of items) {
    if (it.id === 0) continue;
    const half = v(((it.w ?? 16) / 2) * (it.scale ?? 1), ((it.h ?? 16) / 2) * (it.scale ?? 1), ((it.w ?? 16) / 2) * (it.scale ?? 1));
    const t = rayBox(ray, v(it.x, it.y, it.z ?? 0), half);
    if (t !== undefined && t < bestT) {
      bestT = t;
      best = it.id;
    }
  }
  return best;
}

/** 相机控制器：平移、缩放（改 zoom）、绕目标转（改 eye）。纯函数，状态在 cam 上 */
export function orbit(cam: Camera, theta: number, radius: number, height: number): void {
  const target = v(cam.x, cam.y, 0);
  cam.eye = v(target.x + Math.cos(theta) * radius, target.y + Math.sin(theta) * radius, height);
}

export interface PipelineSpec {
  id: string;
  /** 要不要法线和 UV */
  geometry: string;
  /** 贴图通道 */
  textures: string;
  /** 材质参数 */
  material: string;
  /** 禁止项 */
  forbid: string;
  /** 性能预算 */
  budget: string;
}

/** 两条管线的资源推荐配置单。AI 做资源时读它，校验器按它查 */
export const PIPELINES: Record<string, PipelineSpec> = {
  pbr: {
    id: 'pbr',
    geometry: '要法线和 UV，三角面预算 2000/物体',
    textures: 'baseColor、normal、roughness、metallic；sRGB 的只有 baseColor，其它线性',
    material: 'metalness 0–1、roughness 0–1，可调',
    forbid: '贴图里不许烘光照',
    budget: '单物体 4 张 512² 图，整场景绘制次数 < 200',
  },
  matcap: {
    id: 'matcap',
    geometry: '要法线，不要 UV；面数预算 500/物体',
    textures: '一张 matcap 图（球面光照），无需展开 UV',
    material: '色彩乘 matcap；风格化色阶可选',
    forbid: '不要真实光照，不要 PBR 通道',
    budget: '单物体 1 张 256² 图，适合大量重复对象',
  },
};

/** 建一个 3D 后端壳。renderer 是 three.js 那边的适配器：有就调用，没有就只做数学（拾取、换算） */
export function createThreeBackend(renderer?: {
  begin?(cam: Camera): void;
  draw?(items: readonly DrawItem[], cam: Camera): void;
  end?(): void;
}): Backend {
  return {
    name: 'three',
    begin: (cam) => void renderer?.begin?.(cam),
    draw: (items, cam) => void renderer?.draw?.(items, cam),
    end: () => void renderer?.end?.(),
    pickAt: (sx, sy, items, cam) => pickRay(sx, sy, items, cam),
    unproject: (sx, sy, planeZ, cam) => {
      const p = rayToPlane(rayFromScreen(sx, sy, cam), planeZ);
      return p ?? v(cam.x, cam.y, planeZ);
    },
    project: (wx, wy, wz, cam) => project(wx, wy, wz, cam),
  };
}
