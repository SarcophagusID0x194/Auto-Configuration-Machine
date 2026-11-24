/**
 * proxy/dispatch —— 管家派活（对接片第二刀·操作组：2026-11-17）
 * 词典合同：管家代理封装管家 MCP 工具面——mcp.mjs 是第一刀（只读快照），本文件加写操作：
 * 挑大脑（白名单）→ 建岗位 bot（按名幂等）→ 建会话 → 派单（send_id 幂等）→ 续等（120s/次）→ 收回执。
 * 调用方：App runner 的管家通道（bindings.engine === 'openmausbot'）。
 * 边界（规约 §2）：编排仍归 runner——这里只做「单岗位单交付」最小闭环；产物契约验收在 runner
 * （Trigger 0 先验 artifact 不变）。大脑白名单 = agents-enabled.json（缺文件=全允许，引擎页勾选同源）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { mcpSession } from './mcp.mjs';
import { resolveCommand } from './lifecycle.mjs';

/** tools/call 结果 → JS 对象（content[].text 通常是 JSON；不是则原样返回文本） */
function parseResult(result) {
  const texts = (result && result.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  try { return JSON.parse(texts); } catch { return texts; }
}

/** 停用名单（缺文件=全允许；引擎页勾选与 flow-start 拒单同源同格式） */
export function agentDisabled(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'OS/Platform/proxy/agents-enabled.json'), 'utf8')).disabled || []; }
  catch { return []; }
}

/** 挑大脑：就绪且未停用的实例（按管家识别顺序）→ 有序候选 [{ instance_id, model }]
 *  快照 available ≠ 能干活（CLI 登出仍报 available）——真伪由派单结果说话，dispatch 内做降级链 */
export async function pickBrains(s, root) {
  const dis = agentDisabled(root);
  const r = parseResult(await s.call('list_available_models'));
  const ok = (r.instances || []).filter((i) => i.snapshot?.state === 'available' && i.models?.default && !dis.includes(i.instanceId));
  if (!ok.length) {
    const ready = (r.instances || []).filter((i) => i.snapshot?.state === 'available').map((i) => i.instanceId);
    throw new Error('管家无可用大脑：就绪位 [' + ready.join(', ') + '] 全被停用或无默认模型——后台 · 引擎页可恢复勾选');
  }
  return ok.map((i) => ({ instance_id: i.instanceId, model: i.models.default }));
}

/** 岗位 bot 按名幂等（bot 是常驻资产：跨 Run 复用，人格/分组不满足时更新） */
export async function ensureRoleBot(s, { name, title, description, section }) {
  const list = parseResult(await s.call('list_bots'));
  const hit = (list.bots || []).find((b) => b.name === name);
  if (hit) return hit.id;
  const made = parseResult(await s.call('create_bot', { name, title, description, section }));
  const id = made.id || made.bot_id || (made.bot && made.bot.id);
  if (!id) throw new Error('create_bot 未返回 id：' + JSON.stringify(made).slice(0, 200));
  return id;
}

/** 已装载团队缓存（每进程一次；team apply 幂等，重复装=No changes.） */
const appliedTeams = new Set();

/**
 * 自动装载使用源团队（用户零感知）：App 的 build/openmausbot/team.yaml 存在即子进程跑
 * `openmausbot team apply`——soul 与团队铁律只能经 team apply 写入（MCP v1 无 soul/team 面，
 * create_bot/update_bot_profile 均无此字段）。缺文件=优雅跳过（岗位 bot 仍由 MCP 即建，
 * persona 退化为任务书内联）；失败也不抛：dispatch 兜底路径可用。
 */
export async function ensureTeam(root, teamDir) {
  if (!teamDir || appliedTeams.has(teamDir)) return { ok: true, state: 'cached' };
  const file = path.join(teamDir, 'team.yaml');
  if (!fs.existsSync(file)) return { ok: true, state: 'skipped' };
  const cmdSpec = await resolveCommand(root);
  if (!cmdSpec) return { ok: false, state: 'no-cli', detail: 'openmausbot CLI 不可达（本体未装载且 PATH 无命令）' };
  const r = await new Promise((resolve) => {
    const child = spawn(cmdSpec.cmd, [...cmdSpec.args, 'team', 'apply', 'team.yaml'], { cwd: teamDir });
    let out = '';
    const killer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* 已退出 */ } }, 90_000);
    child.stdout.on('data', (c) => { out += c; });
    child.stderr.on('data', (c) => { out += c; });
    child.on('error', (e) => { clearTimeout(killer); resolve({ ok: false, state: 'error', detail: e.message }); });
    child.on('close', (code) => { clearTimeout(killer); resolve({ ok: code === 0, state: code === 0 ? 'applied' : 'error', detail: out.slice(-600) }); });
  });
  if (r.ok) appliedTeams.add(teamDir);
  return r;
}

/** 岗位空闲检测（复用判定）：list_bots 的 busy 位——正在回合则等待（同岗位跨 Run 串行），
 *  空闲即复用（bot 常驻 + 每单独立会话 create_task，旧会话不被打扰）。超时不空=失败，走步骤重试出口。 */
export async function waitBotIdle(s, botId, { maxMs = 120_000 } = {}) {
  const t0 = Date.now();
  for (;;) {
    const list = parseResult(await s.call('list_bots'));
    const b = (list.bots || []).find((x) => x.id === botId);
    if (!b || !b.busy) return { ok: true, waitedMs: Date.now() - t0 };
    if (Date.now() - t0 > maxMs) return { ok: false, waitedMs: Date.now() - t0, detail: '岗位忙（另一 Run 占用中，等了 ' + Math.round((Date.now() - t0) / 1000) + 's 仍不空）：' + (b.name || botId) };
    await new Promise((r) => setTimeout(r, 3000));
  }
}

/** 任意结果里挑 id（create_task 返回 task.taskId 之类的形状容错） */
const pickId = (r) => (typeof r === 'object' && r) ? (r.id || r.taskId || r.task_id || (r.task && (r.task.taskId || r.task.id))) : null;

/** job 终态词表（wait 结果顶层 state；idle=消息根本没跑过回合，非交付） */
const TERMINAL = new Set(['completed', 'idle', 'needs-input', 'failed', 'stalled', 'timed-out']);

/**
 * 派一单：岗位 bot + 会话 + 任务书全文 → 等到 job 收束 → 回执尾。
 * interruptOnTimeout（2026-11-23 验证单实录；默认关，调用方声明才生效）=「时限是真时限」：
 *   ① 作业时限从任务书送达起算（排队等岗位的时间不算岗位的）；② 到点没交付就叫停管家侧那一轮。
 *   不开的后果：我方不等了≠管家那边停了——超时的那一轮接着跑成僵尸单（工具师连干 2 小时 12 分没交付），
 *   同岗位的下一单只能排队等它，等满时限白放弃（exit=125，任务书根本没送达）。
 * @returns {ok, state, status, reply, brain, ms, taskId, interrupted}  ok = state==='completed'
 */
export async function dispatch(root, { name, title, description, section, brief, taskTitle, sendId, timeoutMs = 15 * 60000, busyWaitMs = 120000, deliverCheck = null, replyLimit = 800, interruptOnTimeout = false }) {
  /* 会话生命周期归本函数：killer 按 派单总时限+1min 给（mcpSession 默认 20s 是快照场景的，
     长单会在等 job 时把 MCP 子进程 SIGKILL——2026-11-17 实测坑：冒烟 18.6s 贴线没暴露）。
     时限真时限模式下作业时限在排队之后才起算：会话寿命要加上排队上限 */
  const s = mcpSession(undefined, undefined, { timeoutMs: (interruptOnTimeout ? busyWaitMs : 0) + timeoutMs + 60000 });
  const t0 = Date.now();
  try {
    const brains = await pickBrains(s, root);
    const botId = await ensureRoleBot(s, { name, title, description, section });
    /* 占用则等：同岗位跨 Run 串行，空闲即复用。busyWaitMs 可调（重试场景=派单时限——
       上一单可能仍在管家侧执行本步任务，客户端断开≠任务终止） */
    const idle = await waitBotIdle(s, botId, { maxMs: busyWaitMs });
    if (!idle.ok) throw new Error(idle.detail);
    if (deliverCheck && deliverCheck()) {
      /* 重试恢复：空闲即产物就位——上次派单在我们断开期间已完成，直接算成功（不重派双跑） */
      return { ok: true, state: 'completed', status: 'delivered-by-previous', reply: '上次派单产物已就位（本端断开期间管家侧完成）', brain: '-', ms: Date.now() - t0, interrupted: false };
    }
    /* 降级链：按序试脑——state=failed（引擎死/登出/派单失败）才换下一脑；
       needs-user（有人得答）与 timed-out 换脑无解，直接回。全程共享一个总时限。 */
    let status = '', state = '', reply = '', last = null;
    let jobT0 = t0, taskIdOut = '', interrupted = false;   /* jobT0=本轮作业起算点（时限真时限模式=任务书送达时刻） */
    const tried = [];
    for (const brain of brains) {
      last = brain;
      await s.call('set_bot_model', { bot_id: botId, instance_id: brain.instance_id, model: brain.model });
      const task = parseResult(await s.call('create_task', { target_type: 'bot', target_id: botId, title: taskTitle || brief.split('\n')[0].slice(0, 60) }));
      const taskId = pickId(task);
      if (!taskId) throw new Error('create_task 未返回会话 id：' + JSON.stringify(task).slice(0, 200));
      taskIdOut = taskId;
      await s.call('send_bot_message', { bot_id: botId, task_id: taskId, text: brief, send_id: sendId + (tried.length ? '-b' + tried.length : '') });
      if (interruptOnTimeout) jobT0 = Date.now();

      /* 续等：裸等循环。判定真身 = job.state——挂起超时（120s）返回顶层 state 只说 timed-out，
         且 after_version 续看「已见过的终态」会永远挂到超时（2026-11-17 实测坑），故不带版本续等；
         裸等对已收束 job 是即时返回。idle 须复核：刚派单回合可能未起，5s 后仍 idle 才认定真没跑。 */
      const waitOnce = async () => parseResult(await Promise.race([
        s.call('wait_for_conversation', {
          target_type: 'bot', target_id: botId, task_id: taskId, timeout_seconds: 120, scope: 'job',
        }),
        /* 本地兜底：服务端 120s 应答 + 5s 宽限，竞速输了就重发一次裸等（不信任何一挂——rpc 挂死不再死循环） */
        new Promise((resolve) => setTimeout(() => resolve({ content: [{ type: 'text', text: '{"status":"timed-out"}' }] }), 125_000)),
      ]));
      for (;;) {
        const w = await waitOnce();
        status = w.status || '';
        const js = (w.job && w.job.state) || w.state || '';
        if (js === 'idle') {
          await new Promise((r) => setTimeout(r, 5000));
          const js2 = await waitOnce().then((w2) => (w2.job && w2.job.state) || w2.state || '');
          if (js2 === 'idle') { state = 'idle'; break; }
          continue;
        }
        if (TERMINAL.has(js)) { state = js; break; }
        if (Date.now() - jobT0 > timeoutMs) { state = 'timed-out'; break; }
      }

      /* 时限到了就真的停（时限真时限模式）：叫停这一轮的会话——岗位立刻空出来，
         重派带着「工作区已留什么」接着做。叫停失败照常返回（岗位仍忙时下一次派单会排队等） */
      if (state === 'timed-out' && interruptOnTimeout) {
        try { await s.call('interrupt_conversation', { target_type: 'bot', target_id: botId, task_id: taskId }); interrupted = true; } catch { /* 见上 */ }
      }

      /* 回执尾（取末尾消息；失败时错误文本也在这里） */
      try {
        const m = parseResult(await s.call('get_bot_messages', { bot_id: botId, task_id: taskId, limit: 6 }));
        const texts = (m.messages || []).map((x) => x.text || (x.content && x.content.text) || '').filter(Boolean);
        reply = texts.slice(-2).join('\n---\n').slice(-replyLimit);   /* replyLimit 可调（2026-11-21 理解单场景长 JSON 尾截头——默认 800 兼容旧调用 */
      } catch { /* 回执可选 */ }
      if (state === 'completed') break;
      tried.push(brain.instance_id + ':' + state);
      if (state !== 'failed') break;
    }
    return {
      ok: state === 'completed', state, status, reply,
      brain: last.instance_id + '/' + last.model,
      tried, ms: Date.now() - t0, taskId: taskIdOut, interrupted,
    };
  } finally {
    s.close();
  }
}
