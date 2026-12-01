// 真实经验库回灌实测：现在库里只有 017 一份真总结
import fs from 'node:fs';
import path from 'node:path';
const REAL = '/Users/dongchunguang/DCG/Work/XX_MiniGame2', APP = REAL + '/OS/App/minigame-develop-flow';
const { expBriefLines } = await import(APP + '/runner/expbrief.mjs');
const mk = (runId, idea, skills) => { const WS = '/tmp/pg-cdp/rb-' + runId; fs.mkdirSync(WS + '/refs', { recursive: true }); fs.mkdirSync(WS + '/docs', { recursive: true });
  fs.writeFileSync(WS + '/refs/idea.md', idea); fs.writeFileSync(WS + '/docs/pick.json', JSON.stringify({ skills, slots: [] }));
  return { ROOT: REAL, APP, meta: { title: idea.slice(0, 12) }, state: { run_id: runId, params: {} }, wsOf: (p) => path.join(WS, p) }; };
const show = (name, ctx, bot) => { const L = expBriefLines(ctx, { bot }); console.log('\n【' + name + ' · ' + bot + '】' + (L.length ? ' 回灌 ' + L.length + ' 行' : ' （无回灌）')); if (name.startsWith('甲')) for (const l of L) console.log('  | ' + l.slice(0, 150)); return L.length; };
const a = show('甲·新的纸艺单键跳跃跑酷单', mk('RUN-1125-101', '做一个纸艺立体书风格的竖版单键跳跃跑酷，角色是纸片小人，折页障碍，明亮色板，墨描边，拾取信件计分，8-bit 音效。', ['papercraft', 'platformer']), 'coder');
show('甲·同上', mk('RUN-1125-102', '做一个纸艺立体书风格的竖版单键跳跃跑酷，角色是纸片小人，折页障碍，明亮色板，墨描边，拾取信件计分，8-bit 音效。', ['papercraft', 'platformer']), 'planner');
show('甲·同上', mk('RUN-1125-103', '做一个纸艺立体书风格的竖版单键跳跃跑酷，角色是纸片小人，折页障碍，明亮色板，墨描边，拾取信件计分，8-bit 音效。', ['papercraft', 'platformer']), 'artist');
const b = show('乙·不相关的卡牌肉鸽单', mk('RUN-1125-104', '做一个暗黑奇幻风格的卡牌构筑肉鸽游戏，三选一升级，地下城探索，哥特字体，紫金配色。', ['card-game', 'roguelike']), 'coder');
show('乙·同上', mk('RUN-1125-105', '做一个暗黑奇幻风格的卡牌构筑肉鸽游戏，三选一升级，地下城探索，哥特字体，紫金配色。', ['card-game', 'roguelike']), 'planner');
const c = show('丙·017 自己续跑', { ROOT: REAL, APP, meta: { title: '纸间信使' }, state: { run_id: 'RUN-1123-017', params: {} }, wsOf: (p) => path.join(REAL + '/Runtime/tasks/minigame-develop-flow-RUN-1123-017/WorkSpace', p) }, 'replanner');
console.log('\n结论：相关单有回灌=' + (a > 0) + ' ｜ 不相关单不回灌=' + (b === 0) + ' ｜ 自己不回灌自己=' + (c === 0));
