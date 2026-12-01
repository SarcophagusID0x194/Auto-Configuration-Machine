// 允许：定时器 系统时间
// 浏览器输入驱动：把鼠标、触摸、键盘翻译成输入记录，还有浏览器里的帧循环。
// 铁律：输入不当场塞给世界。先攒着，主循环每一帧 poll() 取走，交给 world.tick(秒数, 输入)。
// 这样每个输入都记在确定的哪一步，重放才对得上。
// 真实时间只用来决定「这一帧走几步」，不进逻辑：逻辑只认固定步长。
import type { InputRecord, World } from '../../../../core/src/index.ts';

/** 界面套件身上驱动要用的两样 */
export interface HitTest {
  hit(sx: number, sy: number): string | undefined;
  pressed: string | null;
}

export interface InputOptions {
  /** 界面：先问它。点中了界面元素，就发 ui 输入，不往场景发 */
  ui?: HitTest;
  /** 收不收鼠标移动。默认不收（小游戏大多用不上，收了输入记录会很密） */
  trackMove?: boolean;
  /** 一帧里移动了好几次，只留最后一次。默认真 */
  throttleMove?: boolean;
  /** 键盘事件监听在哪。默认 window */
  keys?: WindowLike;
}

export interface InputDriver {
  /** 取走这一帧攒下的输入 */
  poll(): InputRecord[];
  /** 拆掉全部监听 */
  detach(): void;
}

export function attachInput(canvas: CanvasLike, world: World, opts: InputOptions = {}): InputDriver {
  const pending: InputRecord[] = [];
  let lastMove = -1; // 队里最后一个「移动」记录的位置：下一个移动顶掉它
  let holding: 'ui' | 'world' | null = null; // 这一下按在界面上还是场景里
  let held: string | null = null; // 按着哪个界面元素
  let lastP = { sx: 0, sy: 0 }; // 指针最后在画布的哪里：失去焦点时补一个松开用
  const down = new Set<string>(); // 按着哪些键
  const live: [EventTargetLike, string, (e: never) => void][] = [];
  const listen = <T>(target: EventTargetLike, type: string, fn: (e: T) => void): void => {
    const h = fn as (e: never) => void;
    target.addEventListener(type, h);
    live.push([target, type, h]);
  };
  const push = (r: InputRecord): void => {
    pending.push(r);
  };

  // 画布在页面上的位置和它内部的像素不是一回事（画布可以比显示尺寸大）：换算成画布像素
  const point = (e: PointerEventLike): { sx: number; sy: number } => {
    const r = canvas.getBoundingClientRect();
    return { sx: (e.clientX - r.left) * (canvas.width / (r.width || 1)), sy: (e.clientY - r.top) * (canvas.height / (r.height || 1)) };
  };
  const pointerAt = (sx: number, sy: number, phase: 'down' | 'move' | 'up'): void => {
    lastP = { sx, sy };
    const p = world.screenToWorld(sx, sy);
    push({ name: 'pointer', data: { x: p.x, y: p.y, phase, pick: world.pickScreen(sx, sy) } });
  };
  const worldPointer = (e: PointerEventLike, phase: 'down' | 'move' | 'up'): void => {
    const { sx, sy } = point(e);
    pointerAt(sx, sy, phase);
  };
  const releaseUi = (): void => {
    if (held !== null) push({ name: 'ui', data: { el: held, phase: 'up' } });
    held = null;
    if (opts.ui) opts.ui.pressed = null;
  };

  listen<PointerEventLike>(canvas, 'pointerdown', (e) => {
    e.preventDefault();
    const { sx, sy } = point(e);
    const el = opts.ui?.hit(sx, sy);
    if (el !== undefined) {
      holding = 'ui';
      held = el;
      if (opts.ui) opts.ui.pressed = el;
      push({ name: 'ui', data: { el, phase: 'down' } });
    } else {
      holding = 'world';
      worldPointer(e, 'down');
    }
  });
  listen<PointerEventLike>(canvas, 'pointermove', (e) => {
    if (!opts.trackMove && holding !== 'world') return; // 默认只在场景里按着拖动时才收移动
    worldPointer(e, 'move');
    if (opts.throttleMove !== false) {
      // 上一个移动还在队尾（它后面没来别的输入）：顶掉它，一帧里留最后一次就够
      if (lastMove >= 0 && lastMove === pending.length - 2) pending.splice(lastMove, 1);
      lastMove = pending.length - 1;
    }
  });
  const up = (e: PointerEventLike): void => {
    if (holding === 'ui') releaseUi();
    else if (holding === 'world') worldPointer(e, 'up');
    holding = null;
  };
  listen<PointerEventLike>(canvas, 'pointerup', up);
  listen<PointerEventLike>(canvas, 'pointercancel', up);
  listen<PointerEventLike>(canvas, 'contextmenu', (e) => void e.preventDefault()); // 右键不弹菜单

  const keys: EventTargetLike = opts.keys ?? window;
  const key = (code: string, phase: 'down' | 'up'): void => void push({ name: 'key', data: { code, phase } });
  listen<KeyEventLike>(keys, 'keydown', (e) => {
    if (e.repeat) return; // 按住不放系统会连发，只要第一次
    e.preventDefault();
    down.add(e.code);
    key(e.code, 'down');
  });
  listen<KeyEventLike>(keys, 'keyup', (e) => {
    down.delete(e.code);
    key(e.code, 'up');
  });
  // 窗口失去焦点：按着的键和指针全松开，不然切回来它们还「按着」
  listen(keys, 'blur', () => {
    for (const code of down) key(code, 'up');
    down.clear();
    if (holding === 'ui') releaseUi();
    else if (holding === 'world') pointerAt(lastP.sx, lastP.sy, 'up');
    holding = null;
  });

  return {
    poll: (): InputRecord[] => {
      lastMove = -1;
      return pending.splice(0, pending.length);
    },
    detach: (): void => {
      for (const [t, type, fn] of live) t.removeEventListener(type, fn);
      live.length = 0;
    },
  };
}

export interface Loop {
  /** 停掉帧循环 */
  stop(): void;
  /** 走过了几帧 */
  readonly frames: number;
}

/** 帧循环靠的两样浏览器能力：现在几点、下一帧叫我。换成假的就能在自测里手动走帧 */
export interface FrameHost {
  now(): number;
  request(fn: (time: number) => void): number;
  cancel(id: number): void;
}

const browserHost: FrameHost = {
  now: () => performance.now(),
  request: (fn) => requestAnimationFrame(fn),
  cancel: (id) => cancelAnimationFrame(id),
};

/** 浏览器里的帧循环：每一帧取走输入 → 按真实时间走零到几步 → 画一帧。 */
export function startLoop(world: World, driver: InputDriver, draw: (world: World) => void = (w) => void w.render(), host: FrameHost = browserHost): Loop {
  let last = host.now();
  let frames = 0;
  let raf = 0;
  let running = true;
  const frame = (now: number): void => {
    if (!running) return;
    // 一帧最多当 0.25 秒：切出去再切回来，不连着狂追
    const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    world.tick(dt, driver.poll());
    draw(world);
    frames++;
    raf = host.request(frame);
  };
  raf = host.request(frame);
  return {
    get frames() {
      return frames;
    },
    stop: (): void => {
      running = false;
      host.cancel(raf);
    },
  };
}

interface EventTargetLike {
  addEventListener(type: string, fn: (e: never) => void): void;
  removeEventListener(type: string, fn: (e: never) => void): void;
}
