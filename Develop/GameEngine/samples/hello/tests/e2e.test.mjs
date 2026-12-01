import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { findChrome, openBrowser } from '../../../tests/browser.mjs';

// 端到端：把样例拼成一个网页，在无头的 Chrome 里真的点、真的玩一局。
// 本机没装 Chrome 就跳过（不算错）。截图默认留在临时目录；设了 GE_SHOTS=<目录> 才落到那里。
const here = path.dirname(fileURLToPath(import.meta.url));
const sample = path.resolve(here, '..');
const chrome = findChrome();

test(
  '真浏览器里能玩：菜单 → 开始 → 点方块 → 过关 → 再来一局；全程没有报错',
  { skip: chrome ? false : '本机没装 Chrome，跳过', timeout: 90000 },
  async () => {
    execFileSync(process.execPath, [path.join(sample, 'build.mjs')], { stdio: 'pipe' });
    const html = path.join(sample, 'game.html');
    assert.ok(fs.existsSync(html));
    const shots = process.env.GE_SHOTS ? path.resolve(process.env.GE_SHOTS) : fs.mkdtempSync(path.join(os.tmpdir(), 'hello-shots-'));
    const browser = await openBrowser();
    assert.ok(browser, '找得到 Chrome 却起不来');
    try {
      const page = await browser.page(`file://${html}`, { width: 480, height: 720 });
      // 等第一帧画出来
      await page.until('window.__game && window.__game.loop.frames > 3');
      const g = (expr) => page.eval(`(() => { const g = window.__game; ${expr} })()`);
      const rect = () => g('const r = document.getElementById("game").getBoundingClientRect(); return { left: r.left, top: r.top, w: r.width, h: r.height }');
      const size = await g('return g.cfg');
      // 设计坐标 → 页面坐标
      const screen = async (x, y) => {
        const r = await rect();
        return { x: r.left + (x * r.w) / size.w, y: r.top + (y * r.h) / size.h };
      };
      assert.equal(await g('return g.world.flow.state'), 'menu');
      assert.equal(await g('return g.world.log.errorCount()'), 0, '开局日志里没有错');
      await page.shot(path.join(shots, '1-menu.png'));

      const start = await screen(240, 430);
      await page.click(start.x, start.y);
      await page.until('window.__game.world.flow.state === "play"');
      assert.equal(await g('return g.world.vars.lives'), 3);

      // 点方块：挑最靠下的那个（已经进了画面、还没落地），读它的位置，换算到页面坐标，点下去。
      // 点在画布外面（画面外的方块）是点不到的，所以只点进了画面的。点完等两帧再读：输入是下一帧才处理的
      let tries = 0;
      let hits = 0;
      while (tries < 400 && (await g('return g.world.flow.state')) === 'play') {
        const before = await g('return g.world.vars.score');
        const target = await g(
          'let best = null; for (const id of g.world.entities.query("pos", "anim")) { const p = g.world.entities.get(id, "pos"); if (p.y > 40 && p.y < 540 && (best === null || p.y > best.y)) best = { x: p.x, y: p.y }; } return best',
        );
        tries++;
        if (target === null) {
          await page.eval('new Promise((r) => setTimeout(r, 80))'); // 没有能点的：等下一个掉下来
          continue;
        }
        const at = await screen(target.x, target.y + 4); // 读位置到点下去有一两帧，它又落了一点：往下让几像素
        await page.click(at.x, at.y);
        await page.eval('new Promise((r) => setTimeout(r, 60))');
        const hit = (await g('return g.world.vars.score')) > before;
        if (hit) {
          hits++;
          if (hits === 3) await page.shot(path.join(shots, '2-play.png'));
        } // 点到第三个时截一张：画面上有掉着的方块，可能还有爆炸
        else console.log(`    第 ${tries} 次没点中：目标 ${JSON.stringify(target)} → 页面 ${Math.round(at.x)},${Math.round(at.y)}`);
      }
      const after = await g('return { state: g.world.flow.state, score: g.world.vars.score, lives: g.world.vars.lives, won: g.world.vars.won }');
      assert.equal(after.state, 'result', `试了 ${tries} 次之后应该结算：${JSON.stringify(after)}`);
      assert.equal(hits, 10, `点 ${hits} 次全中，没有一次点空`);
      console.log(`    试了 ${tries} 轮，其中 ${hits} 轮真的点了`);
      assert.equal(after.won, true, '每个都点中了：过关');
      assert.equal(after.score, 10);
      assert.equal(after.lives, 3, '一个没漏');
      await page.shot(path.join(shots, '3-result.png'));

      const again = await screen(240, 430);
      await page.click(again.x, again.y);
      await page.until('window.__game.world.flow.state === "play"');
      assert.equal(await g('return g.world.vars.score'), 0);
      assert.equal(await g('return g.world.log.errorCount()'), 0, '一局下来日志里没有错');
      const warnings = await g('return g.world.log.recent().filter((e) => e.level === "warn" || e.level === "error").map((e) => e.tag + " " + e.msg)');
      assert.deepEqual(warnings, [], '也没有警告：图都登记了，相机没配错');
      assert.deepEqual(page.errors, [], '浏览器控制台没有报错');
      await page.close();
      console.log(`    截图在 ${shots}`);
    } finally {
      await browser.close();
    }
  },
);
