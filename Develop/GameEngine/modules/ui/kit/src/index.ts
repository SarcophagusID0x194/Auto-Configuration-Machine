// 界面套件：画在画布上的小界面。不用网页的界面元素（微信小游戏没有 DOM），所以方框、文字、条、按钮、排位置、判点击都自己做。
// 方向只有一个：状态 → 投影 → 元素树 → 画面清单。界面不直接改状态：点一下先变成输入事件，再走规则。
// 用法：const ui = createUI({...}); world.use(ui);   挂上就把叠层接好了
//       点击先问 ui.hit(屏幕坐标)，命中就发输入 { name: 'ui', data: { el, phase } }
import { canonical } from '../../../../core/src/index.ts';
import type { Data, DrawItem, Module, ViewFn, World } from '../../../../core/src/index.ts';

export type Anchor = 'tl' | 'tc' | 'tr' | 'cl' | 'cc' | 'cr' | 'bl' | 'bc' | 'br';

export interface UINode {
  /** 元素名。按钮必写：点下去，输入里带的就是它 */
  id?: string;
  /** 不写就是 box（方框：可以当容器、面板、遮罩） */
  kind?: 'box' | 'text' | 'bar' | 'button' | 'sprite' | 'row' | 'col';
  /** 相对父元素内容区左上角的位置。自己的哪个点对在这，看 anchor */
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  /** 自己的哪个点对在 (x, y)。不写就是左上角 */
  anchor?: Anchor;
  /** row、col：孩子在主轴上怎么排。text：文字在自己框里怎么对齐（start = 左，end = 右）。不写居中 */
  align?: 'start' | 'center' | 'end';
  /** row、col：孩子之间隔多少像素 */
  gap?: number;
  /** 容器：四周留多少空白，孩子从内容区排起 */
  pad?: number;
  fill?: string;
  stroke?: string;
  /** 圆角半径 */
  r?: number;
  /** 文字。{名字} 取投影里的数 */
  text?: string;
  /** 字号。text 默认 16，button 默认 18 */
  size?: number;
  /** 文字的颜色（text、button） */
  color?: string;
  /** 条：投影里的哪个数是当前值；上限是数字或投影里的另一个数（不写按 100） */
  of?: string;
  max?: string | number;
  asset?: string;
  frame?: number;
  kids?: UINode[];
  /** 投影里的哪个真值控制它显不显示（不写总显示）。假的时候连孩子一起不显示 */
  show?: string;
}

export interface UIOptions {
  /** 设计尺寸：界面按它排，再整体等比缩放、居中到实际画面 */
  design: { w: number; h: number };
  /** 投影：从状态里挑出界面要显示的数 */
  project: (world: World) => Data;
  /** 常显的一层（血量、得分） */
  hud?: UINode;
  /** 一页一棵树：主菜单、结算…… */
  pages?: Record<string, UINode>;
  /** 真：显示哪一页跟着流程阶段走，阶段名就是页面名。默认真；要自己控制就设成假，再用 show、hide */
  followFlow?: boolean;
}

export interface UIModule extends Module {
  /** 这一帧的画面清单（屏幕坐标）。投影没变就还是上一份 */
  items(world: World): DrawItem[];
  /** 屏幕坐标点到了哪个有名字的元素。
   *  从最上面往下找：先碰到的可见元素有名字就返回它；没名字的可见元素（遮罩、纯文字）会挡住下面的，返回 undefined。
   *  没填色没描边的容器看不见，不挡。哪里都没碰到返回 undefined（这一下该交给场景） */
  hit(sx: number, sy: number): string | undefined;
  /** 现在按着哪个元素（按下时它画得不一样） */
  pressed: string | null;
  /** 现在显示哪一页 */
  page: string | null;
  followFlow: boolean;
  show(page: string): void;
  hide(): void;
}

/** 排好的一个元素：在设计尺寸里的位置和大小 */
interface Placed {
  n: UINode;
  x: number;
  y: number;
  w: number;
  h: number;
}

const ANCHOR: Record<Anchor, [number, number]> = {
  tl: [0, 0], tc: [0.5, 0], tr: [1, 0], cl: [0, 0.5], cc: [0.5, 0.5], cr: [1, 0.5], bl: [0, 1], bc: [0.5, 1], br: [1, 1],
};
const isRow = (n: UINode): boolean => n.kind === 'row' || n.kind === 'col';
/** 没写 kind 的就是 box */
const isBox = (n: UINode): boolean => isRow(n) || n.kind === undefined || n.kind === 'box';

/** 文字里的 {名字} 换成投影里的数。投影里没有的名字原样留着 */
export const fillText = (text: string, data: Data): string => text.replace(/\{([^{}]+)\}/g, (m, k: string) => (k in data ? String(data[k]) : m));

/** 文字大概多宽：汉字和全角按一个字号，别的按 0.55 个。排位置够用；要精确就自己写 w */
export function textWidth(text: string, size: number): number {
  let n = 0;
  for (const ch of text) n += (ch.codePointAt(0) ?? 0) > 0x2e7f ? size : size * 0.55;
  return n;
}

const shown = (n: UINode, data: Data): boolean => n.show === undefined || Boolean(data[n.show]);
/** 看得见吗：文字、按钮、条、图总是看得见；方框和排列容器要写了颜色才看得见 */
const seen = (n: UINode): boolean => !isBox(n) || n.fill !== undefined || n.stroke !== undefined;

/** 一个元素多大：自己写了就用，没写的按内容估 */
export function measure(n: UINode, data: Data): { w: number; h: number } {
  let w = n.w;
  let h = n.h;
  if (w !== undefined && h !== undefined) return { w, h };
  const pad = (n.pad ?? 0) * 2;
  if (n.kind === 'text') {
    w ??= Math.ceil(textWidth(fillText(n.text ?? '', data), n.size ?? 16)) + 4;
    h ??= Math.ceil((n.size ?? 16) * 1.3);
  } else if (n.kind === 'button') {
    w ??= Math.ceil(textWidth(fillText(n.text ?? '', data), n.size ?? 18)) + 32;
    h ??= Math.ceil((n.size ?? 18) * 1.3) + 16;
  } else if (n.kind === 'bar') {
    w ??= 100;
    h ??= 10;
  } else if (n.kind === 'sprite') {
    w ??= 32;
    h ??= 32;
  } else {
    const kids = (n.kids ?? []).filter((k) => shown(k, data));
    if (isRow(n)) {
      const sizes = kids.map((k) => measure(k, data));
      const main = sizes.reduce((s, k) => s + (n.kind === 'row' ? k.w : k.h), 0) + (n.gap ?? 0) * Math.max(0, kids.length - 1);
      const cross = sizes.reduce((m, k) => Math.max(m, n.kind === 'row' ? k.h : k.w), 0);
      if (n.kind === 'row') {
        w ??= main + pad;
        h ??= cross + pad;
      } else {
        w ??= cross + pad;
        h ??= main + pad;
      }
    } else {
      let rw = 0;
      let rh = 0;
      for (const k of kids) {
        const s = measure(k, data);
        const [fx, fy] = ANCHOR[k.anchor ?? 'tl'];
        rw = Math.max(rw, (k.x ?? 0) + s.w * (1 - fx));
        rh = Math.max(rh, (k.y ?? 0) + s.h * (1 - fy));
      }
      w ??= rw + pad;
      h ??= rh + pad;
    }
  }
  return { w: w as number, h: h as number };
}

/** 把一棵树排开。px、py 是父元素内容区的原点；at 给了就直接用它当左上角（row、col 排孩子用） */
function place(n: UINode, data: Data, px: number, py: number, out: Placed[], at?: [number, number]): void {
  if (!shown(n, data)) return;
  const { w, h } = measure(n, data);
  const [fx, fy] = ANCHOR[n.anchor ?? 'tl'];
  const x = at !== undefined ? at[0] : px + (n.x ?? 0) - w * fx;
  const y = at !== undefined ? at[1] : py + (n.y ?? 0) - h * fy;
  out.push({ n, x, y, w, h });
  const kids = (n.kids ?? []).filter((k) => shown(k, data));
  if (kids.length === 0) return;
  const pad = n.pad ?? 0;
  const cx = x + pad;
  const cy = y + pad;
  if (!isRow(n)) {
    for (const k of kids) place(k, data, cx, cy, out);
    return;
  }
  const horiz = n.kind === 'row';
  const sizes = kids.map((k) => measure(k, data));
  const gap = n.gap ?? 0;
  const used = sizes.reduce((s, k) => s + (horiz ? k.w : k.h), 0) + gap * (kids.length - 1);
  const inner = (horiz ? w : h) - pad * 2;
  let cursor = n.align === 'start' ? 0 : n.align === 'end' ? inner - used : (inner - used) / 2;
  kids.forEach((k, i) => {
    const s = sizes[i] as { w: number; h: number };
    place(k, data, cx, cy, out, horiz ? [cx + cursor, cy + (h - pad * 2 - s.h) / 2] : [cx + (w - pad * 2 - s.w) / 2, cy + cursor]);
    cursor += (horiz ? s.w : s.h) + gap;
  });
}

/** 条画多满：当前值除以上限，夹在 0 到 1。上限可以是数字，也可以是投影里的另一个名字 */
const ratio = (v: unknown, max: string | number | undefined, data: Data): number => {
  const m = Number(typeof max === 'string' ? data[max] : (max ?? 100));
  const c = Number(v);
  return Number.isFinite(c) && m > 0 ? Math.min(1, Math.max(0, c / m)) : 0;
};

export function createUI(opts: UIOptions): UIModule {
  let pressed: string | null = null;
  let page: string | null = null;
  let followFlow = opts.followFlow !== false;
  let cache: DrawItem[] = [];
  let cacheKey = '';
  let fit = { s: 1, ox: 0, oy: 0 };
  const list: Placed[] = [];

  /** 投影变了才重排、重画清单 */
  const refresh = (world: World): DrawItem[] => {
    const cam = world.camera;
    const s = Math.min(cam.w / opts.design.w, cam.h / opts.design.h);
    fit = { s, ox: (cam.w - opts.design.w * s) / 2, oy: (cam.h - opts.design.h * s) / 2 };
    const data = opts.project(world);
    list.length = 0;
    if (opts.hud) place(opts.hud, data, 0, 0, list);
    const tree = page === null ? undefined : opts.pages?.[page];
    if (tree) place(tree, data, 0, 0, list);
    const out: DrawItem[] = [];
    const rect = (p: Placed, x: number, w: number, extra: Partial<DrawItem>): DrawItem =>
      ({ id: 0, kind: 'rect', layer: 0, x: fit.ox + (p.x + x + w / 2) * s, y: fit.oy + (p.y + p.h / 2) * s, w: w * s, h: p.h * s, ...extra }) as DrawItem;
    const label = (p: Placed, n: UINode, text: string, alpha: number): void => {
      const align = n.align ?? 'center';
      const left = align === 'start' ? 0 : align === 'end' ? p.w : p.w / 2;
      out.push({
        id: 0,
        kind: 'text',
        layer: 0,
        x: fit.ox + (p.x + left) * s,
        y: fit.oy + (p.y + p.h / 2) * s,
        text,
        size: (n.size ?? (n.kind === 'button' ? 18 : 16)) * s,
        align: align === 'start' ? 'left' : align === 'end' ? 'right' : 'center',
        fill: n.color ?? (n.kind === 'button' ? '#fff' : '#222'),
        alpha,
      });
    };
    for (const p of list) {
      const n = p.n;
      const alpha = n.id !== undefined && n.id === pressed ? 0.65 : 1;
      if (n.kind === 'text') label(p, n, fillText(n.text ?? '', data), alpha);
      else if (n.kind === 'button') {
        out.push(rect(p, 0, p.w, { fill: n.fill ?? '#4a90d9', stroke: n.stroke, r: n.r ?? 8, alpha }));
        label(p, n, fillText(n.text ?? '', data), alpha);
      } else if (n.kind === 'bar') {
        out.push(rect(p, 0, p.w, { fill: n.fill ?? '#222', stroke: n.stroke ?? '#000', r: n.r }));
        const k = ratio(data[n.of ?? ''], n.max, data);
        if (k > 0) out.push(rect(p, 0, p.w * k, { fill: n.color ?? '#5c5', r: n.r }));
      } else if (n.kind === 'sprite') {
        out.push({ id: 0, kind: 'sprite', layer: 0, x: fit.ox + (p.x + p.w / 2) * s, y: fit.oy + (p.y + p.h / 2) * s, w: p.w * s, h: p.h * s, asset: n.asset, frame: n.frame });
      } else if (n.fill !== undefined || n.stroke !== undefined) {
        // box、row、col：写了颜色才画。没写的只是排位置用的
        out.push(rect(p, 0, p.w, { fill: n.fill, stroke: n.stroke, r: n.r }));
      }
    }
    cacheKey = canonical([cam.w, cam.h, page, pressed, data] as unknown as Data);
    cache = out;
    return out;
  };

  const overlay: ViewFn = (w) => module.items(w);
  const module: UIModule = {
    name: 'ui',
    version: '0.1.0',
    core: '0.3',
    events: { receives: ['ui'] },
    get pressed() {
      return pressed;
    },
    set pressed(v: string | null) {
      pressed = v;
    },
    get page() {
      return page;
    },
    set page(v: string | null) {
      page = v;
    },
    get followFlow() {
      return followFlow;
    },
    set followFlow(v: boolean) {
      followFlow = v;
    },
    show: (name) => void (page = name),
    hide: () => void (page = null),
    hit: (sx, sy) => {
      const x = (sx - fit.ox) / fit.s;
      const y = (sy - fit.oy) / fit.s;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i] as Placed;
        if (!seen(p.n)) continue;
        if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return p.n.id;
      }
      return undefined;
    },
    items: (world) => {
      // 页面跟着流程走：阶段名就是页面名，没有同名页面就什么都不盖
      if (followFlow && world.flow) page = opts.pages?.[world.flow.state] ? world.flow.state : null;
      const data = opts.project(world);
      const key = canonical([world.camera.w, world.camera.h, page, pressed, data] as unknown as Data);
      return key === cacheKey ? cache : refresh(world);
    },
    // 点界面元素的输入事件叫 ui，带元素名和按下还是松开。规则听它
    setup: (world) => {
      world.events.define('ui', { fields: ['el', 'phase'] });
      world.overlay = overlay;
    },
    teardown: (world) => {
      if (world.overlay === overlay) world.overlay = null;
    },
  };
  return module;
}
