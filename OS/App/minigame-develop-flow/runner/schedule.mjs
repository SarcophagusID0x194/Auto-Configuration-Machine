/* 调度：可运行步骤 = needs 全满足 + 分流条件成立（词表对齐需求文档 §6.5）
   可选节点（2026-11-19 S2 工位扩编）：step 带 when: expand.<key> 时按《工位扩编单》docs/expand.json 点名——
   未点名的置 skipped（终态：不跑、不阻塞下游——needs 满足条件=done 或 skipped） */
import fs from 'node:fs';

/** 步骤依赖（+ 分隔） */
export function needsOf(step) { return String(step.needs || '').split('+').map((x) => x.trim()).filter(Boolean); }

/** 扩编门是否到判定时机：需求理解师（intake）收工后 docs/expand.json 才存在。
 *  2026-11-23 修（验证单 RUN-1123-017 实录；历史单 013/016 同病）：开单时 runner 把 state.expand 置成 {}（真值），
 *  旧 expandOf 见真值就直接返回 → 首轮调度把全部可选工位当场判 skipped、永不复跑——扩编单点名从来没生效过
 *  （013/016 各点了特效/音频/两个模块工，全被跳过；016 被驳回的理由正是「新增清单的四个战斗模块缺失」）。
 *  修法：没收工=不到判定时机（返回 null，computeReady 既不跑也不置 skipped）；收工后每次以文件为准。 */
export function expandOf(ctx) {
  if ((ctx.state.steps || {}).intake?.state !== 'done') return null;
  try { ctx.state.expand = JSON.parse(fs.readFileSync(ctx.wsOf('docs/expand.json'), 'utf8')); }
  catch { /* 文件读不出：沿用已载入的；都没有=全关 */ ctx.state.expand = ctx.state.expand && Object.keys(ctx.state.expand).length ? ctx.state.expand : {}; }
  return ctx.state.expand;
}

/** when 门（expand.fx / expand.audio / expand.mod-a——mods 按 id 匹配）。门未到判定时机时返回 false，调用方要先看 expandOf */
export function gateOn(ctx, step) {
  const m = String(step.when || '').match(/^expand\.([\w-]+)$/);
  if (!m) return true;
  const x = expandOf(ctx);
  if (!x) return false;
  if (m[1].startsWith('mod-')) return (x.mods || []).some((k) => k && k.id === m[1]);
  return !!x[m[1]];
}

/** 本轮可跑步骤：pending 且上游全满足（done|skipped）且 when 门开；publish/rework 另受验收结论分流；
    triage（v1.0.4 故障裁决）只在「存在失败步骤且裁决预算未用尽」时激活（平时不占产线）。
    门没开的可选步骤就地置 skipped（经 setStep 落账留痕） */
export function computeReady(ctx) {
  const out = [];
  for (const step of ctx.flow.steps) {
    const st = ctx.state.steps[step.id];
    if (!st || st.state !== 'pending') continue;
    if (step.when) {
      /* 2026-11-23：扩编单没出来之前不判门、更不置 skipped（旧逻辑首轮就把可选工位全判死） */
      if (!gateOn(ctx, step)) {
        if (expandOf(ctx) === null) continue;
        st.state = 'skipped';
        st.updated_at = new Date().toISOString();
        continue;
      }
    }
    if (!needsOf(step).every((n) => ['done', 'skipped'].includes(ctx.state.steps[n]?.state))) continue;
    if (step.id === 'publish' && ctx.state.verdict !== 'accept') continue;
    if (step.id === 'rework' && ctx.state.verdict !== 'reject') continue;
    if (step.id === 'triage') {
      const anyFailed = ctx.flow.steps.some((s) => ctx.state.steps[s.id]?.state === 'failed');
      if (!anyFailed || (ctx.state.repair_count || 0) >= 2) continue;
    }
    out.push(step);
  }
  return out;
}
