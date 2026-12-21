#!/usr/bin/env node
/**
 * 错误处理纪律（2026-11-27 一期·厂长批准）：两层制——【管道层】调度/验收/打包/派单的 catch 必须 fail fast：异常进失败详情/retry_note/交付缺件人话，不许只留一行消息就继续；catch 后 return true 的「静默放行」一律禁止。
 *   【账本层】usage/facts/refs 预抓/noteBrief 允许降级不阻塞，但必须 events 留痕。契约真源=contracts/contract.yaml（brief 生成+验收校验+下游消费三处共用）。
 * runner · 小游戏全自动流水线执行器（薄入口：装配上下文 + 主循环；专项逻辑在 runner/ 模块组）
 * 调用：node runner.mjs --run <runDir>（控制台 detached 派生；状态真源 = run 目录文件，runner 可被随时重启续跑）
 * 模型：
 *   - steps 状态机：pending → running → done | failed | needs-human（词表对齐需求文档 §6.5）
 *   - needs（+ 分隔）全满足才可运行；accept 后按验收结论分流：verdict=accept→publish / reject→rework→回灌重整
 *   - 通信即文件：每步骤 brief.md 任务书 + WorkSpace 工作目录 + log.txt；events.ndjson 是唯一事件与通信记录
 *   - 板载 bot = spawn App 内 workers；管家 bot = 经管家代理（Platform/proxy）把任务书交给管家执行
 *   - 失败出口：步骤重试 1 次，仍败则整线 failed 停走；人工闸口（accept）置 needs-human 后 runner 退出待命
 * 模块组（2026-11-18 模块化重构，行为与单文件版等价）：
 *   runner/yamlmini.mjs  轻量解析（parseFlow/parseFlat/parseAssets）
 *   runner/ledger.mjs    账本（state.json 原子换 + events.ndjson 追加 + 步骤/消息事件）
 *   runner/cards.mjs     素材卡货架（frontmatter 解析 + 类型目录扫描）
 *   runner/refs.mjs      参考源（URL 预抓快照 + 本地路径分流收集）
 *   runner/schedule.mjs  调度（needs 依赖 + 可运行计算）
 *   runner/brief.mjs     任务书装配（knowledge/参考资料/素材卡/参考源/上游内联/执行环境）
 *   runner/steps.mjs     步骤执行（双通道 spawn/dispatch + 契约验收 + 返工回灌）
 * 扩充约定：新逻辑 = 新专项模块或在既有模块内加导出函数；模块间只经 ctx（可变 state + 路径闭包）通信，禁反向 import 入口。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseFlow, parseFlat } from './runner/yamlmini.mjs';
import { iso, save, ev, setStep, botMsg } from './runner/ledger.mjs';
import { primeRefs } from './runner/refs.mjs';
import { computeReady } from './runner/schedule.mjs';
import { runStep } from './runner/steps.mjs';
import { finalizeUsage, attachButlerUsage } from './runner/usage.mjs';
import { writeFacts } from './runner/facts.mjs';

const arg = (k) => { const i = process.argv.indexOf('--' + k); return i > -1 ? process.argv[i + 1] : null; };
const runDir = path.resolve(arg('run') || '.');
/* 自定位（改名免改代码）：runner 住在 App 目录 → APP=自身所在目录；ROOT=OS/App/<app> 上三级（离根 3 层） */
const APP = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(APP, '..', '..', '..');
const S = (p) => path.join(runDir, p);
/* WorkSpace = 工作空间（2026-11-17 拍板）：做游戏的所有东西都在这，每个 bot 都在这里操作。
   各步骤交付（flow.yaml out）一律相对 WorkSpace；旧布局 Run（无 WorkSpace，交付在 stages/<step>/work/）续跑时兜底建之。 */
const WS = S('WorkSpace');
fs.mkdirSync(WS, { recursive: true });
const wsOf = (p) => path.join(WS, p);

/* ── 真源读取 ── */
const flow = parseFlow(fs.readFileSync(S('flow.yaml'), 'utf8'));
const meta = parseFlat(S('run.yaml'));
const state = JSON.parse(fs.readFileSync(S('state.json'), 'utf8'));
const bindings = JSON.parse(fs.readFileSync(S('bindings.json'), 'utf8'));
/* 工位扩编单恢复（S2）：intake 已写 docs/expand.json 的续跑/重启直接载入；未写=全关（小游戏默认不扩编） */
try { state.expand = JSON.parse(fs.readFileSync(path.join(WS, 'docs/expand.json'), 'utf8')); }
catch { state.expand = state.expand || {}; }
const BOT = Object.fromEntries(flow.bots.map((b) => [b.id, b]));
const STEP = Object.fromEntries(flow.steps.map((s) => [s.id, s]));
/* 统一素材卡货架地址（卡片层；App 引用运行挑选，协议见卡库 README）+ 本地技能库索引源（S1，| 分隔，ROOT 相对） */
const assetCards = parseFlat(path.join(APP, 'APP.yaml')).assetCards || '';
const skillLibs = parseFlat(path.join(APP, 'APP.yaml')).skillLibs || '';

/* ── 上下文：全模块共享（state 为可变引用，账本函数直接改写并落盘；模块间禁反向 import 入口） ── */
const ctx = { runDir, APP, ROOT, S, WS, wsOf, flow, meta, state, bindings, BOT, STEP, assetCards, skillLibs };

/* ── 主循环 ── */
(async () => {
  /* 崩溃恢复：上次 runner 中断遗留的 running 步骤回到 pending（attempt 保留，重试上限仍生效） */
  for (const step of flow.steps) {
    const st = state.steps[step.id];
    if (st && st.state === 'running') { st.state = 'pending'; }
  }
  if (state.status === 'ready') { state.started_at = iso(); ev(ctx, { kind: 'run', from: 'ready', to: 'running' }); }
  state.status = 'running';
  state.runner_pid = process.pid;
  save(ctx);
  await primeRefs(ctx);   /* 参考源预处理：refs 里 URL 行开工即预抓成快照文件（确定性活归 local-exec，大脑不必有网） */
  /* 进场体检（2026-11-27 三期 · 画面真值线）：参考件能启动→截帧采数进 docs/study/；起不来→不修，静态五类搜（厂长原则）。
     板载确定性活、失败只留痕不阻塞产线（账本层纪律）；幂等（study.json 在即跳过） */
  try { const { primeStudy } = await import(pathToFileURL(path.join(APP, 'bots', '_study.mjs')).href); const st = await primeStudy(ctx); if (st) ev(ctx, { kind: 'note', text: '进场体检：' + (st.run === 'ok' ? '参考件启动成功 · 截帧 ' + (st.frames || []).length + ' 张 → docs/study/（研究/美术照帧量参）' : '参考件起不来（不修·当矿搜）——' + String(st.reason || '').slice(0, 140)) }); }
  catch (e) { ev(ctx, { kind: 'note', text: '进场体检异常（不阻塞）：' + String(e?.message || e).slice(0, 100) }); }

  for (;;) {
    if (['done', 'failed', 'cancelled', 'needs-human'].includes(state.status)) break;
    const ready = computeReady(ctx);
    if (!ready.length) {
      if (state.steps.publish?.state === 'done') {
        state.status = 'done'; state.finished_at = iso();
        save(ctx);
        const p = state.progress || { done: 0, total: 0 };
        ev(ctx, { kind: 'run', from: 'running', to: 'done', progress: p.done + '/' + p.total, rounds: state.round });
        break;
      }
      const failedStep = flow.steps.find((s) => state.steps[s.id]?.state === 'failed');
      if (failedStep) {
        state.status = 'failed'; state.finished_at = iso();
        save(ctx); ev(ctx, { kind: 'run', from: 'running', to: 'failed', step: failedStep.id, error: state.steps[failedStep.id].error || '' });
        break;
      }
      /* 无可跑、无失败、未完成：只剩分流等待（accept 已 done 等人工结论）——退出待命，控制台 action 后重启 */
      ev(ctx, { kind: 'note', text: '无可运行步骤（等待人工结论/外部事件），runner 退出待命' });
      break;
    }
    /* 人工闸口单独处理：置 needs-human 后退出（控制台 accept/reject 负责续跑）。
       2026-11-21 修：机器步优先——返工重开后 code 与 accept 同时 ready，旧逻辑 human 先命中
       直接停线，重做的步骤永远轮不到跑（016 round=2 实录）；改为人机共存时先跑机器步。 */
    const human = ready.find((s) => s.mode === 'human');
    const machine = ready.filter((s) => s.mode !== 'human');
    if (human && !machine.length) {
      state.status = 'needs-human';
      state.review.pending = true; state.review.since = iso();
      setStep(ctx, human.id, { state: 'needs-human' });
      botMsg(ctx, human.bot, '等待验收：试玩 output/game.html，通过或驳回（附原因）');
      /* v1.2.0 用法账：到验收闸先汇总一次（卡/技能/缺口/token）——人工调教后发布时再汇总一次 */
      try { finalizeUsage(ctx); await attachButlerUsage(ctx); } catch (e) { ev(ctx, { kind: 'note', text: '用法账汇总失败（不阻塞）：' + (e?.message || e) }); }
      /* v1.2.0 事实单：经验库 Develop/Experience/<app>/<RUN>/事实单.yaml（零 AI；「写总结」的认知层以它为准） */
      try { const p = writeFacts(runDir, ROOT); ev(ctx, { kind: 'note', text: '事实单已生成：' + path.relative(ROOT, p) }); } catch (e) { ev(ctx, { kind: 'note', text: '事实单生成失败（不阻塞）：' + (e?.message || e) }); }
      break;
    }
    /* 2026-11-24 修：上面「人机共存先跑机器步」判对了，这一句却仍跑全部就绪步骤——返工单一执行，accept 与 code/art
       同一拍 ready，人工的验收步被当普通步骤并发跑了，立刻因「没有验收记录」判失败，返工轮永远到不了验收闸
       （一次性测试单实录）。人工步留在 pending，等机器步跑完由上面的分支置 needs-human。 */
    const results = await Promise.all(machine.map((s) => runStep(ctx, s)));
    if (results.includes(false)) {
      /* v1.0.4 失败路由：不直接停线——预算未尽时召唤优化策划故障裁决。
         2026-12-01 · 023 实录：召唤改为失败时显式置 pending（原靠 applyRepair 留「待命」，
         裁决完失败步仍 failed+预算未尽 → 调度门立即重派 triage 把同一失败裁两次烧光预算）；
         裁决完成后 triage 停在 done，无失败不再被派 */
      const t = state.steps.triage;
      if (t && t.state !== 'running') { t.state = 'pending'; t.attempt = 0; }
      const canTriage = !!ctx.STEP.triage && t && t.state === 'pending' && (state.repair_count || 0) < 2;
      if (!canTriage) {
        const failedStep = flow.steps.find((s) => state.steps[s.id]?.state === 'failed');
        state.status = 'failed'; state.finished_at = iso();
        save(ctx); ev(ctx, { kind: 'run', from: 'running', to: 'failed', step: failedStep?.id || '?', error: failedStep ? (state.steps[failedStep.id].error || '') : '' });
        break;
      }
      ev(ctx, { kind: 'note', text: '步骤失败 → 移交优化策划故障裁决（第 ' + ((state.repair_count || 0) + 1) + ' 次/上限 2）' });
    }
  }
  process.exit(0);
})().catch((e) => {
  ev(ctx, { kind: 'run', from: state.status, to: 'failed', error: 'runner 异常：' + (e?.message || e) });
  state.status = 'failed'; state.error = String(e?.message || e); save(ctx);
  process.exit(1);
});
