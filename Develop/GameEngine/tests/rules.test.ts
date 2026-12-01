import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Data, Issue, World } from '../core/src/index.ts';
import { createWorld, errors, num, tap } from './helpers.ts';

interface Rig {
  w: World;
  issues: Issue[];
  out: Data[];
}

/** 搭一个台子：登记三种事件、一张数值表，装上规则。out 收 out 事件每次带的 v。 */
function rig(rules: unknown, opts: { debug?: boolean; cfg?: Data; seed?: number } = {}): Rig {
  const w = createWorld({ debug: opts.debug, cfg: opts.cfg ?? { goal: 10, bonus: 2 }, seed: opts.seed });
  w.events.define('hit', { fields: ['src', 'dst', 'damage'] });
  w.events.define('fx', { cue: true });
  const out = tap(w, 'out', ['v']);
  return { w, issues: w.rules.load(rules), out };
}
const vals = (out: Data[]): unknown[] => out.map((d) => d.v);

test('表达式：一小套算子', () => {
  const cases: [unknown, unknown][] = [
    [{ add: [1, 2] }, 3],
    [{ sub: [5, 2] }, 3],
    [{ mul: [3, 4] }, 12],
    [{ div: [8, 2] }, 4],
    [{ min: [3, 4] }, 3],
    [{ max: [3, 4] }, 4],
    [{ eq: [1, 1] }, true],
    [{ ne: [1, 1] }, false],
    [{ gt: [2, 1] }, true],
    [{ gte: [1, 1] }, true],
    [{ lt: [1, 2] }, true],
    [{ lte: [1, 2] }, true],
    [{ gt: [null, 1] }, false],
    [{ and: [true, 1, '是'] }, true],
    [{ and: [true, 0] }, false],
    [{ or: [false, 0, 2] }, true],
    [{ not: [false] }, true],
    [{ lit: { set: 1 } }, { set: 1 }],
    [{ x: { add: [1, 1] }, y: '是' }, { x: 2, y: '是' }],
    [[{ add: [1, 1] }, 'a'], [2, 'a']],
  ];
  const { w, issues, out } = rig(cases.map(([e], i) => ({ id: `e${i}`, on: 'hit', do: [{ emit: ['out', { v: e }] }] })));
  assert.deepEqual(issues, []);
  w.events.emit('hit', { src: 1, dst: 2, damage: 3 });
  w.step();
  assert.deepEqual(vals(out), cases.map(([, want]) => want));
});

test('取值：自己的组件、事件、数值表、全局变量、别的对象', () => {
  const { w, issues, out } = rig([
    {
      id: 'g',
      on: 'hit',
      scope: 'dst',
      do: [
        { emit: ['out', { v: { self: ['hp', 'cur'] } }] },
        { emit: ['out', { v: { self: [] } }] },
        { emit: ['out', { v: { self: 'hp' } }] },
        { emit: ['out', { v: { event: 'damage' } }] },
        { emit: ['out', { v: { cfg: 'bonus' } }] },
        { emit: ['out', { v: { ent: [{ event: 'src' }, 'hp', 'cur'] } }] },
        { emit: ['out', { v: { var: '得分' } }] },
        { emit: ['out', { v: { self: ['没有的', 'x'] } }] },
      ],
    },
  ]);
  assert.deepEqual(issues, []);
  const dst = w.entities.create({ hp: { cur: 7, max: 10 } });
  w.entities.create({ hp: { cur: 4, max: 4 } });
  w.vars['得分'] = 99;
  w.events.emit('hit', { src: 2, dst, damage: 3 });
  w.step();
  assert.deepEqual(vals(out), [7, 1, { cur: 7, max: 10 }, 3, 2, 4, 99, null], '取不到的是 null');
});

test('tag、has、near', () => {
  const { w, issues, out } = rig([
    { id: 't', on: 'hit', scope: 'dst', if: { tag: '阵营' }, do: [{ emit: ['out', { v: 'tag' }] }] },
    { id: 'h', on: 'hit', scope: 'dst', if: { has: 'lucky' }, do: [{ emit: ['out', { v: 'has' }] }] },
    { id: 'n', on: 'hit', scope: 'dst', if: { near: [{ event: 'src' }, { self: [] }, 5] }, do: [{ emit: ['out', { v: 'near' }] }] },
  ]);
  assert.deepEqual(issues, []);
  const src = w.entities.create({ pos: { x: 0, y: 0 } });
  w.events.emit('hit', { src, dst: w.entities.create({ tags: ['阵营.敌人', '状态.减速'] }), damage: 1 });
  w.step();
  assert.deepEqual(vals(out), ['tag'], '标签带层级：写了「阵营」，带「阵营.敌人」的也算；身上没有 pos，near 不成立');
  w.events.emit('hit', { src, dst: w.entities.create({ tags: ['阵营.敌人'], pos: { x: 3, y: 4 }, lucky: {} }), damage: 1 });
  w.step();
  assert.deepEqual(vals(out), ['tag', 'tag', 'has', 'near'], '离 5 远，刚好算近');
  w.events.emit('hit', { src, dst: w.entities.create({ tags: ['友军'], pos: { x: 30, y: 0 }, lucky: {} }), damage: 1 });
  w.step();
  assert.deepEqual(vals(out).slice(4), ['has']);
});

test('动作：改值、加减组件、生成、销毁、发事件、计时', () => {
  const { w, issues, out } = rig([
    {
      id: 'hurt',
      on: 'hit',
      scope: 'dst',
      note: '挨打掉血，连击加一，留个痕，再炸出一只',
      do: [
        { set: [{ self: ['hp', 'cur'] }, { sub: [{ self: ['hp', 'cur'] }, { event: 'damage' }] }] },
        { inc: [{ var: '连击' }, 1] },
        { set: [{ var: '最后一个' }, { self: [] }] },
        { put: [{ self: [] }, 'hurt', { lit: { n: 1 } }] },
        { spawn: { pos: { x: { event: 'damage' }, y: 0 }, vel: { vx: 0, vy: 1 } } },
        { after: [0.5, 'out', { v: 'timer' }] },
      ],
    },
    { id: 'calm', on: 'out', if: { eq: [{ event: 'v' }, 'timer'] }, do: [{ dec: [{ var: '连击' }, 1] }, { drop: [{ var: '最后一个' }, 'hurt'] }, { log: '连击清零' }] },
    { id: 'killer', on: 'hit', scope: 'src', do: [{ destroy: [{ self: [] }] }, { cue: 'fx' }] },
  ]);
  assert.deepEqual(issues, []);
  const src = w.entities.create({ hp: { cur: 9, max: 9 } });
  const dst = w.entities.create({ hp: { cur: 10, max: 10 } });
  w.events.emit('hit', { src, dst, damage: 3 });
  w.step();
  assert.equal(num(w.entities.get(dst, 'hp')?.cur), 7, '掉了 3 血');
  assert.equal(num(w.vars['连击']), 1);
  assert.equal(w.entities.has(dst, 'hurt'), true);
  assert.equal(w.entities.alive(src), false, '出手的人被销毁');
  assert.equal(w.entities.count(), 2, 'dst 加上新炸出来的那只');
  assert.deepEqual(w.cues().map((c) => c.name), ['fx']);
  assert.deepEqual(vals(out), []);
  for (let i = 0; i < 30; i++) w.step(); // 0.5 秒 = 30 步
  assert.deepEqual(vals(out), ['timer'], '到点才发');
  assert.equal(num(w.vars['连击']), 0);
  assert.equal(w.entities.has(dst, 'hurt'), false);
  assert.ok(w.log.recent().some((e) => e.msg === '连击清零'));
});

test('规则按加载先后跑；事件来了只跑挂在这个事件上的规则', () => {
  const calls: string[] = [];
  const w = createWorld();
  w.actions.register('say', ['msg'], (world, c, a) => void calls.push(String(a[0])));
  assert.deepEqual(w.rules.load([
    { id: 'one', on: 'spawn', do: [{ say: '一' }] },
    { id: 'two', on: 'spawn', do: [{ say: '二' }] },
    { id: 'three', on: 'destroy', do: [{ say: '三' }] },
  ]), []);
  const a = w.entities.create({});
  w.entities.destroy(a);
  w.step();
  assert.deepEqual(calls, ['一', '二', '三'], 'spawn 的两条先跑（按加载先后），destroy 的那条随后');
  assert.deepEqual(w.rules.list().map((r) => r.id), ['one', 'two', 'three']);
});

test('scope 指的字段不是对象：这条规则不管；同一个事件连着来，各管各的', () => {
  const { w, out } = rig([{ id: 'r', on: 'hit', scope: 'dst', do: [{ emit: ['out', { v: { self: [] } }] }] }]);
  w.events.emit('hit', { src: 1, dst: 0, damage: 1 });
  w.step();
  assert.deepEqual(vals(out), []);
  const a = w.entities.create({});
  const b = w.entities.create({});
  w.events.emit('hit', { src: 0, dst: a, damage: 1 });
  w.events.emit('hit', { src: 0, dst: b, damage: 1 });
  w.step();
  assert.deepEqual(vals(out), [a, b]);
});

test('参数：按位置、按名字、只给一个值、只写动作名', () => {
  const calls: number[] = [];
  const w = createWorld();
  w.actions.register('noop', [], () => void calls.push(1));
  const out = tap(w, 'out', ['v']);
  w.events.define('hit', { fields: ['src', 'dst'] });
  assert.deepEqual(w.rules.load([
    { id: 'a', on: 'hit', do: [{ emit: { name: 'out', data: { v: 1 } } }] },
    { id: 'b', on: 'hit', do: [{ emit: 'out' }, 'noop'] },
    { id: 'c', on: 'hit', scope: 'dst', do: [{ put: { id: { self: [] }, name: 'mark', data: { n: 1 } } }, { emit: ['out', { v: { ent: [{ self: [] }, 'mark', 'n'] } }] }] },
    { id: 'd', on: 'hit', scope: 'src', do: [{ destroy: { self: [] } }, { put: [{ self: [] }, 'mark', { m: 2 }] }] },
  ]), []);
  const src = w.entities.create({});
  const dst = w.entities.create({});
  w.events.emit('hit', { src, dst });
  w.step();
  assert.deepEqual(vals(out), [1, undefined, 1], '按名字给的参数各就各位；一个对象直接给也当成一个值');
  assert.deepEqual(w.entities.get(dst, 'mark'), { n: 1 });
  assert.equal(w.entities.alive(src), false, 'destroy 只带一个 {self: []}：它是一个值，不是「按名字给」');
  assert.deepEqual(calls, [1]);
});

test('命中日志：调试版记哪条规则、第几步、因为哪个事件；发布版不记', () => {
  const rules = [{ id: 'r', on: 'spawn', do: [{ log: '来了' }] }];
  const a = rig(rules);
  a.w.entities.create({});
  a.w.step();
  const hit = a.w.log.recent().find((e) => e.tag === '规则:r');
  assert.equal(hit?.msg, '命中');
  assert.equal(hit?.step, 0);
  assert.equal(num(hit?.data?.self), 0);
  const b = rig(rules, { debug: false });
  b.w.entities.create({});
  b.w.step();
  assert.equal(b.w.log.recent().length, 0);
});

test('一条规则的动作出错：这一条到此为止，别的规则照跑', () => {
  const { w, out } = rig([]);
  w.actions.register('boom', [], () => {
    throw new Error('炸了');
  });
  w.rules.load([
    { id: 'bad', on: 'hit', do: ['boom', { emit: ['out', { v: '坏规则的后半个' }] }] },
    { id: 'good', on: 'hit', do: [{ emit: ['out', { v: '好的' }] }] },
  ]);
  w.events.emit('hit');
  w.step();
  assert.deepEqual(vals(out), ['好的']);
  assert.equal(w.log.errorCount(), 1);
  assert.ok(errors(w).some((e) => e.startsWith('规则:bad 动作 boom 出错')));
});

test('算不下去的时候喊一声：记出错日志，说清是哪条规则', () => {
  const { w, out } = rig([
    { id: 'r', on: 'spawn', scope: 'id', do: [{ set: [{ self: ['没有的', 'x'] }, 1] }, { emit: ['out', { v: { div: [1, 0] } }] }] },
  ]);
  w.entities.create({});
  w.step();
  const msgs = errors(w).map((e) => e.replace(/^规则:r /, ''));
  assert.ok(msgs.some((m) => m.includes('身上没有 没有的.x')), '改一个对象身上没有的东西');
  assert.ok(msgs.some((m) => m.includes('除以 0')));
  assert.deepEqual(vals(out), [0]);
});

test('规则里的随机数：同种子同结果，换种子不同', () => {
  const rules = [{ id: 'r', on: 'hit', do: [{ emit: ['out', { v: { randint: [1, 6] } }] }] }];
  const roll = (seed: number): unknown[] => {
    const { w, out } = rig(rules, { seed });
    for (let i = 0; i < 30; i++) {
      w.events.emit('hit');
      w.step();
    }
    return vals(out);
  };
  assert.equal(roll(3).length, 30);
  assert.ok(roll(3).every((v) => num(v) >= 1 && num(v) <= 6));
  assert.deepEqual(roll(3), roll(3));
  assert.notDeepEqual(roll(3), roll(4));
});

test('校验器：错在哪、怎么改，一条一条说清；有错一条不收', () => {
  const w = createWorld();
  w.setFlow({ initial: 'menu', states: { menu: {} } });
  w.events.define('hit', { fields: ['src', 'dst', 'damage'] });
  w.events.define('fx', { cue: true });
  w.rules.load([{ id: '占位', on: 'spawn', do: [{ log: 'x' }] }]);
  const issues = w.rules.check([
    { id: 'r1', onn: 'hit', do: ['noop'] },
    { id: 'r1', on: '没有的事件', do: [] },
    { id: 'r2', on: 'fx', do: [{ emit: ['hit'] }] },
    { id: 'r3', on: 'hit', do: [{ emit: ['fx'] }] },
    { id: 'r4', on: 'hit', if: { gt: [{ add: [{ mul: [{ sub: [4, 1] }, 2] }, 3] }, 0] }, do: [{ log: 'x' }] },
    { id: 'r5', on: 'hit', do: [{ set: [1, 2] }, { emit: ['hit', {}, 3] }, { put: { id: 1 } }] },
    { id: 'r6', on: 'hit', scope: '没有的字段', do: [{ log: 'x' }] },
    { id: 'r7', on: 'hit', if: { has: 'hp' }, do: [{ inc: [{ self: [] }, 1] }] },
    { id: 'r8', on: 'hit', do: [{ goto: '没有这个阶段' }] },
    { id: 'r9', on: 'hit', do: [{ emit: ['也没有的事件'] }] },
    '不是对象',
  ]);
  const text = issues.map((i) => `${i.where} ${i.msg}｜${i.fix ?? ''}`).join('\n');
  for (const want of [
    'rules[0].onn 不认识字段「onn」',
    'rules[0].on 缺 on：这条规则听哪个事件',
    'rules[0].do[0] 没有登记过「noop」这个动作',
    'rules[1].on 事件「没有的事件」不在词表里',
    'rules[1].id id「r1」重了',
    'rules[1].do 缺 do：至少写一个动作',
    'rules[2].on 规则不能听表现提示',
    'rules[3].do[0][0] 「fx」是表现提示，要用 cue 发',
    'rules[4].if.gt[0].add[0].mul[0] 嵌套超过 3 层｜拆成几条规则，或者改成动作',
    'rules[5].do[0][0] 「set」的第一个参数要写一个放东西的位置',
    'rules[5].do[1] 「emit」要 1 到 2 个参数，现在是 3 个',
    'rules[5].do[2] 「put」要 3 个参数，现在是 1 个｜按位置：[id, name, data]',
    'rules[6].scope 事件「hit」没有带「没有的字段」这个字段｜它带的是：src、dst、damage',
    'rules[7].if 这条规则没写 scope，用不了「has」',
    'rules[7].do[0][0] 这条规则没写 scope，用不了 self',
    'rules[8].do[0][0] 流程里没有「没有这个阶段」这个阶段',
    'rules[9].do[0][0] 事件「也没有的事件」不在词表里',
    'rules[10] 一条规则要是一个对象',
  ]) {
    assert.ok(text.includes(want), `少了这一条：${want}\n实际的：\n${text}`);
  }
  assert.equal(w.rules.count(), 1, '只查不收');
  // 嵌套三层正好：过
  assert.deepEqual(w.rules.check([
    { id: 'ok', on: 'hit', scope: 'dst', if: { gte: [{ sub: [{ self: ['hp', 'cur'] }, { event: 'damage' }] }, 0] }, do: [{ set: [{ self: ['hp', 'cur'] }, 0] }] },
  ]), []);
  assert.equal(w.rules.load([{ id: 'bad', on: 'hit', do: [{ 没有的动作: 1 }] }]).length, 1);
  assert.equal(w.rules.count(), 1, '有错一条不收');
  assert.ok(errors(w).some((e) => e.includes('rules[0].do[0]：没有登记过「没有的动作」这个动作。用 world.actions.register')));
});
