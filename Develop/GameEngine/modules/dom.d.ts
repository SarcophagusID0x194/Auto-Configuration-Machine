// 模块库里用到的浏览器类型：手写的最小声明（仓库零 npm 依赖，不装 @types/dom）。
// 只声明用到的成员，名字不用官方的：微信小游戏的画布是同样的用法、不同的类型名，按结构对得上就能用。
// 纯类型，不进游戏（契约检查跳过 .d.ts；擦类型后一行不留）。

/** 能画到画布上的图：图片、离屏画布。只认宽高 */
interface CanvasImageSourceLike {
  width: number;
  height: number;
}

/** 画布的 2D 环境。浏览器的 CanvasRenderingContext2D 和微信小游戏的 2D 环境都是这个用法 */
interface Canvas2D {
  canvas: { width: number; height: number };
  clearRect(x: number, y: number, w: number, h: number): void;
  save(): void;
  restore(): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  scale(x: number, y: number): void;
  translate(x: number, y: number): void;
  rotate(a: number): void;
  globalAlpha: number;
  imageSmoothingEnabled: boolean;
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  closePath(): void;
  rect(x: number, y: number, w: number, h: number): void;
  arc(x: number, y: number, r: number, start: number, end: number): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void;
  fill(): void;
  stroke(): void;
  fillText(text: string, x: number, y: number): void;
  drawImage(img: CanvasImageSourceLike, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void;
}

/** 一块画布。浏览器的 HTMLCanvasElement，或者微信小游戏 wx.createCanvas() 给的 */
interface CanvasLike {
  width: number;
  height: number;
  getContext(kind: '2d'): Canvas2D | null;
  addEventListener(type: string, fn: (e: never) => void, opts?: unknown): void;
  removeEventListener(type: string, fn: (e: never) => void): void;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  focus?(): void;
}

interface PointerEventLike {
  clientX: number;
  clientY: number;
  button: number;
  preventDefault(): void;
}

interface KeyEventLike {
  code: string;
  /** 按住不放时系统会连发，这一位为真 */
  repeat: boolean;
  preventDefault(): void;
}

interface WindowLike {
  /** 回调收什么事件看是哪种事件：键盘是 KeyEventLike，blur 不带东西 */
  addEventListener(type: string, fn: (e: never) => void): void;
  removeEventListener(type: string, fn: (e: never) => void): void;
  devicePixelRatio: number;
}

declare const window: WindowLike;
declare const performance: { now(): number };
declare const requestAnimationFrame: (cb: (time: number) => void) => number;
declare const cancelAnimationFrame: (id: number) => void;
declare const document: {
  getElementById(id: string): unknown;
  createElement(tag: 'canvas'): CanvasLike;
};
