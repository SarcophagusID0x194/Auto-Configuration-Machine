#!/usr/bin/env node
/* 界面设计师（ui）· 板载兜底（2026-11-27 二期B 界面专项）：未绑定管家引擎时的确定性骨架——
   按 docs/scene-map.json 的 UI 节点生成「已标注的 HUD 稿 + 页面流程图 + 六维解剖模板」，
   稿件直接过 uicheck 契约（组件全带 data-* 标注、source=scene-map.json）——程序岗有得照抄，
   界面设计师（绑定管家后）在此骨架上把六维解剖写实、按参考锚图重排。零 AI 成本。 */
import fs from 'node:fs';
import path from 'node:path';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const stageDir = path.resolve(arg('stage') || '.');
const runDir = path.resolve(arg('run') || stageDir + '/../..');
const ws = path.join(runDir, 'WorkSpace');
const uiDir = path.join(ws, 'docs', 'ui');
fs.mkdirSync(uiDir, { recursive: true });

/* 幂等：AI 设计师已写实稿（anatomy 有非模板内容）就不覆盖 */
const anatomyPath = path.join(uiDir, 'anatomy.md');
if (fs.existsSync(anatomyPath) && !/（待填/.test(fs.readFileSync(anatomyPath, 'utf8'))) {
  fs.writeFileSync(path.join(stageDir, 'result.md'), '## 界面设计师 · 交付说明\n\n- 已有写实界面稿（anatomy 非模板）——板载骨架不覆盖。\n');
  process.exit(0);
}

/* scene-map 的 UI 节点 → 标注组件 */
let uiNodes = [];
try {
  const sm = JSON.parse(fs.readFileSync(path.join(ws, 'docs', 'scene-map.json'), 'utf8'));
  uiNodes = (sm.nodes || []).filter((n) => n.group === 'UI');
} catch { /* 无 scene-map：用通用 HUD 四件兜底 */ }
if (!uiNodes.length) uiNodes = [
  { id: 'hud-lives', name: '生命' }, { id: 'hud-score', name: '分数' }, { id: 'hud-timer', name: '计时' }, { id: 'panel-result', name: '结算面板' },
];

const W = 1280, H = 720, PAD = 24, ROW = 92;
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const g = (n, i) => {
  const y = PAD + Math.floor(i / 3) * ROW, x = PAD + (i % 3) * 400;
  return '  <g data-id="' + esc(n.id) + '" data-name="' + esc(n.name) + '" data-kind="panel" data-parent="' + esc(n.parent || 'hud') + '" data-states="normal" data-action="" data-source="docs/scene-map.json">\n'
    + '    <rect x="' + x + '" y="' + y + '" width="360" height="64" rx="8" fill="#efe0c2" stroke="#5a3a28" stroke-width="2"/>\n'
    + '    <text x="' + (x + 16) + '" y="' + (y + 40) + '" font-size="22" fill="#5a3a28">' + esc(n.name) + '（' + esc(n.id) + '）｜作用：待界面设计师按参考锚图定位</text>\n  </g>';
};
const svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" font-family="system-ui">',
  '  <!-- 板载骨架（scene-map 驱动）· 位置为占位网格——界面设计师按解剖单六维重排并补交互态 -->',
  '  <rect width="' + W + '" height="' + H + '" fill="#fbf6ea"/>',
  ...uiNodes.slice(0, 15).map(g),
  '</svg>', ''].join('\n');
fs.writeFileSync(path.join(uiDir, 'hud.svg'), svg);

fs.writeFileSync(path.join(uiDir, 'flow.svg'), ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 240" width="800" height="240" font-family="system-ui">',
  '  <!-- 页面流程（板载骨架）· 界面设计师按 GDD 页面清单补全并写 data-trigger -->',
  '  <g data-id="flow-hud" data-kind="page" data-states="normal" data-source="docs/scene-map.json">',
  '    <rect x="40" y="80" width="160" height="64" rx="8" fill="#e8d3ac" stroke="#5a3a28" stroke-width="2"/>',
  '    <text x="64" y="120" font-size="20" fill="#5a3a28">开始页（待补）</text>',
  '    <path d="M 200 112 H 300" stroke="#5a3a28" stroke-width="2" marker-end="url(#ar)"/>',
  '  </g>',
  '  <g data-id="flow-game" data-kind="page" data-states="normal" data-source="docs/scene-map.json">',
  '    <rect x="300" y="80" width="160" height="64" rx="8" fill="#efe0c2" stroke="#5a3a28" stroke-width="2"/>',
  '    <text x="324" y="120" font-size="20" fill="#5a3a28">局内 HUD</text>',
  '  </g>',
  '  <defs><marker id="ar" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="#5a3a28" stroke-width="1.5"/></marker></defs>',
  '</svg>', ''].join('\n'));

fs.writeFileSync(path.join(uiDir, 'README.md'), ['# 界面稿 · 说明', '',
  '- 画风三句话：（板载骨架无画风——界面设计师按画面参数表 spec.json 的色板与参考锚图补写）',
  '- 参考锚图：refs/ 里用户贴的界面图 / refs/store-*.png 官方截图（每页一主锚，最多两张辅图并写明借什么）',
  '- 设计分辨率：1280×720（骨架基准；按契约目标平台可改，改则全稿统一）', ''].join('\n'));

fs.writeFileSync(anatomyPath, ['# 界面解剖单（六维定位——每项带出处；读不出写「缺口」，惯例写「假设，待校准」）', '',
  '| 维 | 本页定位（数字） | 出处 |', '|---|---|---|',
  '| 画风/风格 | （待填：色板⊂spec 色板 + 材质词 + 圆角/描边皮肤常量） | （待填） |',
  '| 比例 | （待填：元素 x/y/w/h + 占屏比 + 安全区） | （待填） |',
  '| 布局 | （待填：分区 + z 序 + 对齐网格） | （待填） |',
  '| 动画 | （待填：时长 ms + 缓动名 + 循环周期） | （待填） |',
  '| 节奏 | （待填：按下到反馈 <50ms 等） | （待填） |',
  '| 状态 | 骨架=panel/normal；交互组件须 pressed（toggle/choice 加 selected） | uicheck 契约 |', ''].join('\n'));

fs.writeFileSync(path.join(stageDir, 'result.md'), ['## 界面设计师 · 交付说明（板载骨架）', '',
  '- docs/ui/hud.svg（scene-map UI 节点逐个 data-* 标注）+ flow.svg + anatomy.md 模板 + README.md',
  '- 骨架是**占位网格**：位置/画风未经设计，anatomy 的「待填」会让机检判交付不通过（响亮失败=设计如此）。要跑通界面设计，把界面设计师绑定到管家引擎（OpenMausBot）写实六维解剖与图纸；读不出的维度写「缺口（原因）」，不要留「待填」。', ''].join('\n'));
console.log('[ui] 骨架就位：docs/ui/（hud.svg ' + uiNodes.length + ' 组件 + flow.svg + anatomy 模板）');
