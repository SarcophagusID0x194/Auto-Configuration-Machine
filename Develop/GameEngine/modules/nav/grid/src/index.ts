// 网格寻路（A*）：给格子地图找路。路径是数据，交给帧处理去走。
// 同起点终点同地图，路径一定一样（邻居顺序固定、打分固定），进得了快照、能回放。
export interface NavGrid {
  w: number;
  h: number;
  /** 0 = 能走，非 0 = 挡住 */
  cells: number[];
}
export interface NavModule {
  grid(g: NavGrid): void;
  walkable(x: number, y: number): boolean;
  path(from: [number, number], to: [number, number]): [number, number][];
}

const idx = (g: NavGrid, x: number, y: number): number => y * g.w + x;
/** 八方向，顺序写死；斜着走要两边都能过，不然会穿墙角 */
const DIRS: [number, number, number][] = [
  [1, 0, 1], [0, 1, 1], [-1, 0, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, -1, 1.4142], [-1, 1, 1.4142],
];

export function createNav(): NavModule {
  let g: NavGrid | null = null;
  return {
    grid: (next) => void (g = { w: next.w, h: next.h, cells: [...next.cells] }),
    walkable: (x, y) => {
      if (g === null || x < 0 || y < 0 || x >= g.w || y >= g.h) return false;
      return g.cells[idx(g, x, y)] === 0;
    },
    path: (from, to) => {
      if (g === null) return [];
      const { w, h } = g;
      const start = idx(g, from[0], from[1]);
      const goal = idx(g, to[0], to[1]);
      if (g.cells[start] !== 0) return [];
      if (g.cells[goal] !== 0) return [];
      if (start === goal) return [[from[0], from[1]]];
      const N = w * h;
      const best = new Float64Array(N).fill(Infinity);
      const prev = new Int32Array(N).fill(-1);
      const closed = new Uint8Array(N);
      best[start] = 0;
      // 开放集用数组线性找最小：小地图够用；大地图换成堆
      const open: number[] = [start];
      const hx = (i: number): number => Math.abs((i % w) - to[0]) + Math.abs(Math.floor(i / w) - to[1]);
      while (open.length > 0) {
        let bi = 0;
        for (let i = 1; i < open.length; i++) if (best[open[i]] + hx(open[i]) < best[open[bi]] + hx(open[bi])) bi = i;
        const cur = open.splice(bi, 1)[0] as number;
        if (cur === goal) break;
        if (closed[cur]) continue;
        closed[cur] = 1;
        const cx = cur % w;
        const cy = Math.floor(cur / w);
        for (const [dx, dy, cost] of DIRS) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          if (g.cells[idx(g, nx, ny)] !== 0) continue;
          if (dx !== 0 && dy !== 0 && (g.cells[idx(g, cx + dx, cy)] !== 0 || g.cells[idx(g, cx, cy + dy)] !== 0)) continue; // 不穿墙角
          const ni = idx(g, nx, ny);
          if (closed[ni]) continue;
          const alt = best[cur] + cost;
          if (alt < best[ni]) {
            best[ni] = alt;
            prev[ni] = cur;
            if (!open.includes(ni)) open.push(ni);
          }
        }
      }
      if (prev[goal] === -1) return [];
      const out: [number, number][] = [];
      for (let i = goal; i !== -1; i = prev[i]) out.push([i % w, Math.floor(i / w)]);
      return out.reverse();
    },
  };
}
