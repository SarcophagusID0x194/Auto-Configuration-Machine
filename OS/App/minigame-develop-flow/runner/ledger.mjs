/* 账本：state.json（tmp+rename 原子换）与 events.ndjson（追加）——全模块共用；ctx 携带可变 state 与路径闭包 */
import fs from 'node:fs';

export const iso = () => new Date().toISOString();

export function progress(ctx) {
  const done = Object.values(ctx.state.steps).reduce((n, s) => n + (s.doneCount || 0), 0);
  /* 主线每轮 = 需求理解+策划(首轮)+程序+美术+整合+验收，返工轮 = 返工+程序+美术+整合+验收，终局 +发布
     （v1.0.3 首轮 6→7：intake 入线；round≥2 公式不变，旧 Run 账本不受影响）
     （v1.0.4 + 故障裁决次数：每次 triage 计一件，失败自救可视化）
     （v1.1.0 S2 扩编：+试玩员常驻 1 + 扩编单点名的可选工位数——skipped 不计入）
     （v1.2.0 配料：首轮 +素材卡管理员 1 → 8） */
  const x = ctx.state.expand || {};
  const opt = 1 + (x.fx ? 1 : 0) + (x.audio ? 1 : 0) + (x.tool ? 1 : 0) + (Array.isArray(x.mods) ? x.mods.filter(Boolean).length : 0);
  const total = ((ctx.state.round || 1) === 1 ? 8 : 5 * (ctx.state.round || 1) + 1) + (ctx.state.repair_count || 0) + opt;
  return { done, total: Math.max(total, done) };
}

export function save(ctx) {
  /* 外部改名（控制台 flow-rename）直接写盘，runner 内存态不知情——save 前以盘上 title 为准吸收，
     防整份重写把改名冲掉（2026-11-26 修复「游戏名保存后一会就失效」：执行中 Run 每次写账本回退旧名） */
  const p = ctx.S('state.json');
  try {
    const disk = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (typeof disk.title === 'string' && disk.title && disk.title !== ctx.state.title) ctx.state.title = disk.title;
  } catch { /* 盘上暂不可读（建账前）忽略 */ }
  ctx.state.updated_at = new Date().toISOString();
  ctx.state.progress = progress(ctx);
  fs.writeFileSync(p + '.tmp', JSON.stringify(ctx.state, null, 2));
  fs.renameSync(p + '.tmp', p);
}

export function ev(ctx, obj) {
  fs.appendFileSync(ctx.S('events.ndjson'), JSON.stringify({ ts: new Date().toISOString(), ...obj }) + '\n');
}

export function setStep(ctx, id, patch, from) {
  const st = ctx.state.steps[id];
  const prev = from || st.state;
  Object.assign(st, patch);
  st.updated_at = ctx.state.updated_at;
  save(ctx);
  if (st.state !== prev) ev(ctx, { kind: 'step', step: id, from: prev, to: st.state, bot: st.bot, engine: st.engine });
}

export function botMsg(ctx, botId, text, to) {
  ctx.state.bots[botId] = ctx.state.bots[botId] || { msgs: 0, jobs: 0 };
  ctx.state.bots[botId].msgs++;
  save(ctx);
  ev(ctx, { kind: 'msg', from: botId, to: to || 'orchestrator', text });
}
