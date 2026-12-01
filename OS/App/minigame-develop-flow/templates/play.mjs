// 试玩脚本模板（2026-11-27 二期 · 录像试玩）：程序岗照抄改成自己游戏的剧本，交 docs/play.mjs。
// 契约：export async function play(page, { seconds, t0 })——
//   只用 page.keyboard.down/up/press 按键；page.evaluate(...) 读 window.__GAME__ 状态决定按键；
//   绝不写游戏状态、不瞬移主角（试玩员录像时按它真玩 18 秒）。
// 目标：一直朝目标动、展示全部机制、把关键瞬间带到画面中央、不进菜单、不倒退、不摔落。
export async function play(page, { seconds, t0 }) {
  const k = page.keyboard;
  const state = () => page.evaluate('(function(){ try { return JSON.stringify(window.__GAME__ && window.__GAME__.state ? window.__GAME__.state : null); } catch (e) { return "null"; } })()');
  const end = t0 + seconds * 1000 - 300;

  if (((JSON.parse((await state()) || 'null')) || {}).phase === 'title') await k.press('Enter');
  // ▼▼ 按你的游戏改这一段：下面是「周期性主操作」的最小示例 ▼▼
  let last = 0;
  while (Date.now() < end) {
    const s = JSON.parse((await state()) || 'null');
    if (s && s.grounded === false) { await page.waitForTimeout(40); continue; }   // 例：空中不操作
    if (Date.now() - last > 900) { await k.down('Space'); await page.waitForTimeout(120); await k.up('Space'); last = Date.now(); }
    await page.waitForTimeout(50);
  }
  // ▲▲ 改到这就行；其余纪律（不写状态/不瞬移/读状态按键）是硬规矩 ▲▲
}
