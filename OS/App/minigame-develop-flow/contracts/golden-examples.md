# 金样例库（2026-11-27 一期 B 组第一刀）：从真实最佳交付提炼的「照这个写」样例
> 来源=RUN-1126-018 实际产物（AI 体检员评高质量的那几件）。任务书生成时按 id 取用；样例要短、要对照（✓ 好样例 / ✗ 坏样例）。
> 更新纪律：每单验收后若有比现有更好的交付，替换对应节（标注来源 RUN 号）。

## fx-js-header
/**
 * src/fx.js · <游戏名> · <RUN 号> · 3D 战斗特效函数族（特效师 S2 · v1.0.0）
 * 依据：GDD §3.7 特效时机表 / §5.6 FX-01~06；契约 C-4/C-5：特效全部是场景里的立体对象，不退回 canvas2D
 *
 *   import { FX } from './fx.js';
 *   const fx = new FX(THREE, scene, { tier: 'standard' });      // 建一次
 *   fx.subscribe(bus, { player: state.traveller.position });    // 可选：事件自动接线
 *   // 总装每帧：fx.update(dt); const s = fx.shakeOffset(); ctx.translate(s.x, s.y);
 *
 * 接口清单（函数 → 调用时机 → 参数）
 *   new FX(THREE, scene, opts)   opts.tier 'plain'|'standard'|'rich'   opts.caps.pool 256|96
 *   fx.update(dt)                每帧；dt 秒，封顶 1/20
 *   fx.dispose()                 卸载
 *   fx.fold(x,y,z,{size,dir})    敌登场：0.25s 折页立起 + 4 粒暖金纸屑
 *   fx.hit(x,y,z,{kind,seed})    受击：6–8 片 0.05u，g −3，0.35s；片色=被击敌面色
 */

## audio-js-header
/**
 * src/audio.js · <游戏名> · 8-bit 芯片音（WebAudio 现场合成，零音频文件）
 * ES module · 纯 JS · 零依赖（不 import 本工程任何文件：所需对象由宿主经 ctx 传入）
 * 不操作 DOM · 不 fetch · 不读墙钟 · 单例 AudioContext
 *
 *   import { createChipAudio } from './audio.js';
 *   const audio = createChipAudio({ bus: ctx.bus, music: m, state: ctx.state });
 *   audio.init()              首个用户手势里调一次（无 AudioContext → 静音降级，游戏照常）
 *   audio.play(name, data?)   按 cue 名/事件名直放 → bool；返回 false = 没响
 *   audio.tick(dt)            每帧调
 *   audio.mute(on?)           总静音开关（返回新状态）
 *
 * bus 事件 → cue（逐条对过上游实发事件名）：
 *   shot{by:'player'}→shot    hit → hit    kill → kill（100ms 内连杀至 3 声升调）
 *   game:collect{kind:'exp'|'scrap'|'coin'} → pickup_*    victory → victory（同时停 BGM）
 */

## fx-manifest-block
✓ 好样例（018 实际交付 · 逐块带 file+source+usage+校准）：
    {"file":"src/fx.js","name":"特效根+池+帧驱动","gdd":"§5.6 FX-01","source":"derived",
     "usage":{"when":"new FX(THREE,scene,{tier:'standard'}); 每帧 fx.update(dt)","calibration":"池=256 对象固定，不因连打增长（单测：2s 连打峰值 69 片）"}}

## manifest-bad
✗ 坏样例（018 真实卡死 2 小时的形状——自创顶层键 blocks 且验收只认 assets 数组）：
    {"run":1,"game":"…","blocks":[{"unit":"x"}]}      ← 顶层键不对 + 逐件缺 file/source

## log-line
✓ LOG.md 改动账一行格式（018 实例）：
    | 特效 R2 · 接 mod-a | 事件桥核对对齐 mod-a 现有载荷（hit/kill 只有 x,z → y 取默认）；A-10 记为已知限制；自检 44 项全过 | 与已落地模块对账 |
