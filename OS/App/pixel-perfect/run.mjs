#!/usr/bin/env node
/**
 * run.mjs —— 像素图完美化（伪像素 → 完美像素）· 平台原生工具 pixel-perfect
 * ============================================================================
 * 确定性图像处理，非 AI：网格识别（能量候选+强边界落位择优，含相位）→ 每格主色吸附（众数，不混色）→ 调色板量化 → 去抗锯齿（alpha 阈值）→ 整数倍导出。
 * 单文件自包含（PNG 编解码打平在内，零 npm——node:zlib + 手写 chunk 处理），便于模板 tools/ 随线拷。
 *
 * CLI：node run.mjs --in <图|文件夹> [--out <路径>] [--size 16] [--colors 128] [--scale 1]
 *                  [--alpha 128] [--palette <png|json>]
 *   单图默认输出=同目录 <名>-perfect.png；文件夹默认输出=同级 <名>-perfect/（只扫顶层 *.png，跳过已带 -perfect）
 * 输出：人读行 + 末行 JSON 报告（pixel-perfect@1，可序列化）；exit 0=全过 1=有失败 2=用法错
 * 三入口共用本脚本：工具页（不入库）/ 原生工具节点（入库 tool-pixel-perfect）/ 模板 tools/。
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

/* ================= PNG codec（解码到 RGBA8 / 从 RGBA8 编码；bitDepth 8、非隔行） ================= */

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }; // colorType → 通道数（bitDepth 8）

/** 解码 PNG → { width, height, rgba:Uint8Array(w*h*4) }。支持 colorType 0/2/3/4/6，bitDepth 8，非隔行 */
export function decodePng(buf) {
  if (!buf.subarray(0, 8).equals(PNG_SIG)) throw new Error('不是 PNG 文件（签名不符）');
  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  let plte = null, trns = null;
  const idat = [];
  for (let off = 8; off < buf.length;) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9]; interlace = data[12];
    } else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len; // len + type + data + crc
  }
  if (!width || !height) throw new Error('IHDR 缺失/非法尺寸');
  if (bitDepth !== 8) throw new Error(`暂只支持 bitDepth 8（实为 ${bitDepth}）——用 sips 等先转 8bit`);
  if (interlace) throw new Error('暂不支持隔行 PNG（interlace=Adam7）——先转非隔行');
  const ch = CHANNELS[colorType];
  if (!ch) throw new Error(`不支持 colorType ${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  // 反滤波（filters 0-4：None/Sub/Up/Average/Paeth）
  const stride = width * ch;
  const pix = new Uint8Array(stride * height);
  let rp = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[rp++];
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const a = x >= ch ? pix[i - ch] : 0;           // 左（同通道）
      const b = y > 0 ? pix[i - stride] : 0;         // 上
      const c = x >= ch && y > 0 ? pix[i - stride - ch] : 0; // 左上
      let v = raw[rp++];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`非法滤波器 ${filter}`);
      pix[i] = v & 0xff;
    }
  }
  // 展开到 RGBA
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++, j += 4) {
    if (colorType === 0) { const g = pix[i]; rgba[j] = rgba[j + 1] = rgba[j + 2] = g; rgba[j + 3] = 255; }
    else if (colorType === 2) { rgba[j] = pix[i * 3]; rgba[j + 1] = pix[i * 3 + 1]; rgba[j + 2] = pix[i * 3 + 2]; rgba[j + 3] = 255; }
    else if (colorType === 3) {
      const idx = pix[i] * 3;
      if (!plte || idx + 2 >= plte.length + 3) throw new Error('调色板索引越界（PLTE 缺失/过短）');
      rgba[j] = plte[idx]; rgba[j + 1] = plte[idx + 1]; rgba[j + 2] = plte[idx + 2];
      rgba[j + 3] = trns && pix[i] < trns.length ? trns[pix[i]] : 255;
    } else if (colorType === 4) { const g = pix[i * 2]; rgba[j] = rgba[j + 1] = rgba[j + 2] = g; rgba[j + 3] = pix[i * 2 + 1]; }
    else { rgba[j] = pix[i * 4]; rgba[j + 1] = pix[i * 4 + 1]; rgba[j + 2] = pix[i * 4 + 2]; rgba[j + 3] = pix[i * 4 + 3]; }
  }
  return { width, height, rgba };
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

/** RGBA8 → PNG Buffer（filter 0 + deflate） */
export function encodePng({ width, height, rgba }) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // 每行滤波器= None
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // bitDepth 8 / RGBA
  return Buffer.concat([
    PNG_SIG, chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ================= 算法：量化 / 吸附 / 去杂边 / 整数倍导出 ================= */

/** median-cut 量化：colors=[ [r,g,b], … ] → n 色调色板 */
export function medianCut(colors, n) {
  if (!colors.length) return [[0, 0, 0]];
  let buckets = [colors];
  while (buckets.length < n) {
    let bi = -1, bRange = -1, bCh = 0;
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (b.length < 2) continue;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
        if (hi - lo > bRange) { bRange = hi - lo; bi = i; bCh = c; }
      }
    }
    if (bi < 0) break; // 全是单色桶，分不动了
    const b = buckets[bi].slice().sort((x, y) => x[bCh] - y[bCh]);
    buckets.splice(bi, 1, b.slice(0, b.length >> 1), b.slice(b.length >> 1));
  }
  return buckets.map((b) => {
    let r = 0, g = 0, bl = 0;
    for (const p of b) { r += p[0]; g += p[1]; bl += p[2]; }
    return [Math.round(r / b.length), Math.round(g / b.length), Math.round(bl / b.length)];
  });
}

const dist2 = (p, r, g, b) => (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;

/**
 * 梯度剖面：Gx[x]=第 x 列的竖向边缘强度、Gy[y]=第 y 行的横向边缘强度（RGBA 四通道 L1）。
 * 每个像素的边缘按主导方向分轴（竖边缘→列、横边缘→行）：对角线轮廓（剑刃、圆角边框）不再把
 * 周期信号摊平到每一列——2026-11-16 剑图标事故的根因之一（无向求和下真网格能量比掉到门槛之下）。
 * 网格识别与相位对齐都只看这两条曲线，O(W·H) 一次算完。
 */
function gradientProfiles({ width, height, rgba }) {
  const Gx = new Float64Array(width), Gy = new Float64Array(height);
  for (let y = 1; y < height; y++) {
    for (let x = 1; x < width; x++) {
      const j = (y * width + x) * 4, l = j - 4, u = j - width * 4;
      const dH = Math.abs(rgba[j] - rgba[l]) + Math.abs(rgba[j + 1] - rgba[l + 1]) + Math.abs(rgba[j + 2] - rgba[l + 2]) + Math.abs(rgba[j + 3] - rgba[l + 3]);
      const dV = Math.abs(rgba[j] - rgba[u]) + Math.abs(rgba[j + 1] - rgba[u + 1]) + Math.abs(rgba[j + 2] - rgba[u + 2]) + Math.abs(rgba[j + 3] - rgba[u + 3]);
      if (dH >= dV) Gx[x] += dH - dV; else Gy[y] += dV - dH;
    }
  }
  return { Gx, Gy };
}

/**
 * 给定间距 p，找切线正好落在块边界上的相位 o∈[0,p)：ratio=切线处平均梯度 / 整体平均梯度（1≈随机，越大越对齐）。
 * 并列（≤3%）取最小相位——1px 描边/抗锯齿让「块起点」与「描边起点」分数几乎相同，定死取法避免同图两次结果不同。
 */
function bestPhase(G, p) {
  let mean = 0;
  for (let i = 0; i < G.length; i++) mean += G[i];
  mean /= G.length || 1;
  if (!mean) return { o: 0, ratio: 1 };
  const scores = new Float64Array(p);
  let best = 0;
  for (let o = 0; o < p; o++) {
    let s = 0, c = 0;
    for (let x = o || p; x < G.length; x += p) { s += G[x]; c++; } // x=0 是图边不是切线（梯度恒 0）：相位 0 从 p 起算，否则相位 0 永远吃亏
    scores[o] = c ? s / c : 0;
    if (scores[o] > best) best = scores[o];
  }
  for (let o = 0; o < p; o++) if (scores[o] >= best * 0.97) return { o, ratio: scores[o] / mean };
  return { o: 0, ratio: best / mean };
}

/** 强边界落位率（auto 择优核心信号）：强梯度（>3×均值）的列/行里，落在格边界之外的比例。
 *  真网格 → 艺术边缘全部落在边界上 → ≈0；错网格把强边缘切在格内 → 高；照片无周期 → ≈1−1/p（普遍高）。
 *  只看「强」边缘：抗锯齿弥散梯度和柔渐变（暗色边框）不参与——正是它们把能量法和残差法带偏的。 */
function strongInsideShare(G, p, o) {
  let mean = 0;
  for (let i = 0; i < G.length; i++) mean += G[i];
  mean /= G.length || 1;
  const strongK = mean * 3;
  let inside = 0, total = 0;
  for (let i = 1; i < G.length; i++) {
    if (G[i] <= strongK) continue;
    total += G[i];
    if ((i - o) % p !== 0) inside += G[i];
  }
  return total ? inside / total : 1;
}

/**
 * 伪像素网格识别（size=auto 用）：候选 p∈[4..cap] 每个取最佳相位，按「强边界落位率」择优——
 * 2026-11-16 两连事故教训：能量切线比（单峰，暗边框柔渐变压过真网格）与吸附残差（细格天然占优）
 * 单独使用都会锁错；强边界落位直接回答「艺术边缘是否与格线对齐」，是唯一对症的信号。
 * 「有网格」判定：E_min < 0.30（多数强边缘成周期）或 E_min 与中位数有明显凹陷（<0.6×）；
 * 不满足 = 强边缘不成任何周期（照片/真像素小图）→ null（调用方回退 1:1 / ≈64 格）。
 * 尺寸取 E 达标（E_min+0.08）里最粗的：真间距的倍数也部分对齐（隔倍落位），要最粗「完美像素」粒度。
 * @returns {{size:number,ox:number,oy:number,score:number}|null}
 */
export function detectGrid(img) {
  const r = detectGridDebug(img);
  return r && r.size ? { size: r.size, ox: r.ox, oy: r.oy, score: r.ratio } : null;
}

/** 诊断版：返回完整候选表（p/相位/能量比/强边界落位率）与选择理由——自测与调参用，detectGrid 是它的收窄视图 */
export function detectGridDebug(img) {
  const { width, height } = img;
  const cap = Math.min(64, Math.floor(Math.min(width, height) / 4)); // 每轴至少 4 个周期才谈周期性
  if (cap < 4) return null;
  const { Gx, Gy } = gradientProfiles(img);
  const table = [];
  for (let p = 4; p <= cap; p++) {
    const px = bestPhase(Gx, p), py = bestPhase(Gy, p);
    const inside = Math.max(strongInsideShare(Gx, p, px.o), strongInsideShare(Gy, p, py.o)); // 两轴取差者：任一轴没周期即非真网格
    table.push({ p, ox: px.o, oy: py.o, ratio: (px.ratio + py.ratio) / 2, inside });
  }
  const sorted = table.slice().sort((a, b) => a.inside - b.inside);
  const eMin = sorted[0].inside;
  const median = sorted[Math.floor(sorted.length / 2)].inside;
  const reason = { eMin, median, tol: eMin + 0.08 };
  const hasGrid = eMin < 0.3 || eMin < median * 0.6;
  if (!hasGrid) return { size: 0, reason: { ...reason, reject: '强边界无周期（照片/真像素小图）' }, table };
  const pick = table.slice().sort((a, b) => b.p - a.p).find((c) => c.inside <= reason.tol); // 达标里取最粗
  return pick ? { size: pick.p, ox: pick.ox, oy: pick.oy, ratio: pick.ratio, inside: pick.inside, reason, table }
              : { size: 0, reason: { ...reason, reject: '无候选进容差（兜底）' }, table };
}

/** 兼容旧签名：只要块尺寸（0=无明显网格） */
export function detectBlockSize(img) {
  return detectGrid(img)?.size ?? 0;
}

/** 读调色板文件：.png 取不透明色集；.json 取 [[r,g,b],…] */
export function paletteFromFile(file) {
  if (file.endsWith('.json')) {
    const arr = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(arr) || !arr.length || !Array.isArray(arr[0])) throw new Error(`调色板 JSON 形态不对：要 [[r,g,b],…]`);
    return arr.slice(0, 256).map(([r, g, b]) => [r & 255, g & 255, b & 255]);
  }
  const { rgba } = decodePng(fs.readFileSync(file));
  const seen = new Map();
  for (let j = 0; j < rgba.length; j += 4) {
    if (rgba[j + 3] < 255) continue; // 半透明不进调色板（完美像素=实色）
    seen.set(`${rgba[j]},${rgba[j + 1]},${rgba[j + 2]}`, [rgba[j], rgba[j + 1], rgba[j + 2]]);
  }
  if (!seen.size) throw new Error('调色板 PNG 里没有不透明色');
  return [...seen.values()].slice(0, 256);
}

/**
 * 完美化一张图。
 * @param {{width:number,height:number,rgba:Uint8Array}} img
 * @param {{size?:number,colors?:number,scale?:number,alpha?:number,palette?:number[][]}} opt
 * @returns {{rgba:Uint8Array,width:number,height:number,palette:number[][],cells:{x:number,y:number},paletteMode:string,size:number,sizeMode:string,ox:number,oy:number}}
 */
export function perfectImage(img, opt = {}) {
  // 网格尺寸解析：手填 px 优先；auto/0/非数=自动（识别伪像素网格 → 真像素小图 1:1 → 大图≈短边 64 格）
  let size = Math.floor(Number(opt.size));
  let sizeMode = Number.isFinite(size) && size >= 1 ? 'manual' : null;
  let ox = 0, oy = 0; // 网格相位：切线落在块边界上的偏移（识别得出；手填/估算也做相位对齐）
  if (!sizeMode) {
    const g = detectGrid(img);
    if (g) { size = g.size; ox = g.ox; oy = g.oy; sizeMode = 'auto'; } // 识别=伪像素块尺寸+相位
    else {
      const minSide = Math.min(img.width, img.height);
      size = minSide <= 128 ? 1 : Math.max(2, Math.round(minSide / 64));
      sizeMode = minSide <= 128 ? 'pixel' : 'approx'; // 原生像素(1:1 只量化) / 估(≈64 格)
    }
  }
  size = Math.max(1, size);
  if (size > 1 && sizeMode !== 'auto') { // 手填/估算的间距也要对相位：切线尽量落在边上，少跨块
    const { Gx, Gy } = gradientProfiles(img);
    ox = bestPhase(Gx, size).o; oy = bestPhase(Gy, size).o;
  }
  // 相位场：分块局部微调——AI 画的块整图缓慢漂移，全局相位在漂移大的区域必然跨块；
  // 以 8 格为片（步距 4、重叠）、每片在 ±R px 内找切线梯度最高的 (dx,dy)，格子取所在片的偏移（实测跨块格 -67%）
  let field = null;
  if (size > 1) {
    // 相位场只用 RGB 梯度：含 alpha 的话主体轮廓边的梯度巨大，会把分片搜索带偏到轮廓上
    const { width: fW, height: fH, rgba: fR } = img;
    const Gx = new Float64Array(fW), Gy = new Float64Array(fH);
    for (let y = 0; y < fH; y++) for (let x = 1; x < fW; x++) { const j = (y * fW + x) * 4, k = j - 4; Gx[x] += Math.abs(fR[j] - fR[k]) + Math.abs(fR[j + 1] - fR[k + 1]) + Math.abs(fR[j + 2] - fR[k + 2]); }
    for (let y = 1; y < fH; y++) for (let x = 0; x < fW; x++) { const j = (y * fW + x) * 4, k = j - fW * 4; Gy[y] += Math.abs(fR[j] - fR[k]) + Math.abs(fR[j + 1] - fR[k + 1]) + Math.abs(fR[j + 2] - fR[k + 2]); }
    const gwF = Math.ceil((img.width - (ox > 0 ? ox - size : 0)) / size), ghF = Math.ceil((img.height - (oy > 0 ? oy - size : 0)) / size);
    const TW = 8, STEP = 4, R = Math.min(4, size - 1);
    const tiles = new Map();
    for (let ty = 0; ty < ghF; ty += STEP) for (let tx = 0; tx < gwF; tx += STEP) {
      const cxB = Math.min(gwF - 1, tx + TW - 1), cyB = Math.min(ghF - 1, ty + TW - 1);
      let best = null;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        let sum = 0, cnt = 0;
        for (let cx = tx; cx <= cxB; cx++) { const cut = Math.round(ox + cx * size) + dx; if (cut > 0 && cut < img.width) { for (const t of [cut - 1, cut, cut + 1]) sum += Gx[t] ?? 0; cnt++; } }
        for (let cy = ty; cy <= cyB; cy++) { const cut = Math.round(oy + cy * size) + dy; if (cut > 0 && cut < img.height) { for (const t of [cut - 1, cut, cut + 1]) sum += Gy[t] ?? 0; cnt++; } }
        if (cnt && (!best || sum / cnt > best.s)) best = { dx, dy, s: sum / cnt };
      }
      if (best) tiles.set(`${tx},${ty}`, best);
    }
    const nearestTile = (cx, cy) => {
      const k = `${cx},${cy}`;
      if (tiles.has(k)) return tiles.get(k);
      let best = null, bd = Infinity;
      for (const [kk, v] of tiles) { const [a, b] = kk.split(',').map(Number); const d = (a - cx) ** 2 + (b - cy) ** 2; if (d < bd) { bd = d; best = v; } }
      return best;
    };
    field = (cx, cy) => { const t = nearestTile(Math.floor(cx / STEP) * STEP, Math.floor(cy / STEP) * STEP); return t ? t.dx : 0; };
    field.dyAt = (cx, cy) => { const t = nearestTile(Math.floor(cx / STEP) * STEP, Math.floor(cy / STEP) * STEP); return t ? t.dy : 0; };
  }
  const sRaw = String(opt.scale ?? '1').trim().toLowerCase();
  const toOrig = sRaw === 'orig' || sRaw === '原尺寸';
  const scale = toOrig ? 1 : Math.max(1, Math.floor(Number(sRaw) || 1)); // orig=导出时严格回原图尺寸（见末尾 toOrig 分支）；数字=整数倍
  const alphaTh = Math.min(255, Math.max(0, Math.floor(Number(opt.alpha ?? 128))));
  const { width, height, rgba } = img;
  // 相位 o>0 时首格是 [0,o) 的残格（网格起点 o−size），不丢图边
  const sx = ox > 0 ? ox - size : 0, sy = oy > 0 ? oy - size : 0;
  const gw = Math.ceil((width - sx) / size), gh = Math.ceil((height - sy) / size);

  // ① 网格吸附：每格取**主色**（4bit 分桶取众数桶、桶内均值）而非均值——跨块/抗锯齿的格子不再搅出图里不存在的"第三色"（虚化边的根源）；
  //    半透明像素（alpha<阈值）不参与取色（它们是抗锯齿杂边）；格子均值 alpha < 阈值 → 全透明格
  const cells = new Array(gw * gh); // {r,g,b,a,opaque}
  let splitCells = 0;
  const opaqueColors = [];
  for (let cy = 0; cy < gh; cy++) {
    for (let cx = 0; cx < gw; cx++) {
      const ldx = field ? field(cx, cy) : 0, ldy = field ? field.dyAt(cx, cy) : 0;
      const x0 = Math.max(0, sx + cx * size + ldx), y0 = Math.max(0, sy + cy * size + ldy);
      const x1 = Math.min(width, sx + (cx + 1) * size + ldx), y1 = Math.min(height, sy + (cy + 1) * size + ldy);
      let a = 0, n = 0;
      const bins = new Map(); // key=RGB 各取高 4 位 → {n,r,g,b}
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const j = (y * width + x) * 4;
        a += rgba[j + 3]; n++;
        if (rgba[j + 3] < alphaTh) continue;
        const key = ((rgba[j] >> 4) << 8) | ((rgba[j + 1] >> 4) << 4) | (rgba[j + 2] >> 4);
        let e = bins.get(key);
        if (!e) { e = { n: 0, r: 0, g: 0, b: 0 }; bins.set(key, e); }
        e.n++; e.r += rgba[j]; e.g += rgba[j + 1]; e.b += rgba[j + 2];
      }
      const opaque = n > 0 && a / n >= alphaTh && bins.size > 0;
      let c;
      if (!opaque) c = { r: 0, g: 0, b: 0, a: 0, opaque: false };
      else {
        // 先近色聚类再取众数：同一色的碎片（渐变深浅红散在多个 4bit 桶）合并成一簇，
        // 否则「散落的多数」会输给「紧凑的少数」（樱桃顶红穹顶被黄色描边整格吃掉的根源）
        const arr = [...bins.values()].sort((x, y) => y.n - x.n);
        const clusters = [];
        for (const e of arr) {
          const mr = e.r / e.n, mg = e.g / e.n, mb = e.b / e.n;
          const hit = clusters.find((k) => Math.abs(k.r / k.n - mr) <= 28 && Math.abs(k.g / k.n - mg) <= 28 && Math.abs(k.b / k.n - mb) <= 28);
          if (hit) { hit.n += e.n; hit.r += e.r; hit.g += e.g; hit.b += e.b; }
          else clusters.push({ n: e.n, r: e.r, g: e.g, b: e.b });
        }
        clusters.sort((x, y) => y.n - x.n); // 合并后再排：最大簇才是主色（最先建的簇只是最大的单桶，不一定最大）
        const top = clusters[0];
        const totO = clusters.reduce((acc, k) => acc + k.n, 0); // 不透明像素数（跨块比例的分母；局部相位后窗口可能带透明边）
        if (clusters[1]) { // 跨块格：主簇占比 <70%、次簇 ≥15% 且两簇色差得远（任一通道差 ≥40，排除块内渐变）——小于一格的细节会被主色吸收，网格吸附的固有取舍，报告可见
          const sec = clusters[1];
          if (top.n / (totO || 1) < 0.7 && sec.n / (totO || 1) >= 0.15 && Math.max(Math.abs(top.r / top.n - sec.r / sec.n), Math.abs(top.g / top.n - sec.g / sec.n), Math.abs(top.b / top.n - sec.b / sec.n)) >= 40) splitCells += 1;
        }
        c = { r: Math.round(top.r / top.n), g: Math.round(top.g / top.n), b: Math.round(top.b / top.n), a: 255, opaque: true };
      }
      cells[cy * gw + cx] = c;
      if (opaque) opaqueColors.push([c.r, c.g, c.b]);
    }
  }

  // ② 调色板：给定（paletteFromFile/外部）或自动量化；③ 每格吸到最近调色板色
  let palette, paletteMode;
  const colorCount = Math.floor(Number(opt.colors ?? 128));
  if (Array.isArray(opt.palette) && opt.palette.length) {
    palette = opt.palette.slice(0, 256); paletteMode = 'file';
  } else if (!(colorCount > 0)) {
    palette = []; paletteMode = 'off'; // 0=不量化：保留每格主色原色（主色吸附后颜色本就有限）
  } else {
    palette = medianCut(opaqueColors, Math.min(256, Math.max(2, colorCount)));
    paletteMode = 'auto';
  }
  const nearest = new Map(); // 格色 → 索引（量化后同色格复用，省扫描）
  const uniq = new Map(); // 不量化时收集唯一格色（仅报告用）
  const out = new Uint8Array(gw * gh * 4);
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i], j = i * 4;
    if (!c.opaque) continue; // 透明格保持 (0,0,0,0)
    let r8 = c.r, g8 = c.g, b8 = c.b;
    if (paletteMode !== 'off') {
      const key = `${r8},${g8},${b8}`;
      let pi = nearest.get(key);
      if (pi == null) {
        pi = 0; let best = Infinity;
        for (let k = 0; k < palette.length; k++) { const d = dist2(palette[k], r8, g8, b8); if (d < best) { best = d; pi = k; } }
        nearest.set(key, pi);
      }
      r8 = palette[pi][0]; g8 = palette[pi][1]; b8 = palette[pi][2];
    } else {
      const key = `${r8},${g8},${b8}`;
      if (!uniq.has(key)) uniq.set(key, [r8, g8, b8]);
    }
    out[j] = r8; out[j + 1] = g8; out[j + 2] = b8; out[j + 3] = 255;
  }
  const uniqColors = paletteMode === 'off' ? uniq.size : null;
  if (paletteMode === 'off') palette = [...uniq.values()].slice(0, 1024);

  // ④ 整数倍最近邻导出
  if (toOrig) {
    // orig=严格回原图尺寸：格图按网格几何最近邻重采样到 (width,height)——残格/相位不再多出像素，输出与输入等大
    const scaled = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      const row = Math.min(gh - 1, Math.max(0, Math.floor((y - sy) / size)));
      for (let x = 0; x < width; x++) {
        const col = Math.min(gw - 1, Math.max(0, Math.floor((x - sx) / size)));
        const s = (row * gw + col) * 4, d = (y * width + x) * 4;
        scaled[d] = out[s]; scaled[d + 1] = out[s + 1]; scaled[d + 2] = out[s + 2]; scaled[d + 3] = out[s + 3];
      }
    }
    return { rgba: scaled, width, height, palette, cells: { x: gw, y: gh }, paletteMode, size, sizeMode, ox, oy, splitCells, uniqColors, scale: 'orig' };
  }
  if (scale === 1) return { rgba: out, width: gw, height: gh, palette, cells: { x: gw, y: gh }, paletteMode, size, sizeMode, ox, oy, splitCells, uniqColors, scale };
  const scaled = new Uint8Array(gw * scale * gh * scale * 4);
  for (let y = 0; y < gh * scale; y++) for (let x = 0; x < gw * scale; x++) {
    const s = ((y / scale | 0) * gw + (x / scale | 0)) * 4, d = (y * gw * scale + x) * 4;
    scaled[d] = out[s]; scaled[d + 1] = out[s + 1]; scaled[d + 2] = out[s + 2]; scaled[d + 3] = out[s + 3];
  }
  return { rgba: scaled, width: gw * scale, height: gh * scale, palette, cells: { x: gw, y: gh }, paletteMode, size, sizeMode, ox, oy, splitCells, uniqColors, scale };
}

/* ================= CLI（工具页/节点/模板 workers 都经这一入口） ================= */

function fail2(msg) { console.error(`✗ ${msg}`); process.exit(2); }

async function main() {
  const argv = process.argv.slice(2);
  const flag = (k) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
  const input = flag('in');
  if (!input) fail2('用法：node run.mjs --in <图|文件夹> [--out <路径>] [--size auto] [--colors 128] [--scale 1|orig] [--alpha 128] [--palette <png|json>]');
  const opt = {
    size: flag('size') ?? 'auto', // auto=自动识别伪像素网格（真像素小图 1:1；大图/照片≈短边 64 格）
    colors: Number(flag('colors') ?? 128),
    scale: flag('scale') ?? '1', alpha: Number(flag('alpha') ?? 128), // scale 原样传（数字或 orig），perfectImage 解析
    ...(flag('palette') ? { palette: paletteFromFile(flag('palette')) } : {}),
  };
  const stat = fs.existsSync(input) ? fs.statSync(input) : null;
  if (!stat) fail2(`输入不存在：${input}`);

  const targets = stat.isDirectory()
    ? fs.readdirSync(input).filter((f) => f.toLowerCase().endsWith('.png') && !/-perfect\.png$/i.test(f))
        .map((f) => path.join(input, f))
    : [input];
  const outSpec = flag('out');
  const outDirOf = () => {
    if (!outSpec) return stat.isDirectory() ? `${input.replace(/\/+$/, '')}-perfect` : path.dirname(input);
    fs.mkdirSync(outSpec, { recursive: true });
    return outSpec;
  };
  const outDir = outDirOf();
  if (stat.isDirectory() && !targets.length) fail2(`文件夹里没有待处理 PNG（跳过已带 -perfect 的输出）：${input}`);

  const report = { tool: 'pixel-perfect@1', input: path.resolve(input), params: { size: opt.size, colors: opt.colors, scale: opt.scale, alpha: opt.alpha, palette: flag('palette') ?? null }, outputs: [], failures: [], summary: { total: targets.length, ok: 0, failed: 0 } };
  for (const file of targets) {
    const t0 = Date.now();
    try {
      const img = decodePng(fs.readFileSync(file));
      const r = perfectImage(img, opt);
      const outFile = stat.isDirectory()
        ? path.join(outDir, path.basename(file).replace(/\.png$/i, '') + '-perfect.png')
        : path.join(outDir, (path.basename(file).replace(/\.png$/i, '')) + '-perfect.png');
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, encodePng(r));
      // inputFile=本件的输入路径（工具页前后对照预览用；API 层会把 file/inputFile 转根内相对）
      report.outputs.push({ file: path.resolve(outFile), inputFile: path.resolve(file), ok: true, in: { w: img.width, h: img.height }, out: { w: r.width, h: r.height }, cells: r.cells, splitCells: r.splitCells ?? 0, scale: r.scale, grid: { size: r.size, mode: r.sizeMode, ox: r.ox, oy: r.oy }, paletteColors: r.uniqColors ?? r.palette.length, paletteMode: r.paletteMode, ms: Date.now() - t0 });
      report.summary.ok += 1;
      console.log(`OK ${path.basename(file)} → ${path.basename(outFile)}（${img.width}x${img.height} → ${r.width}x${r.height}，网格 ${r.size}px[${r.sizeMode}]@${r.ox},${r.oy}，${r.cells.x}x${r.cells.y} 格，跨块 ${r.splitCells ?? 0}，调色板 ${r.paletteMode}:${r.uniqColors ?? r.palette.length} 色，${Date.now() - t0}ms）`);
    } catch (err) {
      report.failures.push({ file: path.resolve(file), error: err.message });
      report.summary.failed += 1;
      console.log(`FAIL ${path.basename(file)}：${err.message}`);
    }
  }
  console.log(`pixel-perfect：${report.summary.ok}/${report.summary.total} 件完成`);
  console.log(JSON.stringify(report));
  process.exit(report.summary.failed ? 1 : 0);
}

// 直接跑=CLI；被 import=库（服务端/自测复用 codec 与算法）
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => fail2(e.message));
}
