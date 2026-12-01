import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Data, DrawItem, World } from '../../../../core/src/index.ts';
import type { UIOptions, UINode } from '../src/index.ts';
import { createWorld } from '../../../../tests/helpers.ts';
import { createUI, fillText, measure, textWidth } from '../src/index.ts';

/** 设计尺寸 480×640 的界面。投影从 world.vars 里取：得分、血量、活没活 */
function setup(uiOpts: Partial<UIOptions> = {}): { w: World; ui: ReturnType<typeof createUI> } {
  const w = createWorld();
  const ui = createUI({
    design: { w: 480, h: 640 },
    project: (world): Data => ({ score: world.vars.score ?? 0, hp: world.vars.hp ?? 100, hpMax: 100, alive: world.vars.alive ?? true }),
    ...uiOpts,
  });
  assert.equal(w.use(ui), true);
  return { w, ui };
}

const at = (items: DrawItem[], i: number): DrawItem => items[i] as DrawItem;
const box = (extra: Partial<UINode> = {}): UINode => ({ kind: 'box', w: 10, h: 10, fill: '#088', ...extra });

test('锚点：自己的哪个点对在 (x, y)', () => {
  const { ui } = setup({ hud: { id: 'b', x: 100, y: 50, anchor: 'cc', w: 10, h: 20, fill: '#f00' } });
  let [it] = ui.items(createWorld());
  assert.deepEqual([it?.x, it?.y], [100, 50], '中心对在 (100, 50)');
  assert.equal(ui.hit(100, 50), 'b');
  assert.equal(ui.hit(95, 60), 'b', '左下角 95、60：正好在边上，算点到');
  assert.equal(ui.hit(94.9, 60), undefined);
  const tl = setup({ hud: { id: 'b', x: 100, y: 50, w: 10, h: 20, fill: '#f00' } });
  [it] = tl.ui.items(tl.w);
  assert.deepEqual([it?.x, it?.y], [105, 60], '不写锚点：左上角对在 (100, 50)，中心点是 (105, 60)');
  const br = setup({ hud: { id: 'b', x: 480, y: 640, anchor: 'br', w: 10, h: 20, fill: '#f00' } });
  [it] = br.ui.items(br.w);
  assert.deepEqual([it?.x, it?.y], [475, 630], '右下角贴着画面右下角');
});

test('排列：row 横着排、col 竖着排；间隔、留白、对齐', () => {
  const { w, ui } = setup({ hud: { kind: 'row', x: 20, y: 30, gap: 5, pad: 2, kids: [box(), box(), box()] } });
  const items = ui.items(w);
  assert.deepEqual(
    items.map((i) => [i.x, i.y]),
    [
      [27, 37],
      [42, 37],
      [57, 37],
    ],
    '三个方块从 (22, 32) 起一个隔一个；排位置的 row 自己不画',
  );
  assert.deepEqual(measure({ kind: 'row', gap: 5, pad: 2, kids: [box(), box(), box()] }, {}), { w: 44, h: 14 });
  const mid = setup({ hud: { kind: 'row', x: 0, y: 100, w: 100, h: 20, gap: 10, kids: [box(), box()] } });
  assert.deepEqual(
    mid.ui.items(mid.w).map((i) => i.x),
    [40, 60],
    '在自己框里居中：两个方块加间隔一共 30，两边各留 35',
  );
  const col = setup({ hud: { kind: 'col', x: 0, y: 0, w: 50, h: 60, gap: 10, align: 'end', kids: [box(), box()] } });
  assert.deepEqual(
    col.ui.items(col.w).map((i) => [i.x, i.y]),
    [
      [25, 35],
      [25, 55],
    ],
    '竖着排靠底：两个方块加间隔 30，从 30 起；横向居中',
  );
});

test('嵌套：面板留白，里面的按钮按文字自动定大小', () => {
  const { w, ui } = setup({
    hud: { x: 40, y: 60, w: 200, h: 100, pad: 10, fill: '#224', kids: [{ id: 'go', kind: 'button', x: 10, y: 20, text: '开始' }] },
  });
  const items = ui.items(w);
  assert.equal(items.length, 3, '面板一个方框，按钮一个方框加一行字');
  assert.deepEqual([at(items, 0).x, at(items, 0).y], [140, 110], '面板的中心');
  const btn = at(items, 1);
  assert.deepEqual([btn.x, btn.y], [40 + 10 + 10 + btn.w! / 2, 60 + 10 + 20 + btn.h! / 2]);
  assert.equal(btn.r, 8, '按钮默认圆角');
  assert.equal(at(items, 2).text, '开始');
  assert.equal(at(items, 2).fill, '#fff', '按钮上的字默认白色');
  assert.equal(ui.hit(70, 100), 'go');
  assert.equal(ui.hit(240, 160), undefined, '面板看得见但没名字：挡住下面的，自己又不被点中');
});

test('投影：{名字} 换成数；没变的帧不重画清单', () => {
  const { w, ui } = setup({ hud: { kind: 'text', x: 10, y: 10, text: '得分 {score}', size: 20 } });
  const a = ui.items(w);
  assert.equal(at(a, 0).text, '得分 0');
  assert.equal(ui.items(w), a, '投影没变：还是同一份');
  w.vars.score = 7;
  const b = ui.items(w);
  assert.notEqual(b, a);
  assert.equal(at(b, 0).text, '得分 7');
  assert.equal(fillText('你好 {名字}', {}), '你好 {名字}', '投影里没有的名字原样留着');
  assert.equal(textWidth('得分', 10), 20);
  assert.equal(textWidth('ab', 10), 11);
});

test('适配：按设计尺寸排，再等比缩放、居中到实际画面', () => {
  const { w, ui } = setup({ hud: { id: 'b', anchor: 'cc', x: 240, y: 320, w: 10, h: 10, fill: '#f00' } });
  w.camera.w = 960; // 更宽的屏：不放大，左右居中
  let [it] = ui.items(w);
  assert.deepEqual([it?.x, it?.y], [480, 320]);
  assert.equal(ui.hit(480, 320), 'b');
  w.camera.w = 240; // 小屏：缩一半
  w.camera.h = 320;
  [it] = ui.items(w);
  assert.deepEqual([it?.x, it?.y, it?.w], [120, 160, 5]);
  assert.equal(ui.hit(120, 160), 'b');
  assert.equal(ui.hit(123, 160), undefined, '缩过了，点击范围也跟着缩：半宽只有 2.5');
});

test('条：按比例画多满；越界夹住；不是数就不画', () => {
  const { w, ui } = setup({ hud: { kind: 'bar', x: 10, y: 10, of: 'hp', max: 'hpMax' } });
  let items = ui.items(w);
  assert.equal(items.length, 2);
  assert.equal(at(items, 1).w, 100, '100 / 100');
  w.vars.hp = 70;
  items = ui.items(w);
  assert.equal(at(items, 1).w, 70);
  assert.equal(at(items, 1).x, 10 + 35, '从左往右填');
  w.vars.hp = 150;
  assert.equal(at(ui.items(w), 1).w, 100, '超了夹在满');
  w.vars.hp = -5;
  assert.equal(ui.items(w).length, 1, '负数不画');
  w.vars.hp = 'abc';
  assert.equal(ui.items(w).length, 1, '不是数不画');
});

test('遮罩挡住下面的按钮；看不见的容器不挡', () => {
  const { w, ui } = setup({
    hud: { id: 'under', anchor: 'cc', x: 240, y: 320, w: 100, h: 50, fill: '#333' },
    pages: {
      menu: {
        kids: [
          { fill: 'rgba(0,0,0,0.6)', w: 480, h: 640 },
          { id: 'start', kind: 'button', anchor: 'cc', x: 240, y: 300, text: '开始' },
          { kids: [{ id: 'opt', kind: 'button', anchor: 'cc', x: 240, y: 500, text: '选项' }] },
        ],
      },
    },
    followFlow: false,
  });
  ui.items(w);
  assert.equal(ui.hit(240, 320), 'under', '没盖页面：点到底下的');
  ui.show('menu');
  ui.items(w);
  assert.equal(ui.hit(195, 340), undefined, '遮罩盖着：挡住底下的，自己没名字');
  assert.equal(ui.hit(240, 320), 'start', '按钮的下边缘也算点到');
  assert.equal(ui.hit(240, 300), 'start', '遮罩上面的按钮照点');
  assert.equal(ui.hit(240, 500), 'opt', '没颜色的容器不挡');
  assert.equal(ui.hit(240, 630), undefined, '遮罩上哪都没有名字的地方');
});

test('显示条件、按下态', () => {
  const { w, ui } = setup({
    hud: {
      kids: [
        { id: 'tip', kind: 'text', x: 10, y: 10, text: '提示', show: 'alive' },
        { id: 'btn', kind: 'button', x: 10, y: 100, text: '按我', kids: [{ kind: 'text', x: 0, y: 0, text: '孩子' }] },
      ],
    },
  });
  assert.ok(ui.items(w).some((i) => i.text === '提示'));
  w.vars.alive = false;
  assert.ok(!ui.items(w).some((i) => i.text === '提示'), '条件为假：不画');
  assert.equal(ui.hit(14, 16), undefined, '也不挡、点不到');
  w.vars.alive = true;
  ui.pressed = 'btn';
  const items = ui.items(w);
  assert.equal(at(items, 1).alpha, 0.65, '按着的按钮画得淡一点');
  assert.equal(at(items, 2).alpha, 0.65);
});

test('页面跟着流程走：阶段名就是页面名', () => {
  const { w, ui } = setup({
    pages: {
      menu: { kids: [{ id: 'start', kind: 'button', anchor: 'cc', x: 240, y: 320, text: '开始' }] },
      result: { kids: [{ id: 'again', kind: 'button', anchor: 'cc', x: 240, y: 320, text: '再来' }] },
    },
  });
  w.setFlow({ initial: 'menu', states: { menu: { on: { start: 'play' } }, play: {}, result: {} } });
  assert.deepEqual(ui.items(w).map((i) => i.text).filter(Boolean), ['开始']);
  assert.equal(ui.page, 'menu');
  assert.equal(w.flow?.go('play'), true);
  assert.deepEqual(ui.items(w), [], '玩的时候没有同名页面：什么都不盖');
  w.flow?.go('result');
  assert.deepEqual(ui.items(w).map((i) => i.text).filter(Boolean), ['再来']);
  ui.followFlow = false; // 从这一刻起自己控制：当前这页保持，不再跟流程走
  assert.deepEqual(ui.items(w).map((i) => i.text).filter(Boolean), ['再来']);
  ui.show('menu');
  assert.deepEqual(ui.items(w).map((i) => i.text).filter(Boolean), ['开始']);
  ui.hide();
  assert.deepEqual(ui.items(w), []);
  assert.equal(w.events.defined('ui'), true, '点界面元素的输入事件，模块登记好了');
});

test('挂上就把叠层接好，卸掉就撤；Canvas 2D 后端画得出来', () => {
  const w = createWorld();
  const ui = createUI({ design: { w: 480, h: 640 }, project: () => ({}), hud: { id: 'b', kind: 'button', x: 10, y: 10, text: '走' } });
  assert.equal(w.overlay, null, '还没挂模块时没有叠层');
  w.use(ui);
  assert.ok(w.overlay, '挂上：叠层接好了');
  const calls: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (_t, k) => (typeof k === 'string' ? (...a: unknown[]) => void calls.push(`${k}(${a.join(',')})`) : undefined),
    set: () => true,
  }) as unknown as Canvas2D;
  w.backend = {
    name: 'fake',
    begin: () => {},
    draw: (items) => void items.forEach((i) => (i.kind === 'text' ? ctx.fillText(i.text ?? '', 0, 0) : ctx.fillRect(0, 0, 0, 0))),
    end: () => {},
  };
  w.view = () => [];
  w.render();
  assert.deepEqual(calls, ['fillRect(0,0,0,0)', 'fillText(走,0,0)']);
  w.unload('ui');
  assert.equal(w.overlay, null, '卸掉：叠层撤了');
  w.render();
  assert.equal(calls.length, 2, '没有叠层：不再画界面');
});
