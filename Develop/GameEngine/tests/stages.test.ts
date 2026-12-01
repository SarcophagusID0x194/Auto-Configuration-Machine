import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, errors } from './helpers.ts';

const FLOW = { initial: 'menu', states: { menu: { on: { start: 'play' } }, play: { on: { over: 'result' } }, result: {} } };

test('帧处理只在某些阶段跑；阶段名写错了记错', () => {
  const w = createWorld();
  w.setFlow(FLOW);
  const ran: string[] = [];
  w.update(() => void ran.push('总是'));
  w.update(() => void ran.push('玩'), 'play');
  w.update(() => void ran.push('玩或结算'), ['play', 'result']);
  w.update(() => void ran.push('不存在的'), 'nosuch');
  assert.ok(w.log.recent().some((e) => e.level === 'error' && e.msg.includes('没有一个在流程里')), '流程里没有这个阶段：登记时就报错误日志');
  w.step();
  assert.deepEqual(ran, ['总是'], '菜单页：只有不挑阶段的跑');
  ran.length = 0;
  w.flow?.go('play');
  w.step();
  assert.deepEqual(ran, ['总是', '玩', '玩或结算']);
  ran.length = 0;
  w.flow?.go('result');
  w.step();
  assert.deepEqual(ran, ['总是', '玩或结算']);
});

test('规则只在某些阶段生效：进了结算页，没掉完的方块不再扣命', () => {
  const w = createWorld();
  w.setFlow(FLOW);
  w.events.define('miss', { fields: ['id'] });
  w.rules.load([
    { id: 'miss_costs', on: 'miss', stages: 'play', do: [{ inc: [{ var: 'missed' }, 1] }] },
    { id: 'always', on: 'miss', do: [{ inc: [{ var: 'seen' }, 1] }] },
  ]);
  w.step([{ name: 'miss', data: { id: 0 } }]);
  assert.equal(w.vars.missed, undefined, '菜单页：这条规则不管');
  assert.equal(w.vars.seen, 1, '不挑阶段的照跑');
  w.flow?.go('play');
  w.step([{ name: 'miss', data: { id: 0 } }]);
  w.step([{ name: 'miss', data: { id: 0 } }]);
  assert.equal(w.vars.missed, 2, '玩的时候扣了两次');
  w.flow?.go('result');
  for (let i = 0; i < 5; i++) w.step([{ name: 'miss', data: { id: 0 } }]);
  assert.equal(w.vars.missed, 2, '结算页上又漏了 5 个：不再扣');
  assert.equal(w.vars.seen, 8, '不挑阶段的规则照跑 8 次');
});

test('规则写了好几个阶段；流程定了，阶段名对不上就校验不过', () => {
  const w = createWorld();
  w.events.define('go');
  const issues = w.rules.load([{ id: 'r', on: 'go', stages: ['play', 'nosuch'], do: [{ log: 'x' }] }]);
  assert.deepEqual(issues, [], '流程还没定：不查阶段名');
  const v = createWorld();
  v.setFlow(FLOW);
  v.events.define('go');
  const bad = v.rules.load([{ id: 'r', on: 'go', stages: 'nosuch', do: [{ log: 'x' }] }]);
  assert.equal(bad.length, 1);
  assert.ok(bad[0]?.msg.includes('没有一个在流程里') && bad[0]?.fix?.includes('menu、play、result'));
  const empty = v.rules.load([{ id: 'r2', on: 'go', stages: [], do: [{ log: 'x' }] }]);
  assert.equal(empty.length, 1, '空名单不收');
  const ok = v.rules.load([{ id: 'r3', on: 'go', stages: ['menu', 'result'], do: [{ log: 'x' }] }]);
  assert.deepEqual(ok, []);
});

test('取值：现在第几秒、第几步、在哪个阶段', () => {
  const w = createWorld({ step: 0.5 });
  w.setFlow(FLOW);
  w.events.define('ask');
  w.rules.load([
    { id: 'r', on: 'ask', do: [{ set: [{ var: 't' }, { time: [] }] }, { set: [{ var: 'n' }, { time: ['step'] }] }, { set: [{ var: 's' }, { flow: [] }] }] },
    { id: 'late', on: 'ask', if: { gte: [{ time: [] }, 1] }, do: [{ set: [{ var: 'late' }, true] }] },
    { id: 'in_menu', on: 'ask', if: { eq: [{ flow: [] }, 'menu'] }, do: [{ set: [{ var: 'menu' }, true] }] },
  ]);
  // 输入在一步开头处理，这时候 world.time 还没走这一步：第 5 次输入时已走 4 步 = 2 秒
  for (let i = 0; i < 5; i++) w.step([{ name: 'ask' }]);
  assert.deepEqual(w.vars, { t: 2, n: 4, s: 'menu', late: true, menu: true });
  const v = createWorld();
  v.events.define('ask');
  assert.ok(v.rules.check([{ id: 'r', on: 'ask', do: [{ set: [{ var: 't' }, { time: ['hour'] }] }] }])[0]?.msg.includes('time 写'));
  assert.ok(v.rules.check([{ id: 'r', on: 'ask', do: [{ set: [{ var: 's' }, { flow: ['x'] }] }] }])[0]?.msg.includes('flow 后面不跟东西'));
});

test('取值路径里带一个变量：仇恨表这种「每个人各自的数」', () => {
  const w = createWorld();
  w.events.define('hit', { fields: ['who', 'id'] });
  w.rules.load([
    { id: 'hate', on: 'hit', scope: 'id', do: [{ inc: [{ self: ['aggro', { event: 'who' }] }, 1] }] },
    { id: 'worst', on: 'hit', scope: 'id', do: [{ set: [{ self: 'worst' }, { self: ['aggro', { event: 'who' }] }] }] },
    { id: 'atk', on: 'hit', scope: 'id', do: [{ set: [{ self: 'atk' }, { cfg: ['atk', { self: ['class'] }] }] }] },
  ]);
  const mob = w.entities.create({ aggro: { 1: 5, 2: 0 }, class: '法师' });
  w.cfg = { atk: { 法师: 7, 战士: 3 } };
  w.step([{ name: 'hit', data: { who: 1, id: mob } }]);
  assert.deepEqual(w.entities.get(mob, 'aggro'), { 1: 6, 2: 0 }, '只动了 1 号那一格');
  w.step([{ name: 'hit', data: { who: 2, id: mob } }]);
  assert.deepEqual(w.entities.get(mob, 'aggro'), { 1: 6, 2: 1 });
  assert.equal(w.entities.get(mob, 'worst'), 1);
  assert.equal(w.entities.get(mob, 'atk'), 7);
  assert.deepEqual(errors(w), []);
});
