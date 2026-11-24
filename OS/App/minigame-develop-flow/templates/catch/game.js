/* 接住宝物 · 游戏逻辑（模板真源：配置经 window.GAME_CONFIG 注入，资产经 window.__ASSETS__ 可选注入）
   板载保底模板（旧式平铺）：新产线骨架走货架「代码框架」卡（fsm-skeleton/ecs-micro，四层分区版，契约 code-framework.md） */
(function () {
  const C = window.GAME_CONFIG || {};
  const A = window.__ASSETS__ || {};
  const P = C.palette || {};
  const cv = document.getElementById('game'), ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const ov = document.getElementById('ov'), ovT = document.getElementById('ov-t'), ovP = document.getElementById('ov-p');
  const scoreEl = document.getElementById('score'), comboEl = document.getElementById('combo'), livesEl = document.getElementById('lives');
  const baseFall = (C.speed || 260);           // 难度系数已在配置侧折算
  let running = false, raf = null, last = 0, spawnAt = 0;
  let basket, gems, score, lives, combo, comboT, fall, elapsed;

  const img = {};
  /* 整合台注入值=图片对象（2026-11-17 契约自洽）；兼容旧 data: 字符串（老 Run 重建用） */
  for (const [k, v] of Object.entries(A)) { if (typeof v === 'string' && v.startsWith('data:')) { const i = new Image(); i.src = v; img[k] = i; } else if (v && typeof v === 'object' && v.tagName === 'IMG') { img[k] = v; } }

  function reset() {
    basket = { x: W / 2, w: 56, h: 34, speed: 380 };
    gems = []; score = 0; lives = 3; combo = 1; comboT = 0; fall = baseFall; elapsed = 0; spawnAt = 400;
    hud();
  }
  function hud() { scoreEl.textContent = score; comboEl.textContent = '×' + combo; livesEl.textContent = '♥'.repeat(Math.max(0, lives)) || '—'; }
  function draw(ts) {
    const dt = Math.min(50, ts - last); last = ts; elapsed += dt;
    /* 背景 */
    ctx.fillStyle = P.bg || '#101610'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = P.grid || '#182218'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 40; x < W; x += 40) { ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); }
    ctx.stroke();
    if (img['bg.png'] && img['bg.png'].complete) { ctx.globalAlpha = .14; for (let y = 0; y < H; y += 48) for (let x = 0; x < W; x += 48) ctx.drawImage(img['bg.png'], x, y); ctx.globalAlpha = 1; }
    if (img['logo.png'] && img['logo.png'].complete) ctx.drawImage(img['logo.png'], 8, 8, 60, 12);
    /* 生成宝石（间隔随时间缩短，制造压力曲线） */
    spawnAt -= dt;
    if (spawnAt <= 0) {
      gems.push({ x: 20 + Math.random() * (W - 40), y: -16, v: fall * (0.85 + Math.random() * 0.4) });
      spawnAt = Math.max(320, 900 - elapsed / 40);
      fall = Math.min(baseFall * 2.2, fall + elapsed / 60000 * baseFall * 0.4);
    }
    /* 宝石下落与接取判定 */
    const bw = basket.w, bh = basket.h, by = H - bh - 10;
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      g.y += (g.v / 1000) * dt;
      if (img['gem.png'] && img['gem.png'].complete) ctx.drawImage(img['gem.png'], g.x - 8, g.y - 8, 16, 16);
      else { ctx.fillStyle = P.food || '#ff5701'; ctx.beginPath(); ctx.moveTo(g.x, g.y - 8); ctx.lineTo(g.x + 8, g.y); ctx.lineTo(g.x, g.y + 8); ctx.lineTo(g.x - 8, g.y); ctx.closePath(); ctx.fill(); }
      const caught = g.y + 8 >= by && g.y - 8 <= by + bh && g.x >= basket.x - bw / 2 - 8 && g.x <= basket.x + bw / 2 + 8;
      if (caught) {
        gems.splice(i, 1);
        combo = comboT > 0 ? Math.min(9, combo + 1) : 1;
        comboT = 2200;
        score += 10 * combo;
        hud(); continue;
      }
      if (g.y - 10 > H) {
        gems.splice(i, 1); lives--; combo = 1; comboT = 0; hud();
        if (lives <= 0) return over();
      }
    }
    comboT -= dt; if (comboT <= 0 && combo !== 1) { combo = 1; hud(); }
    /* 篮子 */
    const bx = basket.x - bw / 2;
    if (img['basket.png'] && img['basket.png'].complete) ctx.drawImage(img['basket.png'], bx, by, bw, bh);
    else { ctx.fillStyle = P.main || '#58c880'; ctx.fillRect(bx, by, bw, 6); ctx.fillStyle = P.sub || '#388058'; ctx.fillRect(bx + 8, by + 6, bw - 16, bh - 6); }
    /* 连击提示 */
    if (combo > 1) { ctx.fillStyle = P.accent || '#ffb347'; ctx.font = '600 13px ui-monospace,Menlo,monospace'; ctx.textAlign = 'center'; ctx.fillText('COMBO ×' + combo, W / 2, 34); }
    raf = requestAnimationFrame(draw);
  }
  function over() {
    running = false; cancelAnimationFrame(raf);
    ovT.textContent = 'game over · ' + score + ' 分';
    ovP.textContent = '按 空格 再来一局';
    ov.classList.remove('hide');
  }
  function start() { reset(); ov.classList.add('hide'); running = true; last = performance.now(); raf = requestAnimationFrame(draw); }
  const keys = {};
  addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); if (!running) start(); return; }
    keys[e.key.toLowerCase()] = true;
  });
  addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); basket.x = Math.max(30, Math.min(W - 30, (e.clientX - r.left) * (W / r.width))); });
  ov.addEventListener('click', () => { if (!running) start(); });
  (function input() {   // 键盘横向移动
    if (running) {
      const left = keys['arrowleft'] || keys['a'], right = keys['arrowright'] || keys['d'];
      if (left) basket.x = Math.max(30, basket.x - basket.speed / 60);
      if (right) basket.x = Math.min(W - 30, basket.x + basket.speed / 60);
    }
    requestAnimationFrame(input);
  })();
  reset();
  ctx.fillStyle = P.bg || '#101610'; ctx.fillRect(0, 0, W, H);
})();
