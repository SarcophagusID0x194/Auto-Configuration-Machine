// 帧动画：图集里一格一格地放。走路循环、眨眼、一次性特效都是它。
// 每个对象身上一个 anim 组件（片段名、第几帧、走了几秒）；片段表（几帧、每秒几帧、循不循环）是配置，不进组件。
// 连续的规律，所以是帧处理，不是规则。画面函数读 anim.frame，写进画面清单的 frame。
import type { Data, EntityId, Module, World } from '../../../../core/src/index.ts';

export interface ClipDef {
  /** 每秒放几帧 */
  fps: number;
  /** 一共几帧（图集里从第 0 格数起） */
  frames: number;
  /** 放完从头再来。不写就是放完停在最后一帧 */
  loop?: boolean;
  /** 放完接着放哪个片段（不循环的片段才用），如 跳 → 站 */
  next?: string;
}

export interface AnimOptions {
  clips: Record<string, ClipDef>;
}

export interface AnimModule extends Module {
  /** 让一个对象放某个片段。已经在放这个片段的不重播（循环的片段不会每帧从头放）；restart 为真才重播 */
  play(world: World, id: EntityId, clip: string, restart?: boolean): boolean;
}

const comp = (w: World, id: EntityId): Data | undefined => w.entities.get(id, 'anim');

export function createAnim(opts: AnimOptions): AnimModule {
  const play = (w: World, id: EntityId, clip: string, restart = false): boolean => {
    if (opts.clips[clip] === undefined) {
      w.log.error('帧动画', `没有「${clip}」这个片段`, { id });
      return false;
    }
    if (!w.entities.alive(id)) {
      w.log.error('帧动画', `对象 ${id} 不在了，放不了动画`);
      return false;
    }
    const cur = comp(w, id);
    if (!restart && cur !== undefined && cur.clip === clip) return false;
    w.entities.add(id, 'anim', { clip, frame: 0, t: 0 });
    w.events.emit('fx_anim', { id, clip }); // 表现提示：给声音和特效用
    return true;
  };

  return {
    name: 'anim',
    version: '0.1.0',
    core: '0.3',
    events: { emits: ['anim_end', 'fx_anim'] },
    play,
    setup: (world) => {
      world.entities.define('anim', { clip: 'string', frame: 'number', t: 'number' });
      world.events.define('anim_end', { fields: ['id', 'clip'] }); // 逻辑事件：规则可以听
      world.events.define('fx_anim', { cue: true, fields: ['id', 'clip'] });
      // 规则里的写法：{ clip: [对象, 片段名] }、{ clip: [对象, 片段名, true] }
      world.actions.register('clip', ['id', 'name', '?restart'], (w, _c, a) => {
        const id = a[0];
        const name = a[1];
        if (typeof id === 'number' && typeof name === 'string') play(w, id, name, Boolean(a[2]));
      });
      world.update((w, dt) => {
        for (const id of w.entities.query('anim')) {
          const c = comp(w, id);
          if (c === undefined) continue;
          const def = opts.clips[String(c.clip)];
          if (def === undefined || !(def.fps > 0) || !(def.frames > 0)) {
            w.log.error(`帧动画:${id}`, `片段「${String(c.clip)}」配得不对：每秒帧数和帧数都要是正数`);
            w.entities.remove(id, 'anim'); // 摘掉它，下一步不再报
            continue;
          }
          // 不循环的片段：整段时长走满了才算放完，钉在最后一帧（最后一帧也要放满它那一格的时长）
          if (!def.loop && Number(c.t) + 1e-9 >= def.frames / def.fps) continue;
          const t = Number(c.t) + dt;
          // 到点判定带一点容差：秒数是一步一步加出来的，恰好到点那一步会有浮点零头（0.5 存成 0.49999…），不加会晚一步换帧
          const at = Math.floor(t * def.fps + 1e-9);
          if (at < def.frames) {
            c.t = t;
            c.frame = at;
            continue;
          }
          if (def.loop) {
            // 回绕。减去整数个周期；浮点可能剩下极小的负数，按 0 算
            c.t = Math.max(0, t - (def.frames / def.fps) * Math.floor(at / def.frames));
            c.frame = Math.floor(Number(c.t) * def.fps + 1e-9);
            continue;
          }
          // 放到头了：发一次事件，然后接下一个片段，或者钉在最后一帧
          w.events.emit('anim_end', { id, clip: c.clip });
          if (def.next !== undefined && opts.clips[def.next] !== undefined) {
            w.entities.add(id, 'anim', { clip: def.next, frame: 0, t: 0 });
            w.events.emit('fx_anim', { id, clip: def.next });
          } else {
            c.frame = def.frames - 1;
            c.t = def.frames / def.fps;
          }
        }
      });
    },
  };
}
