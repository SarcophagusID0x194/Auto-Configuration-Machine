/* 贪吃蛇 · 游戏逻辑（模板真源：配置经 window.GAME_CONFIG 注入，资产经 window.__ASSETS__ 可选注入）
   板载保底模板（旧式平铺）：新产线骨架走货架「代码框架」卡（fsm-skeleton/ecs-micro，四层分区版，契约 code-framework.md） */
(function () {
  const C = window.GAME_CONFIG || {};
  const A = window.__ASSETS__ || {};
  const P = C.palette || {};
  const cv = document.getElementById('game'), ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height, CELL = C.grid || 24, COLS = W / CELL, ROWS = H / CELL;
  const ov = document.getElementById('ov'), ovT = document.getElementById('ov-t'), ovP = document.getElementById('ov-p');
  const scoreEl = document.getElementById('score'), bestEl = document.getElementById('best');
  let speed = C.speed || 130, timer = null, running = false, paused = false;
  let snake, dir, nextDir, food, score, best = Number(localStorage.getItem('snake-best-' + (C.title || '')) || 0);
  bestEl.textContent = best;

  const img = {};
  /* 整合台注入值=图片对象（2026-11-17 契约自洽）；兼容旧 data: 字符串（老 Run 重建用） */
  for (const [k, v] of Object.entries(A)) { if (typeof v === 'string' && v.startsWith('data:')) { const i = new Image(); i.src = v; img[k] = i; } else if (v && typeof v === 'object' && v.tagName === 'IMG') { img[k] = v; } }
  const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill(); };

  function reset() {
    snake = [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }];
    dir = { x: 1, y: 0 }; nextDir = dir; score = 0; speed = C.speed || 130;
    scoreEl.textContent = '0'; dropFood();
  }
  function dropFood() {
    do { food = { x: (Math.random() * COLS) | 0, y: (Math.random() * ROWS) | 0 }; }
    while (snake.some((s) => s.x === food.x && s.y === food.y));
  }
  function draw() {
    ctx.fillStyle = P.bg || '#101610'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = P.grid || '#182218'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = CELL; x < W; x += CELL) { ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); }
    for (let y = CELL; y < H; y += CELL) { ctx.moveTo(0, y + .5); ctx.lineTo(W, y + .5); }
    ctx.stroke();
    if (img['bg.png'] && img['bg.png'].complete) { ctx.globalAlpha = .18; for (let y = 0; y < H; y += 48) for (let x = 0; x < W; x += 48) ctx.drawImage(img['bg.png'], x, y); ctx.globalAlpha = 1; }
    const fx = food.x * CELL, fy = food.y * CELL;
    if (img['apple.png'] && img['apple.png'].complete) ctx.drawImage(img['apple.png'], fx, fy, CELL, CELL);
    else { ctx.fillStyle = P.food || '#ff5701'; ctx.beginPath(); ctx.arc(fx + CELL / 2, fy + CELL / 2, CELL * .38, 0, 7); ctx.fill(); }
    snake.forEach((s, i) => {
      const x = s.x * CELL, y = s.y * CELL;
      if (i === 0 && img['head.png'] && img['head.png'].complete) ctx.drawImage(img['head.png'], x, y, CELL, CELL);
      else { ctx.fillStyle = i === 0 ? (P.main || '#58c880') : (P.sub || '#388058'); rr(x + 1.5, y + 1.5, CELL - 3, CELL - 3, 5); }
    });
    if (img['logo.png'] && img['logo.png'].complete) ctx.drawImage(img['logo.png'], 8, 8, 60, 12);
  }
  function step() {
    dir = nextDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    const hitWall = head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS;
    const hitSelf = snake.some((s) => s.x === head.x && s.y === head.y);
    if (hitWall || hitSelf) return over();
    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
      score += 10; scoreEl.textContent = score;
      if (score % 50 === 0) speed = Math.max(55, Math.round(speed * .92));
      dropFood();
    } else snake.pop();
    draw();
    timer = setTimeout(step, speed);
  }
  function over() {
    running = false; clearTimeout(timer);
    if (score > best) { best = score; localStorage.setItem('snake-best-' + (C.title || ''), best); bestEl.textContent = best; }
    ovT.textContent = ' game over · ' + score + ' 分';
    ovP.textContent = '按 空格 再来一局';
    ov.classList.remove('hide');
  }
  function start() { reset(); ov.classList.add('hide'); running = true; paused = false; draw(); timer = setTimeout(step, speed); }
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    const map = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (k === ' ') {
      e.preventDefault();
      if (!running) return start();
      paused = !paused;
      if (paused) { clearTimeout(timer); ovT.textContent = '暂停'; ovP.textContent = '按 空格 继续'; ov.classList.remove('hide'); }
      else { ov.classList.add('hide'); timer = setTimeout(step, speed); }
      return;
    }
    const m = map[k];
    if (m && running && !paused) {
      if (m[0] === -dir.x && m[1] === -dir.y) return;   // 不许直接掉头
      nextDir = { x: m[0], y: m[1] };
      e.preventDefault();
    }
  });
  ov.addEventListener('click', () => { if (!running) start(); });
  reset(); draw();
})();
