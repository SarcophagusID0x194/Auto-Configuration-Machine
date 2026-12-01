// 音频薄版：表现提示 → 播什么声音，由平台适配层接实际的播放器。
// 这里只做「订阅表现提示、按配置映射成音频事件、排队等平台取走」；不直接碰 Audio（微信小游戏没有 DOM）。
import type { Data, Module, World } from '../../../../core/src/index.ts';

export interface AudioOptions {
  /** 表现提示名 → 音频事件 {name, 音量?} */
  map: Record<string, { name: string; volume?: number }>;
}
export interface AudioModule extends Module {
  /** 平台每帧取走要播的声音 */
  take(): Data[];
}
export function createAudio(opts: AudioOptions): AudioModule {
  const queue: Data[] = [];
  const module: AudioModule = {
    name: 'audio',
    version: '0.1.0',
    core: '0.5',
    events: { receives: Object.keys(opts.map) },
    take: () => queue.splice(0, queue.length),
    setup: (world) => {
      for (const cue of Object.keys(opts.map)) {
        if (!world.events.defined(cue)) {
          world.log.warn('音频', `表现提示「${cue}」没登记`, { fix: '在模块 setup 里 define 它（cue: true）' });
          continue;
        }
        world.on(cue, () => {
          const a = opts.map[cue] as { name: string; volume?: number };
          queue.push({ name: a.name, volume: a.volume ?? 1 } as Data);
        });
      }
    },
  };
  return module;
}
