# 音效合成配方（WebAudio 参数级）· App 独有素材

> minigame-develop-flow 专属。发起参数 sound=8-bit 或 合成器 时必读；sound=无 则整页跳过且不做音频接口。

## 基础接线（一次搭建，全游戏共用）

```js
let AC, master;
function audioInit() {           // 首次用户交互（keydown/mousedown）里调用；M 键切 master.gain
  AC = new (window.AudioContext || window.webkitAudioContext)();
  master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
}
function tone(freq, dur, type = 'square', vol = 0.25, when = 0, slide = 0) {
  const t0 = AC.currentTime + when;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);      // 快速衰减包络=8-bit 质感
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
}
```

## 事件动机表（8-bit：square/三角波；合成器：sawtooth+sine、音量降 30%）

| 事件 | 配方 |
|---|---|
| 开局 | tone(330,.09); tone(440,.09,'square',.25,.09); tone(660,.12,'square',.25,.18) |
| 得分 | tone(660,.06,'square',.22); tone(880,.08,'square',.22,.06) |
| 连击档位升级 | tone(880,.05,'square',.2); tone(1175,.09,'square',.2,.05) |
| 狂热启动 | 四音上行琶音 523/659/784/1047 各 .07s，间隔 .06s，最后一个 .14s |
| 判负 | 三音下行 392/311/233 各 .12s（type='triangle' 更沉）；tone(110,.3,'sawtooth',.15,.36) 收尾 |
| 狂热期间背景 | 每 0.5s 一记 tone(1760,.03,'square',.06) 轻脉冲（只在狂热中） |

## 规则

- 全部现场合成，**零音频文件**；音量总线只有 master 一个 GainNode；M 键静音（gain 0/0.5 切换）。
- 单事件 ≤3 个音；音长 ≤0.3s；同时发声 ≤2（新事件顶掉旧的即可，不做混音调度）。
- AudioContext 必须在首次用户交互后创建（自动播放策略），resume() 兜底。
