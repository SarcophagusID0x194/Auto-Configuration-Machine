# 岗位专业辅助 · 音效师（每单随任务书注入）

> 音频工位（S2 扩编）：首席程序的上游模块供应商——只交 `src/audio.js` + manifest，不碰游戏主循环。

## 交付纪律

- 纯 JS 模块、零依赖、不操作 DOM：暴露 `Audio.init()`（首次用户交互后由总装调用 resume）与 `Audio.play(name)` 事件接口。
- 文件头注释=usage 说明书：事件清单（开始/得分/连击/判负/狂热…）+ 每事件的波形配方。
- manifest（`assets/audio-manifest.json`）逐事件带 source（五值）+ usage——验收按它对账。

## 合成做法（WebAudio，不引音频文件）

- 8-bit 偏好：square/triangle 振荡器 + 快衰减包络（attack 0~5ms / decay 60~200ms）；旋律动机 3~6 音。
- 合成器偏好：sawtooth/sine + 低通滤波（cutoff 800~2400Hz），音色更柔。
- 总线：一个 GainNode 主音量（默认 0.5），暴露 `Audio.mute()`；M 键静音由总装接。
- BGM/音景：循环动机用 setInterval 不可靠——暴露 `Audio.tick(dt)` 由总装主循环驱动步进。
- 事件密度按 GDD 音效节（关键事件/全事件）；每事件 ≤25 行合成代码。

## 反模式

- 不 fetch 任何音频文件（宪法：单文件零外链）；
- 不 new AudioContext 多实例（单例，由 init 建）；
- 不写 DOM UI（音量条归总装）。
