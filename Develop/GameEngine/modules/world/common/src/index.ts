// 通用帧处理小库：移动、寿命、冷却、周期、跟随、限制范围。
// 连续的规律（每帧推进）写代码，离散的规律（命中、生成）写规则。这几样每款游戏都要写，做成现成的，AI 不用每单重写。
// 全部只改纯数据组件，自己进快照、重开一局跟着清。要更细的行为，还是自己写小段帧处理。
import type { Data, EntityId, Module, World } from '../../../../core/src/index.ts';

const num = (v: unknown): number => (typeof v === 'number' ? v : 0);

export interface CommonOptions {
  /** move 读哪个速度组件。默认 vel */
  velComp?: string;
  /** 出界判定用哪个世界变量（w、h）。不写就用 cfg.w、cfg.h */
  boundsCfg?: boolean;
}

export interface CommonModule extends Module {
  move(world: World, id: EntityId, vx: number, vy: number): void;
  life(world: World, id: EntityId, seconds: number): void;
  cooldown(world: World, id: EntityId, name: string, seconds: number): boolean;
}

export function createCommon(opts: CommonOptions = {}): CommonModule {
  const vel = opts.velComp ?? 'vel';

  const module: CommonModule = {
    name: 'common',
    version: '0.1.0',
    core: '0.4',
    events: { emits: ['expired', 'period_done'] },
    move: (w, id, vx, vy) => void w.entities.add(id, vel, { vx, vy }),
    life: (w, id, seconds) => {
      const c = w.entities.get(id, 'life') ?? {};
      w.entities.add(id, 'life', { ...c, left: seconds, span: seconds });
    },
    cooldown: (w, id, name, seconds) => {
      const c = w.entities.get(id, 'cooldowns') ?? {};
      if (num(c[name]) > 0) return false;
      w.entities.add(id, 'cooldowns', { ...c, [name]: seconds });
      return true;
    },
    setup: (world) => {
      world.entities.define('life', { left: 'number', span: 'number' });
      world.entities.define('follow', { id: 'number', gap: 'number' });
      world.entities.define('limit', { r: 'number' });
      world.events.define('expired', { fields: ['id'] });
      world.events.define('period_done', { fields: ['id', 'name'] });

      // 规则里用：{ move: [对象, vx, vy] }、{ life: [对象, 秒] }、{ period: [对象, 名字, 秒, 次数] }
      world.actions.register('move', ['id', 'vx', 'vy'], (w, _c, a) => {
        if (typeof a[0] === 'number') module.move(w, a[0], num(a[1]), num(a[2]));
      });
      world.actions.register('life', ['id', 'seconds'], (w, _c, a) => {
        if (typeof a[0] === 'number') module.life(w, a[0], num(a[1]));
      });
      world.actions.register('period', ['id', 'name', 'seconds', 'count'], (w, _c, a) => {
        if (typeof a[0] !== 'number' || typeof a[1] !== 'string') return;
        const c = w.entities.get(a[0], 'periods') ?? {};
        const span = num(a[2]);
        if (!(span > 0)) return;
        w.entities.add(a[0], 'periods', { ...c, [a[1]]: { left: span, span, times: Math.max(0, Math.floor(num(a[3]))) } });
      });

      // 一段帧处理按固定顺序做所有事：移动 → 跟随 → 限制 → 寿命 → 周期 → 冷却
      world.update((w, dt) => {
        // 移动：pos += vel * dt
        for (const id of w.entities.query('pos', vel)) {
          const p = w.entities.get(id, 'pos');
          const v = w.entities.get(id, vel);
          if (p === undefined || v === undefined) continue;
          p.x = num(p.x) + num(v.vx) * dt;
          p.y = num(p.y) + num(v.vy) * dt;
        }
        // 跟随：朝目标移动，保持 gap 距离
        for (const id of w.entities.query('pos', 'follow')) {
          const p = w.entities.get(id, 'pos');
          const f = w.entities.get(id, 'follow');
          if (p === undefined || f === undefined) continue;
          const target = w.entities.get(num(f.id), 'pos');
          if (target === undefined) continue;
          const dx = num(target.x) - num(p.x);
          const dy = num(target.y) - num(p.y);
          const d = Math.hypot(dx, dy);
          const gap = num(f.gap);
          if (d <= gap || d === 0) continue;
          const step = Math.min(d - gap, 60 * dt); // 每秒最多走 60
          p.x = num(p.x) + (dx / d) * step;
          p.y = num(p.y) + (dy / d) * step;
        }
        // 限制范围：离某个中心超过 r 就拉回来（中心用 var 里的 centerX/centerY，没有就 0,0）
        const cx = num(w.vars.centerX);
        const cy = num(w.vars.centerY);
        for (const id of w.entities.query('pos', 'limit')) {
          const p = w.entities.get(id, 'pos');
          const l = w.entities.get(id, 'limit');
          if (p === undefined || l === undefined) continue;
          const dx = num(p.x) - cx;
          const dy = num(p.y) - cy;
          const d = Math.hypot(dx, dy);
          const r = num(l.r);
          if (d > r && d > 0) {
            p.x = cx + (dx / d) * r;
            p.y = cy + (dy / d) * r;
          }
        }
        // 寿命：到点发 expired，并标死
        for (const id of w.entities.query('life')) {
          const c = w.entities.get(id, 'life');
          if (c === undefined) continue;
          c.left = num(c.left) - dt;
          if (c.left <= 0) {
            w.events.emit('expired', { id });
            w.entities.destroy(id);
          }
        }
        // 周期：每 span 秒发一次 period_done（带名字），times 次用完就清掉
        for (const id of w.entities.query('periods')) {
          const all = w.entities.get(id, 'periods');
          if (all === undefined) continue;
          const next: Data = {};
          for (const name of Object.keys(all)) {
            const e = all[name] as Data;
            let left = num(e.left) - dt;
            let times = num(e.times);
            while (left <= 0 && times > 0) {
              w.events.emit('period_done', { id, name });
              times--;
              left += num(e.span);
            }
            if (times > 0) next[name] = { ...e, left, times };
          }
          w.entities.add(id, 'periods', next);
        }
        // 冷却：每步递减，不写回就是没走
        for (const id of w.entities.query('cooldowns')) {
          const all = w.entities.get(id, 'cooldowns');
          if (all === undefined) continue;
          const next: Data = {};
          for (const name of Object.keys(all)) {
            const left = num(all[name]) - dt;
            if (left > 0) next[name] = left;
          }
          w.entities.add(id, 'cooldowns', next);
        }
      });
    },
  };
  return module;
}
