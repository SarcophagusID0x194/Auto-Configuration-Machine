import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, errors, num } from './helpers.ts';
import type { Module } from '../core/src/index.ts';

const order: string[] = [];
const mod = (name: string, extra: Partial<Module> = {}): Module => ({
  name,
  setup: (world) => {
    order.push(`挂:${name}`);
    world.events.on('ping', () => void order.push(`收:${name}`));
    world.update(() => {});
  },
  ...extra,
});

test('模块：按给的顺序挂；依赖的模块自动先挂；同一事件按挂的顺序处理', () => {
  const w = createWorld();
  order.length = 0;
  w.events.define('ping');
  const enemy = mod('enemy');
  const wave = mod('wave', { requires: ['enemy'] });
  assert.equal(w.use([wave, enemy]), true);
  assert.deepEqual(order, ['挂:enemy', '挂:wave']);
  assert.deepEqual(w.modules(), ['enemy', 'wave']);
  w.events.emit('ping');
  w.step();
  assert.deepEqual(order.slice(2), ['收:enemy', '收:wave']);
  assert.equal(w.use(wave), true, '挂过的再挂一次：不重复挂');
  assert.deepEqual(w.modules(), ['enemy', 'wave']);
});

test('模块：依赖没给，这个模块不挂，别的照挂', () => {
  const w = createWorld();
  const wave = mod('wave', { requires: ['enemy'] });
  const ui = mod('ui');
  assert.equal(w.use([wave, ui]), false);
  assert.deepEqual(w.modules(), ['ui']);
  assert.ok(errors(w).some((e) => e.includes('依赖的模块「enemy」没给')));
});

test('模块：初始化出错不拖垮全局，它登记的东西全部撤掉', () => {
  const w = createWorld();
  w.events.define('ping');
  const seen: string[] = [];
  w.events.on('ping', () => void seen.push('好的'));
  const bad: Module = {
    name: 'bad',
    setup: (world) => {
      world.events.on('ping', () => void seen.push('坏的'));
      world.update(() => {
        throw new Error('不该跑到这里');
      });
      throw new Error('装不上');
    },
  };
  assert.equal(w.use([bad, mod('later')]), false);
  assert.deepEqual(w.modules(), ['later'], '出错的模块不挂，后面的照挂');
  w.events.emit('ping');
  w.step();
  assert.deepEqual(seen, ['好的']);
  assert.equal(w.log.errorCount(), 1, '只有初始化那一个错：帧处理没有残留');
  assert.ok(errors(w).some((e) => e.startsWith('模块:bad 初始化出错')));
});

test('模块：循环依赖、骨架版本对不上、长得不像模块，都不挂', () => {
  const w = createWorld();
  const a = mod('a', { requires: ['b'] });
  const b = mod('b', { requires: ['a'] });
  assert.equal(w.use([a, b]), false);
  assert.ok(errors(w).some((e) => e.includes('循环依赖')));
  assert.equal(w.use(mod('future', { core: '0.9' })), false, '要的骨架比现在新');
  assert.equal(w.use(mod('other', { core: '1.0' })), false, '主版本不同');
  assert.equal(w.use(mod('past', { core: '0.0' })), true);
  assert.equal(w.use({ name: '没有setup' } as unknown as Module), false);
  assert.deepEqual(w.modules(), ['past']);
});

test('模块自带的规则没过校验：这个模块不挂，规则不进', () => {
  const w = createWorld();
  assert.equal(w.use(mod('bad', { rules: [{ id: 'r', on: '没有这个事件', do: [] }] })), false);
  assert.deepEqual(w.modules(), []);
  assert.equal(w.rules.count(), 0);
  assert.ok(w.use(mod('good', { rules: [{ id: 'r', on: 'spawn', do: [{ log: '来了' }] }] })));
  assert.equal(w.rules.count(), 1);
});

test('模块声明的事件：词表里没有的，调试版记下来', () => {
  const w = createWorld();
  w.use(mod('m', { events: { emits: ['没有的'], receives: ['也没有的'] } }));
  assert.ok(errors(w).some((e) => e.includes('「没有的」')));
  assert.ok(w.log.recent().some((e) => e.level === 'warn' && e.msg.includes('「也没有的」')));
});

test('卸载：撤掉它登记的一切，调它的收尾；依赖它的模块被告知', () => {
  const w = createWorld();
  w.events.define('ping');
  const seen: string[] = [];
  const m: Module = {
    name: 'm',
    setup: (world) => {
      world.events.on('ping', () => void seen.push('收'));
      world.update(() => void seen.push('帧处理'));
      world.actions.register('m_act', [], () => {});
      world.services.provide('m_svc', { ok: true });
      world.rules.load([{ id: 'm_rule', on: 'ping', do: [{ log: '规则' }] }]);
    },
    teardown: () => void seen.push('收尾'),
  };
  w.use(m);
  w.use(mod('above', { requires: ['m'] }));
  w.events.emit('ping');
  w.step();
  assert.deepEqual(seen, ['收', '帧处理']);
  seen.length = 0;
  w.unload('m');
  w.events.emit('ping');
  w.step();
  assert.deepEqual(seen, ['收尾'], '它名下登记的都不剩，只跑了收尾');
  assert.equal(w.actions.has('m_act'), false);
  assert.equal(w.services.get('m_svc'), undefined);
  assert.equal(w.rules.count(), 0);
  assert.deepEqual(w.modules(), ['above']);
  assert.ok(w.log.recent().some((e) => e.level === 'warn' && e.msg.includes('「m」被卸了')));
});

test('服务和调试指令：模块里登记，别处按名字拿；发布版没有调试指令', () => {
  const w = createWorld();
  const ran: number[] = [];
  w.use({
    name: 'nav',
    setup: (world) => {
      world.services.provide('nav', { find: () => 42 });
      world.cmd('跳到', (world, args) => void ran.push(num(args[0])));
    },
  });
  const nav = w.services.get<{ find: () => number }>('nav');
  assert.equal(nav?.find(), 42);
  assert.equal(w.run('跳到', [7]), true);
  assert.deepEqual(ran, [7]);
  assert.equal(w.run('没有的'), false);
  const rel = createWorld({ debug: false });
  rel.cmd('x', () => {
    throw new Error('发布版不该有调试指令');
  });
  assert.equal(rel.run('x'), false);
});

test('流程：进出有先后，事件能带它走，规则也能带它走', () => {
  const w = createWorld();
  const seen: string[] = [];
  const flow = w.setFlow({
    initial: 'menu',
    states: {
      menu: { enter: () => void seen.push('进菜单'), exit: () => void seen.push('出菜单'), on: { start: 'level' } },
      level: { enter: (world, data) => void seen.push(`进关卡:${data?.n}`), exit: () => void seen.push('出关卡'), on: { clear: 'result' } },
      paused: { enter: () => void seen.push('进暂停'), on: { resume: 'level' } },
      result: { enter: () => void seen.push('进结算') },
    },
  });
  assert.deepEqual(seen, ['进菜单']);
  assert.deepEqual(flow.states(), ['menu', 'level', 'paused', 'result']);
  w.events.define('start', { fields: ['n'] });
  w.events.define('clear');
  w.events.define('pause');
  w.events.emit('start', { n: 3 });
  w.step();
  assert.deepEqual(seen, ['进菜单', '出菜单', '进关卡:3'], '事件带着流程走，事件的数据交给要进的阶段');
  assert.equal(flow.state, 'level');
  assert.equal(w.rules.load([{ id: 'to_pause', on: 'pause', do: [{ goto: 'paused' }] }]).length, 0);
  w.events.emit('pause');
  w.step();
  assert.equal(flow.state, 'paused', '规则里的 goto');
  assert.equal(flow.go('没有的阶段'), false);
  assert.equal(flow.state, 'paused', '去不了就留在原地');
  assert.ok(errors(w).some((e) => e.includes('没有「没有的阶段」这个阶段')));
  assert.equal(flow.go('level'), true, '没写 on 的阶段也能直接 go');
  flow.reset();
  assert.equal(flow.state, 'menu');
  assert.equal(seen.at(-1), '进菜单');
});

test('流程：阶段里出错只记日志，流程照样切过去', () => {
  const w = createWorld();
  w.events.define('go');
  const flow = w.setFlow({
    initial: 'a',
    states: { a: {}, b: { enter: () => { throw new Error('进不去'); }, on: { go: 'a' } } },
  });
  assert.equal(flow.go('b'), true);
  assert.equal(flow.state, 'b');
  assert.equal(w.log.errorCount(), 1);
});
