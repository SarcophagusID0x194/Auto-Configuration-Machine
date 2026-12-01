import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCfgRefs, createWorld } from '../core/src/index.ts';
import { errors } from './helpers.ts';

const CFG = { speed: 40, goal: 10, hero: { hp: 100, atk: { base: 5 } } };

test('数值表引用检查：写错一个名字当场拦住，说出怎么改', () => {
  const bad = checkCfgRefs(
    [
      { id: 'a', on: 'go', do: [{ set: [{ var: 'v' }, { cfg: 'speed' }] }] },
      { id: 'b', on: 'go', do: [{ set: [{ var: 'v' }, { cfg: 'speeed' }] }] },
      { id: 'c', on: 'go', if: { gt: [{ cfg: ['hero', 'atk', 'base'] }, 3] }, do: [{ log: 'x' }] },
    ],
    CFG,
  );
  assert.equal(bad.length, 1);
  assert.ok(bad[0]?.where.includes('rules[1]') && bad[0]?.msg.includes('speeed') && bad[0]?.fix?.includes('speeed'), '说清错在哪、怎么改');
  assert.deepEqual(
    checkCfgRefs([{ id: 'ok', on: 'go', if: { gt: [{ cfg: ['hero', 'hp'] }, 5] }, do: [{ set: [{ var: 'v' }, { cfg: 'goal' }] }] }], CFG),
    [],
    '写对的不报',
  );
});

test('嵌套、数组都查得到；cfg 写错格式也报', () => {
  assert.equal(checkCfgRefs([{ id: 'a', on: 'go', do: [{ set: [{ var: 'v' }, { cfg: ['hero', 'atk', 'nope'] }] }] }], CFG).length, 1);
  assert.equal(checkCfgRefs([{ id: 'a', on: 'go', do: [{ set: [{ var: 'v' }, { cfg: [] }] }] }], CFG).length, 1, '空路径报');
  assert.equal(checkCfgRefs([{ id: 'a', on: 'go', do: [{ set: [{ var: 'v' }, { cfg: 123 }] }] }], CFG).length, 1, '不是名字报');
  assert.equal(checkCfgRefs('不是数组', CFG).length, 0);
});

test('校验器会把数值表引用检查一起跑吗？不会——这是单独一道，给整合台用', () => {
  const w = createWorld({ cfg: CFG });
  w.events.define('go');
  const issues = w.rules.load([{ id: 'a', on: 'go', do: [{ set: [{ var: 'v' }, { cfg: 'nope' }] }] }]);
  assert.deepEqual(issues, [], '规则本身语法没问题：数值表引用是另一道关');
  assert.deepEqual(errors(w), []);
  const refs = checkCfgRefs(w.rules.list(), w.cfg);
  assert.equal(refs.length, 1, '单独查就查出来了');
});
