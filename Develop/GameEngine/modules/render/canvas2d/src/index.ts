// Canvas 2D 后端：浏览器自带的画布，零依赖。2D 的默认后端。
// 只管画，不碰状态：这里出什么错，世界都不会算得不一样（画面是状态的影子）。
// 透视相机（3D）它画不了：出一条警告，这一帧不画。3D 要挂别的后端。
import type { Backend, Camera, DrawItem } from '../../../../core/src/index.ts';

/** 一张精灵图，或者一张图集（几列几行；帧从左到右、从上到下数） */
export interface SpriteSource {
  img: CanvasImageSourceLike;
  /** 图集几列、几行。不写就是单图 */
  cols?: number;
  rows?: number;
}

export interface CanvasBackend extends Backend {
  /** 登记一张图。画面清单里 asset 写这个名字 */
  add(name: string, src: SpriteSource): void;
  names(): string[];
}

export interface CanvasBackendOptions {
  /** 背景色。不写就是透明 */
  background?: string;
  /** 默认字体 */
  font?: string;
  /** 像素风：放大图片时不插值（边缘不糊） */
  pixel?: boolean;
  /** 警告从这里出去（没登记的图、透视相机）。接 world.log.warn 最省事 */
  onWarn?: (msg: string) => void;
}

const SIZE = 16; // 没写尺寸的东西按 16×16 画，和骨架拾取的口径一致
const TAU = Math.PI * 2;

/** 图集里一格多大 */
export const frameSize = (src: SpriteSource): { w: number; h: number } => ({
  w: src.img.width / Math.max(1, src.cols ?? 1),
  h: src.img.height / Math.max(1, src.rows ?? 1),
});

/** 圆角方框的路径：以 (0, 0) 为中心，宽 w 高 h，圆角 r */
function roundPath(c: Canvas2D, w: number, h: number, r: number): void {
  const x = -w / 2;
  const y = -h / 2;
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.lineTo(x + w - k, y);
  c.arcTo(x + w, y, x + w, y + k, k);
  c.lineTo(x + w, y + h - k);
  c.arcTo(x + w, y + h, x + w - k, y + h, k);
  c.lineTo(x + k, y + h);
  c.arcTo(x, y + h, x, y + h - k, k);
  c.lineTo(x, y + k);
  c.arcTo(x, y, x + k, y, k);
  c.closePath();
}

/** 建一个 Canvas 2D 后端。拿不到 2D 环境：什么都不画，只出警告。 */
export function createCanvasBackend(canvas: CanvasLike, opts: CanvasBackendOptions = {}): CanvasBackend {
  const ctx = canvas.getContext('2d');
  const sprites = new Map<string, SpriteSource>();
  const said = new Set<string>(); // 同一件事只警告一次
  let skip = false; // 透视相机：这一帧画不了
  const warn = (key: string, msg: string): void => {
    if (said.has(key)) return;
    said.add(key);
    opts.onWarn?.(msg);
  };
  if (ctx === null) warn('noctx', '这块画布拿不到 2D 环境，什么都画不了');

  // 一样东西的填色和描边：都没写就填黑；写了哪个画哪个
  const paint = (c: Canvas2D, it: DrawItem, path: () => void): void => {
    c.lineWidth = 1;
    c.beginPath(); // 画布上画过的路径会一直留着：不另起一条，这一下填色会把之前的东西一起填了
    path();
    if (it.fill !== undefined || it.stroke === undefined) {
      c.fillStyle = it.fill ?? '#000';
      c.fill();
    }
    if (it.stroke !== undefined) {
      c.strokeStyle = it.stroke;
      c.stroke();
    }
  };

  // 线按两个端点画，不经过中心点的平移。自己包一层存取，改过的线宽不漏给后面的东西
  const drawLine = (c: Canvas2D, it: DrawItem): void => {
    c.save();
    c.globalAlpha = it.alpha ?? 1;
    c.strokeStyle = it.stroke ?? it.fill ?? '#000';
    c.lineWidth = Math.max(1, it.w ?? 1) * (it.scale ?? 1);
    c.beginPath();
    c.moveTo(it.x, it.y);
    c.lineTo(it.x2 ?? it.x, it.y2 ?? it.y);
    c.stroke();
    c.restore();
  };

  const drawItem = (it: DrawItem): void => {
    const c = ctx as Canvas2D;
    if (it.kind === 'line') {
      drawLine(c, it);
      return;
    }
    c.save();
    c.globalAlpha = it.alpha ?? 1;
    c.translate(it.x, it.y);
    if (it.rot) c.rotate(it.rot);
    if (it.flip === 'x' || it.flip === 'y') c.scale(it.flip === 'x' ? -1 : 1, it.flip === 'y' ? -1 : 1);
    const k = it.scale ?? 1;
    switch (it.kind) {
      case 'rect': {
        const w = (it.w ?? SIZE) * k;
        const h = (it.h ?? SIZE) * k;
        paint(c, it, () => (it.r !== undefined && it.r > 0 ? roundPath(c, w, h, it.r * k) : c.rect(-w / 2, -h / 2, w, h)));
        break;
      }
      case 'circle': {
        const r = (it.r ?? SIZE / 2) * k;
        paint(c, it, () => {
          c.moveTo(r, 0); // 先把笔移到圆上，不然会从上一点连一条线过来
          c.arc(0, 0, r, 0, TAU);
        });
        break;
      }
      case 'text':
        c.fillStyle = it.fill ?? '#000';
        c.font = `${(it.size ?? 16) * k}px ${opts.font ?? 'sans-serif'}`;
        c.textAlign = it.align ?? 'center';
        c.textBaseline = 'middle';
        c.fillText(it.text ?? '', 0, 0);
        break;
      case 'sprite': {
        const name = it.asset ?? '';
        const src = sprites.get(name);
        if (!src) {
          warn(`sprite:${name}`, `画面里要画「${name || '（没写名字）'}」，可这张图没登记。先画一个占位方块`);
          c.fillStyle = '#e0e';
          c.fillRect((-(it.w ?? SIZE) * k) / 2, (-(it.h ?? SIZE) * k) / 2, (it.w ?? SIZE) * k, (it.h ?? SIZE) * k);
          break;
        }
        const cols = Math.max(1, src.cols ?? 1);
        const rows = Math.max(1, src.rows ?? 1);
        const cell = frameSize(src);
        const frame = it.frame ?? 0;
        const sx = (frame % cols) * cell.w;
        const sy = (Math.floor(frame / cols) % rows) * cell.h;
        const w = (it.w ?? cell.w) * k;
        const h = (it.h ?? cell.h) * k;
        c.drawImage(src.img, sx, sy, cell.w, cell.h, -w / 2, -h / 2, w, h);
        break;
      }
      case 'mesh':
        // 网格是 3D 的东西，这里画不了：画一个带对角线的方块占位
        warn('mesh', '画面里有网格（3D）。Canvas 2D 画不了，先画占位方块；3D 要挂 3D 的后端');
        c.fillStyle = '#ccc';
        c.strokeStyle = '#888';
        c.lineWidth = 1;
        c.fillRect(-8, -8, 16, 16);
        c.beginPath();
        c.moveTo(-8, -8);
        c.lineTo(8, 8);
        c.moveTo(8, -8);
        c.lineTo(-8, 8);
        c.stroke();
        break;
    }
    c.restore();
  };

  return {
    name: 'canvas2d',
    add: (name, src) => void sprites.set(name, src),
    names: () => [...sprites.keys()],
    begin: (cam) => {
      skip = false;
      if (ctx === null) return;
      if (cam.mode === 'persp') {
        skip = true;
        warn('persp', '相机是透视的（3D）。Canvas 2D 后端画不了，这一帧不画；3D 要挂 3D 的后端');
        return;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = !opts.pixel;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (opts.background) {
        ctx.fillStyle = opts.background;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    },
    draw: (items, cam) => {
      if (ctx === null || skip || cam.mode === 'persp') return;
      // 正交相机：画面的中心对着 cam (x, y)，放大 zoom 倍。和骨架的 worldToScreen 是同一个算法
      ctx.setTransform(cam.zoom, 0, 0, cam.zoom, cam.w / 2 - cam.x * cam.zoom, cam.h / 2 - cam.y * cam.zoom);
      try {
        for (const it of items) drawItem(it);
      } catch (err) {
        const m = (err as { message?: unknown } | null)?.message;
        warn('crash', `画这一帧出错：${typeof m === 'string' ? m : String(err)}`);
      }
    },
    end: () => {
      if (ctx === null) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}
