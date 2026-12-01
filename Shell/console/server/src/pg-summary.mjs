/**
 * 开发总结（v1.2.0 建 · 2026-11-24 拆成独立模块并接自动触发）：「断掉的环」的回程第一站。
 * 事实层由脚本刷新（零 AI）→ 派「开发总结师」读事实单与 Run 证据，按五节固定模板写 总结.md 到经验库实例夹
 * （Develop/Experience/<app>/<RUN>/总结.md）。
 * 触发两处：控制台「写总结」按钮（trigger='manual'）｜人工验收一出结论（trigger='verdict:accept|reject'，
 * 由 /api/flow-action 调用、不阻塞响应）。原先只有按钮——真实单 8 单 0 份总结，经验库只写不读。
 * 纪律：只读 Run 档案；只写经验库那一个文件 + Run 的 playground/chat.ndjson 一行回执。
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * @returns {{ok:boolean,path?:string,chars:number,facts:string,state:string,reply?:string}}
 */
export async function runDevSummary({ ROOT, appDir, runDir, run, trigger = 'manual' }) {
  const st = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8'));
  const appId = path.basename(appDir);
  const { writeFacts, expDir } = await import(pathToFileURL(path.join(appDir, 'runner/facts.mjs')).href);
  const factsPath = writeFacts(runDir, ROOT);
  const dir = expDir(ROOT, appId, st.run_id || run);
  const outPath = path.join(dir, '总结.md');
  const has = (rel) => fs.existsSync(path.join(runDir, rel));
  const evidence = [
    ['- 契约（需求理解师裁决）：', 'WorkSpace/docs/contract.md'], ['- GDD：', 'WorkSpace/docs/gdd.md'], ['- 配料候选单（用了哪些卡、缺口）：', 'WorkSpace/docs/pick.md'],
    ['- 体检报告（含长眼睛量数）：', 'WorkSpace/docs/autoplay-report.md'], ['- 调试记录（一单一行）：', 'WorkSpace/debug-log.md'],
    ['- 调教台对话：', 'playground/chat.ndjson'], ['- 验收记录目录：', 'review'], ['- 返工工单：', 'WorkSpace/rework-order.json'], ['- 修复工单：', 'WorkSpace/repair-order.json'],
  ].filter(([, rel]) => has(rel)).map(([d, rel]) => d + path.join(runDir, rel));
  /* 验收结论触发：这一轮的验收记录放到证据最前——「结果」一节以它为准（驳回原因全文也在里面） */
  const vm = /^verdict:(accept|reject)$/.exec(String(trigger || ''));
  if (vm) {
    const rf = path.join(runDir, 'review', (st.round || 1) + '-' + vm[1] + '.json');
    if (fs.existsSync(rf)) evidence.unshift('- 本次验收结论（厂长' + (vm[1] === 'accept' ? '通过' : '驳回') + '；「结果」一节以它为准，驳回原因要读全）：' + rf);
  }
  const brief = [
    '# 开发总结师 · 开发总结单（只读——除了写总结文件，禁止修改任何文件）', '',
    '- **只认本单**：Run ' + st.run_id + ' 《' + (st.title || '') + '》——你作为常驻岗位 bot 可能带着其它 Run 的记忆，一律不适用。',
    '- 事实单（先读它，数字以它为准）：' + factsPath,
    '- 证据（都在 Run 档案里，按需读，不必全读）：', ...evidence,
    '', '- 你的任务：把事实单读薄、把证据读成经验，按**五节固定模板**写一份总结，写入（你唯一允许写的文件；已有旧总结就覆盖）：' + outPath, '',
    '```',
    '# 开发总结 · ' + st.run_id + ' 《' + (st.title || '') + '》',
    '> 档案：' + path.relative(ROOT, runDir) + ' · 生成：<写入时间> · 开发总结师（AI 写；第一节数字来自事实单）',
    '',
    '## 一、事实（照抄事实单要点，10 行以内）',
    '## 二、结果（做成了什么；哪里好、哪里不好——以厂长验收结论与调教记录为准，不替厂长下结论）',
    '## 三、调教要点（从调教台对话/调试记录提炼：改了什么、为什么、还有哪些没解决；没有调教记录就写「无」）',
    '## 四、建议回存（每条一句话+证据位置；没有就写「无」。注：2026-11-26 起新资源对象/模块已在归档发布时自动入资源库+经验库[candidate、不覆盖]，这里只记「还值得回存但自动流程没覆盖到的」，不写人工入库建议）',
    '- → 素材卡（可复用的做法/参数：卡名建议 + 来自哪件资源对象/哪个参数）',
    '- → 岗位知识/产线改进（哪个岗位的什么问题，进 DevLog 候选）',
    '- → 库缺口（配料单里空着的槽=下一张该做的卡）',
    '## 五、缺口与未验证（如实列出：没验证的、没做成的）',
    '```', '',
    '- 纪律：只写事实单和证据里有的；数字不改写不四舍五入；拿不准的写「未核实」；不写空话套话；总结是索引不是证据堆——每节控制在 10 行内。',
    '- 完成即结束回合；回执只写一行：总结已写入 <路径>（N 字）。不要向人提问。',
  ].join('\n');
  const { dispatch } = await import(pathToFileURL(path.join(ROOT, 'OS/Platform/proxy/dispatch.mjs')).href);
  const r = await dispatch(ROOT, {
    name: '开发总结师', title: '开发总结 · 验收调改台', section: '小游戏工厂',
    taskTitle: st.run_id + ' · 写总结', description: '开发总结师：读事实单与 Run 证据，按五节模板写这一单的开发总结。',
    brief, sendId: ('pgs-' + st.run_id + '-' + Date.now()).replace(/[^\w-]/g, ''),
    timeoutMs: 10 * 60000, busyWaitMs: 10 * 60000,
  });
  const txt = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : '';
  const ok = r.ok && txt.length > 200;
  fs.mkdirSync(path.join(runDir, 'playground'), { recursive: true });
  fs.appendFileSync(path.join(runDir, 'playground', 'chat.ndjson'), JSON.stringify({ ts: new Date().toISOString(), role: 'system',
    text: '写总结' + (vm ? '（验收结论自动触发）' : '') + '：' + (ok ? '已写入 ' + path.relative(ROOT, outPath) + '（' + txt.length + ' 字）' : '未成——' + (r.ok ? '总结文件未生成' : String(r.state || '') + '/' + String(r.status || ''))) }) + '\n');
  return { ok, path: ok ? outPath : undefined, chars: txt.length, facts: factsPath, state: r.state + '/' + r.status,
    reply: ok ? undefined : String(r.reply || '').slice(0, 400) };
}
