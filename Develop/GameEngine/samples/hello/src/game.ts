// 样例「点点方块」：一局游戏的全部逻辑，不碰浏览器。自测在 Node 里跑的就是这个文件。
// 玩法：方块往下掉，掉地之前点掉它。点满 10 个过关，漏 3 个就输。
// 它把这一批的东西全用上了：模块（帧动画、界面）、规则、流程、计时器、表现提示、画面函数。
// 分层：这里只有「规则是数据」和两小段帧处理代码；画面是状态的影子（scene 函数）；浏览器壳在 main.ts。
import type { DrawItem, InputRecord, Module, World } from '../../../core/src/index.ts';
import { createWorld } from '../../../core/src/index.ts';
import { createAnim } from '../../../modules/fx/anim/src/index.ts';
import { createUI } from '../../../modules/ui/kit/src/index.ts';
import type { UIModule } from '../../../modules/ui/kit/src/index.ts';

/** 数值表：改手感只改这里 */
export const CFG = { w: 480, h: 640, ground: 620, every: 0.9, speed: 90, size: 36, lives: 3, goal: 10 };
/** 爆炸特效持续多少秒 */
const POP = 0.3;

/** 连续的规律写代码：下落、特效淡出 */
const mover: Module = {
  name: 'mover',
  setup: (world) => {
    world.entities.define('pos', { x: 'number', y: 'number' });
    world.entities.define('vel', { vy: 'number' });
    world.entities.define('fx', { kind: 'string', t: 'number' });
    world.update((w, dt) => {
      for (const id of w.entities.query('pos', 'vel')) {
        const p = w.entities.get(id, 'pos');
        const v = w.entities.get(id, 'vel');
        if (p === undefined || v === undefined) continue;
        p.y = Number(p.y) + Number(v.vy) * dt;
        if (p.y > Number(w.cfg.ground)) {
          w.entities.destroy(id);
          w.events.emit('miss', { id }); // 这一步标死的对象还读得到数据，规则里 scope 用得了
        }
      }
      for (const id of w.entities.query('fx')) {
        const f = w.entities.get(id, 'fx');
        if (f === undefined) continue;
        f.t = Number(f.t) - dt;
        if (f.t <= 0) w.entities.destroy(id);
      }
    });
  },
};

const rules = [
  // 隔一阵掉一个方块，横着的位置随机
  { id: 'wave_spawn', on: 'wave', do: [{ spawn: { pos: { x: { rand: [18, { sub: [{ cfg: 'w' }, 18] }] }, y: -20 }, vel: { vy: { cfg: 'speed' } }, tags: ['blob'], anim: { clip: 'blink', frame: 0, t: 0 } } }] },
  // 点了一下，点到了东西：发 hit
  { id: 'tap_hits', on: 'pointer', if: { and: [{ eq: [{ event: 'phase' }, 'down'] }, { gt: [{ event: 'pick' }, 0] }] }, do: [{ emit: ['hit', { id: { event: 'pick' } }] }] },
  // 点中方块：它没了，原地炸一下，记一分
  {
    id: 'hit_pops',
    on: 'hit',
    scope: 'id',
    if: { tag: 'blob' },
    do: [
      { destroy: [{ self: [] }] },
      { spawn: { pos: { x: { self: ['pos', 'x'] }, y: { self: ['pos', 'y'] } }, fx: { kind: 'pop', t: POP } } },
      { cue: ['fx_pop', { x: { self: ['pos', 'x'] }, y: { self: ['pos', 'y'] } }] },
      { inc: [{ var: 'score' }, 1] },
      { emit: ['scored'] },
    ],
  },
  // 漏掉一个：少一条命；命没了就结算
  { id: 'miss_costs', on: 'miss', scope: 'id', if: { tag: 'blob' }, do: [{ dec: [{ var: 'lives' }, 1] }] },
  { id: 'no_lives', on: 'miss', if: { lte: [{ var: 'lives' }, 0] }, do: [{ set: [{ var: 'won' }, false] }, { goto: 'result' }] },
  // 分够了：结算
  { id: 'enough', on: 'scored', if: { gte: [{ var: 'score' }, { cfg: 'goal' }] }, do: [{ set: [{ var: 'won' }, true] }, { goto: 'result' }] },
  // 界面按钮：点一下先变成输入，再走规则
  { id: 'tap_start', on: 'ui', if: { and: [{ eq: [{ event: 'el' }, 'start'] }, { eq: [{ event: 'phase' }, 'down'] }] }, do: [{ goto: 'play' }] },
  { id: 'tap_again', on: 'ui', if: { and: [{ eq: [{ event: 'el' }, 'again'] }, { eq: [{ event: 'phase' }, 'down'] }] }, do: [{ goto: 'play' }] },
];

const ink = '#cfd8dc';

/** 清场：把场上没掉完的方块和特效都收掉。不然进了结算页它们还在落地、还在扣命 */
const clear = (w: World): void => {
  for (const id of w.entities.query('pos')) w.entities.destroy(id);
};

export function createGame(): { world: World; ui: UIModule } {
  const world = createWorld({ cfg: CFG });
  world.events.define('wave', { fields: ['timer'] });
  world.events.define('hit', { fields: ['id'] });
  world.events.define('miss', { fields: ['id'] });
  world.events.define('scored');
  world.events.define('fx_pop', { cue: true, fields: ['x', 'y'] });

  const ui = createUI({
    design: { w: CFG.w, h: CFG.h },
    project: (w) => ({
      score: w.vars.score ?? 0,
      lives: w.vars.lives ?? CFG.lives,
      maxLives: CFG.lives,
      goal: CFG.goal,
      won: Boolean(w.vars.won),
      lost: w.vars.won !== undefined && !w.vars.won,
      playing: w.flow?.state === 'play',
    }),
    // 玩的时候才有的一层：得分和命
    hud: {
      show: 'playing',
      kids: [
        { kind: 'text', x: 20, y: 20, text: '得分 {score} / {goal}', size: 22, color: '#fff', align: 'start' },
        { kind: 'bar', anchor: 'tr', x: 460, y: 30, w: 110, h: 14, of: 'lives', max: 'maxLives', color: '#ef5350' },
      ],
    },
    pages: {
      menu: {
        kids: [
          { fill: 'rgba(10,14,20,0.8)', w: CFG.w, h: CFG.h },
          { kind: 'text', anchor: 'cc', x: 240, y: 210, text: '点点方块', size: 52, color: '#ffd54a' },
          { kind: 'text', anchor: 'cc', x: 240, y: 280, text: '方块掉下来之前点掉它', size: 19, color: ink },
          { kind: 'text', anchor: 'cc', x: 240, y: 312, text: '点满 {goal} 个过关，漏掉 {maxLives} 个就输', size: 19, color: ink },
          { id: 'start', kind: 'button', anchor: 'cc', x: 240, y: 430, text: '开始', size: 24 },
        ],
      },
      result: {
        kids: [
          { fill: 'rgba(10,14,20,0.8)', w: CFG.w, h: CFG.h },
          { kind: 'text', anchor: 'cc', x: 240, y: 230, text: '过关！', size: 48, color: '#7ce38b', show: 'won' },
          { kind: 'text', anchor: 'cc', x: 240, y: 230, text: '没命了', size: 48, color: '#ef9a9a', show: 'lost' },
          { kind: 'text', anchor: 'cc', x: 240, y: 300, text: '这一局点了 {score} 个', size: 22, color: '#fff' },
          { id: 'again', kind: 'button', anchor: 'cc', x: 240, y: 430, text: '再来一局', size: 24 },
        ],
      },
    },
  });

  world.use([createAnim({ clips: { blink: { fps: 3, frames: 2, loop: true } } }), ui, mover]);
  const issues = world.rules.load(rules);
  if (issues.length > 0) throw new Error(`样例的规则没过校验：${issues.map((i) => `${i.where} ${i.msg}`).join('；')}`);
  world.setFlow({
    initial: 'menu',
    states: {
      menu: {},
      play: {
        enter: (w) => {
          clear(w);
          w.vars.score = 0;
          w.vars.lives = CFG.lives;
          w.vars.spawner = w.timers.every(Number(w.cfg.every), 'wave');
        },
        exit: (w) => void w.timers.cancel(Number(w.vars.spawner)),
      },
      result: { enter: clear },
    },
  });
  world.view = (w) => scene(w);
  return { world, ui };
}

/** 画面：从状态里收出这一帧要画的东西。只读，不改 */
export function scene(world: World): DrawItem[] {
  const items: DrawItem[] = [
    { id: 0, kind: 'rect', layer: -10, x: CFG.w / 2, y: CFG.h / 2, w: CFG.w, h: CFG.h, fill: '#1b2430' },
    { id: 0, kind: 'rect', layer: -5, x: CFG.w / 2, y: 630, w: CFG.w, h: 20, fill: '#37474f' }, // 地面
  ];
  const s = CFG.size;
  for (const id of world.entities.query('pos', 'anim')) {
    const p = world.entities.get(id, 'pos');
    const a = world.entities.get(id, 'anim');
    if (p === undefined || a === undefined) continue;
    items.push({ id, kind: 'sprite', layer: 5, x: Number(p.x), y: Number(p.y), w: s, h: s, asset: 'blob', frame: Number(a.frame) });
  }
  for (const id of world.entities.query('pos', 'fx')) {
    const p = world.entities.get(id, 'pos');
    const f = world.entities.get(id, 'fx');
    if (p === undefined || f === undefined) continue;
    const k = Math.max(0, Number(f.t) / POP); // 从 1 淡到 0
    items.push({ id: 0, kind: 'circle', layer: 8, x: Number(p.x), y: Number(p.y), r: s / 2 + (1 - k) * 26, stroke: '#ffd54a', alpha: k });
  }
  return items;
}

/** 假装有人点了屏幕上的某处：世界坐标 (wx, wy)。测试和无头浏览器都用它来喂输入 */
export const tap = (world: World, wx: number, wy: number): InputRecord[] => [{ name: 'pointer', data: { x: wx, y: wy, phase: 'down', pick: world.pick(wx, wy) } }];
