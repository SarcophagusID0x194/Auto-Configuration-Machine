import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DrawItem, World } from '../../../core/src/index.ts';
import { errors } from '../../../tests/helpers.ts';
import { CFG, createGame, scene, tap } from '../src/game.ts';
import type { UIModule } from '../../../modules/ui/kit/src/index.ts';

/** 开一局，挂一个假后端：画面函数才会真的收清单，拾取才点得到 */
function boot(): { world: World; ui: UIModule } {
  const { world, ui } = createGame();
  world.backend = { name: 'fake', begin: () => {}, draw: () => {}, end: () => {} };
  world.step();
  return { world, ui };
}
const press = (world: World, el: string): void => void world.step([{ name: 'ui', data: { el, phase: 'down' } }]);
const run = (world: World, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds / world.time.dt); i++) world.step();
};
const blobs = (world: World): number[] => world.entities.query('pos', 'anim');

test('开局在菜单；点开始就进游戏，方块一个一个掉下来', () => {
  const { world } = boot();
  assert.equal(world.flow?.state, 'menu');
  run(world, 3);
  assert.equal(blobs(world).length, 0, '菜单里不掉');
  press(world, 'start');
  assert.equal(world.flow?.state, 'play');
  assert.equal(world.vars.lives, 3);
  run(world, 0.8);
  assert.equal(blobs(world).length, 0, '0.9 秒才掉第一个');
  run(world, 0.2);
  assert.equal(blobs(world).length, 1);
  assert.ok(Number(world.entities.get(blobs(world)[0] as number, 'pos')?.y) > -20, '在下落');
  assert.deepEqual(errors(world), []);
});

test('点掉一个方块：记一分，原地炸一下；点空地方不算', () => {
  const { world } = boot();
  press(world, 'start');
  run(world, 1.5);
  world.render();
  const id = blobs(world)[0] as number;
  const p = world.entities.get(id, 'pos') as { x: number; y: number };
  world.step(tap(world, p.x, p.y));
  assert.equal(world.vars.score, 1);
  assert.equal(world.entities.alive(id), false);
  assert.equal(world.entities.query('fx').length, 1, '爆炸是个实体：画面照着状态画，不是另起一套');
  const pop = scene(world).find((i) => i.kind === 'circle') as DrawItem;
  assert.ok((pop.alpha as number) > 0.9, '刚开始：几乎不透明（输入在帧处理之前处理，所以当步就淡了一格）');
  run(world, 0.15);
  const mid = scene(world).find((i) => i.kind === 'circle') as DrawItem;
  assert.ok((mid.alpha as number) < 0.6 && (mid.alpha as number) > 0.3, '淡出去一半');
  run(world, 0.2);
  assert.equal(scene(world).some((i) => i.kind === 'circle'), false, '炸完就没了');
  world.step(tap(world, 5, 5));
  assert.equal(world.vars.score, 1, '点空地方不算');
});

test('漏掉方块少一条命；命用完就结算，记成没赢', () => {
  const { world } = boot();
  press(world, 'start');
  // 第一个方块 0.9 秒出，从 -20 落到 620 要 7 秒多：8 秒出头落地；第二个 8.9 秒才落地
  run(world, 8.5);
  assert.equal(world.vars.lives, 2, '漏掉了一个');
  assert.equal(world.flow?.state, 'play');
  run(world, 25);
  assert.equal(world.flow?.state, 'result');
  assert.equal(world.vars.won, false);
  assert.equal(world.vars.lives, 0);
  assert.equal(world.vars.score, 0);
});

test('点满 10 个过关；再来一局从头开始', () => {
  const { world } = boot();
  press(world, 'start');
  for (let n = 0; n < CFG.goal; n++) {
    world.render();
    const id = blobs(world)[0];
    if (id === undefined) {
      world.step();
      n--;
      continue;
    }
    const p = world.entities.get(id, 'pos') as { x: number; y: number };
    world.step(tap(world, p.x, p.y));
  }
  assert.equal(world.vars.score, CFG.goal);
  assert.equal(world.flow?.state, 'result');
  assert.equal(world.vars.won, true);
  assert.equal(world.vars.lives, CFG.lives, '一个没漏');
  run(world, 5);
  assert.equal(blobs(world).length, 0, '结算页不掉新的');
  press(world, 'again');
  assert.equal(world.flow?.state, 'play');
  assert.equal(world.vars.score, 0);
  assert.equal(world.vars.lives, CFG.lives);
  run(world, 1);
  assert.equal(blobs(world).length, 1, '又开始掉了');
  assert.deepEqual(errors(world), [], '一整局下来，日志里一条错都没有');
});

test('界面：菜单有开始键，玩的时候有得分和命，结算页按输赢换词', () => {
  const { world, ui } = boot();
  const texts = (): (string | undefined)[] => ui.items(world).map((i) => i.text).filter((t) => t !== undefined);
  assert.ok(texts().includes('开始'));
  assert.ok(texts().includes('点满 10 个过关，漏掉 3 个就输'), '投影把数填进文字');
  press(world, 'start');
  assert.deepEqual(texts(), ['得分 0 / 10'], '玩的时候只有得分和命条');
  const bars = ui.items(world).filter((i) => i.kind === 'rect');
  assert.equal(bars.length, 2, '命条：一个底框加一个填充');
  assert.equal(bars[1]?.fill, '#ef5350');
  assert.equal(bars[1]?.w, 110, '满命：填满');
  assert.equal(ui.hit(10, 10), undefined, '玩的时候没有可点的东西：点击都交给场景');
  world.vars.lives = 0;
  world.vars.won = false;
  world.flow?.go('result');
  assert.ok(texts().includes('没命了') && !texts().includes('过关！'));
  world.flow?.go('play');
  world.vars.won = true;
  world.flow?.go('result');
  assert.ok(texts().includes('过关！') && !texts().includes('没命了'));
  assert.equal(ui.hit(240, 430), 'again', '按钮点得到');
});

test('画面函数只读：收一次清单，世界一点没变', () => {
  const { world } = boot();
  press(world, 'start');
  run(world, 3);
  const before = world.snapshot();
  const items = scene(world);
  assert.equal(world.snapshot(), before);
  assert.ok(items.some((i) => i.kind === 'sprite' && i.asset === 'blob'), '方块用的是图集');
  const sprite = items.find((i) => i.kind === 'sprite') as DrawItem;
  assert.ok(sprite.frame === 0 || sprite.frame === 1, '眨眼动画在第 0、1 帧之间');
  assert.equal(items[0]?.fill, '#1b2430', '背景排最前');
});

test('确定的：同一种子、同一串操作，走到哪一步都一样', () => {
  const play = (): string => {
    const { world } = boot();
    world.render();
    press(world, 'start');
    for (let i = 0; i < 400; i++) {
      if (i % 23 === 4) {
        world.render();
        const id = blobs(world)[0];
        if (id !== undefined) {
          const p = world.entities.get(id, 'pos') as { x: number; y: number };
          world.step(tap(world, p.x, p.y));
          continue;
        }
      }
      world.step();
    }
    return world.snapshot();
  };
  assert.equal(play(), play());
  assert.ok(play().length > 80);
});
