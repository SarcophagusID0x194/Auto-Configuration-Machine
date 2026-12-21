#!/usr/bin/env node
/** 整合台（packer）· 板载 worker：汇合 程序+美术+策划 的交付 → output/（单文件 game.html + build.zip + report.md）
 *  资产以 data:URI 内联进 game.html（断网双击可玩）；build.zip 保 src/assets/gdd 可追溯重建。
 *  vite 分支（2026-11-21 厂长拍板「原型工程直用」）：WorkSpace/src 是多文件工程（package.json 在）时
 *  npm install + vite build → dist/ → 内联成单文件（脚本/样式全嵌，assets/ 文件随包）；资产注入与
 *  __ASSETS__ 占位不适用（原型自管资产），只注入调改台钩子。 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { collectDir, sha256, zipStore } from './_lib.mjs';
import { PLAYGROUND_SRC } from './_playground.mjs';
import { EXT_SRC } from './_ext.mjs';
import { PGADDR_SRC } from './_pgaddr.mjs';
import { objectsOf, activeFile } from '../runner/assets.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const stageDir = path.resolve(arg('stage') || '.');
const runDir = path.resolve(arg('run') || stageDir + '/../..');
/* 构建模式（2026-11-23 厂长拍板「发布的时候可以关闭它」）：
   调试版（默认）= 游戏本体 + 调试层（调改台钩子 + 对象扩展槽）——验收、调改期用；
   发布版（--release）= 只有游戏本体，调试层整段不注入，vite 构建带 PG_RELEASE=1（游戏代码据此甩掉调试模块）。
   --out 指定输出文件（发布岗出 final/game.html 用）；不给=WorkSpace/output/game.html */
const RELEASE = process.argv.includes('--release');
const OUT = arg('out') ? path.resolve(arg('out')) : null;
if (RELEASE && !OUT) { console.error('[packer] --release 必须配 --out <文件>：发布版另存，不能覆盖验收用的调试版'); process.exit(2); }
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
/* 调试层注入：<body> 后依次注入钩子与扩展槽（module 脚本 defer——先行 ✓）。
   幂等守卫用注入标记 __PG_HOOK__——不能用 __PLAYGROUND__ 字样（2026-11-20 坑：游戏源码里
   失焦让位守卫 `!window.__PLAYGROUND__` 会让 includes 误判「已注入」而跳过，产物钩子凭空丢失） */
const injectDebug = (html) => {
  if (RELEASE || html.includes('__PG_HOOK__')) return html;
  const block = '<script>/*__PG_HOOK__*/' + PLAYGROUND_SRC + '</script><script>/*__PG_EXT__*/' + EXT_SRC + '</script>';
  return /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (m2) => m2 + block) : html.replace('</head>', block + '</head>');
};
const meta = parseFlatYaml(path.join(runDir, 'run.yaml'));
const stages = path.join(runDir, 'stages');
/* 工作空间双布局（2026-11-17）：新=WorkSpace/（所有步骤交付都在这）；旧=各步骤 stages/<step>/work/（步骤名显式给） */
const ws = path.join(runDir, 'WorkSpace');
const isNew = fs.existsSync(ws);
const up = (p, step) => (isNew ? path.join(ws, p) : path.join(stages, step, 'work', p));

/* ── vite 分支：多文件工程（src/package.json 存在且 src/main.js 存在=原型直用模式）── */
if (fs.existsSync(path.join(ws, 'src', 'main.js')) && fs.existsSync(path.join(ws, 'package.json'))) {
  const srcDir = ws;   /* vite 工程根=WorkSpace（index.html 引 /src/main.js） */
  try {
    if (!fs.existsSync(path.join(srcDir, 'node_modules'))) {
      console.error('[packer] vite：npm install（' + srcDir + '）…');
      execSync('npm install --no-audit --no-fund --loglevel=error', { cwd: srcDir, stdio: ['ignore', 'ignore', 'pipe'], timeout: 240000 });
    }
    console.error('[packer] vite：npm run build…' + (RELEASE ? '（发布版 PG_RELEASE=1）' : ''));
    execSync('npm run build --if-present', { cwd: srcDir, stdio: ['ignore', 'pipe', 'pipe'], timeout: 240000, env: { ...process.env, PG_RELEASE: RELEASE ? '1' : '' } });
  } catch (e) {
    console.error('[packer] vite 构建失败：' + String(e.stderr || e.message).split('\n').slice(-6).join(' | '));
    process.exit(2);
  }
  const dist = fs.existsSync(path.join(srcDir, 'dist')) ? path.join(srcDir, 'dist') : null;
  if (!dist || !fs.existsSync(path.join(dist, 'index.html'))) { console.error('[packer] vite build 无 dist/index.html'); process.exit(2); }
  /* dist 内联成单文件：script[src]/link[href] → 文件内容嵌（assets/ 其余文件随 build.zip 归档） */
  let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const inlineOne = (tag, attr, m) => {
    const ref = m[1];
    const f = path.join(dist, ref.replace(/^\//, '').split('?')[0]);
    if (!fs.existsSync(f)) throw new Error('dist 引用缺失：' + ref);
    const body = fs.readFileSync(f, 'utf8');
    return tag === 'script' ? '<script type="module">' + body + '</script>' : '<style>' + body + '</style>';
  };
  try {
    html = html.replace(/<script[^>]*src="([^"]+)"[^>]*><\/script>/g, (m, ref) => inlineOne('script', 'src', [m, ref]));
    html = html.replace(/<link[^>]*href="([^"]+\.css)"[^>]*>/g, (m, ref) => inlineOne('link', 'href', [m, ref]));
  } catch (e) { console.error('[packer] dist 内联失败：' + e.message); process.exit(2); }
  /* 运行时资源自包含（2026-11-21 立；2026-11-23 重构为「字面量内联 + 运行时寻址表」两层）：
     dist 里 textures/models/manifest 等运行时资源 → data URI。游戏引用资源的方式有两种，各走一层——
     ① 字面量引用（'./textures/manifest.json'）→ 字符串直接换成 data URI（两段占位符法）；
     ② 运行时拼接（'./textures/' + entry.file、iconsUrl + '.json'、模板串）→ 字面量替换碰不到：
        「相对路径 → data URI」表挂在 window.__PG_RT，由钩子寻址层在 fetch / img.src / 音频处按路径查表。
     2026-11-23 实录：此前只做了①并把清单里的文件名换成内联数据，②整类失效——清单贴图全程 404，
     世界一直用素纸兜底（厂长「画面和原游戏不一致」的根因之一）。清单保持原样，不再往 json 里嵌数据。 */
  const resMap = {};
  const walkRes = (dir, rel) => {
    let es = [];
    try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name), key = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { walkRes(full, key); continue; }
      if (/\.(html|mjs|js|css)$/.test(e.name)) continue;
      const mime = e.name.endsWith('.glb') ? 'model/gltf-binary' : e.name.endsWith('.json') ? 'application/json'
        : e.name.endsWith('.png') ? 'image/png' : e.name.endsWith('.jpg') || e.name.endsWith('.jpeg') ? 'image/jpeg'
        : e.name.endsWith('.webp') ? 'image/webp' : e.name.endsWith('.ktx2') ? 'image/ktx2' : 'application/octet-stream';
      resMap[key] = 'data:' + mime + ';base64,' + fs.readFileSync(full).toString('base64');
    }
  };
  walkRes(dist, '');
  const keys = Object.keys(resMap);
  const pairs = keys.map((key, i) => ({ key, ph: '@@PGRES' + i + '@@', uri: resMap[key] }));
  const rt = {};   /* 运行时寻址表：相对路径 → data URI */
  const RT_SMALL = 65536, DUP_MIN = 200000;
  for (const { key, uri } of pairs) if (uri.length < RT_SMALL) rt[key] = uri;   /* 小资源（清单/图标）一律入表：拼接引用最常见 */
  /* 大资源被带引号引用 ≥2 次 → 只落一份到表里，脚本内引用改写成查表
     （压缩器会把字符串字面量改写成反引号模板串——三种引号都算；2026-11-23 实录：13MB 清单落了两份） */
  const QUOTES = ['"', "'", '`'];
  const countAll = (hay, needle) => hay.split(needle).length - 1;
  const duped = pairs.filter(({ key, uri }) => uri.length >= DUP_MIN && !(key in rt)
    && QUOTES.reduce((s, q) => s + countAll(html, q + './' + key + q) + countAll(html, q + '/' + key + q), 0) >= 2);
  for (const { key, uri } of duped) rt[key] = uri;
  if (duped.length) {
    html = html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/g, (m, open, body, close) => {
      for (const { key } of duped) {
        const expr = '(window.__PG_RT[' + JSON.stringify(key) + '])';
        for (const q of QUOTES) body = body.split(q + './' + key + q).join(expr).split(q + '/' + key + q).join(expr);
      }
      return open + body + close;
    });
  }
  /* 两段法（2026-11-21）：多轮 split/join 会把先前 data URI 的 base64 子串误当路径再替换（12.8MB json 被打碎实录）
     ——先全部换 @@PGRESn@@ 占位符（base64 字符集不含 @，互不为子串），再统一填 data URI */
  for (const { key, ph } of pairs) {
    for (const form of ['./' + key, '"' + key, "'" + key, '/' + key]) html = html.split(form).join(ph);
  }
  for (const { ph, uri } of pairs) html = html.split(ph).join(uri);
  /* 没被字面量内联到的大资源（只被运行时拼接引用）→ 入表。至此每份大资源恰好落一次 */
  let rtLate = 0;
  for (const { key, uri } of pairs) { if (key in rt || html.includes(uri)) continue; rt[key] = uri; rtLate += 1; }
  /* 文首脚本：寻址表 + 寻址层。寻址层属于打包运行时——调试版、发布版都注入（2026-11-23 实录：它原先在调改台钩子里，发布版不注入钩子→贴图全丢） */
  const rtScript = '<script>window.__PG_RT=' + JSON.stringify(rt) + ';</script><script>/*__PG_ADDR__*/' + PGADDR_SRC + '</script>';
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m2) => m2 + rtScript) : rtScript + html;
  console.error('[packer] 运行时资源 ' + pairs.length + ' 项：寻址表 ' + Object.keys(rt).length + ' 项（' + (JSON.stringify(rt).length / 1048576).toFixed(1)
    + 'MB；仅拼接引用 ' + rtLate + ' 项、多处引用合并 ' + duped.length + ' 项），其余字面量内联');
  /* 调试层（钩子 + 对象扩展槽）：<body> 后注入；发布版不注入。行数标记 __PG_HOOK__ 幂等 */
  html = injectDebug(html);
  /* 资源清单（给资源台页面）：打包进游戏的每一份运行时资源——路径 / 类型 / 体积 / 进包方式（寻址表=运行时拼接引用；字面量=写死的整串引用） */
  const resList = pairs.map(({ key, uri }) => {
    const b64 = uri.slice(uri.indexOf(',') + 1);
    return { path: key, mime: uri.slice(5, uri.indexOf(';')), bytes: Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0), mode: key in rt ? 'table' : 'literal' };
  });
  const htmlOut = OUT || path.join(ws, 'output', 'game.html');
  fs.mkdirSync(path.dirname(htmlOut), { recursive: true });
  fs.writeFileSync(htmlOut, html);
  fs.writeFileSync(path.join(path.dirname(htmlOut), RELEASE ? 'resources.release.json' : 'resources.json'), JSON.stringify(resList, null, 1) + '\n');
  if (RELEASE) {   /* 发布版只出干净的 game.html + 资源清单；调试版产物（build.zip / report.md）原样保留 */
    console.error('[packer] 发布版打包完成（不带调试层）：' + htmlOut + ' ' + kb(Buffer.byteLength(html)) + ' · 运行时资源 ' + resList.length + ' 项');
    process.exit(0);
  }
  /* 调改台兼容（__SCENE__ 由原型工程自注册；view 基准=原型 CFG）——不改原型代码 */
  const outDir = path.join(ws, 'output');
  const buildDir = path.join(outDir, 'build');
  fs.mkdirSync(buildDir, { recursive: true });
  const zip = path.join(outDir, 'build.zip');
  try { fs.rmSync(zip, { force: true }); } catch { /* 无旧包 */ }
  const files = [];
  const walk2 = (dir, rel) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (e.name.startsWith('.') || e.name === 'node_modules') continue; if (rel === '' && (e.name === 'output' || e.name === 'dist-node')) continue;   /* 产物目录不回卷（016 实录：build.zip 113MB 滚雪球=把上次 zip 包进新包） */ const full = path.join(dir, e.name), key = rel ? rel + '/' + e.name : e.name; if (e.isDirectory()) walk2(full, key); else files.push([key, full]); } };
  walk2(srcDir, 'src'); walk2(dist, 'dist');
  fs.writeFileSync(zip, zipStore(files.map(([key, full]) => ({ name: key, data: fs.readFileSync(full) }))));
  const report = [
    '# 打包报告 · ' + path.basename(runDir), '',
    '- 模式：**vite 多文件工程直用**（原型工程基座 + 玩法层）',
    '- dist 单文件：game.html ' + (fs.statSync(path.join(outDir, 'game.html')).size / 1024).toFixed(1) + ' KB',
    '- 归档：build.zip（src 全量 + dist 产物）',
    '- 调改台钩子：已注入（场景树=原型工程 __SCENE__）', '',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'report.md'), report);
  fs.writeFileSync(path.join(stageDir, 'result.md'), '## 整合台 · 交付说明\n\n- vite 分支：多文件工程构建打包完成（game.html ' + (fs.statSync(path.join(outDir, 'game.html')).size / 1024).toFixed(1) + ' KB）\n');
  console.error('[packer] vite 分支打包完成：game.html ' + (fs.statSync(path.join(outDir, 'game.html')).size / 1024).toFixed(1) + ' KB · build.zip');
  process.exit(0);
}

/* 上游交付物（缺件即失败——契约验收不给默认值） */
for (const need of [up('src/index.html', 'code'), up('src/game.js', 'code'), up('docs/gdd.md', 'plan'), up('assets', 'art')]) {
  if (!fs.existsSync(need)) { console.error('[packer] 上游交付缺失：' + path.relative(runDir, need)); process.exit(2); }
}
const srcHtml = fs.readFileSync(up('src/index.html', 'code'), 'utf8');
const gameJs = up('src/game.js', 'code');
const gdd = up('docs/gdd.md', 'plan');
const artDir = up('assets', 'art');

/* 资产内联（png → data:URI；2026-11-19 v1.1.1 递归子树——工具资产 assets/tool/ 等并入，键=相对 assets/ 路径）
 * 资源对象文件夹（v1.2.0 · 2026-11-23）：assets/<对象名>/ 带 meta.yaml = 一个资源对象——**只内联当前生效的那一份**（meta.out / out/ 唯一文件），
 *   句柄=对象名 `__ASSETS__['hero']`；老式按路径的键留作别名（指向同一张图，不重复体积）。reference/ derived/ codegen/ 不进成品。
 *   代码生成那一级默认在**打包时**跑：meta.codegen 在而生效文件缺 → 跑脚本产出放进 out/（结果确定、看得见）。
 *   不带 meta.yaml 的目录与散件照旧（旧 Run / 小单不追诉）。 */
const IMG = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const dataUri = (abs) => { const e = path.extname(abs).toLowerCase(); return 'data:' + IMG[e] + ';base64,' + fs.readFileSync(abs).toString('base64'); };
const assetsMap = {};
const srcOf = {};   /* 键 → 源文件绝对路径（归档 build/assets 用） */
const toolDocs = [];   /* assets/tool/ 里的非图片（js 片段/数据表/清单）——不内联，归档留痕（2026-11-23 验证单：工具师交的是代码与参数表） */
const walkPng = (dir, rel) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith('.') || e.name.startsWith('_')) continue;
    const full = path.join(dir, e.name), key = rel ? rel + '/' + e.name : e.name;
    if (e.isDirectory()) {
      if (!rel && fs.existsSync(path.join(full, 'meta.yaml'))) continue;   /* 资源对象文件夹：下面统一处理 */
      walkPng(full, key);
    } else if (IMG[path.extname(e.name).toLowerCase()]) { assetsMap[key] = dataUri(full); srcOf[key] = full; }
    else if (key === 'tool' || key.startsWith('tool/')) toolDocs.push({ key, abs: full });
  }
};
walkPng(artDir, '');
const aliases = [];   /* [老式路径键, 对象名] */
const codeObjects = [];   /* 代码生素材对象（out/ 是 .js/.json 而不是图片）——不内联，整夹归档 */
for (const o of objectsOf(ws)) {
  let f = activeFile(o, ws);
  if (!f && o.meta.codegen) {
    /* 打包时代码生成：脚本拿 --out（相对对象夹）与 --params；30s 超时；失败=本步不通过（不拿旧图凑数） */
    const gen = path.join(o.dir, o.meta.codegen);
    if (!fs.existsSync(gen)) { console.error('[packer] 资源对象 ' + o.name + '：生成脚本不存在 ' + o.meta.codegen); process.exit(2); }
    if (!o.meta.out) { console.error('[packer] 资源对象 ' + o.name + '：用代码生成必须写 meta.out（产物放哪）'); process.exit(2); }
    try {
      execSync('node ' + JSON.stringify(gen) + ' --out ' + JSON.stringify(o.meta.out) + (o.meta.codegen_params ? ' --params ' + JSON.stringify(o.meta.codegen_params) : ''), { cwd: o.dir, stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 });
    } catch (e) { console.error('[packer] 资源对象 ' + o.name + ' 代码生成失败：' + String(e.stderr || e.message).split('\n').slice(-3).join(' | ')); process.exit(2); }
    f = activeFile(o, ws);
  }
  if (!f) { console.error('[packer] 资源对象 ' + o.name + ' 缺当前生效文件：meta.out 指的文件或 out/ 下唯一文件'); process.exit(2); }
  const abs = path.join(ws, f);
  if (!IMG[path.extname(abs).toLowerCase()]) {
    /* 代码生素材（2026-11-23 验证单 RUN-1123-017 实录：纯代码画的游戏，资源对象的 out/ 是 draw.js 不是图片）——
       「直接用的资源与代码生成的资源，只是获取方式不同」（厂长）：不内联、不报错，整夹归档并在报告里点名。
       游戏层怎么用它由 GDD 与程序岗定：图片走句柄 __ASSETS__['<对象名>']，代码走源码并入。 */
    codeObjects.push({ name: o.name, file: f, abs });
    continue;
  }
  assetsMap[o.name] = dataUri(abs); srcOf[o.name] = abs;
  aliases.push([f.replace(/^assets\//, ''), o.name]);
}
/* 契约自洽（2026-11-17 修）：注入即装配为可 drawImage 的图片对象（HTMLImageElement）——消费方（AI 程序/板载模板）
   `__ASSETS__['文件名']` 拿到的直接是图片；先前注 data: 字符串曾致 AI 直绘抛错、画面只剩背景（板载模板自带转换器掩过）。
   v1.2.0：第二张表 A=别名表（[老式路径键, 对象名]）——同一张图两个键都能取，不重复体积。 */
const inject = 'window.__ASSETS__ = (function(T,A){for(var k in T){var i=new Image();i.src=T[k];T[k]=i;}for(var j=0;j<A.length;j++){if(T[A[j][0]]===undefined)T[A[j][0]]=T[A[j][1]];}return T;})(' + JSON.stringify(assetsMap) + ',' + JSON.stringify(aliases) + ');';
/* 代码生素材装句柄（2026-11-23 验证单 RUN-1123-017 实录）：纯代码画的游戏，美术官的资源对象 out/ 是 draw.js——
   在浏览器里把绘制接口挂到 window.__DRAW__，清单里写的句柄是 __ASSETS__['<对象名>'].draw(ctx,x,y,t,s)。
   逐个包进独立作用域求值，把 __DRAW__ 收进 __ASSETS__['<对象名>']：图片形态=一张图，代码形态=会画画的接口，
   游戏层只认 __ASSETS__['<对象名>']，不关心它是图还是画函数（厂长：两种资源「只是获取方式不同」）。
   只有程序岗的源码按名引用了这些句柄才内联——程序岗与美术岗并行作业，程序可能自绘了一套，不为没用上的代码背上几百 KB。 */
const refByName = (n) => new RegExp('__ASSETS__\\s*\\[\\s*([\'"])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\1\\s*\\]').test(srcHtml);
const codeUsed = [], codeBad = [], codeUnref = [];
for (const c of codeObjects) {
  if (!refByName(c.name)) { codeUnref.push(c); continue; }
  /* 语法预检：代码素材是并进成品的——一件有语法错误会连累整个游戏（2026-11-23 验证单实录：美术官写到一半的 draw.js 第 1232 行语法错误） */
  try { new Function(fs.readFileSync(c.abs, 'utf8')); codeUsed.push(c); } catch (e) { codeBad.push({ ...c, err: String(e.message || e).slice(0, 120) }); }
}
/* 共享绘制库（2026-11-23 验证单实录）：assets/_kit/*.js = 多个代码对象共用的库。装任一代码对象时先各装一次
   （不包立即执行函数——顶层变量即全局量，对象脚本直接用），对象脚本只写自己的配方，不必各内联一整套库
   （验证单：14 个对象 × 55KB，两两只差 29 行，重复约 700KB；美术官自己建了 _kit 但没形成约定，整合台也不认） */
const kitDir = path.join(artDir, '_kit');
const kitAll = fs.existsSync(kitDir) ? fs.readdirSync(kitDir).filter((f) => { try { return /\.js$/i.test(f) && fs.statSync(path.join(kitDir, f)).isFile(); } catch { return false; } }).sort() : [];
const kitUsed = [], kitBad = [];
for (const f of kitAll) { const src = fs.readFileSync(path.join(kitDir, f), 'utf8'); try { new Function(src); kitUsed.push({ f, src }); } catch (e) { kitBad.push({ f, err: String(e.message || e).slice(0, 120) }); } }
const kitInject = (codeUsed.length && kitUsed.length) ? kitUsed.map((k) => '<script>/*__ASSET_KIT__:' + k.f + '*/' + k.src.replace(/<\/script/gi, '<\\/script') + '\n;</script>').join('') : '';
/* 每件各占一个 <script>：坏一件不拖垮 __ASSETS__ 与其它素材。装之前先清 __DRAW__——别把上一个对象的接口错记到这一个名下 */
const codeInject = codeUsed.length ? '</script>' + kitInject + codeUsed.map((c) => '<script>/*__ASSET_CODE__:' + c.name + '*/window.__DRAW__ = undefined;(function(){' + fs.readFileSync(c.abs, 'utf8').replace(/<\/script/gi, '<\\/script')
  + '\n;if (window.__DRAW__) { window.__ASSETS__[' + JSON.stringify(c.name) + '] = window.__DRAW__; }\n})();</script>').join('') + '<script>' : '';   /* 原占位所在的脚本在此续上 */
let game = srcHtml.replace('window.__ASSETS__ = null;', () => inject + codeInject);
/* 源码里若还有别的 `window.__ASSETS__ = null;`（程序岗自己清空句柄表——2026-11-23 验证单实录：第 114 行又赋了一次 null）
   一律接管为只读：不然句柄表被清掉，试玩员也会判「资产占位未注入」 */
const extraPh = (game.match(/window\.__ASSETS__ = null;/g) || []).length;
if (extraPh) game = game.replace(/window\.__ASSETS__ = null;/g, '/* 占位已由整合台接管：__ASSETS__ 只读 */');
if (game === srcHtml && !srcHtml.includes(inject)) { console.error('[packer] 资产注入点缺失（index.html 无 __ASSETS__ 占位）'); process.exit(2); }
/* 调试层（钩子 + 对象扩展槽）v2（2026-11-19 立，2026-11-23 扩）：见文件头 injectDebug；发布版不注入 */
game = game.split('__PG_DEBUG_BUILD__').join(RELEASE ? 'false' : 'true');   /* 单文件游戏没有构建器：调试层开关直接做文本替换（vite 工程走 vite.config 的 define） */
game = injectDebug(game);
if (RELEASE) {   /* 发布版：只写干净的 game.html 到 --out；验收用的调试版产物（output/）原样保留 */
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, game);
  console.log('[packer] 发布版打包完成（不带调试层）：' + OUT + ' ' + kb(Buffer.byteLength(game)) + ' · 运行时资源 ' + Object.keys(assetsMap).length + ' 项');
  process.exit(0);
}

/* output/：game.html + build/（可追溯源件）+ build.zip + report.md（新布局在工作空间内） */
const outDir = isNew ? path.join(ws, 'output') : path.join(runDir, 'output');
const buildDir = path.join(outDir, 'build');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(buildDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'game.html'), game);
fs.mkdirSync(path.join(buildDir, 'src'), { recursive: true });
fs.copyFileSync(gameJs, path.join(buildDir, 'src/game.js'));
fs.copyFileSync(up('src/index.html', 'code'), path.join(buildDir, 'src/index.html'));
fs.mkdirSync(path.join(buildDir, 'assets'), { recursive: true });
for (const f of Object.keys(assetsMap)) {
  /* v1.2.0：散件=按原相对路径归档；资源对象=整夹归档（meta/reference/derived/codegen/out——可追溯可回存） */
  const src = srcOf[f];
  const objDir = path.join(artDir, f);
  if (aliases.some((a) => a[1] === f) && fs.existsSync(path.join(objDir, 'meta.yaml'))) {
    fs.cpSync(objDir, path.join(buildDir, 'assets', f), { recursive: true });
    continue;
  }
  const dest = path.join(buildDir, 'assets', f);
  fs.mkdirSync(path.dirname(dest), { recursive: true });   /* 子目录资产（assets/tool/ 等）保形归档 */
  fs.copyFileSync(src, dest);
}
for (const c of codeObjects) fs.cpSync(path.join(artDir, c.name), path.join(buildDir, 'assets', c.name), { recursive: true });   /* 代码生素材整夹归档 */
if (fs.existsSync(kitDir)) fs.cpSync(kitDir, path.join(buildDir, 'assets/_kit'), { recursive: true });   /* 共享绘制库整夹归档 */
for (const d of toolDocs) { const dest = path.join(buildDir, 'assets', d.key); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(d.abs, dest); }   /* 工具产出的非图片：归档留痕 */
fs.mkdirSync(path.join(buildDir, 'docs'), { recursive: true });
fs.copyFileSync(gdd, path.join(buildDir, 'docs/gdd.md'));
const zipBuf = zipStore(collectDir(buildDir));
fs.writeFileSync(path.join(outDir, 'build.zip'), zipBuf);

/* 内联覆盖率机检（2026-12-01 R4 · 023 实录：贴图走裸相对路径→运行时 404 静默降级平涂）：成品残留 assets/ 裸路径=点名进报告（软起步，攒一单升硬） */
const rawRefs = [...new Set(String(game).match(/assets\/[A-Za-z_][\w-]*\/(?:out|reference|derived|codegen)\/[^"'\s)\\]+\.(?:png|jpg|jpeg|webp|gif)/g) || [])];

const report = [
  '# 打包报告 · ' + meta.id + ' ' + (meta.title || ''), '',
  '- 玩法：' + (meta.template_name || meta.genre) + ' · 难度 ' + meta.difficulty + ' · 主题 ' + meta.theme,
  '- 产物：`game.html` ' + kb(Buffer.byteLength(game)) + '（单文件 · 资产 ' + Object.keys(assetsMap).length + ' 件内联）',
  ...(extraPh ? ['- ⚠ 源码里另有 ' + extraPh + ' 处 `window.__ASSETS__ = null;` 赋值（会清掉句柄表）——已接管为只读；程序岗契约：页级只留一处占位'] : []),
  ...(codeObjects.length ? ['- 代码生素材：' + codeObjects.length + ' 件（out/ 是 draw.js）——已装成句柄 ' + codeUsed.length + ' 件（游戏源码按名引用）'
      + (codeUsed.length ? '：' + codeUsed.map((c) => c.name).join('、') : '')
      + (codeUnref.length ? '；未内联 ' + codeUnref.length + ' 件（游戏源码没有按名引用，只整夹归档在 build/assets/）：' + codeUnref.map((c) => c.name).join('、') : '')
      + (codeBad.length ? '；⚠ 语法错误未内联 ' + codeBad.length + ' 件：' + codeBad.map((c) => c.name + '（' + c.err + '）').join('、') : '')] : []),
  ...(kitUsed.length && codeUsed.length ? ['- 共享绘制库：`assets/_kit/` ' + kitUsed.length + ' 个脚本（' + kb(kitUsed.reduce((n, k) => n + Buffer.byteLength(k.src), 0)) + '）先于代码对象装一次：' + kitUsed.map((k) => k.f).join('、')] : []),
  ...(kitBad.length ? ['- ⚠ `assets/_kit/` 语法错误未装：' + kitBad.map((k) => k.f + '（' + k.err + '）').join('、')] : []),
  ...(toolDocs.length ? ['- 工具产出（非图片：js 片段/数据表/清单）' + toolDocs.length + ' 件——不内联，归档在 build/assets/tool/：' + toolDocs.map((d) => d.key.replace(/^tool\//, '')).slice(0, 8).join('、') + (toolDocs.length > 8 ? '…' : '')] : []),
  '- 归档：`build.zip` ' + kb(zipBuf.length) + '（src/ + assets/ + docs/gdd.md，可追溯重建）',
  '- 校验：game.html sha256 ' + sha256(Buffer.from(game)),
  ...(rawRefs.length ? ['- ⚠ 内联缺口（R4 机检）：' + rawRefs.length + ' 处贴图走裸相对路径（运行时 404→静默降级风险；023 实录：箭头头 404 静默平涂）：' + rawRefs.slice(0, 6).join('、') + (rawRefs.length > 6 ? ' 等' : '')] : []), '',
  '## 产物清单', ...collectDir(buildDir).map((e) => '- `' + e.name + '` ' + e.data.length + ' B'), '',
].join('\n');
fs.writeFileSync(path.join(outDir, 'report.md'), report);

/* 契约自检：单文件完整 + 体积合理 + 含配置与资产 */
const ok = game.includes('</html>') && game.includes('GAME_CONFIG') && game.includes('__ASSETS__ = (function') && Buffer.byteLength(game) > 2048;
if (!ok) { console.error('[packer] 契约自检未过：game.html 不完整'); process.exit(2); }
fs.writeFileSync(path.join(stageDir, 'result.md'), '## 整合台 · 交付说明\n\n- output/game.html ' + kb(Buffer.byteLength(game)) + ' · build.zip ' + kb(zipBuf.length) + ' · report.md\n');
console.log('[packer] 打包完成：game.html ' + kb(Buffer.byteLength(game)) + ' · build.zip ' + kb(zipBuf.length));
if (rawRefs.length) console.error('[packer] ⚠ 内联缺口 ' + rawRefs.length + ' 处（裸相对路径，运行时 404 静默降级风险）——详见 report.md');

function parseFlatYaml(p) {
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/);
    if (m && !line.startsWith('#')) out[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
  }
  return out;
}
