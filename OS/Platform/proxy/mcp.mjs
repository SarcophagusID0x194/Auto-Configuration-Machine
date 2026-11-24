/**
 * proxy/mcp —— 管家 MCP stdio 客户端（对接片第一刀·只读：2026-11-16）
 * 词典合同：管家代理封装管家 MCP 工具面。本文件提供最小 JSON-RPC 会话（按行分帧，零依赖），
 * 供后台「管家」页取快照（list_bots/list_channels）；后续派活 send/wait/中断在同会话上扩展。
 * 工具面清单见 OS/Engine/OpenMausBot/docs/mcp-server.md（Inspect 组：get_system_health、
 * list_bots、list_channels、get_bot_messages…；操作组：创建/配置/分派/中断，send_id 幂等）。
 */
import { spawn } from 'node:child_process';

/** 一个 MCP stdio 会话：initialize 握手 → tools/call。close() 必调（进程即起即灭）。 */
export function mcpSession(cmd = 'openmausbot', args = ['mcp'], { timeoutMs = 20_000 } = {}) {
  let seq = 0;
  const pending = new Map();
  let buf = '';
  const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'inherit'] });
  const killer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* 已退出 */ } }, timeoutMs).unref();
  child.stdout.on('data', (c) => {
    buf += c;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    }
  });
  const send = (obj) => child.stdin.write(JSON.stringify(obj) + '\n');
  const rpc = (method, params) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, (msg) => (msg.error ? reject(new Error(JSON.stringify(msg.error).slice(0, 200))) : resolve(msg.result)));
    send({ jsonrpc: '2.0', id, method, params });
  });
  /* 会话终结（被杀/退出/管道断）= 所有 pending 一律拒绝——否则调用方永挂（2026-11-17 实测坑：
     killer 杀了子进程但 pending 无人应答，dispatch 的等待循环死等，超时检查永远执行不到） */
  const failAll = (why) => { for (const fn of pending.values()) fn({ error: { message: why } }); pending.clear(); };
  child.on('close', () => failAll('MCP 会话结束（子进程退出）'));
  child.on('error', (e) => failAll('MCP 子进程异常：' + e.message));
  const ready = rpc('initialize', {
    protocolVersion: '2024-11-05', capabilities: {},
    clientInfo: { name: 'xx-minigame2-proxy', version: '0.1.0' },
  }).then(() => send({ jsonrpc: '2.0', method: 'notifications/initialized' }));
  const call = async (name, args = {}) => { await ready; return rpc('tools/call', { name, arguments: args }); };
  const close = () => { clearTimeout(killer); try { child.kill('SIGTERM'); } catch { /* 已退出 */ } };
  return { call, close };
}

/** tools/call 结果 → JS 对象（content[].text 通常是 JSON 字符串；不是则原样返回文本） */
function parseResult(result) {
  const texts = (result && result.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  try { return JSON.parse(texts); } catch { return texts; }
}

/**
 * 管家只读快照（后台「管家」页数据源）：bots / channels / 可用模型，一次会话取齐、逐项容错。
 * 每项 {ok, data} 或 {ok:false, detail}——单项失败不拖垮整页。
 */
export async function butlerSnapshot() {
  const s = mcpSession();
  const one = async (name) => {
    try { return { ok: true, data: parseResult(await s.call(name)) }; }
    catch (e) { return { ok: false, detail: String(e.message || e).slice(0, 150) }; }
  };
  try {
    const [bots, channels, models] = await Promise.all([one('list_bots'), one('list_channels'), one('list_available_models')]);
    return { ok: bots.ok || channels.ok, bots, channels, models };
  } finally {
    s.close();
  }
}
