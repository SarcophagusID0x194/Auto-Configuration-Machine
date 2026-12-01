// 行为树：敌人 AI 用。做成数据（节点树），帧处理里逐步推进，结果调动作或发事件。
// 四种节点：selector（第一个成功的）、sequence（全部成功）、condition（判条件）、action（做事）。
// 不用递归栈：每步从根走一遍，节点自己记 running 状态，重开一局跟着清。
import type { Data, EntityId, Module, World } from '../../../../core/src/index.ts';

export type NodeResult = 'ok' | 'fail' | 'running';
export interface BTNode {
  kind: 'selector' | 'sequence' | 'condition' | 'action';
  /** condition：算子式的条件（这里用简单判定，见下） */
  check?: { comp?: string; tag?: string; lt?: [string, number] };
  /** action：发的事件名（交给规则接手） */
  emit?: string;
  data?: Data;
  kids?: BTNode[];
}

export interface BTModule extends Module {
  /** 给对象挂一棵行为树的定义（按名字） */
  register(name: string, tree: BTNode): void;
  /** 让对象开始跑某棵树 */
  start(world: World, id: EntityId, name: string): void;
  stop(world: World, id: EntityId): void;
}

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

/** 判一个条件节点。条件都是只读，不改状态 */
function check(world: World, id: EntityId, c: BTNode['check']): boolean {
  if (c === undefined) return true;
  if (c.tag !== undefined) {
    const tags = world.entities.get(id, 'tags')?.list;
    return Array.isArray(tags) && tags.some((t) => t === c.tag || (typeof t === 'string' && t.startsWith(c.tag + '.')));
  }
  if (c.comp !== undefined) return world.entities.has(id, c.comp);
  if (c.lt !== undefined) {
    const parts = c.lt[0].split('.');
    const comp = world.entities.get(id, parts[0]);
    const v = parts.length === 1 ? comp : comp && (comp as Data)[parts[1]];
    return typeof v === 'number' && v < c.lt[1];
  }
  return true;
}

export function createBT(): BTModule {
  const trees = new Map<string, BTNode>();
  /** 跑一个节点。running 会顺着父节点记下来，下一步从这里续 */
  const run = (world: World, id: EntityId, node: BTNode, path: string, state: Data): NodeResult => {
    if (node.kind === 'condition') return check(world, id, node.check) ? 'ok' : 'fail';
    if (node.kind === 'action') {
      if (node.emit !== undefined) world.events.emit(node.emit, { id, ...(node.data ?? {}) });
      return 'ok';
    }
    const kids = node.kids ?? [];
    if (node.kind === 'selector') {
      for (let i = 0; i < kids.length; i++) {
        const r = run(world, id, kids[i] as BTNode, `${path}.${i}`, state);
        if (r !== 'fail') return r;
      }
      return 'fail';
    }
    // sequence：从上一步的 running 处续
    const from = num(state[path]);
    for (let i = from; i < kids.length; i++) {
      const r = run(world, id, kids[i] as BTNode, `${path}.${i}`, state);
      if (r === 'fail') {
        state[path] = 0;
        return 'fail';
      }
      if (r === 'running') {
        state[path] = i;
        return 'running';
      }
    }
    state[path] = 0;
    return 'ok';
  };

  const module: BTModule = {
    name: 'bt',
    version: '0.1.0',
    core: '0.5',
    events: { emits: [] },
    register: (name, tree) => void trees.set(name, tree),
    start: (world, id, name) => {
      if (!trees.has(name)) {
        world.log.error('行为树', `没有「${name}」这棵树`, { id });
        return;
      }
      world.entities.add(id, 'bt', { name, state: {} });
    },
    stop: (world, id) => void world.entities.remove(id, 'bt'),
    setup: (world) => {
      world.entities.define('bt', { name: 'string', state: 'json' });
      world.update((w) => {
        for (const id of w.entities.query('bt')) {
          const c = w.entities.get(id, 'bt');
          if (c === undefined) continue;
          const tree = trees.get(String(c.name));
          if (tree === undefined) continue;
          const state = (c.state ?? {}) as Data;
          run(w, id, tree, 'r', state);
          c.state = state;
        }
      });
    },
  };
  return module;
}
