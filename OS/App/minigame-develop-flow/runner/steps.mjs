/* 步骤执行：板载 spawn（local-exec）/ 管家派单（OpenMausBot 经 proxy/dispatch）双通道
   + 交付契约验收（Trigger 0 先验 artifact）+ 重试 1 次 + 返工参数回灌 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { iso, save, ev, setStep, botMsg } from './ledger.mjs';
import { parseFlat } from './yamlmini.mjs';
import { briefFor } from './brief.mjs';
import { recordUsage, finalizeUsage, noteBrief, attachButlerUsage } from './usage.mjs';
import { objectsOf, syncObjectManifest, activeFile } from './assets.mjs';
import { repairEntries, drawCheck } from './drawcheck.mjs';
import { writeFacts } from './facts.mjs';

/* 交付验收：Trigger 0 先验 artifact（out 契约存在且非空；一律相对工作空间）
   code 五交付制（2026-11-18 架构全景拍板）：src/ 之外还须交 docs/structure.json（层覆盖≥6）——
   并入 deliverOk 一把尺，断线直通 / 重试 deliverCheck / 契约验收三处语义一致 */
export function deliverOk(ctx, step, skipDraw) {
  const p = ctx.wsOf(step.out);
  try {
    const stat = fs.statSync(p);
    const ok = stat.isFile() ? stat.size > 0 : fs.readdirSync(p).length > 0;
    if (!ok) return false;
  } catch { return false; }
  if (step.id === 'code' && structureLayers(ctx) < 6 && !fs.existsSync(ctx.wsOf('src/main.js'))) return false;
  /* 原型直用模式（src/main.js 在=继承原型十模块架构）豁免八层清单——GDD 冻结/新增清单即架构 */
  if (step.id === 'code' && sceneMapMiss(ctx) > 0) return false;   /* scene-map 对账：规划 id 未在源码出现 */
  if (step.id === 'code' && !srcPairInSync(ctx)) return false;   /* index.html 内联副本 vs game.js 副本同步性（2026-11-21 实录：调改工只改 game.js 副本=改了等于没改） */
  if (step.id === 'plan' && !techBaselineInSync(ctx)) return false;   /* GDD 技术基线 vs 契约裁决对账（013 实录：还原裁决被 GDD 偷换成 canvas2d 重绘） */
  /* v3 来源验收（2026-11-19）：美术/特效/音效逐件带 source；模块工交模块文件；试玩员交体检报告 */
  if (step.id === 'art' && !manifestOk(ctx, 'assets/manifest.json') && !objectsOf(ctx.WS).length) return false;   /* v1.2.0：资源对象文件夹制也算齐（收工时汇总成 manifest） */
  if (step.id === 'art') {   /* v1.2.1：代码形态的资源对象，out/ 的脚本必须能解析——它会被并进成品，坏一件连累整个游戏 */
    ctx.state.artCodeErr = artCodeProblem(ctx);
    if (ctx.state.artCodeErr) return false;
  }
  /* 对象入口闸（v1.2.2）：结论由 artDrawGate 在回合结束后写入；派单前的预验（skipDraw）跳过——那时还没验 */
  if (step.id === 'art' && !skipDraw && ctx.state.artDrawErr) return false;
  if (step.id === 'art-fx' && !manifestOk(ctx, 'assets/fx-manifest.json')) return false;
  if (step.id === 'art-audio' && !manifestOk(ctx, 'assets/audio-manifest.json')) return false;
  if (step.id === 'art-tool' && !toolManifestOk(ctx)) return false;
  if (step.id === 'pick' && !pickOk(ctx)) return false;   /* 配料候选单（v1.2.0）：pick.json 可读且至少一槽 */
  return true;
}

/* 代码形态资源对象的语法预检（v1.2.1）：返回第一条错误的人话，没有=空串。交付验收与缺件清单共用 */
function artCodeProblem(ctx) {
  for (const o of objectsOf(ctx.WS)) {
    const f = activeFile(o, ctx.WS);
    if (!f || !/\.(js|mjs)$/i.test(f)) continue;
    try { new Function(fs.readFileSync(path.join(ctx.WS, f), 'utf8')); }
    catch (e) { return '资源对象 ' + o.name + ' 的 ' + f + ' 语法错误：' + String(e.message || e).slice(0, 120); }
  }
  return '';
}

/* 工具师清单（2026-11-23 验证单实录）：工具师照手艺把清单写在产出目录里（assets/tool/manifest.json），
   产线只认 assets/tool-manifest.json → 活做完了却两次判「没交付」。路径两处都认，形状不变（逐件 file+source） */
function toolManifestOk(ctx) {
  return manifestOk(ctx, 'assets/tool-manifest.json') || manifestOk(ctx, 'assets/tool/manifest.json');
}

/* 交付缺什么（重派提示与失败说明共用）。2026-11-23 验证单实录：工具师两次 60 分钟到时限，第二次的任务书与第一次
   一字不差——岗位不知道「上次差在哪、工作区里已经有什么」，又从头做了一遍。返回人话清单，空数组=交付齐 */
export function deliverMiss(ctx, step) {
  const miss = [];
  const p = ctx.wsOf(step.out);
  let has = false;
  try { const s = fs.statSync(p); has = s.isFile() ? s.size > 0 : fs.readdirSync(p).length > 0; } catch { /* 不存在 */ }
  if (!has) miss.push('`' + step.out + '`（不存在或为空）');
  if (step.id === 'code' && structureLayers(ctx) < 6 && !fs.existsSync(ctx.wsOf('src/main.js'))) miss.push('docs/structure.json 层覆盖 ' + structureLayers(ctx) + '/6（需 ≥6）');
  if (step.id === 'code' && sceneMapMiss(ctx) > 0) miss.push('scene-map 对账：' + sceneMapMiss(ctx) + ' 个规划 id 未在源码出现');
  if (step.id === 'code' && !srcPairInSync(ctx)) miss.push('src/index.html 与 src/game.js 副本不同步');
  if (step.id === 'plan' && !techBaselineInSync(ctx)) miss.push('GDD 技术基线与契约裁决不一致');
  if (step.id === 'art' && !manifestOk(ctx, 'assets/manifest.json') && !objectsOf(ctx.WS).length) miss.push('assets/manifest.json（或资源对象文件夹）');
  if (step.id === 'art') { const e = ctx.state.artDrawErr || ctx.state.artCodeErr || artCodeProblem(ctx); if (e) miss.push(e); }
  if (step.id === 'art-fx' && !manifestOk(ctx, 'assets/fx-manifest.json')) miss.push('assets/fx-manifest.json（逐件 file+source）');
  if (step.id === 'art-audio' && !manifestOk(ctx, 'assets/audio-manifest.json')) miss.push('assets/audio-manifest.json（逐件 file+source）');
  if (step.id === 'art-tool' && !toolManifestOk(ctx)) miss.push('assets/tool-manifest.json（固定路径；形状 {"assets":[{"file","source","usage"}]}，写进 assets/tool/ 里换个名字不算）');
  if (step.id === 'pick' && !pickOk(ctx)) miss.push('docs/pick.json（slots 至少一槽）');
  return miss;
}

/* 上次结局（人话）：管家通道看 dispatch 的 state，板载看退出码 */
function retryEnd(engine, state, code, ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  if (engine === 'local-exec') return '板载脚本退出码 ' + code;
  const s = String(state || '').split('/')[0];
  if (s === 'timed-out') return '作业时限到了（' + min + ' 分钟），这一轮已被叫停';
  if (s === 'completed' || s === 'idle') return '你上次报了完成，但交付验收没过';
  if (s === 'needs-input' || s === 'needs-user') return '上次停下来等人回答（产线无人应答，提问即停单）';
  if (s === 'failed') return '管家通道回报失败';
  return '通道异常（' + (state || 'unknown') + '）';
}

/* 工作区里上次留下了什么（文件数/体积/顶层条目）——重派时告诉岗位「接着用，不要从头重做」 */
function leftInWs(ctx, step) {
  const p = ctx.wsOf(step.out);
  let files = 0, bytes = 0;
  const walk = (d, depth) => {
    let es = [];
    try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const full = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 6) walk(full, depth + 1); continue; }
      files++; try { bytes += fs.statSync(full).size; } catch { /* 忽略 */ }
    }
  };
  try {
    const s = fs.statSync(p);
    if (s.isFile()) return '`' + step.out + '` ' + Math.max(1, Math.round(s.size / 1024)) + 'KB';
    if (!s.isDirectory()) return '';
    walk(p, 0);
    if (!files) return '';
    const names = fs.readdirSync(p).filter((x) => !x.startsWith('.'));
    return '`' + step.out + '` ' + files + ' 个文件约 ' + Math.max(1, Math.round(bytes / 1024)) + 'KB（' + names.slice(0, 12).join('、') + (names.length > 12 ? '…' : '') + '）';
  } catch { return ''; }
}

/* 对象入口闸（v1.2.2 · 2026-11-23 厂长拍板「交付后自动打开每件对象，画不出或空白就打回」）：
   美术官每回合结束后跑——先自动修已知写法问题（零 AI 成本），再开浏览器逐件验「自己能画出自己 + 预览页不空白」。
   没过的清单写 ctx.state.artDrawErr：deliverOk 读它判不通过，deliverMiss 把它带进重派提示。量不到（没浏览器等）如实记 note，不拦线。 */
export async function artDrawGate(ctx) {
  delete ctx.state.artDrawErr; delete ctx.state.artDrawNote;
  try {
    const fixed = repairEntries(ctx.WS);
    if (fixed.length) {   /* 播报只报件数和类型（逐件明细太长） */
      const kinds = {};
      for (const f of fixed) for (const k of f.fixes) { const t = k.endsWith(' 引用') ? '预览页引用' : k; kinds[t] = (kinds[t] || 0) + 1; }
      botMsg(ctx, 'orchestrator', '对象入口自修 ' + fixed.length + ' 件（已知写法问题，直接改好）：' + Object.entries(kinds).map(([k, n]) => k + '×' + n).join('、'), 'artist');
    }
  } catch (e) { ev(ctx, { kind: 'note', text: '对象入口自修没做成（不阻塞）：' + (e?.message || e) }); }
  const r = await drawCheck(ctx.WS);
  if (r.note) { ctx.state.artDrawNote = r.note; ev(ctx, { kind: 'note', text: '对象入口闸' + r.note }); return; }
  const bad = r.list.filter((x) => !x.ok);
  if (r.list.length) ev(ctx, { kind: 'note', text: '对象入口闸：' + (r.list.length - bad.length) + '/' + r.list.length + ' 件自己能画出自己' + (bad.length ? '；没过 ' + bad.length + ' 件' : '') });
  if (!bad.length) return;
  ctx.state.artDrawErr = '这些资源对象没过入口闸——' + bad.map((b) => b.name + '（' + [b.err && '入口：' + b.err, b.perr].filter(Boolean).join('；') + '）').join('、').slice(0, 1200);
}

/* 配料候选单：特征表解析不出=上游契约交付不完整（表格缺行/缺列），不是管理员自己的问题 */
function pickOk(ctx) {
  try {
    const j = JSON.parse(fs.readFileSync(ctx.wsOf('docs/pick.json'), 'utf8'));
    return Array.isArray(j.slots) && j.slots.length > 0;
  } catch { return false; }
}

/* structure.json 层覆盖数（架构清单：八层词表，≥6 层且层非空才计入） */
function structureLayers(ctx) {
  try {
    const sj = JSON.parse(fs.readFileSync(ctx.wsOf('docs/structure.json'), 'utf8'));
    return Array.isArray(sj.layers) ? sj.layers.filter((l) => l && Array.isArray(l.modules) && l.modules.length).length : 0;
  } catch { return 0; }
}

/* scene-map 对账（2026-11-20 指错地图拍板）：GDD 给了 docs/scene-map.json 时，每个规划 id 须在源码文本中出现
   （注册或引用）——漏注册=树上看不见=用户指不了错。轻校验：不跑游戏，只对源码 grep；旧 Run 无 scene-map 不追诉 */
function sceneMapMiss(ctx) {
  try {
    const sm = JSON.parse(fs.readFileSync(ctx.wsOf('docs/scene-map.json'), 'utf8'));
    const nodes = Array.isArray(sm.nodes) ? sm.nodes.filter((n) => n && n.id) : [];
    if (!nodes.length) return 0;
    let src = '';
    const walkSrc = (dir) => {
      let es = [];
      try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of es) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== 'dist') walkSrc(full); continue; }
        if (/\.(js|mjs|html)$/.test(e.name)) { try { src += fs.readFileSync(full, 'utf8'); } catch { /* 跳过 */ } }
      }
    };
    walkSrc(ctx.wsOf('src'));   /* 全树扫描（原型直用模式源码在 src/game/ 等子目录；node_modules/dist 跳过） */
    return nodes.filter((n) => !src.includes(n.id)).length;
  } catch { return 0; }
}


/* GDD 技术基线 vs 契约裁决对账（2026-11-21 厂长拍板「原型直用」）：契约裁决「技术栈/画面还原参考」时，
   GDD 技术方案节必须有「- 技术基线：跟随参考 …」标记行且禁「新建」；契约未绑定参考时两向标记均可 */
function techBaselineInSync(ctx) {
  try {
    const gdd = fs.readFileSync(ctx.wsOf('docs/gdd.md'), 'utf8');
    let contract = '';
    try { contract = fs.readFileSync(ctx.wsOf('docs/contract.md'), 'utf8'); } catch { return true; }
    const bound = /技术栈\s*←?\s*还原|还原\s*P\b|跟随参考/.test(contract);
    const follow = /技术基线：跟随参考/.test(gdd);
    const fresh = /技术基线：新建/.test(gdd);
    if (bound) return follow && !fresh;
    return fresh || follow;
  } catch { return false; }   /* gdd.md 读不到=plan 交付不完整 */
}

/* src 双文件同步性（2026-11-21 调改台实录）：打包主源=src/index.html（内联版），src/game.js 只是归档副本——
   两文件行数关系（script 段=game.js+1 页级注入行）与首行注释头一致才放行；不同步=改了副本没改主源 */
function srcPairInSync(ctx) {
  try {
    const html = fs.readFileSync(ctx.wsOf('src/index.html'), 'utf8');
    const game = fs.readFileSync(ctx.wsOf('src/game.js'), 'utf8');
    const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const inline = scripts.find((x) => x.includes('Play.newRun') || x.includes('GAME_CONFIG')) || '';
    const gl = game.split('\n').length, il = inline.split('\n').length;
    if (Math.abs(il - gl) > 2) return false;
    const head = game.split('\n').slice(0, 3).join('\n').trim().slice(0, 60);
    return head.length > 0 && inline.includes(head);
  } catch { return true; }   /* 文件缺失交由其它检查拦 */
}
/* 来源清单（2026-11-19 v3 普遍化）：manifest 每件带 file+source（五值来源标签）——
   缺 manifest / 空表 / 任一件缺标签 = 交付不通过；旧 Run 无 manifest 不追诉（只约束新交付） */
function manifestOk(ctx, rel) {
  try {
    const m = JSON.parse(fs.readFileSync(ctx.wsOf(rel), 'utf8'));
    const list = Array.isArray(m.assets) ? m.assets : [];
    return list.length > 0 && list.every((a) => a && a.file && a.source);
  } catch { return false; }
}

/* 执行一个步骤（板载 spawn / 外设驱动 invoke） */
export async function runStep(ctx, step) {
  const st = ctx.state.steps[step.id];
  st.attempt = (st.attempt || 0) + 1;
  const stageDir = ctx.S('stages/' + step.id);   /* 步骤记录（brief/log）；工作一律在 WorkSpace */
  const work = ctx.WS;
  fs.mkdirSync(work, { recursive: true });
  const brief = briefFor(ctx, step);
  fs.writeFileSync(path.join(stageDir, 'brief.md'), brief);
  if (step.mode === 'ai') { try { noteBrief(ctx, step.id, brief); } catch { /* 用法账失败不阻塞 */ } }   /* v1.2.0：任务书字数入账 */
  /* 原型工程直用（2026-11-21 厂长拍板）：code 步开单前检测 GDD「技术基线：跟随参考」——板载把参考工程
     Snapshot（src/+package.json+vite.config.js）拷进 WorkSpace/src（零 AI 成本），coder 只写玩法层 */
  if (step.id === 'code') {
    try {
      const gdd = fs.readFileSync(ctx.wsOf('docs/gdd.md'), 'utf8');
      if (/技术基线：跟随参考/.test(gdd)) {
        const protoPath = (JSON.parse(fs.readFileSync(ctx.wsOf('refs', 'input.json'), 'utf8')).proto?.text || '').match(/[^\s「」]*AssetLib[^\s「」]*/)?.[0];
        const snap = protoPath ? path.join(protoPath, 'Snapshot') : null;
        if (snap && fs.existsSync(path.join(snap, 'src'))) {
          const dst = ctx.wsOf('src');
          if (!fs.existsSync(path.join(dst, 'main.js'))) {   /* 返工/重试不重复覆盖 */
            fs.cpSync(path.join(snap, 'src'), dst, { recursive: true });
            if (fs.existsSync(path.join(snap, 'public'))) fs.cpSync(path.join(snap, 'public'), ctx.wsOf('public'), { recursive: true });   /* 原型纹理/models——漏拷=材质全退化纯色（016 实录） */
            for (const f of ['package.json', 'vite.config.js', 'index.html']) {
              if (fs.existsSync(path.join(snap, f))) fs.copyFileSync(path.join(snap, f), ctx.wsOf(f));   /* 工程根=WorkSpace（index.html 引 /src/main.js） */
            }
            botMsg(ctx, 'orchestrator', '基底工程已就位（' + path.relative(ctx.ROOT, snap) + ' → WorkSpace/src，程序岗只写玩法层）', step.bot);
          }
        } else botMsg(ctx, 'orchestrator', '⚠ 基底复用标记在但参考工程不可达（' + (snap || 'refs 无 proto 路径') + '）——程序岗按任务书兜底', step.bot);
      }
    } catch (e) { botMsg(ctx, 'orchestrator', '基底拷贝检测异常：' + (e?.message || e), step.bot); }
  }
  const engine = (ctx.bindings[step.bot] || {}).engine || 'local-exec';
  st.engine = engine; st.bot = step.bot; st.started_at = iso();
  st.finished_at = null; st.error = null; st.artifact = null;   /* 清上次尝试残留（返工/重试面板才不会出现 开始晚于结束、旧错误） */
  ctx.state.artCodeErr = null;   /* 上次的代码素材语法错误不带到这一轮 */
  ctx.state.artDrawErr = null;   /* 同上（对象入口闸的结论已拷进 retry_note.miss） */
  setStep(ctx, step.id, { state: 'running' });
  botMsg(ctx, 'orchestrator', '任务书 brief.md 已下发（' + step.name + ' · 引擎 ' + engine + '）', step.bot);

  const t0 = Date.now();
  let code = -1, logTail = '';
  let bState = '';   /* 管家通道结局（dispatch 的 state/status）——重派提示要把它翻成人话 */
  let replyTxt = '';   /* 管家回执全文（用法账要解析其中的「用法：卡=[…] 技能=[…]」行） */
  const writeLog = (txt) => { try { fs.appendFileSync(path.join(stageDir, 'log.txt'), txt); } catch { /* 忽略 */ } };
  if (engine === 'local-exec') {
    const result = await new Promise((resolve) => {
      const botScript = path.join(ctx.APP, 'bots', step.bot + '.mjs');
      const child = spawn(process.execPath, [botScript, '--stage', stageDir, '--run', ctx.runDir], { cwd: work });
      let log = '';
      const killer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* 已退出 */ } }, 180000);
      child.stdout.on('data', (c) => { log += c; });
      child.stderr.on('data', (c) => { log += c; });
      child.on('error', (e) => { clearTimeout(killer); resolve({ code: 126, log: log + '\n[runner] ' + e.message }); });
      child.on('close', (c) => { clearTimeout(killer); resolve({ code: c ?? -1, log }); });
    });
    code = result.code;
    writeLog(result.log + '\n[exit ' + code + ' · ' + (Date.now() - t0) + 'ms]\n');
    logTail = result.log.split('\n').filter(Boolean).slice(-3).join(' | ');
  } else if (engine === 'OpenMausBot') {
    /* 管家通道：唯一管家（注册表 id=引擎目录名；大脑=引擎页勾选的就绪位）——brief 全文经 proxy/dispatch 派单，
       产物落 work/ 后走同一契约验收（Trigger 0 先验 artifact 不变） */
    try {
      const { dispatch, ensureTeam } = await import(pathToFileURL(path.join(ctx.ROOT, 'OS/Platform/proxy/dispatch.mjs')).href);
      /* 自动装载使用源团队（用户零感知）：build/openmausbot/team.yaml 存在即幂等 apply——
         soul/团队铁律进管家；缺文件或失败=降级（岗位 bot 由 dispatch 即建，persona 走任务书内联） */
      const team = await ensureTeam(ctx.ROOT, path.join(ctx.APP, 'build/openmausbot'));
      if (!team.ok) writeLog('[butler] 团队装载降级：' + (team.state || '') + ' ' + (team.detail || '').split('\n')[0] + '\n');
      const b = ctx.BOT[step.bot] || {};
      const r = await dispatch(ctx.ROOT, {
        name: b.name || step.bot,
        title: (b.role || step.name) + ' · 小游戏工厂产线',
        description: '小游戏工厂产线岗位（' + (b.role || '') + '）：按任务书把产物写成文件，完成即结束回合。',
        section: '小游戏工厂',
        taskTitle: ctx.state.run_id + ' · ' + step.name,
        brief,
        sendId: ('run-' + ctx.state.run_id + '-' + step.id + '-a' + (st.attempt || 1)).replace(/[^\w-]/g, ''),
        timeoutMs: 60 * 60000,   /* 整游戏一回合的真实工期（011 实测：PaperTrails 级重写 60 分钟档；25min 预算
           曾把还在跑的会话 SIGKILL——通道自杀=自己制造僵尸单） */
        /* 岗位忙等统一给足派单时限（2026-11-18 教训）：取消 Run 后管家侧僵尸单还要跑几十分钟，
           首派默认 120s 忙等被上一单挤爆 → 白吃一次失败重试（011 双通讯实录）；等待≠故障，原地等即可 */
        busyWaitMs: 60 * 60000,
        /* 时限是真时限（2026-11-23 验证单实录）：到点没交付就叫停管家侧那一轮。不叫停它就跑成僵尸单
           （工具师连干 2 小时 12 分没交付），同岗位的重派只能排队等它，等满时限白放弃——第三次派单 exit=125，任务书根本没送达 */
        interruptOnTimeout: true,
        /* 重试特例（2026-11-18）：上次派单可能仍在管家侧执行（客户端断开≠任务终止）——
           空闲后先验产物：已交付=上次其实完成，直接算成功不双跑。
           ⚠ deliverOk 签名是 (ctx, step)，dispatch 里无参回调——必须闭包带 ctx（011 实录：
           漏 ctx → step.out 读 undefined → exit=125 假失败，产线白烧一次自动重试） */
        ...( (st.attempt || 1) > 1 ? { deliverCheck: () => deliverOk(ctx, step, true) } : {} ),
      });
      writeLog('[butler] 大脑 ' + r.brain + (r.tried && r.tried.length ? '（降级：' + r.tried.join(' → ') + '）' : '') + ' · ' + r.ms + 'ms · state=' + r.state + '/status=' + r.status + (r.interrupted ? ' · 时限到点已叫停管家侧这一轮' : '') + (r.reply ? '\n[butler 回执尾] ' + r.reply + '\n' : ''));
      code = r.ok ? 0 : 121;
      logTail = 'butler ' + r.state + '/' + r.status + '（' + r.brain + '）';
      bState = r.state + '/' + r.status;
      replyTxt = String(r.reply || '');
    } catch (e) {
      code = 125;
      writeLog('[runner] 管家通道失败：' + (e?.message || e) + '\n');
    }
  } else {
    code = 125; writeLog('[runner] 未知引擎：' + engine + '（当前可用：local-exec 板载 / OpenMausBot 管家）\n');
  }

  /* 交付验收（v1.0.4 断线直通：通道失败但产物已在 = 管家侧完成，直接接管不重跑不烧裁决） */
  /* 断线直通只给管家通道（通道死≠任务失败：产物已在=管家侧其实做完了）。板载步骤退出码是权威——
     2026-11-23 验证单实录：试玩员硬门不过 exit 2，因报告文件在而被当「断线恢复直通」放行到验收闸（老毛病，板载步骤的失败一直被这样吞掉） */
  if (step.id === 'art') await artDrawGate(ctx);   /* 对象入口闸：断线恢复直通也要过 */
  const salvaged = code !== 0 && engine !== 'local-exec' && deliverOk(ctx, step);
  if ((code === 0 || salvaged) && deliverOk(ctx, step)) {
    ctx.state.bots[step.bot] = ctx.state.bots[step.bot] || { msgs: 0, jobs: 0 };
    ctx.state.bots[step.bot].jobs++;
    /* intake 收工即载入《工位扩编单》（S2：可选工位的 when 门在下一轮调度生效） */
    if (step.id === 'intake') {
      try { ctx.state.expand = JSON.parse(fs.readFileSync(ctx.wsOf('docs/expand.json'), 'utf8')); }
      catch { ctx.state.expand = {}; }
    }
    /* 美术官收工：资源对象文件夹汇总成 assets/manifest.json（v1.2.0——整合台/试玩员/用法账/调教台都读这一份） */
    if (step.id === 'art') { try { syncObjectManifest(ctx); } catch (e) { ev(ctx, { kind: 'note', text: '资源对象清单汇总失败（不阻塞）：' + (e?.message || e) }); } }
    setStep(ctx, step.id, { state: 'done', finished_at: iso(), artifact: step.out, doneCount: (st.doneCount || 0) + 1, retry_note: null });
    if (engine !== 'local-exec') { try { recordUsage(ctx, step.id, replyTxt); } catch { /* 用法账失败不阻塞产线 */ } }   /* v1.2.0：岗位自报入账 */
    if (step.id === 'publish') {
      try { finalizeUsage(ctx); await attachButlerUsage(ctx); } catch (e) { ev(ctx, { kind: 'note', text: '用法账汇总失败（不阻塞）：' + (e?.message || e) }); }
      try { const p = writeFacts(ctx.runDir, ctx.ROOT); ev(ctx, { kind: 'note', text: '事实单已更新：' + path.relative(ctx.ROOT, p) }); } catch (e) { ev(ctx, { kind: 'note', text: '事实单更新失败（不阻塞）：' + (e?.message || e) }); }   /* v1.2.0：发布后刷新事实单 */
    }
    botMsg(ctx, step.bot, '交付 `' + step.out + '`（' + (Date.now() - t0) + 'ms）' + (salvaged ? '〔断线恢复直通：管家侧交付，通道失败不重跑〕' : '') + (logTail ? ' — ' + logTail : ''));
    if (step.id === 'rework') applyRevised(ctx);
    if (step.id === 'triage') applyRepair(ctx);
    return true;
  }
  const why = deliverMiss(ctx, step);   /* 交付缺什么——重派提示与失败说明共用（空=交付齐，问题在别处） */
  if (st.attempt < 2) {
    /* 重派提示（2026-11-23 验证单实录）：自动重试曾原样重发任务书，岗位不知道上次差在哪、工作区里已有什么 */
    st.retry_note = { attempt: st.attempt, end: retryEnd(engine, bState, code, Date.now() - t0), miss: why, left: leftInWs(ctx, step) };
    ev(ctx, { kind: 'step', step: step.id, from: 'running', to: 'retry', bot: step.bot, engine, attempt: st.attempt, evidence: 'exit=' + code + ' ' + logTail + (why.length ? ' 缺：' + why.join('；') : '') });
    st.state = 'pending'; save(ctx);
    return runStep(ctx, step);
  }
    setStep(ctx, step.id, { state: 'failed', finished_at: iso(), left: leftInWs(ctx, step), retry_note: null, error: (why.length ? '交付验收缺：' + why.join('；') + '；' : '') + retryEnd(engine, bState, code, Date.now() - t0) + '；exit=' + code + ' ' + logTail });
  return false;
}

/* 故障裁决执行（v1.0.4 失败路由：验出失败移交优化策划——读修复工单 repair-order.json）：
   retry = 失败节点回 pending（attempt=1 走断线恢复重派）+ fix 注入其下次任务书；
   stop/无单/解析失败 = 停线留人工。每 Run 裁决上限 2 次（runner.mjs 失败路由 + schedule triage 门共同把关）。 */
export function applyRepair(ctx) {
  ctx.state.repair_count = (ctx.state.repair_count || 0) + 1;
  const cand = [ctx.wsOf('repair-order.json'), ctx.S('stages/triage/work/repair-order.json')];
  const rp = cand.find((x) => { try { return fs.statSync(x).size > 0; } catch { return false; } });
  let order = null;
  if (rp) { try { order = JSON.parse(fs.readFileSync(rp, 'utf8')); } catch (e) { ev(ctx, { kind: 'note', text: '修复工单解析失败，按 stop 处理：' + e.message }); } }
  const failed = ctx.flow.steps.filter((s) => ctx.state.steps[s.id]?.state === 'failed').map((s) => s.id);
  const targets = (order && order.action === 'retry')
    ? (Array.isArray(order.targets) ? order.targets : [order.target]).filter((t) => t && ctx.state.steps[t])
    : [];
  const list = targets.length ? targets : [];
  if (order?.action === 'retry' && list.length) {
    for (const id of list) {
      const st = ctx.state.steps[id];
      st.state = 'pending'; st.attempt = 1; st.error = null; st.finished_at = null;
      /* 修复提示全文注入（2026-11-23 验证单实录：原截 300 字——优化策划写了 1230 字，前 300 字是诊断，
         「先核对现有产物 → 补 assets/tool-manifest.json → 放弃可选的浏览器冒烟」全被截掉；工具师拿着半截提示自己找路，
         59 分钟跑了 598 条终端命令、零交付）。上限只防失控，正常工单远够 */
      if (order.fix) st.fix_hint = String(order.fix).slice(0, 3000);
    }
    if (ctx.state.steps.triage) { ctx.state.steps.triage.state = 'pending'; ctx.state.steps.triage.attempt = 0; }   /* 再裁决待命（预算内可再来一次） */
    save(ctx);
    const botId = ctx.state.steps.triage?.bot || 'replanner';
    botMsg(ctx, botId, '修复工单（第 ' + ctx.state.repair_count + ' 次裁决）：重跑 ' + list.join(' + ') + (order.fix ? '｜修复提示：' + order.fix : '') + (order.note ? '｜' + order.note : ''), 'orchestrator');
    ev(ctx, { kind: 'note', text: '修复工单：retry ' + list.join('+') });
  } else {
    ctx.state.status = 'failed'; ctx.state.finished_at = iso();
    save(ctx);
    const botId = ctx.state.steps.triage?.bot || 'replanner';
    botMsg(ctx, botId, '故障裁决：停线留人工' + (order?.note ? '｜' + order.note : '（失败节点：' + (failed.join('+') || '?') + '）'), 'orchestrator');
    ev(ctx, { kind: 'note', text: '修复工单：stop（' + (failed.join('+') || '?') + '）' });
  }
}

/* 返工回灌 v2（2026-11-18 拍板：返工环升级为「优化策划裁决制」）：
   读返工工单 rework-order.json（redo 重做分配 + params 参数修订 + gddPatch GDD 修订追加），
   按工单分配重置岗位；旧 Run 兜底 revised-params.json（纯参数=全量重做）。
   重走范围 = 工单 redo（仅限 code/art）+ pack/accept 必重走。 */
export function applyRevised(ctx) {
  let order = null;
  /* 交付一律在工作空间；旧布局 Run 兜底读 stages/rework/work/ */
  const cand = [ctx.wsOf('rework-order.json'), ctx.wsOf('revised-params.json'), ctx.S('stages/rework/work/revised-params.json')];
  const rp = cand.find((x) => { try { return fs.statSync(x).size > 0; } catch { return false; } });
  if (rp) {
    try {
      const j = JSON.parse(fs.readFileSync(rp, 'utf8'));
      /* 新工单（含 redo/params/gddPatch 任一现代键）优先；否则按旧版纯参数文件处理（平铺 difficulty/theme/grid） */
      order = (j && typeof j === 'object' && (j.redo || j.params || j.gddPatch))
        ? { redo: j.redo, params: j.params || {}, gddPatch: j.gddPatch, note: j.note }
        : { params: j, note: j?.revision_note };
    } catch (e) { ev(ctx, { kind: 'note', text: '返工工单解析失败，沿用原参数全量重做：' + e.message }); }
  }
  const params = (order && order.params) || {};
  if (Object.keys(params).length) {
    ctx.state.params = { ...ctx.state.params, ...params };
    /* run.yaml 是 bots 读的档案：difficulty/theme/grid 以回灌值重写（title/genre/模板不变） */
    const metaPath = ctx.S('run.yaml');
    const meta = parseFlat(metaPath);
    for (const k of ['difficulty', 'theme', 'grid']) {
      if (params[k] !== undefined) meta[k] = String(params[k]);
    }
    fs.writeFileSync(metaPath, ['# Run 档案（返工参数已回灌）', ...Object.entries(meta).map(([k, v]) => k + ': ' + v), ''].join('\n'));
  }
  ctx.state.verdict = null;
  ctx.state.round = (ctx.state.round || 1) + 1;
  /* gddPatch 落盘 = 方向级修订唯一通道（优化策划不得直接改 gdd.md）；新布局 WorkSpace/docs/，旧布局 stages/plan/work/docs/ 兜底 */
  if (order?.gddPatch) {
    const gp = fs.existsSync(ctx.wsOf('docs/gdd.md')) ? ctx.wsOf('docs/gdd.md') : ctx.S('stages/plan/work/docs/gdd.md');
    try { fs.appendFileSync(gp, '\n\n## 返工修订（第 ' + ctx.state.round + ' 轮 · 优化策划）\n\n' + String(order.gddPatch).trim() + '\n'); }
    catch (e) { ev(ctx, { kind: 'note', text: 'GDD 修订落盘失败（不阻塞）：' + e.message }); }
  }
  const redo = (order?.redo || []).filter((id) => ['code', 'art'].includes(id) && ctx.state.steps[id]);
  const scope = redo.length ? redo : ['code', 'art'];
  for (const id of [...scope, 'pack', 'accept']) {
    ctx.state.steps[id].state = 'pending';
    ctx.state.steps[id].attempt = 0;
    ctx.state.steps[id].fix_hint = null;   /* 返工重开后旧修复提示作废 */
  }
  save(ctx);
  const botId = ctx.state.steps.rework?.bot || 'replanner';
  botMsg(ctx, botId, '工单已执行（第 ' + ctx.state.round + ' 轮）：重做 ' + scope.join(' + ') + ' → 整合 → 验收'
    + (order?.note ? '｜裁决：' + order.note : ''), 'orchestrator');
}
