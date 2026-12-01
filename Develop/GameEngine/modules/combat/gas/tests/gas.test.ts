import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Data, World } from '../../../../core/src/index.ts';
import { createWorld, errors, tap } from '../../../../tests/helpers.ts';
import { createGAS } from '../src/index.ts';
import type { GasModule, GasOptions } from '../src/index.ts';

const OPTS: GasOptions = {
  attrs: { hp: 100, speed: 10 },
  effects: {
    slow: { duration: 3, mods: [{ attr: 'speed', op: 'mul', value: 0.5, src: 'slow' }], tags: ['state.slowed'] },
    poison: { duration: 4, mods: [{ attr: 'hp', op: 'add', value: -2, src: 'poison' }], period: 1 },
    shield: { duration: 2, mods: [{ attr: 'hp', op: 'override', value: 999, src: 'shield' }] },
    stack: { duration: 2, mods: [{ attr: 'speed', op: 'add', value: 3, src: 'stack' }], stack: { max: 3, policy: 'refresh' } },
  },
  abilities: {
    dash: { cost: { attr: 'speed', value: 4 }, cooldown: 2, cue: 'fx_dash' },
    blink: { cooldown: 1 },
  },
};

function boot(): { w: World; gas: GasModule } {
  const w = createWorld({ step: 0.5 }); // 每步半秒，好算
  const gas = createGAS(OPTS);
  assert.equal(w.use(gas), true);
  return { w, gas };
}
const run = (w: World, steps: number): void => {
  for (let i = 0; i < steps; i++) w.step();
};

test('属性：基础值；加法、乘法、覆盖按固定顺序算；多来源叠加', () => {
  const { w, gas } = boot();
  const a = w.entities.create({ attrs: { base: { speed: 10, hp: 100 }, mods: [
    { attr: 'speed', op: 'add', value: 5, src: 'b' },
    { attr: 'speed', op: 'mul', value: 2, src: 'a' },
    { attr: 'speed', op: 'add', value: 3, src: 'a' },
  ] } });
  assert.equal(gas.attr(w, a, 'speed'), 36, '(10 + 5 + 3) × 2；先加后乘，同来源按名字排，顺序固定');
  assert.equal(gas.attr(w, a, 'hp'), 100);
  assert.equal(gas.attr(w, a, 'missing'), 0, '没这个属性：0');
  assert.equal(gas.attr(w, 999, 'speed'), 10, '不在的对象：用配置的初始值');
  // 覆盖最高优先
  w.entities.add(a, 'attrs', { base: { speed: 10 }, mods: [{ attr: 'speed', op: 'add', value: 5, src: 'a' }, { attr: 'speed', op: 'override', value: 7, src: 'b' }] });
  assert.equal(gas.attr(w, a, 'speed'), 7);
});

test('状态效果：改属性、加标签、到期撤销；纯数据在快照里', () => {
  const { w, gas } = boot();
  const a = w.entities.create({ attrs: { base: { speed: 10, hp: 100 }, mods: [] } });
  assert.equal(gas.apply(w, a, 'slow'), true);
  assert.equal(gas.attr(w, a, 'speed'), 5, '减速一半');
  assert.deepEqual(w.entities.get(a, 'gasTags')?.list as unknown[], ['state.slowed'], '标签单放一个组件，不混进 tags');
  assert.ok(w.snapshot().includes('"effects"'), '效果进快照');
  const before = w.snapshot();
  run(w, 4); // 3 秒 = 6 步，第 7 步开头才送到事件；4 步后还没到
  assert.equal(gas.attr(w, a, 'speed'), 5);
  run(w, 3);
  assert.equal((w.entities.get(a, 'effects')?.list as Data[] | undefined)?.length, 0, '到期清掉：名单空了');
  assert.equal(gas.attr(w, a, 'speed'), 10, '恢复原速');
  assert.deepEqual(w.entities.get(a, 'gasTags')?.list as unknown[], []);
  assert.notEqual(w.snapshot(), before);
});

test('周期效果：每 1 秒发一次 effect_tick；到期后不再发', () => {
  const { w, gas } = boot();
  const ticks = tap(w, 'effect_tick');
  const ends = tap(w, 'effect_end');
  const a = w.entities.create({ attrs: { base: { hp: 100 }, mods: [] } });
  gas.apply(w, a, 'poison');
  run(w, 4); // 2 秒
  assert.equal(ticks.length, 2);
  run(w, 5); // 4 秒到，第 9 步开头发结束
  assert.equal(ticks.length, 4);
  assert.deepEqual(ends, [{ id: a, effect: 'poison' }], '到期只发一次');
  run(w, 4);
  assert.equal(ticks.length, 4, '到期后不再跳');
});

test('叠加：同名最多三层，刷新时长不累加；层数算进 mod', () => {
  const { w, gas } = boot();
  const a = w.entities.create({ attrs: { base: { speed: 10 }, mods: [] } });
  gas.apply(w, a, 'stack');
  gas.apply(w, a, 'stack');
  assert.equal(gas.attr(w, a, 'speed'), 16, '3 × 2 层');
  gas.apply(w, a, 'stack');
  gas.apply(w, a, 'stack');
  assert.equal(((w.entities.get(a, 'effects')?.list as Data[] | undefined)?.[0] as Data)?.stacks, 3, '最多三层');
  assert.equal(gas.attr(w, a, 'speed'), 19, '3 × 3 层');
  run(w, 3); // 1.5 秒
  gas.apply(w, a, 'stack'); // 刷新
  const t = ((w.entities.get(a, 'effects')?.list as Data[] | undefined)?.[0] as Data)?.t;
  assert.ok(Number(t) > 1.9, '时长刷新了');
});

test('能力：查冷却、扣代价、发表现提示；冷却到点恢复；代价撤销', () => {
  const { w, gas } = boot();
  const done = tap(w, 'ability_done');
  const fx = tap(w, 'fx_dash', undefined, true);
  const a = w.entities.create({ attrs: { base: { speed: 10 }, mods: [] } });
  assert.equal(gas.ability(w, a, 'dash'), true);
  assert.equal(gas.attr(w, a, 'speed'), 6, '扣了 4 点速度');
  assert.equal(gas.ability(w, a, 'dash'), false, '冷却中');
  run(w, 1);
  w.step();
  assert.deepEqual(done, [{ id: a, ability: 'dash' }], '发了一次');
  assert.deepEqual(fx, [{ id: a, ability: 'dash' }]);
  run(w, 3); // 2 秒到
  assert.equal(gas.ability(w, a, 'dash'), true, '冷却好了，能再来');
  assert.equal(gas.attr(w, a, 'speed'), 6, '上一笔代价已撤销，这一笔又扣了');
});

test('规则里用：{apply}、{ability}、{attr}；写错当场拦住', () => {
  const { w, gas } = boot();
  w.events.define('go', { fields: ['id'] });
  const issues = w.rules.load([
    { id: 'r1', on: 'go', do: [{ apply: [{ event: 'id' }, 'slow'] }] },
    { id: 'r2', on: 'go', do: [{ ability: [{ event: 'id' }, 'blink'] }] },
    { id: 'r3', on: 'go', do: [{ attr: [{ event: 'id' }, 'speed', 20] }] },
  ]);
  assert.deepEqual(issues, []);
  void gas;
  const a = w.entities.create({ attrs: { base: { speed: 10 }, mods: [] } });
  w.step([{ name: 'go', data: { id: a } }]);
  assert.equal(((w.entities.get(a, 'attrs')?.base as Data | undefined) ?? {}).speed, 20, 'attr 改了基础值');
  assert.equal(gas.attr(w, a, 'speed'), 10, '20 × 减速 0.5');
  assert.equal(w.entities.get(a, 'cds')?.blink, 0.5, 'blink 冷却 1 秒，发动当步帧处理先减了 0.5');
  assert.ok(w.rules.check([{ id: 'x', on: 'go', do: [{ apply: [{ event: 'id' }, 'nope'] }] }]).length === 0, '参数校验只查动作名和个数；效果名在运行时拦');
  assert.deepEqual(errors(w), []);
});
