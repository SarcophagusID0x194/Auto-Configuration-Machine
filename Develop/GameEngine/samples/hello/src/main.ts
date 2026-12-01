// 浏览器壳：找画布、挂后端、接输入、起帧循环。游戏逻辑都在 game.ts，这里只有「怎么在浏览器里跑起来」。
import { attachInput, startLoop } from '../../../modules/input/browser/src/index.ts';
import { createCanvasBackend } from '../../../modules/render/canvas2d/src/index.ts';
import { CFG, createGame } from './game.ts';

/** 画布的像素是设计尺寸的几倍：字和线更清楚 */
const SCALE = 2;
const TAU = Math.PI * 2;

/** 方块的图集，现画一张：两格，睁眼、眨眼。正式项目里这是资源对象，这里是样例，就地画 */
function drawBlob(): CanvasImageSourceLike {
  const c = document.createElement('canvas');
  c.width = 72;
  c.height = 36;
  const g = c.getContext('2d');
  if (!g) throw new Error('拿不到画布，画不了图集');
  for (let f = 0; f < 2; f++) {
    const x = f * 36 + 18;
    g.fillStyle = '#4fc3f7';
    g.beginPath();
    g.arc(x, 18, 16, 0, TAU);
    g.fill();
    if (f === 0) {
      for (const dx of [-6, 6]) {
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(x + dx, 14, 5, 0, TAU);
        g.fill();
        g.fillStyle = '#263238';
        g.beginPath();
        g.arc(x + dx, 15, 2.5, 0, TAU);
        g.fill();
      }
    } else {
      g.strokeStyle = '#263238';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - 10, 14);
      g.lineTo(x - 2, 14);
      g.moveTo(x + 2, 14);
      g.lineTo(x + 10, 14);
      g.stroke();
    }
    g.strokeStyle = '#263238';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, 20, 6, 0.2, Math.PI - 0.2);
    g.stroke();
  }
  return c;
}

const canvas = document.getElementById('game') as unknown as CanvasLike;
canvas.width = CFG.w * SCALE;
canvas.height = CFG.h * SCALE;

const { world, ui } = createGame();
// 世界坐标就是设计尺寸里的像素：相机对着画面正中，放大 SCALE 倍
world.camera = { x: CFG.w / 2, y: CFG.h / 2, zoom: SCALE, w: canvas.width, h: canvas.height };

const backend = createCanvasBackend(canvas, { background: '#1b2430', onWarn: (m) => void world.log.warn('画面', m) });
backend.add('blob', { img: drawBlob(), cols: 2, rows: 1 });
world.backend = backend;

const driver = attachInput(canvas, world, { ui });
const loop = startLoop(world, driver);

// 调试口：无头浏览器的端到端测试靠它读状态、读画面
const debug = window as unknown as { __game: unknown };
debug.__game = { world, ui, driver, loop, cfg: CFG, scale: SCALE };
