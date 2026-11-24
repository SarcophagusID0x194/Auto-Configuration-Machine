/* console 前端脚本（web/ 真源；数据经 window.BOOT 注入） */
const BOOT = window.BOOT;
const APPS = BOOT.apps;
const DESCS = BOOT.descs;
/* 页签按 app 注入：有 params.yaml 的工具类追加「参数」页签；后续 flow 型 app 可在此差异化 */
const TABS = BOOT.tabs;
/* 舞台视图页签按 app 注入：console/rules.yaml 的 views 优先；否则工具类 = 操作/结果，流程类 = 流程/全景/结果 */
const VTABS = BOOT.vtabs;
const PPARAMS = BOOT.params;
/* 操作规则（console/rules.yaml 真源：accepts/inbox/entry/mode/templates） */
const RULES = BOOT.rules;
/* 流程图纸（flow.yaml 真源解析：发起向导与全景画布的 bots/steps/lanes/edges） */
const FLOWS = BOOT.flows;
const RUNS = BOOT.runs;
const listEl = document.getElementById('list'), stagebodyEl = document.getElementById('stagebody'),
      stagetabsEl = document.getElementById('stagetabs'),
      inspEl = document.getElementById('insp'),
      countEl = document.getElementById('count');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/* 行内状态条：M1 占位类提示用它，不打断浏览 */
let hintTimer = null;
function hintbar(msg) {
  const el = document.getElementById('hintbar');
  el.textContent = msg;
  el.classList.add('is-show');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.classList.remove('is-show'), 2800);
}
/* 状态词表（需求文档 §6.5）→ 胶囊样式 */
const STATE = { pending:['等待','c-pending'], ready:['就绪','c-ready'], running:['执行中','c-running'], blocked:['阻塞','c-blocked'], 'needs-human':['待人工','c-human'], done:['完成','c-done'], failed:['失败','c-failed'], cancelled:['已取消','c-cancelled'] };
/* 写总结（开发总结师，v1.2.0 调教台按钮触发；v1.2.1 入口补到 Run 操作栏——归档/停线后也能写）：
   服务端先刷新事实单（零 AI），再派 AI 按五节模板写 总结.md；反馈方式由调用方给（调改台=对话行，操作栏=提示条） */
let summaryBusy = false;
const summaryRunOk = (status) => ['needs-human', 'done', 'failed', 'cancelled'].includes(status);
function writeSummary(onDone) {
  return fetch('/api/playground-summary', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: curApp.dir, run: curRun.runId }) })
    .then((x) => x.json()).then((j) => onDone(!!j.ok, j))
    .catch((err) => onDone(false, { error: '总结网络异常：' + err.message }));
}
const fmtTime = (ms) => { if (!ms) return ''; const d = new Date(ms); const p = (n) => String(n).padStart(2, '0'); return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
/* 两组：tool=本机执行；agent=需要 AI 外设（Shell 启动流两型启动表现） */
const GROUPS = [['tool', 'TOOL · 本机执行'], ['agent', 'AGENT · 需 AI 外设']];
GROUPS.forEach(([key, label]) => {
  const items = APPS.map((a, i) => [a, i]).filter(([a]) => a.group === key);
  const h = document.createElement('div');
  h.className = 'label'; h.textContent = label + ' · ' + items.length;
  listEl.appendChild(h);
  items.forEach(([a, i]) => {
    const d = document.createElement('div');
    d.className = 'app-item'; d.dataset.i = i;
    d.setAttribute('role', 'button'); d.tabIndex = 0;
    const av = a.hasIcon
      ? '<img class="avatar" src="/icon/' + esc(a.dir) + '" alt="">'
      : '<div class="avatar">' + esc((a.name || a.id || '?').slice(0,1).toUpperCase()) + '</div>';
    d.innerHTML = av
      + '<div><div class="t">' + esc(a.name || a.id) + '</div><div class="s">' + esc(a.id) + '</div></div>';
    d.onclick = () => { selRunId = null; if (uiMode !== 'factory') setMode('factory'); select(i, d); };
    d.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select(i, d); } };
    listEl.appendChild(d);
  });
  if (!items.length) {
    const e = document.createElement('div');
    e.className = 'label'; e.style.paddingTop = '0'; e.style.letterSpacing = '0';
    e.textContent = '（暂无）';
    listEl.appendChild(e);
  }
});
countEl.textContent = APPS.length ? ('共 ' + APPS.length + ' 个 App') : '';
/* 任务列：state.json mtime 降序，运行中的在前，含历史；默认隐藏完结（done/cancelled，failed 保留——需要人处理）；
   「完结」只对流程类运行实例有意义——工具类常驻任务（kind:task）永远显示，其 done 只是最近一次执行完成；
   渲染后按容器高度裁剪条数，列表永不出现滚动条 */
const taskListEl = document.getElementById('task-list'), runCountEl = document.getElementById('run-count');
const DONE_SET = { done: 1, cancelled: 1 };
let hideDone = true;
let selRunId = null;
function renderTasks() {
  /* 无任务时任务列左右折叠（布局回流为三栏）；有任务即恢复 */
  document.querySelector('.shell').classList.toggle('no-tasks', RUNS.length === 0);
  taskListEl.innerHTML = '';
  const total = RUNS.length;
  const visible = RUNS.filter((r) => !hideDone || r.kind === 'task' || !DONE_SET[r.status]);
  runCountEl.textContent = visible.length === total ? String(total) : (visible.length + '/' + total);
  if (!RUNS.length) {
    taskListEl.innerHTML = '<div class="task-empty"><b>尚无任务</b></div>';
    return;
  }
  if (!visible.length) {
    taskListEl.innerHTML = '<div class="task-empty"><b>没有进行中的任务</b></div>';
    return;
  }
  visible.forEach((r) => {
    const [label, cls] = STATE[r.status] || [r.status, 'c-pending'];
    const d = document.createElement('button');
    d.type = 'button';
    d.className = 'task-item' + (r.runId === selRunId ? ' active' : '');
    d.innerHTML = '<span class="task-item-name">' + esc(r.appName) + '<span class="time">' + fmtTime(r.mtime) + '</span></span>'
      + (r.kind === 'run' && r.sub ? '<span class="task-item-sub">' + esc(r.sub) + '</span>' : '')   /* 流程 Run：副名=游戏名/任务名 */
      + '<span class="task-item-meta"><span class="chip ' + cls + '"><span class="cdot"></span>' + esc(label) + '<span class="code">' + esc(r.status) + '</span></span><span class="mono">'
      + (r.kind === 'task' ? 'task' + ((r.execs || []).length ? ' · ' + r.execs.length + ' 次' : '') : esc(r.runId)) + '</span></span>';
    d.onclick = () => {
      selRunId = r.runId;
      const i = APPS.findIndex((a) => a.dir === r.appDir);
      const el = i > -1 ? listEl.querySelector('[data-i="' + i + '"]') : null;
      if (el) { select(i, el, r); if (r.kind === 'run') curView = '流程视图'; renderStage(); }   /* 工具任务不切视图：操作/结果由用户点页签 */
    };
    taskListEl.appendChild(d);
  });
  /* 裁剪：超出可视高度的条目移除，保证无滚动条（脚注追加后二次校验） */
  let capped = 0;
  const fits = () => taskListEl.scrollHeight <= taskListEl.clientHeight;
  const taskItems = () => taskListEl.querySelectorAll('.task-item');
  while (!fits() && taskItems().length > 1) {
    taskItems()[taskItems().length - 1].remove();
    capped++;
  }
  if (capped) {
    const more = document.createElement('div');
    more.className = 'task-more';
    const setMore = () => { more.textContent = '已显示最近 ' + (visible.length - capped) + ' 条 · 共 ' + total + ' 条'; };
    setMore();
    taskListEl.appendChild(more);
    while (!fits() && taskItems().length > 1) {
      taskItems()[taskItems().length - 1].remove();
      capped++;
      setMore();
    }
    if (!fits()) more.remove();
  }
}
document.getElementById('run-filter').onclick = (ev) => {
  hideDone = !hideDone;
  ev.currentTarget.textContent = hideDone ? '隐藏完结' : '显示全部';
  ev.currentTarget.setAttribute('aria-pressed', String(hideDone));
  renderTasks();
};
window.addEventListener('resize', () => { renderTasks(); renderStage(); });
/* 操作视图画布台：打开目录/翻页/缩放档位 全部事件委托到舞台容器（视图重渲染不丢接线） */
stagebodyEl.addEventListener('click', (e) => {
  const open = e.target.closest('[data-open]');
  if (open) { openPath(open.dataset.open); return; }
  const pg = e.target.closest('[data-pg]');
  if (pg) {
    const side = pg.dataset.side, n = (sideFiles(side) || []).length;
    if (side === 'b' && intakeView[curApp.dir]) {
      const iv = intakeView[curApp.dir];
      iv.cur = Math.min(n - 1, Math.max(0, iv.cur + Number(pg.dataset.pg)));
    } else if (side === 'a') outCur = Math.min(n - 1, Math.max(0, outCur + Number(pg.dataset.pg)));
    renderStage();
  }
});
stagebodyEl.addEventListener('change', (e) => {
  const g = e.target.dataset ? e.target.dataset.grid : null;
  if (g) { zv[g].grid = e.target.checked; renderStage(); }
});
/* 全页拖拽护栏（对齐旧版）：拖到收件区以外不让浏览器直接打开文件 */
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => { if (!e.target.closest || !e.target.closest('.dropzone')) e.preventDefault(); });
function select(i, el, run) {
  document.querySelectorAll('.app-item').forEach(x => x.classList.remove('active'));
  el.classList.add('active');
  curIdx = i; curApp = APPS[i]; curRun = run || null;
  lastExec = null;  /* 切换 App：当前工作引用不再适用 */
  outCur = 0;       /* 处理后侧翻页复位 */
  flowKey = ''; flowNode = null; flowBot = null;   /* 流程视图选择态复位 */
  if (run) selRunId = run.runId;
  /* 顶栏：选中任务时 = 任务名 + 进度提示（状态 · 最近动静）；未选中回到 App 库默认态 */
  syncTopbar(APPS[i], run);
  curView = VTABS[curIdx][0];
  renderStage();
  renderInsp();
  renderTasks();
  /* 工具类：点击 App 即激活其唯一任务（无则创建，保证任务唯一；流程类仍走 runs） */
  if (curApp.group === 'tool') {
    fetch('/api/ensure-task', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: curApp.dir }) })
      .then((x) => x.json()).then(() => refreshRuns()).then(() => {
        const t = RUNS.find((r) => r.appDir === curApp.dir && r.kind === 'task');
        if (t) { selRunId = t.runId; curRun = t; syncTopbar(curApp, t); renderTasks(); }
        /* 接管最新工作（每次页面加载后对该 App 只做一次）：刷新/重开后左栏自动显示最近拖入的图，
           「转化」可直接执行；本会话内已重制（intakeView=null）或已收新件则不接管 */
        if (t && intakeView[curApp.dir] === undefined) {
          const ex = (t.execs || []).find((e) => (e.inpList || []).length);
          if (ex) {
            const dir = ex.inpList[0].split('/').slice(0, -1).join('/');
            intakeView[curApp.dir] = { dir, cur: 0, files: ex.inpList.map((p) => ({ name: p.split('/').pop(), path: p })) };
            lastExec = ex.id;
            hintbar('已接管最新工作 ' + ex.id + '（' + ex.inpList.length + ' 件）—— 可直接「转化」或拖入新图替换');
            renderStage();
          }
        }
      }).catch(() => {});
  }
}
let inspTab = '概要', curApp = null, curRun = null, curIdx = -1, curView = null;
let inspDoc = null;   /* 全景文档按钮 → 检查器文档面板（{title, body(html)}；切 Run/视图/页签即清） */
let gmDocs = {};      /* 全景文档内容仓：{ gdd:{title,body}, structure?:{title,body} } */
function syncTopbar(a, run) {
  const h1 = document.querySelector('.topbar h1'), sub = document.querySelector('.topbar-sub');
  if (run) {
    h1.textContent = a.name || a.id;
    sub.textContent = ((STATE[run.status] || [run.status])[0]) + ' · ' + fmtTime(run.mtime);
  } else {
    h1.textContent = '任务';
    sub.textContent = '选择左侧 App';
  }
}
/* 舞台：视图页签（工具类 = 操作/结果；流程类 = 流程/全景/结果）+ 视图内容 */
function renderStage() {
  if (!curApp) {
    stagetabsEl.hidden = true;
    document.getElementById('opbar-dock').hidden = true;
    stagebodyEl.innerHTML = '<div class="empty"><b>从左侧选择一个 App</b>查看详情与启动</div>';
    return;
  }
  stagetabsEl.hidden = false;
  let vtabs = VTABS[curIdx] || ['操作视图', '结果视图'];
  /* 流程 App：未选中 Run（刚点 App 图标）只露启动视图；选中 Run（任务列点击/发起成功）四视图齐出 */
  if (vtabs.includes('启动视图') && !(curRun && curRun.kind === 'run')) vtabs = ['启动视图'];
  if (!vtabs.includes(curView)) curView = vtabs[0];
  const vLabel = (t) => (t === '启动视图' && curRun && curRun.kind === 'run') ? '启动参数' : t;   /* Run 语境显示名；内部键仍 '启动视图' */
  stagetabsEl.innerHTML = vtabs.map((t) => '<button type="button" class="tab" data-vtab="' + esc(t) + '" aria-selected="' + (t === curView) + '">' + esc(vLabel(t)) + '</button>').join('');
  stagetabsEl.querySelectorAll('.tab').forEach((b) => {
    b.onclick = () => { curView = b.dataset.vtab; inspDoc = null; renderStage(); renderInsp(); };   /* 检查器页签随视图语境重绘（流程视图↔其他视图 日志/节点互换） */
  });
  /* 顶部操作栏：吸附舞台窗口顶（页签条正下方，如窗口延伸出的横栏），其余区域全留给操作台；
     操作视图=转化；结果视图（工具常驻任务）=清空历史；其余视图隐藏 */
  const dockEl = document.getElementById('opbar-dock');
  let dockHtml = '';
  if (curRun && curRun.kind === 'run' && ['流程视图', 'Bot 库', '结果视图'].includes(curView)) {
    /* 流程 Run 操作栏：状态胶囊 + 进度 + 人工闸口/终止/目录（吸附舞台顶） */
    const [label, cls] = STATE[curRun.status] || [curRun.status, 'c-pending'];
    dockHtml = '<div class="op-bar"><span class="chip ' + cls + '"><span class="cdot"></span>' + esc(label) + '<span class="code">' + esc(curRun.status) + '</span></span>'
      + '<span class="op-runmeta mono">' + esc(curRun.runId) + (curRun.progress ? ' · 进度 ' + esc(curRun.progress) : '') + '</span>'
      + '<div class="bar-btns">'
        + (curRun.status === 'needs-human' ? '<button type="button" class="btn primary" id="review-btn">🚩 去验收</button>' : '')
        + (['running', 'ready', 'needs-human'].includes(curRun.status) ? '<button type="button" class="btn" id="abort-run-btn">终止</button>' : '')
        + '<button type="button" class="btn" data-open="' + esc(curRun.dir) + '">打开目录</button>'
        + (['running', 'ready'].includes(curRun.status) ? '' : '<button type="button" class="btn" id="delete-run-btn">删除</button>')
        + (summaryRunOk(curRun.status) ? '<button type="button" class="btn" id="summary-run-btn"' + (summaryBusy ? ' disabled' : '') + ' title="开发总结师：先刷新事实单（零 AI），再让 AI 按五节模板写这一单的开发总结，存进经验库的 Run 档案（花一次 AI 回合，约 1~3 分钟）">' + (summaryBusy ? '📝 总结中…' : '📝 写总结') + '</button>' : '')
      + '</div></div>';
  } else if (vtabs.includes('操作视图') && curView === '操作视图') {
    dockHtml = '<div class="op-bar"><div class="bar-btns"><button type="button" class="btn" id="reset-btn">重制</button><button type="button" class="btn primary" id="convert-btn">转化</button></div></div>';
  } else if (curView === '结果视图' && curRun && curRun.kind === 'task') {
    dockHtml = '<div class="op-bar"><div class="bar-btns"><button type="button" class="btn" id="clear-btn">清空运行时</button></div></div>';
  }
  dockEl.hidden = !dockHtml;
  dockEl.innerHTML = dockHtml;
  stagebodyEl.innerHTML = viewContent(curView, curApp);
  stagebodyEl.querySelectorAll('.task-item[data-run]').forEach((b) => {
    b.onclick = () => { const r = RUNS.find((x) => x.runId === b.dataset.run); if (r) applyRun(r); };
  });
  const back = document.getElementById('res-back');
  if (back) back.onclick = () => applyRun(null);
  /* 收件区（处理前半区整区收件，画布态也可拖新图替换）：
     拖放=上传；空态点击=「打开」选择器（图片多选 / 文件夹整夹，走同一收件管线） */
  const hb = document.getElementById('op-half-b');
  if (hb) {
    ['dragover', 'dragenter'].forEach((t) => hb.addEventListener(t, (e) => { e.preventDefault(); hb.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((t) => hb.addEventListener(t, (e) => { e.preventDefault(); if (t === 'dragleave' && e.target.closest && e.target.closest('.op-half')) return; hb.classList.remove('over'); }));
    hb.addEventListener('drop', (e) => { e.preventDefault(); hb.classList.remove('over'); sendFiles(e.dataTransfer); });
    const acc = ((PPARAMS[curIdx] || {}).accepts || []).map((x) => '.' + String(x).replace(/^\./, '')).join(',');
    const imgPick = document.createElement('input');
    imgPick.type = 'file'; imgPick.multiple = true; if (acc) imgPick.accept = acc;
    imgPick.onchange = () => { if (imgPick.files.length) sendFiles({ files: Array.from(imgPick.files) }); imgPick.value = ''; };
    const dirPick = document.createElement('input');
    dirPick.type = 'file'; dirPick.webkitdirectory = true;
    dirPick.onchange = () => { if (dirPick.files.length) sendFiles({ files: Array.from(dirPick.files) }); dirPick.value = ''; };
    hb.addEventListener('click', (e) => {
      if (!e.target.closest('#dropzone')) return;
      if (e.target.closest('#pick-dir')) dirPick.click();
      else imgPick.click();
    });
  }
  /* 画布缩放：画布区滚轮=连续缩放（0.25~32 合理范围），双击画布=回适应；无画布时滚轮保持正常滚动 */
  for (const side of ['b', 'a']) {
    const body = document.getElementById('op-body-' + side);
    if (!body) continue;
    body.addEventListener('wheel', (e) => {
      if (!(sideFiles(side) || []).length) return;
      e.preventDefault();
      const z = zv[side];
      const cur = z.fit ? fitN : z.n;
      z.fit = false;
      z.n = Math.min(32, Math.max(0.25, e.deltaY < 0 ? cur * 1.25 : cur / 1.25));
      drawStage();
    }, { passive: false });
    body.addEventListener('dblclick', () => { zv[side].fit = true; drawStage(); });
  }
  /* 两栏占比分隔条：拖动调整（20%~80%），双击复位，localStorage 记忆 */
  const sp = document.getElementById('op-split'), stg = document.getElementById('op-stage');
  if (sp && stg && hb) {
    const apply = (pct) => { hb.style.flex = 'none'; hb.style.width = pct + '%'; drawStage(); };
    apply(Math.min(80, Math.max(20, Number(localStorage.getItem('console-op-split')) || 50)));
    let dragging = false;
    sp.addEventListener('pointerdown', (e) => { dragging = true; sp.setPointerCapture(e.pointerId); sp.classList.add('drag'); });
    sp.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const r = stg.getBoundingClientRect();
      apply(Math.min(80, Math.max(20, ((e.clientX - r.left) / r.width) * 100)));
    });
    const done = () => { if (!dragging) return; dragging = false; sp.classList.remove('drag'); localStorage.setItem('console-op-split', String(parseFloat(hb.style.width) || 50)); };
    sp.addEventListener('pointerup', done);
    sp.addEventListener('pointercancel', done);
    sp.addEventListener('dblclick', () => { apply(50); localStorage.setItem('console-op-split', '50'); });
  }
  drawStage();  /* 操作视图画布台绘制（非操作视图内部自空转） */
  const conv = document.getElementById('convert-btn');
  if (conv) conv.onclick = () => runTool();
  const rst = document.getElementById('reset-btn');
  if (rst) rst.onclick = () => resetStage();
  const clr = document.getElementById('clear-btn');
  if (clr) clr.onclick = () => clearHistory(clr);
  const rvb = document.getElementById('review-btn');
  if (rvb) rvb.onclick = () => openPlayground();
  const ab = document.getElementById('abort-run-btn');
  if (ab) ab.onclick = () => abortRun(ab);
  const dl = document.getElementById('delete-run-btn');
  if (dl) dl.onclick = () => deleteRun(dl);
  /* 写总结（v1.2.1：入口从调改台补到 Run 操作栏——归档/停线后也能写；调改台里那个按钮走同一个 writeSummary） */
  const smb = document.getElementById('summary-run-btn');
  if (smb && !summaryBusy) smb.onclick = () => {
    const rid = curRun.runId;
    summaryBusy = true; smb.disabled = true; smb.textContent = '📝 总结中…';
    hintbar('开发总结师在写总结（' + rid + '）：读事实单与调教记录，约 1~3 分钟');
    writeSummary((ok, j) => {
      summaryBusy = false;
      const el = document.getElementById('summary-run-btn');   /* 操作栏会随轮询重画：按 id 找现在的那个按钮 */
      if (el) { el.disabled = false; el.textContent = '📝 写总结'; }
      hintbar(ok ? '📝 开发总结已写入（' + rid + '）：' + j.path + '（' + j.chars + ' 字）' : '总结未成（' + rid + '）：' + (j.error || j.reply || j.state || '（无回执）'));
    });
  };
  if ((RULES[curIdx] || {}).mode === 'library') wireLibrary(curApp.dir);
  if ((RULES[curIdx] || {}).mode === 'flow') wireFlowView();
  setFlowPoll();
}
/* 收件上传：过滤 accepts → 剥夹壳 → base64 → /api/inbox（拖入即新建工作 runs/<exec>/input）→ 回填 + 预览 + 任务列刷新 */
let lastExec = null;   /* 当前工作 id（拖入时服务端已建 runs/<exec>/input；点「转化」就地执行该工作） */
/* 拖拽收件（对齐旧版展示台规则）：文件夹递归 webkitGetAsEntry → 过滤 accepts → 批量落盘 →
   输入路径回填（单件→文件/单夹→夹/多件→收件根）→ 预览 + 任务列实时刷新 */
async function filesFromDataTransfer(dt, cap = 500) {
  const out = [];
  const entries = Array.from(dt.items ?? []).map((i) => (typeof i.webkitGetAsEntry === 'function' ? i.webkitGetAsEntry() : null)).filter(Boolean);
  if (!entries.length) {
    /* 选择器/无 entry 路径：webkitRelativePath（文件夹选择器）带层级 → 保持夹结构并对齐拖夹的 singleRoot 语义 */
    for (const f of Array.from(dt.files ?? [])) out.push({ path: f.webkitRelativePath || f.name, file: f });
    const first = out[0];
    const rootDir = first && first.path.includes('/') ? { name: first.path.split('/')[0], dir: true } : null;
    const singleRoot = rootDir || (out.length === 1 ? { name: out[0].path, dir: false } : null);
    return { list: out, singleRoot };
  }
  const walk = async (entry, prefix) => {
    if (out.length >= cap) return;
    if (entry.isFile) {
      const file = await new Promise((res, rej) => entry.file(res, rej)).catch(() => null);
      if (file) out.push({ path: prefix + entry.name, file });
      return;
    }
    if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) { /* readEntries 每次最多回 100 条，循环到空为止 */
        const batch = await new Promise((res, rej) => reader.readEntries(res, rej)).catch(() => []);
        if (!batch.length) break;
        for (const e2 of batch) await walk(e2, prefix + entry.name + '/');
        if (out.length >= cap) break;
      }
    }
  };
  for (const e2 of entries) await walk(e2, '');
  return { list: out, singleRoot: entries.length === 1 ? { name: entries[0].name, dir: entries[0].isDirectory } : null };
}
const fileToBase64 = (file) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1] ?? '');
  r.onerror = () => rej(new Error('读文件失败：' + file.name));
  r.readAsDataURL(file);
});
async function sendFiles(dt) {
  if (!dt || !curApp) return;
  const { list } = await filesFromDataTransfer(dt);
  const cfg = PPARAMS[curIdx] || { accepts: [] };
  const accepts = new Set(cfg.accepts.map((x) => String(x).toLowerCase().replace(/^\./, '')));
  if (!list.length) { hintbar('没有收到文件（空拖拽）'); return; }
  const wanted = accepts.size ? list.filter((x) => accepts.has(x.path.split('.').pop().toLowerCase())) : list.slice();
  const skipped = list.length - wanted.length;
  if (!wanted.length) { hintbar('收下的没有 ' + [...accepts].join('/') + ' 文件（本工具只收这些格式）'); return; }
  /* 剥夹壳：整夹拖入时路径都带顶层夹名（pics/a.png）——剥掉这一层，工作 input/ 顶层即文件
     （工具只扫 input 顶层；更深层级保持原样）。展示名仍用剥壳后路径 */
  const firsts = new Set(wanted.map((x) => (x.path.includes('/') ? x.path.split('/')[0] : null)));
  const wrapper = firsts.size === 1 && [...firsts][0] && wanted.every((x) => x.path.includes('/')) ? [...firsts][0] : null;
  if (wrapper) for (const x of wanted) x.path = x.path.slice(wrapper.length + 1);
  hintbar('收件上传中…');
  const items = [];
  for (const { path: p, file } of wanted.slice(0, 500)) items.push({ path: p, b64: await fileToBase64(file) });
  fetch('/api/inbox', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app: curApp.dir, items }) })
    .then((x) => x.json()).then((j) => {
      if (!j.ok) { hintbar('收件失败：' + j.error); return; }
      lastExec = j.exec;   /* 新工作已建：runs/<exec>/input */
      /* 画布台：收件清单回读展示（多件翻页；j.dir 已是项目根相对路径，/api/inbox-file 直接服务） */
      intakeView[curApp.dir] = { dir: j.dir, cur: 0, files: wanted.slice(0, 500).map((x) => ({ name: x.path.split('/').pop(), path: j.dir + '/' + x.path })) };
      hintbar('✓ 新工作 ' + j.exec + '：已收 ' + j.count + ' 件（点「转化」执行）' + (skipped ? ' · 跳过 ' + skipped + ' 件非 ' + [...accepts].join('/') : ''));
      resetStages[curApp.dir] = true;   /* 拖入=新工作：右侧清空，等本次转化（不显示旧结果） */
      outCur = 0;
      refreshRuns();  /* 单例任务已创建/更新，任务列实时刷新（折叠→展开） */
    }).catch((e) => hintbar('收件失败：' + e.message));
}
/* 数据刷新：收件/执行后拉最新任务列表（替代整页刷新） */
function refreshRuns() {
  fetch('/api/runs').then((x) => x.json()).then((j) => {
    RUNS.splice(0, RUNS.length, ...(j.runs || []));
    /* 重新同步当前选中任务的引用（execs/状态随最新扫描更新） */
    if (curApp && selRunId) {
      const t = RUNS.find((r) => r.runId === selRunId && r.appDir === curApp.dir);
      curRun = t || null;
      syncTopbar(curApp, curRun);
    }
    renderTasks();
    renderStage();
  }).catch(() => {});
}
/* 点收件区「打开」：选择器路径与拖放同管线（sendFiles），文件夹选择器经 webkitRelativePath 保持夹结构 */
/* 真执行：表单参数 + 收件输入 → /api/run-tool → 刷新 */
function runTool() {
  if (!curApp) return;
  if (!lastExec) { hintbar('先在收件区拖入图片 —— 拖入即新建一个工作，转化就地执行'); return; }
  /* 参数 = params.yaml 默认值为基底（表单只在检查器「参数」页签渲染，不打开页签时默认值也必须生效）+ 页签内已改值覆盖 */
  const params = {};
  for (const p of ((PPARAMS[curIdx] || {}).params || [])) if (p.default !== undefined && p.default !== '') params[p.key] = String(p.default);
  document.querySelectorAll('.tab-body [data-param]').forEach((i) => { if (i.value.trim() !== '') params[i.dataset.param] = i.value.trim(); });
  hintbar('运行中…（写入 Runtime/tasks/）');
  fetch('/api/run-tool', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app: curApp.dir, exec: lastExec, params }) })
    .then((x) => x.json()).then((j) => {
      if (!j.ok) { hintbar('执行失败（exit ' + j.exit + '）：详见执行历史 log.txt'); }
      else { hintbar('执行完成 · ' + j.ms + 'ms —— 结果在「结果视图」'); resetStages[curApp.dir] = false; }   /* 不自动跳视图：操作/结果视图切换只由用户点页签 */
      refreshRuns();
    }).catch((e) => hintbar('执行失败：' + e.message));
}
/* 清空运行时：两段式确认（第一次点=武装，3.2s 内再点才执行）——清 runs/（工作与执行档案）+ 遗留 inbox/，
   任务本体保留；App 资料与逻辑不受损，随时可清、拖入即重来 */
let clearArmed = false, clearTimer = null;
function clearHistory(btn) {
  if (!clearArmed) {
    clearArmed = true;
    btn.textContent = '确认清空';
    hintbar('再点一次「确认清空」—— 运行时数据（工作/收件/执行历史）不可恢复');
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => { clearArmed = false; btn.textContent = '清空运行时'; }, 3200);
    return;
  }
  clearArmed = false;
  clearTimeout(clearTimer);
  btn.textContent = '清空运行时';
  fetch('/api/clear-history', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app: curApp.dir }) })
    .then((x) => x.json()).then((j) => {
      if (!j.ok) { hintbar('清空失败：' + j.error); return; }
      lastExec = null;
      intakeView[curApp.dir] = null;
      resetStages[curApp.dir] = true;
      hintbar('运行时已清空（' + j.removed + ' 个工作）—— 拖入即开始新的');
      refreshRuns();
    }).catch((e) => hintbar('清空失败：' + e.message));
}
/* 重制：清空本次操作上下文——当前工作引用 + 处理前/处理后两栏画布回到全新空态，等新操作；
   只重置操作台视图，不动 Runtime 账本（执行历史仍在结果视图可查，磁盘文件不删） */
function resetStage() {
  if (!curApp) return;
  lastExec = null;
  intakeView[curApp.dir] = null;
  outCur = 0;
  resetStages[curApp.dir] = true;
  renderStage();
  hintbar('已重制 —— 拖入或打开新图片开始下一轮');
}
/* ---------- 操作视图 · 画布台（移植旧项目 XX_MiniGame 展示台）：大画布棋盘底 + 滚轮缩放 + 像素网格 + 多件翻页 + 信息层 ---------- */
const zv = { b: { fit: true, n: 1, grid: true }, a: { fit: true, n: 1, grid: true } };  /* 两栏独立查看态（像素网格默认开，缩放 <3 倍自动不画防糊） */
let fitN = 1;      /* 适应倍率（两栏 contain 最小值联动，同倍率等大对照） */
let outCur = 0;    /* 处理后侧翻页指针 */
const intakeView = {};  /* 每 app 收件画布态 {dir, cur, files:[{name,path}]}（收件落盘后回读展示） */
const resetStages = {}; /* 每 app 重制态：true=操作台已清空（抑制「处理后」展示），新收件/新执行即解除 */
const imgCache = {};    /* 收件/产物路径 → Promise<HTMLImageElement> */
const imgOf = (p) => imgCache[p] || (imgCache[p] = new Promise((ok, no) => {
  const im = new Image();
  im.onload = () => ok(im);
  im.onerror = () => { delete imgCache[p]; no(new Error('图片加载失败')); };
  im.src = '/api/inbox-file?p=' + encodeURIComponent(p);
}));
const bFiles = () => ((curApp && intakeView[curApp.dir]) || {}).files || null;
const aFiles = () => {  /* 处理后 = 最新一次执行的全部产物（重制态下抑制展示，等新操作） */
  if (curApp && resetStages[curApp.dir]) return null;
  const ex = curRun && curRun.kind === 'task' && (curRun.execs || [])[0];
  return ex && ex.outList && ex.outList.length
    ? ex.outList.map((p) => ({ name: p.split('/').pop(), path: p, runId: ex.id })) : null;
};
const sideFiles = (side) => side === 'b' ? bFiles() : aFiles();
const sideCur = (side) => side === 'b' ? ((intakeView[curApp.dir] || {}).cur || 0) : outCur;
function opHalf(side, title, files) {  /* 半区骨架：头（标题+工具行）/ 画布体 / 信息层 */
  const z = zv[side];
  const cur = Math.min(sideCur(side), Math.max(0, (files || []).length - 1));
  const f = files && files[cur], n = files ? files.length : 0;
  const pager = n > 1
    ? '<button data-pg="-1" data-side="' + side + '"' + (cur <= 0 ? ' disabled' : '') + '>‹</button>'
      + '<span>' + (cur + 1) + '/' + n + '</span>'
      + '<button data-pg="1" data-side="' + side + '"' + (cur >= n - 1 ? ' disabled' : '') + '>›</button>'
    : '';
  return '<section class="op-half" id="op-half-' + side + '">'
    + '<div class="op-half-head"><b>' + title + '</b>'
      + '<span class="op-htools">'
        + '<span class="op-hintname">' + esc(f ? f.name : (side === 'b' ? '拖入 或 打开（文件夹或图片）' : '—')) + '</span>'
        + '<span class="op-pager">' + pager + '</span>'
        + '<span class="op-zoombar">'
          + '<span class="zn" id="op-zn-' + side + '" title="滚轮缩放 · 双击画布复位"></span>'
          + '<label><input type="checkbox" data-grid="' + side + '"' + (z.grid ? ' checked' : '') + '>像素网格</label>'
        + '</span>'
      + '</span></div>'
    + '<div class="op-half-body" id="op-body-' + side + '">'
      + (f ? '<canvas id="op-canvas-' + side + '"></canvas>'
          : side === 'b'
            ? '<div class="dropzone" id="dropzone"><b>拖入 或 打开（<span class="dz-link" id="pick-img">图片</span> / <span class="dz-link" id="pick-dir">文件夹</span>）</b></div>'
            : '<div class="empty-sm" style="max-width:280px"><b>尚无结果 —— 点顶部「转化」生成</b></div>')
    + '</div>'
    + '<div class="op-half-foot" id="op-foot-' + side + '"></div>'
    + '</section>';
}
let drawToken = 0;
async function drawStage() {  /* 两栏一起画：先备图 → 算适应联动倍率 → 各自绘制 */
  const token = ++drawToken;
  const imgs = {};
  for (const side of ['b', 'a']) {
    const files = sideFiles(side) || [];
    const f = files[Math.min(sideCur(side), Math.max(0, files.length - 1))];
    if (f) { try { imgs[side] = await imgOf(f.path); } catch { imgs[side] = null; } }
  }
  if (token !== drawToken) return;  /* 拖动/翻页高频期丢弃过期帧 */
  if (zv.b.fit || zv.a.fit) {
    let m = Infinity;
    for (const side of ['b', 'a']) {
      const el = document.getElementById('op-body-' + side), im = imgs[side];
      if (!el || !im) continue;
      const r = el.getBoundingClientRect();
      if (r.width) m = Math.min(m, (r.width - 30) / im.naturalWidth, (r.height - 30) / im.naturalHeight);
    }
    if (isFinite(m) && m > 0) fitN = m;
  }
  drawSide('b', imgs.b);
  drawSide('a', imgs.a);
}
function drawSide(side, im) {
  const cv = document.getElementById('op-canvas-' + side);
  if (!cv) return;
  const files = sideFiles(side) || [];
  const f = files[Math.min(sideCur(side), Math.max(0, files.length - 1))];
  const zn = document.getElementById('op-zn-' + side);
  const foot = document.getElementById('op-foot-' + side);
  if (!f || !im) { if (zn) zn.textContent = ''; if (foot) foot.innerHTML = ''; return; }
  const z = zv[side];
  const n = z.fit ? fitN : z.n;
  const dw = Math.max(1, Math.round(im.naturalWidth * n)), dh = Math.max(1, Math.round(im.naturalHeight * n));
  cv.width = dw; cv.height = dh;
  cv.style.width = dw + 'px'; cv.style.height = dh + 'px';
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(im, 0, 0, dw, dh);
  let gridStep = 0;
  if (z.grid) {  /* 像素网格自适应步长：随倍率取 2 的幂（屏显 ≥8px 才清晰）——小比例自动变粗网格，任何缩放都看得清 */
    gridStep = 1;
    while (gridStep * n < 8) gridStep *= 2;
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= dw; x += gridStep * n) { ctx.moveTo(Math.round(x) + .5, 0); ctx.lineTo(Math.round(x) + .5, dh); }
    for (let y = 0; y <= dh; y += gridStep * n) { ctx.moveTo(0, Math.round(y) + .5); ctx.lineTo(dw, Math.round(y) + .5); }
    ctx.stroke();
  }
  if (zn) zn.textContent = (z.fit ? '适应×' : '×') + (n >= 10 ? String(Math.round(n)) : n.toFixed(1)) + (gridStep ? ' · ' + gridStep + 'px' : '');
  if (foot) {
    foot.innerHTML = side === 'b'
      ? '<span class="name">' + esc(f.name) + '</span><span>' + im.naturalWidth + '×' + im.naturalHeight + '</span><span class="op-foot-mut">已收 ' + files.length + ' 件</span>'
      : '<span class="name">' + esc(f.name) + '</span><span>' + im.naturalWidth + '×' + im.naturalHeight + '</span><button type="button" class="linklike" data-open="' + esc(curRun.dir + '/runs/' + f.runId) + '">打开目录</button>';
  }
}
function viewContent(view, a) {
  /* 资源库模式（console/rules.yaml mode:library）——每份资源一个文件夹，分类+标签检索 */
  if ((RULES[curIdx] || {}).mode === 'library') return libraryView(a);
  /* 流程型 App（mode:flow）：发起向导 / 偏好设置 / 全景流程图 / Bot 库 / 结果（结果视图 fallthrough 到下方 Run 分支） */
  if ((RULES[curIdx] || {}).mode === 'flow') {
    if (view === '启动视图') return wizardView(a);
    if (view === '流程视图') return panoramaView(a);
    if (view === '全景视图') return gamePanoramaView(a);
    if (view === 'Bot 库') return botLibView(a);
  }
  if (view === '操作视图') {
    /* 收件对照台（对齐旧项目 XX_MiniGame 展示台）：两栏大画布 + 工具行（文件名/翻页/缩放/像素网格）+ 信息层 */
    return '<div class="op-stage" id="op-stage">'
      + opHalf('b', '处理前 · 收件', bFiles())
      + '<div class="op-split" id="op-split" title="拖动调整两栏占比；双击复位"></div>'
      + opHalf('a', '处理后 · 结果对照', aFiles())
      + '</div>';
  }
  if (view === '流程视图') {
    return '<div class="panel"><div class="panel-cap"><span>流程图纸</span><span class="mono">flow.yaml</span></div>'
      + (a.hasFlow
        ? '<p class="desc-p mono">OS/App/' + esc(a.dir) + '/flow.yaml · 图纸已就绪</p>'
          + '<div class="empty-sm" style="margin-top:14px"><b>画布待接入</b></div>'
        : '<div class="empty-sm" style="margin-top:2px"><b>尚无 flow.yaml</b></div>')
      + '</div>';
  }
  if (view === '全景视图') {
    return '<div class="panel"><div class="panel-cap"><span>全景 · PANORAMA</span><span class="mono">M1 后续接入</span></div>'
      + '<div class="empty-sm"><b>尚无全景数据</b></div></div>';
  }
  /* 结果视图 · 工具类单例任务：执行历史（每次执行一个文件夹）；清空历史在吸附顶部的操作栏 */
  if (curRun && curRun.kind === 'task') {
    const execs = curRun.execs || [];
    return '<div class="panel"><div class="panel-cap"><span>执行历史</span><span class="mono">' + execs.length + ' 次</span></div>'
      + (execs.length
        ? '<div class="task-list" style="padding:0">' + execs.map((x) => {
            const thumb = (p, fb) => p
              ? '<img class="exec-thumb" src="/api/inbox-file?p=' + encodeURIComponent(p) + '" alt="">'
              : '<span class="exec-thumb exec-thumb-empty">' + fb + '</span>';
            return '<div class="task-item" style="cursor:default;align-items:center">'
              + '<div class="exec-pair">'
                + '<div class="exec-thumb-wrap">' + thumb(x.inp, '入') + '<span class="exec-k">入</span></div>'
                + '<svg class="ic exec-arrow" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h11"/><path d="m11 6 4 4-4 4"/></svg>'
                + '<div class="exec-thumb-wrap">' + thumb(x.out, '出') + '<span class="exec-k">出</span></div>'
              + '</div>'
              + '<div style="min-width:0;flex:1"><span class="task-item-name" style="display:block">' + esc(x.id) + '</span>'
                + '<span class="task-item-meta"><span class="mono">input · params.json · output · log</span></span></div>'
              + '<button type="button" class="path-btn" data-open="' + esc(curRun.dir + '/runs/' + x.id) + '">打开</button>'
              + '</div>';
          }).join('') + '</div>'
        : '<div class="empty-sm"><b>尚无执行</b></div>')
      + '</div>';
  }
  /* 结果视图 · 流程 Run：产物清单（试玩/下载/查看）+ 验收历史（数据经 /api/flow-detail 异步填充） */
  if (curRun && curRun.kind === 'run') {
    return '<div class="flow-win"><div class="flow-winbody">'
      + '<div class="panel" id="run-result-panel"><div class="panel-cap"><span>产物 · ' + esc(curRun.runId) + '</span><span class="mono">output/</span></div>'
      + '<div class="empty-sm"><b>读取产物清单…</b></div></div>'
      + '<div class="panel"><div class="panel-cap"><span>验收历史</span><span class="mono">review/</span></div><div id="run-reviews"><p class="insp-tip">读取中…</p></div></div>'
      + '</div></div>';
  }
  const mine = RUNS.filter((r) => r.appDir === a.dir);
  if (!mine.length) {
    return '<div class="panel"><div class="panel-cap"><span>结果</span></div><div class="empty-sm"><b>尚无结果</b></div></div>';
  }
  return '<div class="panel"><div class="panel-cap"><span>结果 · Run 历史</span><span class="mono">' + mine.length + ' 条</span></div>'
    + '<div class="task-list" style="padding:0">'
    + mine.map((r) => {
        const [label, cls] = STATE[r.status] || [r.status, 'c-pending'];
        return '<button type="button" class="task-item" data-run="' + esc(r.runId) + '">'
          + '<span class="task-item-name">' + esc(r.appName) + '<span class="time">' + fmtTime(r.mtime) + '</span></span>'
          + '<span class="task-item-meta"><span class="chip ' + cls + '"><span class="cdot"></span>' + esc(label) + '<span class="code">' + esc(r.status) + '</span></span><span class="mono">' + esc(r.runId) + '</span></span>'
          + '</button>';
      }).join('')
    + '</div></div>';
}
function applyRun(r) {
  selRunId = r ? r.runId : null;
  curRun = r || null;
  inspDoc = null;
  syncTopbar(curApp, curRun);
  renderTasks(); renderInsp(); renderStage();
}
/* 资源库视图（mode:library）：左侧分类/标签过滤，右侧密集列表（为大量资源设计），展示来源 */
let libCat = '全部', libQ = '', libItems = [];
/* 2026-11-17 按用户要求移除标签栏：App 只用分类+搜索；标签数据保留在 Icon/tags.yaml（搜索仍可命中其文本） */
function libraryView(a) {
  return '<div class="panel" style="padding:0;overflow:hidden;display:grid;flex:1;min-height:0">'
    + '<div class="lib-wrap">'
      + '<div class="lib-side" id="lib-side"></div>'
      + '<div class="lib-main">'
        + '<div class="lib-top"><input class="lib-q" id="lib-q" placeholder="搜索名称 / 说明 / 标签"><span class="lib-count mono" id="lib-count"></span></div>'
        + '<div class="lib-rows" id="lib-rows"></div>'
      + '</div>'
    + '</div>'
  + '</div>';
}
function wireLibrary(dir) {
  fetch('/api/library?app=' + encodeURIComponent(dir)).then((x) => x.json()).then((j) => {
    libItems = (j.resources || []).sort((a, b) => (b.star || 0) - (a.star || 0) || b.mtime - a.mtime);
    const side = document.getElementById('lib-side');
    const countBy = (arr, fn) => { const m = new Map(); arr.forEach((i) => { const k = fn(i) || '未分类'; m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
    const cats = countBy(libItems, (i) => i.category);
    const catRow = (c, n) => '<button type="button" class="lib-cat-row' + (libCat === c ? ' active' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '<span class="n num">' + n + '</span></button>';
    side.innerHTML = '<div class="lib-side-title">分类</div>'
      + '<div>' + catRow('全部', libItems.length) + cats.map(([c, n]) => catRow(c, n)).join('') + '</div>'
    side.querySelectorAll('[data-cat]').forEach((b) => { b.onclick = () => { libCat = b.dataset.cat; wireLibrary(dir); }; });
    const q = document.getElementById('lib-q');
    if (q) { q.value = libQ; q.oninput = (e) => { libQ = e.target.value; renderLibRows(dir); }; }
    renderLibRows(dir);
  });
  const q0 = document.getElementById('lib-q');
  if (q0) { q0.value = libQ; q0.oninput = (e) => { libQ = e.target.value; renderLibRows(dir); }; }
}
/* ── 资源介绍弹窗（页面内 modal）：点卡片「介绍」打开，遮罩点击 / Esc / 关闭按钮退出 ── */
let introModal = null, introPrevFocus = null;
function closeIntro() {
  if (!introModal) return;
  const m = introModal; introModal = null;
  document.removeEventListener('keydown', introKeydown);
  m.classList.remove('open');
  setTimeout(() => m.remove(), 170);
  if (introPrevFocus && document.contains(introPrevFocus)) introPrevFocus.focus();
  introPrevFocus = null;
}
function introKeydown(e) {
  if (!introModal) return;
  if (e.key === 'Escape') { e.preventDefault(); closeIntro(); return; }
  if (e.key !== 'Tab') return;
  /* 焦点护栏：Tab 循环锁在弹窗内 */
  const els = introModal.querySelectorAll('button, a[href], iframe');
  if (!els.length) return;
  const first = els[0], last = els[els.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}
/* resource rel path: dir minus AssetLib prefix */
const resRel = (i) => ((i.dir || "").replace(/^Develop\/Resource\/AssetLib\//, "") + "/");

/* 介绍页内嵌渲染：资源 page.html 均为自包含文档（无脚本、无相对引用，收录规范约定）。
   提取其 style 作用域化到 .intro-doc 内、body 内容直接入弹窗——滚动条走主文档样式，常驻可见。 */
function scopeIntroCss(css) {
  let out = '', rest = css.trim();
  while (rest.length) {
    const idx = rest.indexOf('{');
    if (idx < 0) { out += rest; break; }
    const selector = rest.slice(0, idx).trim();
    let depth = 1, j = idx + 1;
    while (j < rest.length && depth > 0) { if (rest[j] === '{') depth++; else if (rest[j] === '}') depth--; j++; }
    const block = rest.slice(idx, j);
    const scoped = selector.split(',').map((s) => {
      s = s.trim();
      if (!s) return '';
      if (/^(html|body|:root)\b/.test(s)) { const r = s.replace(/^(html|body|:root)\b/, '').trim(); return '.intro-doc' + (r ? ' ' + r : ''); }
      if (s.startsWith('@')) return s;
      return '.intro-doc ' + s;
    }).filter(Boolean).join(', ');
    out += scoped + block;
    rest = rest.slice(j).trim();
  }
  return out;
}
function renderIntroDoc(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const styles = [...doc.querySelectorAll('style')].map((s) => scopeIntroCss(s.textContent)).join('\n');
  const st = document.createElement('style');
  st.textContent = styles;
  const wrap = document.createElement('div');
  wrap.className = 'intro-doc';
  while (doc.body.firstChild) wrap.appendChild(doc.body.firstChild);
  return { st, wrap };
}
function openIntro(i) {
  closeIntro();
  introPrevFocus = document.activeElement;
  const pageUrl = '/api/resource-file?p=' + encodeURIComponent(resRel(i) + i.page);
  const m = document.createElement('div');
  m.className = 'modal-overlay';
  m.innerHTML = '<div class="modal-panel" role="dialog" aria-modal="true" aria-label="资源介绍">'
    + '<div class="modal-head">'
      + '<div class="modal-thumb">' + (i.icon ? '<img src="/api/resource-file?p=' + encodeURIComponent(resRel(i) + i.icon) + '" alt="">' : '<span>' + esc((i.name || '?').slice(0, 1)) + '</span>') + '</div>'
      + '<div class="modal-tt"><div class="modal-name">' + esc(i.name) + '</div>'
      + '<div class="modal-sub">' + esc(i.category || '未分类') + (i.added ? ' · 版本 ' + esc(i.added) : '') + (i.license ? ' · ' + esc(i.license) : '') + '</div></div>'
      + '<div class="modal-acts">'
        + (i.url ? '<a class="btn modal-btn" href="' + esc(i.url) + '" target="_blank" rel="noreferrer">上游 ↗</a>' : '')
        + '<a class="btn modal-btn" href="' + pageUrl + '" target="_blank" rel="noreferrer">新标签打开</a>'
        + '<button type="button" class="modal-close" data-close aria-label="关闭"><svg class="ic" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="m5 5 10 10M15 5 5 15"/></svg></button>'
      + '</div>'
    + '</div>'
    + '<div class="modal-body"><div class="empty-sm" style="margin:24px"><b>介绍加载中…</b></div></div>'
  + '</div>';
  document.body.appendChild(m);
  introModal = m;
  requestAnimationFrame(() => m.classList.add('open'));
  m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) closeIntro(); });
  document.addEventListener('keydown', introKeydown);
  m.querySelector('[data-close]').focus();
  /* 拉取介绍页 → 作用域化内嵌（失败回退 iframe，保证核心体验不中断） */
  fetch(pageUrl).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then((html) => {
    if (introModal !== m) return;
    const body = m.querySelector('.modal-body');
    const { st, wrap } = renderIntroDoc(html);
    body.innerHTML = '';
    body.appendChild(st);
    body.appendChild(wrap);
  }).catch(() => {
    if (introModal !== m) return;
    const body = m.querySelector('.modal-body');
    body.innerHTML = '<iframe class="modal-frame" src="' + pageUrl + '" title="' + esc(i.name) + ' · 资源介绍"></iframe>';
  });
}
function renderLibRows(dir) {
  const rowsEl = document.getElementById('lib-rows'), countEl = document.getElementById('lib-count');
  if (!rowsEl) return;
  const q = libQ.toLowerCase();
  const list = libItems.filter((i) => (libCat === '全部' || i.category === libCat)
    && (!q || ((i.name || '') + ' ' + (i.desc || '') + ' ' + (i.tags || []).join(' ') + ' ' + (i.url || '')).toLowerCase().includes(q)));
  countEl.textContent = (list.length !== libItems.length ? list.length + '/' : '') + libItems.length + ' 项';
  rowsEl.innerHTML = list.length ? list.map((i) => '<div class="lib-row">'
    + '<div class="lib-thumb">'
      + (i.icon ? '<img src="/api/resource-file?p=' + encodeURIComponent(resRel(i) + i.icon) + '" alt="">'
                : '<span class="lib-cover-fallback">' + esc((i.name || '?').slice(0, 1)) + '</span>')
    + '</div>'
    + '<div class="lib-rb">'
      + '<div class="lib-rn">' + (i.url ? '<a href="' + esc(i.url) + '" target="_blank" rel="noreferrer">' + esc(i.name) + ' ↗</a>' : '<span>' + esc(i.name) + '</span>') + (i.star ? '<span class="lib-star">' + '★'.repeat(i.star) + '</span>' : '') + '<span class="lib-kind">' + esc(i.category || '未分类') + '</span></div>'
      + (i.desc ? '<div class="lib-rd">' + esc(i.desc) + '</div>' : '')
      + '<div class="lib-rm">来源 ' + esc(i.source || '—') + ' · 版本 ' + esc(i.added || '—') + (i.license ? ' · ' + esc(i.license) : '') + '</div>'
    + '</div>'
    + (i.page ? '<button type="button" class="path-btn" data-intro="' + esc(i.id) + '">介绍</button>' : '')
    + '<button type="button" class="path-btn" data-open="' + esc(i.dir) + '">打开</button>'
    + '</div>').join('')
    : '<div class="empty-sm"><b>没有匹配的资源</b></div>';
  rowsEl.querySelectorAll('.path-btn[data-open]').forEach((b) => { b.onclick = () => openPath(b.dataset.open); });
  rowsEl.querySelectorAll('[data-intro]').forEach((b) => { b.onclick = () => { const it = libItems.find((x) => x.id === b.dataset.intro); if (it) openIntro(it); }; });
}
function paramFields(ps) {
  return ps.map((p) => {
    let input;
    if (p.kind === 'select') {
      input = '<select data-param="' + esc(p.key) + '"' + (p.required ? ' data-required="true"' : '') + '>'
        + (p.options || []).map((o) => '<option' + (o === p.default ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>';
    } else if (p.kind === 'textarea') {
      input = '<textarea data-param="' + esc(p.key) + '"' + (p.required ? ' data-required="true"' : '') + ' rows="2">' + esc(p.default ?? '') + '</textarea>';
    } else {
      input = '<input type="' + (p.kind === 'number' ? 'number' : 'text') + '" data-param="' + esc(p.key) + '"'
        + (p.required ? ' data-required="true"' : '') + ' value="' + esc(p.default ?? '') + '">';
    }
    return '<label class="p-row"><span class="p-label">' + esc(p.label) + (p.required ? ' <span style="color:var(--accent-btn)">*</span>' : '') + '</span>' + input
      + (p.help ? '<span class="p-help">' + esc(p.help) + '</span>' : '') + '</label>';
  }).join('');
}
function renderInsp() {
  if (!curApp) {
    inspEl.innerHTML = '<p class="insp-tip">选择 App 后显示页签。</p>';
    return;
  }
  let tabs = TABS[curIdx] || ['概要', '说明'];
  /* 流程视图语境：检查器末尾追加「节点」（列表 + 点击看详情 + 重试；2026-11-18 用户拍板；基础「日志」页签已退役） */
  const flowCtx = curRun && curRun.kind === 'run' && curView === '流程视图' && (VTABS[curIdx] || []).includes('流程视图');
  if (flowCtx && !tabs.includes('节点')) tabs = tabs.concat('节点');
  if (!tabs.includes(inspTab)) inspTab = tabs[0];
  inspEl.innerHTML = '<div class="tabs" role="tablist">'
    + tabs.map((t) => '<button type="button" class="tab" role="tab" data-tab="' + esc(t) + '" aria-selected="' + (t === inspTab) + '">' + esc(t) + '</button>').join('')
    + '</div><div class="tab-body">' + inspContent() + '</div>';
  inspEl.querySelectorAll('.tab').forEach((b) => {
    b.onclick = () => { inspTab = b.dataset.tab; inspDoc = null; renderInsp(); };
  });
  inspEl.querySelectorAll('.path-btn').forEach((b) => {
    b.onclick = () => openPath(b.dataset.open);
  });
  inspEl.querySelectorAll('.node-row').forEach((el) => {
    el.onclick = () => { flowNode = flowNode === el.dataset.node ? null : el.dataset.node; flowBot = null; renderInsp(); };
  });
  const rb = inspEl.querySelector('#node-retry-btn');
  if (rb) rb.onclick = () => retryNode(rb.dataset.node);
  const nb = inspEl.querySelector('#node-back-btn');
  if (nb) nb.onclick = () => { flowNode = null; renderInsp(); };
  const dcb = inspEl.querySelector('#doc-close-btn');
  if (dcb) dcb.onclick = () => { inspDoc = null; renderInsp(); };
  const inboxBtn = document.getElementById('inbox-open-btn');
  if (inboxBtn) inboxBtn.onclick = () => { const cfg = RULES[curIdx]; if (cfg && cfg.inbox) openPath(curApp.dir + '/' + cfg.inbox); };
}
function openPath(sub) {
  fetch('/api/open?dir=' + encodeURIComponent(sub))
    .then((res) => res.json())
    .then((j) => { if (!j.ok) alert('打开失败：' + j.error); })
    .catch((e) => alert('打开失败：' + e.message));
}
/* 轻量 markdown 渲染（检查器文档面板）：标题/列表/引用/围栏码/行内码/粗体，够读即可 */
function mdLite(t) {
  const out = []; let inCode = false; const codeBuf = [];
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code class="doc-code">$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  for (const raw of String(t).split(/\r?\n/)) {
    if (raw.startsWith('```')) {
      if (inCode) { out.push('<pre class="doc-pre">' + esc(codeBuf.join('\n')) + '</pre>'); codeBuf.length = 0; }
      inCode = !inCode; continue;
    }
    if (inCode) { codeBuf.push(raw); continue; }
    const l = raw.trim();
    if (!l) { out.push('<div class="doc-gap"></div>'); continue; }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) { out.push('<div class="doc-h doc-h' + h[1].length + '">' + inline(h[2]) + '</div>'); continue; }
    if (l.startsWith('- ') || l.startsWith('* ')) { out.push('<div class="doc-li">· ' + inline(l.slice(2)) + '</div>'); continue; }
    const ol = l.match(/^(\d+)[.、]\s+(.*)/);
    if (ol) { out.push('<div class="doc-li">' + esc(ol[1]) + '. ' + inline(ol[2]) + '</div>'); continue; }
    if (l.startsWith('> ')) { out.push('<div class="doc-quote">' + inline(l.slice(2)) + '</div>'); continue; }
    out.push('<div class="doc-p">' + inline(l) + '</div>');
  }
  if (codeBuf.length) out.push('<pre class="doc-pre">' + esc(codeBuf.join('\n')) + '</pre>');
  return out.join('');
}
function inspContent() {
  /* 全景文档面板（2026-11-18 用户拍板：文档做成按钮，点开在检查器看内容）——压过页签，关闭即回 */
  if (inspDoc) {
    return '<div class="insp-title-row"><div style="flex:1"><b>' + esc(inspDoc.title) + '</b></div>'
      + '<button type="button" class="path-btn" id="doc-close-btn">‹ 关闭</button></div>'
      + '<div class="doc-view">' + inspDoc.body + '</div>';
  }
  if (inspTab === '参数') {
    const cfg = PPARAMS[curIdx];
    if (!cfg || !cfg.params.length) return '<p class="insp-tip">此 App 无参数。</p>';
    return '<div class="op-params">' + paramFields(cfg.params.filter((p) => !p.adv)) + '</div>'
      + (cfg.params.some((p) => p.adv) ? '<details class="op-adv"><summary>高级参数</summary><div class="op-params">' + paramFields(cfg.params.filter((p) => p.adv)) + '</div></details>' : '')
      + '<div class="actions"><button class="btn" id="inbox-open-btn">打开收件夹</button></div>';
  }
  if (inspTab === '说明') {
    const d = DESCS[curIdx] || { one: '', steps: [] };
    if (!d.one && !d.steps.length) return '<p class="insp-tip">APP.yaml 未写 meaning。</p>';
    return '<p class="one">' + esc(d.one) + '</p>'
      + (d.steps.length ? '<ol class="bul">' + d.steps.map((s, i) => '<li><span class="n">' + (i + 1) + '</span><span>' + esc(s) + '</span></li>').join('') + '</ol>' : '')
      + '<div class="src-note">来源 APP.yaml · meaning</div>';
  }
  if (inspTab === '日志') {
    const evs = (curRun && curRun.events) || [];
    if (!evs.length) return '<p class="insp-tip">尚无日志。</p>';
    return '<div class="loglines">' + evs.map((l) => '<div>' + esc(l) + '</div>').join('') + '</div>'
      + '<div class="src-note">events.ndjson · 最近 ' + evs.length + ' 条</div>';
  }
  if (inspTab === '节点') {
    if (!(curRun && curRun.kind === 'run')) return '<p class="insp-tip">选择流程任务后显示节点。</p>';
    if (!FLOW) return '<p class="insp-tip">切换到流程视图后自动读取。</p>';
    const steps = FLOW.flow.steps || [];
    /* 选中即独占：只显示该节点的详情（2026-11-18 用户拍板「只显示点击的那个节点」），‹ 返回列表 */
    if (flowNode) {
      const s = steps.find((x) => x.id === flowNode);
      if (!s) return '<p class="insp-tip">节点不存在。</p>';
      return '<div style="margin-bottom:8px"><button type="button" class="path-btn" id="node-back-btn">‹ 节点列表</button></div>' + flowNodePanel();
    }
    const rows = steps.map((s) => {
      const st = FLOW.state.steps[s.id] || {};
      const [sl, sc] = STEP_STATE[st.state] || [st.state || 'pending', 's-pending'];
      const bot = (FLOW.flow.bots || []).find((b) => b.id === s.bot) || {};
      return '<div class="node-row" data-node="' + esc(s.id) + '" role="button" tabindex="0">'
        + '<span class="fn-state ' + sc + '"><span class="dot"></span>' + sl + '</span>'
        + '<span class="nr-name">' + esc(s.name) + '</span>'
        + '<span class="nr-sub mono">' + esc(bot.name || s.bot || '') + '</span></div>';
    }).join('');
    return '<div class="insp-sec" style="margin-top:0"><div class="insp-k">节点 · ' + steps.length + '</div><div class="node-list">' + rows + '</div>'
      + '<div class="src-note">点节点看详情；失败/取消的节点可重试</div></div>';
  }
  /* 概要（默认）；选中任务时首行显示当前任务 ID；路径行带「打开」按钮（/api/open 在本机文件管理器打开） */
  const a = curApp;
  if (curRun && curRun.kind === 'run' && flowNode && FLOW) return flowNodePanel();
  if (curRun && curRun.kind === 'run' && flowBot && FLOW) return flowBotPanel();
  return '<dl class="kv">'
    + (curRun ? '<dt>任务 ID</dt><dd>' + esc(curRun.runId) + '<button type="button" class="path-btn" data-open="' + esc(curRun.kind === 'run' ? curRun.dir : curRun.appDir + '/runtime/runs/' + curRun.runId) + '">打开</button></dd>' : '')
    + '<dt>App id</dt><dd>' + esc(a.id) + '</dd>'
    + '<dt>类型</dt><dd>' + esc(a.type || '?') + '</dd>'
    + '<dt>分组</dt><dd>' + esc(a.group === 'tool' ? 'tool · 本机执行' : 'agent · 需 AI 外设') + '</dd>'
    + '<dt>工作区</dt><dd>OS/App/' + esc(a.dir) + '<button type="button" class="path-btn" data-open="' + esc(a.dir) + '">打开</button></dd>'
    + '<dt>图标</dt><dd>' + (a.hasIcon ? 'icon/icon.* 自定义' : '首字母派生') + '</dd>'
    + '</dl>';
}
renderTasks();
renderStage();

/* ══════════════════════════════════════════════════════════════════
   后台页面（主界面第二模式：项目机房——引擎/日志/设置页签）
   数据源 GET /api/engines（device-manager 注册表 + 健康探测缓存）
   ══════════════════════════════════════════════════════════════════ */
let uiMode = 'factory';        /* factory=四栏工厂 | engines=后台（引擎/日志/设置页签） */
let ENGS = null, engSub = '引擎', engFetching = false;
let AGENT_DIS = [];   /* 可用 Agent 停用名单（引擎页勾选；缺省=全允许；id=管家大脑位 instanceId） */
document.querySelectorAll('.mode-pill').forEach((b) => {
  b.onclick = () => setMode(b.dataset.mode);
});
function setMode(m) {
  if (uiMode === m) return;
  uiMode = m;
  document.body.classList.toggle('eng-mode', m === 'engines');
  document.querySelectorAll('.mode-pill').forEach((b) => {
    const on = b.dataset.mode === m;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  setFlowPoll();
  if (m === 'engines') renderEnginesPage();
  else { renderStage(); renderInsp(); renderTasks(); }
}
const ENG_STATE = { online: ['在线', 'c-done'], offline: ['离线', 'c-pending'], abnormal: ['异常', 'c-failed'] };
function renderEnginesPage() {
  const h1 = document.querySelector('.topbar h1'), sub = document.querySelector('.topbar-sub');
  h1.textContent = '后台 · BACKEND';
  sub.textContent = '项目机房 · 引擎与运行服务';
  stagetabsEl.hidden = false;
  document.getElementById('opbar-dock').hidden = true;
  stagetabsEl.innerHTML = ['引擎', '管家', '观测', '开发者', '日志', '设置'].map((t) => '<button type="button" class="tab" data-esub="' + t + '" aria-selected="' + (t === engSub) + '">' + t + '</button>').join('');
  stagetabsEl.querySelectorAll('[data-esub]').forEach((b) => { b.onclick = () => { engSub = b.dataset.esub; renderEnginesPage(); }; });
  stagebodyEl.innerHTML = engSub === '开发者' ? engDevSkeleton() : (engSub === '日志' || engSub === '设置') ? engPlaceholder(engSub) : engSub === '管家' ? engButlerSkeleton() : engSub === '观测' ? engOpsSkeleton() : engOverviewSkeleton();
  wireEngines();
}
function engOverviewSkeleton() {
  /* 引擎页=管家状态 + 管家识别的 agent 列表（勾选=允许管家使用）；数据源 /api/butler/overview（2026-11-17 用户拍板：
     "可用 agent 需要列出管家可以识别的 agent；引擎页主要显示管家状态、管家内部自己识别的 agent 列表"） */
  return '<div class="panel eng-head"><div class="eng-head-row"><div><b>管家状态</b>'
    + '<span class="eng-head-sub">OpenMausBot · 项目提供 内部指定 · lifecycle 就绪自动拉起</span></div>'
    + '<div class="bar-btns"><button type="button" class="btn" id="eng-refresh">刷新</button></div></div>'
    + '<div class="eng-sum" id="butler-status">读取中…</div></div>'
    + '<div class="panel"><div class="eng-head-row"><div><b>管家识别 Agent</b>'
    + '<span class="eng-head-sub">管家识别的大脑位 · 勾选 = 允许管家使用 · 默认全选 · 只显示就绪</span></div></div>'
    + '<div id="agent-prefs" class="agent-prefs">读取中…</div></div>';
}
/* ── 观测层（2026-11-18 用户拍板）：资源水位/进程/产线一览——排查用，30s 自动刷新 ── */
let engOpsTimer = null;
function engOpsSkeleton() {
  return '<div class="panel eng-head"><div class="eng-head-row"><div><b>观测 · 产线与资源</b>'
    + '<span class="eng-head-sub">资源水位 / 进程 / Run 一览 / 内存大头 / 岗位状态——排查用（30s 自动刷新）</span></div>'
    + '<div class="bar-btns"><button type="button" class="btn" id="ops-refresh">刷新</button></div></div>'
    + '<div class="eng-sum" id="ops-sum">读取中…</div></div>'
    + '<div id="ops-body"></div>';
}
async function renderEngOps() {
  const sum = document.getElementById('ops-sum'), body = document.getElementById('ops-body');
  if (!sum || !body) return;
  const rb = document.getElementById('ops-refresh');
  if (rb) rb.onclick = () => renderEngOps();
  if (engOpsTimer) clearInterval(engOpsTimer);
  engOpsTimer = setInterval(() => { if (uiMode === 'engines' && engSub === '观测') renderEngOps(); else { clearInterval(engOpsTimer); engOpsTimer = null; } }, 30000);
  let ops, but;
  try {
    [ops, but] = await Promise.all([
      fetch('/api/ops').then((x) => x.json()),
      fetch('/api/butler/overview').then((x) => x.json()).catch(() => ({ ok: false })),
    ]);
  } catch { sum.textContent = '观测数据读取失败'; return; }
  const o = ops.os || {};
  const memPct = o.freePct ?? 0;
  const loadPct = Math.min(100, Math.round(((o.loadavg || [0])[0] / (o.cpus || 1)) * 100));
  const diskPct = ops.disk ? Math.round(ops.disk.freeGB / Math.max(1, ops.disk.totalGB) * 100) : null;
  const bar = (label, pct, val) => '<div class="p-row"><span class="p-label">' + label + '</span>'
    + '<div style="flex:1;background:#e8e4da;border-radius:4px;height:10px;min-width:120px"><div style="height:10px;width:' + Math.max(2, Math.min(100, pct)) + '%;background:' + (pct < 20 ? '#c2410c' : '#7a9a6d') + ';border-radius:4px"></div></div>'
    + '<span class="mono" style="min-width:110px;text-align:right">' + esc(val) + '</span></div>';
  sum.innerHTML = '内存空闲 ' + memPct + '% ｜ 负载 ' + esc((o.loadavg || []).join(' / ')) + ' ｜ 控制台 pid ' + (ops.console?.pid || '?');
  const bots = ((but.snapshot || {}).bots || {}).data || {};
  const botRows = (bots.bots || []).map((x) => ({ 岗位: x.name, 忙: x.busy ? '是' : '否', 活动: x.activity || '', 任务数: (x.tasks || []).length }));
  body.innerHTML =
    '<div class="panel"><div class="eng-head-row"><div><b>资源水位</b></div><span class="eng-head-sub">红=危险（空闲<20% 或 负载超核）</span></div>'
    + bar('内存空闲', memPct, freeGB2(o) + ' / ' + (o.totalGB ?? '?') + ' GB（' + memPct + '%）')
    + (diskPct !== null ? bar('磁盘剩余', diskPct, (ops.disk.freeGB) + ' / ' + ops.disk.totalGB + ' GB') : '')
    + bar('负载(1min/核)', loadPct, 'load ' + esc((o.loadavg || [])[0]) + ' / ' + (o.cpus ?? '?') + ' 核 · 开机 ' + (o.uptimeMin ?? '?') + ' 分钟')
    + '</div>'
    + '<div class="panel"><div class="eng-head-row"><div><b>产线一览（flow Run）</b></div></div>'
    + mkTable((ops.runs || []).map((r) => ({ Run: r.runId, 游戏: r.title, 状态: r.status, 当前: r.current, 轮: r.attempt, 进度: r.progress, runner存活: r.pidAlive === null ? '—' : (r.pidAlive ? '是' : '否'), 错误: r.error })))
    + '</div>'
    + '<div class="panel"><div class="eng-head-row"><div><b>岗位 bot（管家）</b></div></div>'
    + mkTable(botRows)
    + '</div>'
    + '<div class="panel"><div class="eng-head-row"><div><b>进程</b></div></div>'
    + mkTable([
        { 进程: '控制台 server', pid: ops.console?.pid, 内存MB: ops.console?.rssMB, 存活分钟: ops.console?.uptimeMin },
        { 进程: '管家 OpenMausBot', pid: but.runtime?.pid, 端口: but.runtime?.port, 存活: but.runtime?.alive ? '是' : '否' },
      ])
    + '</div>'
    + '<div class="panel"><div class="eng-head-row"><div><b>内存大头 Top8</b><span class="eng-head-sub">识别谁在挤占产线资源</span></div></div>'
    + mkTable(ops.topMem || [])
    + '</div>';
}
function freeGB2(o) { return o.freeGB ?? '?'; }
function engButlerSkeleton() {
  return '<div class="panel eng-head"><div class="eng-head-row"><div><b>管家 · OpenMausBot</b>'
    + '<span class="eng-head-sub">项目提供 · 唯一指定 · lifecycle 自动拉起（serve 无头常驻）</span></div>'
    + '<div class="bar-btns"><button type="button" class="btn" id="butler-refresh">刷新</button></div></div>'
    + '<div class="eng-sum" id="butler-sum">读取中…</div></div>'
    + '<div id="butler-body"></div>';
}
function mkTable(rows) {
  if (!Array.isArray(rows) || !rows.length) return '<div class="eng-head-sub">（空）</div>';
  if (typeof rows[0] === 'string' || typeof rows[0] === 'number') rows = rows.map((x) => ({ item: x }));
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => typeof rows[0][k] !== 'object').slice(0, 7);
  return '<div class="eng-table-wrap"><table class="eng-table"><tr>' + keys.map((k) => '<th>' + k + '</th>').join('')
    + '</tr>' + rows.map((r) => '<tr>' + keys.map((k) => '<td>' + String(r[k] ?? '—').slice(0, 60) + '</td>').join('') + '</tr>').join('') + '</table></div>';
}
function fold(title, sub, inner) {
  return '<details class="fold"><summary><span>' + title + '</span><span class="fold-sub">' + sub + '</span></summary>'
    + '<div class="fold-body">' + inner + '</div></details>';
}
async function renderButlerPage() {
  const sum = document.getElementById('butler-sum'), body = document.getElementById('butler-body');
  if (!sum || !body) return;
  const rb = document.getElementById('butler-refresh');
  if (rb) rb.onclick = () => renderButlerPage();
  let d;
  try { d = await fetch('/api/butler/overview').then((x) => x.json()); } catch { d = { ok: false }; }
  if (!d.ok) { sum.textContent = '管家离线（8799 未应答或身份不符）'; body.innerHTML = ''; return; }
  const h = d.health || {}, rt = d.runtime || {}, ho = d.host || {}, en = d.engines || {}, snap = d.snapshot || {}, cat = d.catalog || {};
  const arr = (x, k) => (!x) ? [] : (Array.isArray(x) ? x : (x[k] || []));
  const bots = arr(snap.bots && snap.bots.ok ? snap.bots.data : null, 'bots');
  const chans = arr(snap.channels && snap.channels.ok ? snap.channels.data : null, 'channels');
  const mraw = snap.models && snap.models.ok ? snap.models.data : null;
  const minst = !mraw ? [] : (Array.isArray(mraw) ? mraw : (mraw.instances || mraw.models || []));
  const avail = minst.filter((x) => ((x.snapshot || {}).state || x.state) === 'available');

  /* 摘要行：一眼定状态 */
  sum.textContent = '在线 · v' + (h.version || '?') + ' · 可用大脑 ' + avail.length + ' · bot ' + bots.length
    + (chans.length ? ' · 频道 ' + chans.length : '') + ' · 内存 ' + (rt.rssMB ?? '—') + ' MB';

  /* ① 常用·bot（精简列） */
  const botRows = bots.map((b) => ({
    名称: (b.chiefOfStaff ? '★ ' : '') + (b.name || String(b.id || '').slice(0, 8)),
    模型: String(((b.modelSelection || {}).model) || '').split('/').pop() || '—',
    状态: b.busy ? '忙碌' : (b.waitingForTeammates ? '等队友' : '空闲'),
    未读: b.unread ? '有' : '—',
    任务: Array.isArray(b.tasks) ? b.tasks.length : (b.activeTaskId ? 1 : 0),
  }));
  const chansBlock = chans.length
    ? '<div class="panel"><div class="panel-cap"><span>频道</span><span class="mono">list_channels</span></div>' + mkTable(chans) + '</div>'
    : '';

  /* ② 常用·可用大脑（只列就绪引擎，全量进折叠） */
  const availRows = avail.map((x) => ({ 引擎: x.instanceId || '', 名称: x.displayName || '', 默认模型: String(((x.models || {}).default) || '').split('/').pop() }));

  /* ③ 折叠·诊断 */
  const diag = '<div class="loglines">'
    + '<div>pid ' + (rt.pid || '—') + (rt.alive ? ' · 存活' + (rt.etime ? ' · 已运行 ' + rt.etime : '') : ' · 无记录/已退出') + ' · 子进程 ' + (rt.children ?? '—') + ' · CPU ' + (rt.cpu ?? '—') + '%</div>'
    + '<div>监听 127.0.0.1:' + rt.port + ' · box: ' + String(h.box || 'off') + ' · guarded 消息/请求/全权/代发=' + (h.capabilities ? [h.capabilities.guardedMessages, h.capabilities.guardedRequests, h.capabilities.guardedFullAccess, h.capabilities.guardedOnBehalfOf].join('/') : '—') + '</div>'
    + '<div>主机 ' + (ho.platform || '') + ' · ' + (ho.cpus || '?') + ' 核 · 内存 ' + (ho.totalMemMB || '?') + '/' + (ho.freeMemMB ?? '?') + ' MB(总/可用) · 负载 ' + (ho.loadavg || []).join(' ') + '</div>'
    + (rt.logTail ? '<div>日志尾：' + rt.logTail.slice(0, 200) + '</div>' : '')
    + '</div>';

  /* ④ 折叠·全部引擎位 */
  const allRows = minst.map((x) => ({ 引擎: x.instanceId || '', 名称: x.displayName || '', 状态: ((x.snapshot || {}).state || x.state || ''), 默认模型: String(((x.models || {}).default) || '').split('/').pop() }));

  body.innerHTML =
    '<div class="panel"><div class="panel-cap"><span>bot</span><span class="mono">list_bots</span></div>'
    + (snap.bots && snap.bots.ok ? mkTable(botRows) : '<div class="eng-head-sub">快照失败：' + String((snap.bots || {}).detail || '') + '</div>') + '</div>'
    + '<div class="panel"><div class="panel-cap"><span>可用大脑（就绪引擎）</span><span class="mono">' + avail.length + ' / ' + minst.length + '</span></div>' + mkTable(availRows) + '</div>'
    + chansBlock
    + fold('诊断详情', '进程 · 主机 · 日志', diag)
    + fold('全部引擎位', minst.length + ' 个 · 已配置 ' + avail.length, mkTable(allRows))
    + fold('选脑档案（本地维护）', (cat.brains || []).length + ' 脑 · ' + (cat.combos || []).length + ' 组合',
      mkTable(cat.brains || []) + '<div style="height:10px"></div>' + mkTable(cat.combos || [])
      + ((cat.rules || []).map((r) => '<div class="eng-head-sub">· ' + String(r.rule || '') + '</div>').join('')));
}
function engPlaceholder(tab) {
  const txt = { '日志': ['运行日志', '管家与控制台运行日志（Runtime/logs/）——后续接入实时查看。'], '设置': ['设置', '项目设置（端口/外观/行为偏好）——后续接入。'] }[tab];
  return '<div class="panel"><div class="panel-cap"><span>' + txt[0] + '</span><span class="mono">后台页签 · 占位</span></div>'
    + '<p class="desc-p">' + txt[1] + '</p></div>';
}
function engDevSkeleton() {
  return '<div class="panel"><div class="panel-cap"><span>引擎层 · 架构位置</span><span class="mono">三层结构 L7</span></div>'
    + '<p class="desc-p">引擎层 = 管家 + 其托管的 bot（AI 外设，外部项目）：我们不写其代码，交互全在 proxy（管家代理）。'
    + '注册表两类：板载执行（调度器原生 spawn，非外设，保底）· <span class="mono">OS/Engine/*/engine.yaml</span>（唯一管家 OpenMausBot，项目提供、内部指定不切换）。'
    + '管家生命周期：server 就绪后 <span class="mono">proxy/lifecycle</span> 后台自动拉起（serve --no-open），日志 Runtime/logs/openmausbot.log。'
    + '产物验收先验 artifact（Trigger 0）。</p></div>'
    + '<div class="panel"><div class="panel-cap"><span>注册表 · 全量</span><span class="mono" id="eng-count2"></span></div>'
    + '<div class="eng-table-wrap"><table class="eng-table" id="eng-table"></table></div></div>'
    + '<div class="panel"><div class="panel-cap"><span>探测缓存</span><span class="mono">Runtime/discovery/engines.json</span></div>'
    + '<pre class="eng-pre" id="eng-cache">…</pre></div>'
    + '<div class="panel"><div class="panel-cap"><span>协议面 · API</span><span class="mono">console server</span></div>'
    + '<div class="loglines">'
    + '<div>GET /api/engines — 注册表 + 健康探测（?refresh=1 强制）</div>'
    + '<div>POST /api/flow-start — 发起 Run（含 bot→引擎绑定）</div>'
    + '<div>POST /api/flow-action — 验收通过/驳回/终止</div>'
    + '<div>GET /api/flow-detail — Run 全量（状态账本/图纸/通信/产物）</div>'
    + '<div>GET /api/inbox-file?p=Runtime/tasks/… — 运行期文件（产物试玩/下载）</div>'
    + '</div></div>';
}
function wireEngines() {
  const render = () => {
    if (engSub === '日志' || engSub === '设置') { /* 占位页签：无动态内容 */ }
    else if (engSub === '管家') renderButlerPage();
    else if (engSub === '观测') renderEngOps();
    else if (engSub === '开发者') renderEngDev();
    else renderEngOverview();
  };
  if (ENGS) render();
  else fetchEngines().then(render);
  const rb = document.getElementById('eng-refresh');
  if (rb) rb.onclick = () => { rb.disabled = true; rb.textContent = '探测中…'; fetchEngines(true).then(() => { renderEnginesPage(); }); };
}
async function fetchEngines(refresh) {
  if (engFetching) return ENGS;
  engFetching = true;
  try {
    const [j, p] = await Promise.all([
      fetch('/api/engines' + (refresh ? '?refresh=1' : '')).then((x) => x.json()),
      fetch('/api/agent-prefs').then((x) => x.json()).catch(() => null),
    ]);
    if (j.ok) ENGS = j.engines;
    if (p && p.ok) AGENT_DIS = p.disabled || [];
  } catch { /* 探测失败保持旧值 */ }
  engFetching = false;
  return ENGS;
}
async function renderEngOverview() {
  const so = document.getElementById('butler-status');
  let d = null;
  try { d = await fetch('/api/butler/overview').then((x) => x.json()); } catch { /* 管家离线 */ }
  const online = !!(d && d.ok);
  if (so) {
    if (online) {
      const h = d.health || {}, rt = d.runtime || {};
      so.innerHTML = '<span class="chip c-done"><span class="cdot"></span>在线</span>'
        + '<span class="eng-sum-note">v' + esc(h.version || '?') + ' · 端口 ' + esc(rt.port || 8799) + ' · 内存 ' + esc(rt.rssMB ?? '—') + ' MB</span>';
    } else so.innerHTML = '<span class="chip c-pending"><span class="cdot"></span>离线</span>'
        + '<span class="eng-sum-note">8799 未应答——server 就绪后 lifecycle 自动拉起</span>';
  }
  /* 可用 Agent 勾选（AGENT_DIS=停用名单，缺省=启用）——本机 Agent 组=供 OpenMausBot 调度的大脑池；引擎位组=流程岗位绑定 */
  const ap = document.getElementById('agent-prefs');
  if (ap && online) {
    const mraw = ((d.snapshot || {}).models || {});
    const mm = mraw.ok ? (mraw.data || {}) : {};
    const inst = Array.isArray(mm) ? mm : (mm.instances || mm.models || []);
    const avail = inst.filter((x) => ((x.snapshot || {}).state || x.state) === 'available');   /* 只显示就绪（用户拍板） */
    const row = (id, checked, name, model) => '<label class="agent-row' + (AGENT_DIS.includes(id) ? ' off' : '') + '">'
      + '<input type="checkbox" data-agent="' + esc(id) + '"' + (checked ? ' checked' : '') + '>'
      + '<span class="agent-name">' + esc(name) + '</span>'
      + '<span class="eng-kind">' + esc(model) + '</span>'
      + '<span class="chip c-done"><span class="cdot"></span>就绪</span></label>';
    const laRows = avail.map((x) => {
      const id = x.instanceId || x.id || x.name;
      return row(id, !AGENT_DIS.includes(id), x.displayName || id, String(((x.models || {}).default) || '').split('/').pop() || '—');
    }).join('');
    ap.innerHTML = '<div class="agent-group"><div class="insp-k">管家识别的大脑位 · 就绪 ' + avail.length + ' / 全量 ' + inst.length + '（勾选 = 允许管家使用）</div>'
      + (laRows || '<div class="agent-empty">管家没有就绪的大脑位</div>') + '</div>';
    ap.querySelectorAll('[data-agent]').forEach((c) => {
      c.onchange = () => {
        const id = c.dataset.agent;
        const set = new Set(AGENT_DIS);
        if (c.checked) set.delete(id); else set.add(id);
        AGENT_DIS = [...set];
        fetch('/api/agent-prefs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ disabled: AGENT_DIS }) })
          .then((x) => x.json()).then((j) => {
            hintbar(j.ok ? (c.checked ? '✓ 已允许 ' : '已停用 ') + id + '——管家调度名单即时生效' : '保存失败：' + j.error);
            renderEngOverview();
          }).catch(() => hintbar('保存失败：网络异常'));
      };
    });
  }
  if (ap && !online) ap.innerHTML = '<div class="agent-empty">管家离线——无法列出 agent，server 就绪后 lifecycle 自动拉起管家</div>';
}
function renderEngDev() {
  const table = document.getElementById('eng-table'), cache = document.getElementById('eng-cache'), count = document.getElementById('eng-count2');
  if (!table || !ENGS) return;
  count.textContent = ENGS.length + ' 台';
  table.innerHTML = '<tr><th>状态</th><th>id</th><th>类别</th><th>层</th><th>探测命令</th><th>版本</th><th>模块</th></tr>'
    + ENGS.map((e) => {
      const [sl, sc] = ENG_STATE[e.state] || [e.state, 'c-pending'];
      return '<tr><td><span class="chip ' + sc + '"><span class="cdot"></span>' + sl + '</span></td>'
        + '<td class="mono">' + esc(e.id) + '</td><td>' + esc(e.kind_cn) + '</td><td class="mono">' + esc(e.level || '') + '</td>'
        + '<td class="mono">' + esc(e.probe_hint || '—') + '</td><td class="mono">' + esc((e.probe?.version || '—').slice(0, 28)) + '</td>'
        + '<td class="mono">' + esc(e.path) + '</td></tr>';
    }).join('');
  cache.textContent = JSON.stringify(Object.fromEntries(ENGS.map((e) => [e.id, e.probe])), null, 1);
}

/* ══════════════════════════════════════════════════════════════════
   流程型 App（mode:flow）：发起向导 / 全景流程图 / Bot 库 / 结果
   ══════════════════════════════════════════════════════════════════ */
let FLOW = null, flowKey = '', flowNode = null, flowBot = null, flowTimer = null, flowFetching = false;
const flowDef = () => (FLOWS && FLOWS[curIdx]) || null;
const fmtKB = (n) => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(1) + ' KB';
const fmtElapsed = (iso) => { if (!iso) return '—'; const ms = Date.now() - new Date(iso).getTime(); const m = Math.floor(ms / 60000); return m >= 60 ? Math.floor(m / 60) + ' 时 ' + (m % 60) + ' 分' : m + ' 分'; };

/* ── 启动视图：原始输入（参考游戏/画风/自定义提示）+ 偏好弹窗 + bot→引擎绑定（折叠）── */
let wzImgs = { game: [], art: [], note: [] };   /* 图片暂存 {name,b64}：发起时随请求落 Run 的 refs/ */
const REF_PH = '可选——玩法参考 / 画风参考 / 基本描述 / 想法 / 约束，一行一项混写：描述文字 / https://网址 / /本地/目录 —— 也可直接粘贴图片';
function wizardView(a) {
  const flow = flowDef();
  if (!flow) return '<div class="flow-win wz-panel"><div class="flow-winbody"><div class="panel"><div class="panel-cap"><span>发起</span><span class="mono">flow.yaml 缺失</span></div><div class="empty-sm"><b>流程图纸缺失，无法发起</b></div></div></div></div>';
  wzImgs = { proto: [], visual: [], gameplay: [], idea: [] };
  /* 填空题（v3 基底+修正模型）：原型=全维基底；画面/玩法/想法=对某一部分的调整 */
  const BLANKS = [
    { k: 'proto', label: '原型', ph: '参考游戏名 / 项目路径 / @lib 条目——全维基底：各方面默认以它为准', rows: 4, img: true },
    { k: 'visual', label: '画面', ph: '画风描述 / 画风参考（可贴图）——只修正画面部分，其余仍随原型', rows: 4, img: true },
    { k: 'gameplay', label: '玩法', ph: '玩法描述 / 玩法参考——只修正玩法部分（类型/机制/节奏）', rows: 3, img: false },
    { k: 'idea', label: '想法', ph: '其余一切：约束 / 特效想法 / 素材指引——逐条微调', rows: 3, img: false },
  ];
  const blankBox = (b) => '<div class="wz-blank"><span class="wz-blank-label">' + b.label + '</span>'
    + '<textarea id="wz-' + b.k + '" rows="' + b.rows + '" placeholder="' + esc(b.ph) + '"></textarea>'
    + (b.img ? '<div class="wz-thumbs" id="wz-' + b.k + '-thumbs"></div>' : '') + '</div>';
  return '<div class="flow-win wz-panel"><div class="flow-winbody"><div class="panel"><div class="panel-cap"><span>启动 · 原始输入</span><span class="mono">原样提交 → 策划 AI 整理分析</span></div>'
    + '<div class="wz-grid">'
      + '<div class="p-row titlerow" style="grid-column:1/-1"><span class="p-label">游戏名</span><div class="titlerow-line"><input id="wz-title" type="text" maxlength="24" value="妙想小游戏"><button type="button" class="btn btn-sm" id="wz-titlesave" hidden>保存</button></div></div>'
    + '</div>'
    + '<div class="wz-sec">创造游戏 <span class="wz-sec-sub">填空题——AI 据此判定各方面的素材特征方向与采纳程度（原型=全维基底，其余空=对某一部分的调整）</span></div>'
    + BLANKS.map(blankBox).join('')
    + '<div class="actions"><label class="wz-eyes" title="长眼睛（v1.2.0）：试玩员打包后真开浏览器截帧。量数=脚本算指标，零 token；看图=另让 AI 看最多 3 张（花 token）；关=只做文件级体检">👁 长眼睛 <select id="wz-eyes"><option value="measure">量数（零 token）</option><option value="vision">看图（每单 ≤3 张）</option><option value="off">关</option></select></label>'
      + '<button type="button" class="btn primary" id="wz-go">发起并运行</button></div>'
    + '</div></div></div>';
}
function wzRenderThumbs(which) {
  const box = document.getElementById('wz-' + which + '-thumbs');
  if (!box) return;
  box.innerHTML = wzImgs[which].map((im, i) => '<span class="wz-thumb"><img src="' + (im.b64 ? 'data:image/png;base64,' + im.b64 : im.url) + '" alt=""><button type="button" data-rm="' + which + ':' + i + '" aria-label="移除">✕</button></span>').join('');
  box.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { const [w, i] = b.dataset.rm.split(':'); wzImgs[w].splice(Number(i), 1); wzRenderThumbs(w); }; });
}
function wzAddImg(which, file) {
  if (!file || !file.type.startsWith('image/')) return;
  if (wzImgs[which].length >= 4) { hintbar('每个参考区最多 4 张图'); return; }
  const rd = new FileReader();
  rd.onload = () => { wzImgs[which].push({ name: file.name || '粘贴图片', b64: String(rd.result).split(',')[1] || '' }); wzRenderThumbs(which); };
  rd.readAsDataURL(file);
}
function wzWireBlank(k) {
  const text = document.getElementById('wz-' + k);
  if (!text) return;
  text.addEventListener('paste', (e) => {
    for (const item of Array.from(e.clipboardData?.items || [])) {
      if (item.type.startsWith('image/')) { const f = item.getAsFile(); if (f) { wzAddImg(k, f); e.preventDefault(); } }
    }
  });
}
function wzCollectBlank(k) {
  const text = (document.getElementById('wz-' + k) || {}).value || '';
  const images = wzImgs[k].slice();
  if (!text.trim() && !images.length) return null;
  return { text, images };
}
const WZ_BLANK_KEYS = ['proto', 'visual', 'gameplay', 'idea'];
function wireWizard() {
  WZ_BLANK_KEYS.forEach(wzWireBlank);
  const go = document.getElementById('wz-go');
  if (!go) return;
  /* 重启模式：选中流程 Run 时向导回填其原始输入（真源 refs/input.json；旧 Run 从 md 逆向）——
     按钮变「重启」，提交仍走 flow-start 新建 Run（旧 Run 留档，不自动清运行时） */
  go.dataset.mode = '';
  const wzRestartFill = async () => {
    if (!curRun || curRun.kind !== 'run') return;
    go.dataset.mode = 'restart'; go.textContent = '重新启动';
    const ts = document.getElementById('wz-titlesave'); if (ts) ts.hidden = false;
    try {
      const j = await fetch('/api/flow-inputs?app=' + encodeURIComponent(curApp.dir) + '&run=' + encodeURIComponent(curRun.runId)).then((x) => x.json());
      if (!j.ok || !j.inputs) return;
      const runUrl = (f) => '/api/run-file?app=' + encodeURIComponent(curApp.dir) + '&run=' + encodeURIComponent(curRun.runId) + '&p=' + encodeURIComponent('refs/' + f);
      const fillImgs = (which, files) => { wzImgs[which] = (files || []).map((f) => ({ name: f, url: runUrl(f) })); wzRenderThumbs(which); };
      const t = document.getElementById('wz-title'); if (t && j.inputs.title) t.value = j.inputs.title;
      if (j.inputs.eyes && document.getElementById('wz-eyes')) document.getElementById('wz-eyes').value = j.inputs.eyes;   // v1.2.0：回填该 Run 的长眼睛档位
      /* 五空回填（v3）；旧 Run 兼容映射：game→原型、art→画面、note→想法（老数据不丢） */
      const setB = (k, v) => { const el = document.getElementById('wz-' + k); if (el && v) el.value = v; };
      setB('proto', j.inputs.proto?.text); setB('visual', j.inputs.visual?.text);
      setB('gameplay', j.inputs.gameplay?.text); setB('idea', j.inputs.idea?.text);
      if (j.inputs.game?.text) setB('proto', j.inputs.game.text);
      if (j.inputs.art?.text) setB('visual', j.inputs.art.text);
      if (j.inputs.note) setB('idea', j.inputs.note);
      fillImgs('proto', j.inputs.proto?.images || j.inputs.game?.images || []);
      fillImgs('visual', j.inputs.visual?.images || j.inputs.art?.images || []);
      fillImgs('idea', j.inputs.noteImages || []);
      /* 绑定不再走 UI（绑定选择已退役）：重启的引擎绑定由 server 发起缺省链接（prefs.bindings 记忆） */
      hintbar('已回填 ' + curRun.runId + ' 的启动参数——调整后「重新启动」按新参数开新 Run（旧 Run 留档）');
    } catch { /* 拉取失败保持新发态 */ }
  };
  wzRestartFill();
  /* 长眼睛档位（v1.2.0 · 2026-11-23）：默认=逐 App 记住的（prefs.json run.eyes）> APP.yaml 默认；改了就记住——
     这是运行配置不是口味偏好，不进 GDD（2026-11-19 退役过控制类偏好，所以没放进偏好设置弹窗） */
  const eyesEl = document.getElementById('wz-eyes');
  if (eyesEl) {
    if (go.dataset.mode !== 'restart') {
      fetch('/api/prefs?app=' + encodeURIComponent(curApp.dir)).then((x) => x.json())
        .then((j) => { if (j.ok && j.prefs) eyesEl.value = (j.prefs.run && j.prefs.run.eyes) || j.prefs.eyesDefault || 'measure'; }).catch(() => {});
    }
    eyesEl.onchange = () => fetch('/api/prefs', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: curApp.dir, run: { eyes: eyesEl.value } }) })
      .then((x) => x.json()).then((j) => { hintbar(j.ok ? '👁 长眼睛：已记住「' + eyesEl.options[eyesEl.selectedIndex].text + '」（下次发起沿用）' : '保存失败：' + j.error); }).catch(() => {});
  }
  const goLabel = () => (go.dataset.mode === 'restart' ? '重新启动' : '发起并运行');
  go.onclick = () => {
    const title = (document.getElementById('wz-title').value || '').trim() || '妙想小游戏';
    /* 填空题五空（v3 基底+修正）：原型/画面/资源/玩法/想法 */
    const refs = Object.fromEntries(WZ_BLANK_KEYS.map((k) => [k, wzCollectBlank(k)]));
    go.disabled = true; go.textContent = '发起中…';
    hintbar('正在建 Run（原始输入落 refs/）并派生 runner…');
    fetch('/api/flow-start', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: curApp.dir, title, note: '', refs, eyes: eyesEl ? eyesEl.value : undefined }) })
      .then((x) => x.json()).then((j) => {
        if (!j.ok) { go.disabled = false; go.textContent = goLabel(); hintbar('发起失败：' + j.error); return; }
        refreshRuns();
        /* 任务列出新行后选中它并跳全景 */
        const wait = setInterval(() => {
          const row = RUNS.find((r) => r.runId === j.runId);
          if (row) {
            clearInterval(wait);
            selRunId = row.runId; curRun = row; flowKey = ''; flowNode = null; flowBot = null;
            curView = '流程视图';
            syncTopbar(curApp, curRun);
            renderTasks(); renderStage(); renderInsp();
            setFlowPoll();
            hintbar('✓ ' + row.runId + ' 已启动 —— 流程视图实时查看');
          }
        }, 250);
        setTimeout(() => clearInterval(wait), 5000);
      }).catch((e) => { go.disabled = false; go.textContent = goLabel(); hintbar('发起失败：' + e.message); });
  };
  /* 游戏名单独保存（启动参数页）：改名回写该 Run（run.yaml title 行 + state.title），任务列副名/全景 meta 随之更新 */
  const tsBtn = document.getElementById('wz-titlesave');
  if (tsBtn) tsBtn.onclick = () => {
    if (!curRun || curRun.kind !== 'run') return;
    const title = (document.getElementById('wz-title').value || '').trim() || '妙想小游戏';
    tsBtn.disabled = true;
    fetch('/api/flow-rename', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: curApp.dir, run: curRun.runId, title }) })
      .then((x) => x.json()).then((j) => {
        tsBtn.disabled = false;
        if (j.ok) { hintbar('✓ 游戏名已保存到 ' + curRun.runId + '——「重新启动」按当前参数开新 Run'); refreshRuns(); }
        else hintbar('保存失败：' + j.error);
      }).catch(() => { tsBtn.disabled = false; hintbar('保存失败：网络异常'); });
  };
}

/* ── 流程视图：运行时产线画布（图纸 × bot 节点）——原名全景视图，全景让位给游戏本体视图 ── */
function panoramaView(a) {
  if (!curRun || curRun.kind !== 'run') {
    return '<div class="flow-win"><div class="flow-winbody"><div class="panel"><div class="panel-cap"><span>流程 · PIPELINE</span><span class="mono">' + esc(a.dir) + '</span></div>'
      + '<div class="empty-sm"><b>尚无运行中的 Run</b>在「启动视图」发起一次全自动流程，或从任务列选择一条 Run</div></div></div></div>';
  }
  return '<div class="flow-run flow-win">'
    + '<div class="flow-runhead" id="flow-runhead"><span class="mono flow-runid">' + esc(curRun.runId) + '</span>'
      + '<span class="flow-runtt">' + esc(curRun.title || curRun.appName) + '</span>'
      + '<span id="flow-runmeta" class="flow-runmeta">读取状态…</span></div>'
    + '<div class="flow-cvwrap"><div class="flow-canvas" id="flow-canvas">'
      + '<svg class="edge-layer" id="edge-layer" aria-hidden="true"></svg>'
      + '<div id="flow-body"></div>'
      + '<div class="flow-legend" aria-hidden="true"><span><i class="lg-solid"></i>交付流</span><span><i class="lg-dash"></i>裁决 / 返工 / 修复回路</span></div>'
      + '<div class="titleblock" id="flow-titleblock" aria-hidden="true"></div>'
    + '</div></div></div>';
}
async function fetchFlowDetail() {
  if (!curApp || !curRun || curRun.kind !== 'run' || flowFetching) return null;
  flowFetching = true;
  try {
    const j = await fetch('/api/flow-detail?app=' + encodeURIComponent(curApp.dir) + '&run=' + encodeURIComponent(curRun.runId)).then((x) => x.json());
    if (j.ok) { FLOW = j; return j; }
  } catch { /* 网络抖动静默 */ }
  finally { flowFetching = false; }   /* 无论成败都复位：成功路径曾卡死并发守卫，致画布永不渲染 */
  return null;
}
/* ── 全景视图：游戏本体（结构 / 玩法关系 / 数值美术 / 验收）——数据源=策划官 GDD（stages/plan/work/docs/gdd.md）── */
function gamePanoramaView(a) {
  if (!curRun || curRun.kind !== 'run') {
    return '<div class="panel"><div class="panel-cap"><span>游戏全景 · GAME</span><span class="mono">' + esc(a.dir) + '</span></div>'
      + '<div class="empty-sm"><b>尚无运行中的 Run</b>从任务列选择一条 Run，或发起一次</div></div>';
  }
  return '<div class="gm-wrap"><div class="panel" style="margin:0"><div class="panel-cap"><span>游戏全景 · GAME</span><span class="mono" id="gm-meta">读取中…</span></div>'
    + '<div id="gm-body"><div class="empty-sm"><b>策划官产出 GDD 后自动呈现</b>游戏结构 · 玩法关系 · 数值与美术清单</div></div></div></div>';
}
function gmSecs(gdd) {
  const secs = []; let cur = null;
  for (const raw of gdd.split(/\r?\n/)) {
    if (raw.startsWith('## ')) { cur = { title: raw.slice(3).trim(), li: [], txt: [] }; secs.push(cur); continue; }
    if (!raw.trim() || raw.startsWith('# ')) continue;
    if (cur) { if (raw.startsWith('- ')) cur.li.push(raw.slice(2).trim()); else cur.txt.push(raw.trim().replace(/^>\s?/, '')); }
  }
  return secs;
}
function gmCard(title, lines) {
  if (!lines || !lines.length) return '';
  return '<div class="gm-card"><div class="insp-k">' + esc(title) + '</div><ul>' + lines.map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul></div>';
}
function gamePanoramaHtml(gdd, st, struct) {
  const secs = gmSecs(gdd);
  /* 标题容错（2026-11-18）：AI 版 GDD 常带编号（「1. 一句话玩法」）——剥编号后按前缀匹配 */
  const norm = (t) => String(t).replace(/^\d+\s*[.、::]?\s*/, '').trim();
  const isOne = (t) => norm(t).startsWith('一句话');
  const isRules = (t) => norm(t).startsWith('玩法规则');
  const one = secs.find((x) => isOne(x.title));
  const rules = secs.find((x) => isRules(x.title));
  const rest = secs.filter((x) => !isOne(x.title) && !isRules(x.title));
  return '<div class="gm-docs">'
    + '<button type="button" class="btn btn-sm" data-doc="gdd">📄 GDD 需求文档</button>'
    + (struct ? '<button type="button" class="btn btn-sm" data-doc="structure">🧩 结构清单</button>' : '')
    + '</div>'
    + '<div class="gm-struct"><div class="insp-k">结构 · 单局生命周期（打开 game.html 即玩）</div>'
    + '<div class="gm-flow"><span class="gm-block">进入<small>打开即玩 · 零依赖</small></span><span class="gm-arrow">→</span>'
    + '<span class="gm-block main">游戏 · 主循环<small>输入 → 更新 → 渲染</small></span><span class="gm-arrow">→</span>'
    + '<span class="gm-block">结束<small>判负 / 重开</small></span></div></div>'
    + (struct ? gmLayersHtml(struct, st) : '')
    + '<div class="gm-grid">'
    + gmCard('一句话', one ? one.txt.concat(one.li) : [])
    + gmCard('玩法 · 实体与关系', rules ? rules.li.concat(rules.txt) : [])
    + rest.map((x) => gmCard(x.title, x.li.concat(x.txt))).join('')
    + '</div>';
}
/* 模块开发进度（2026-11-18 架构全景拍板）：不靠 AI 自报，从产线真实状态推导（八层泳道共享阶段灯） */
function moduleStateOf(st) {
  const code = (((st || {}).steps || {}).code || {}).state || 'pending';
  const pack = (((st || {}).steps || {}).pack || {}).state || 'pending';
  const acc = (((st || {}).steps || {}).accept || {}).state || 'pending';
  if (acc === 'done') return ['★', '已验收', 'ms-done', 4];
  if (pack === 'done') return ['◆', '已整合', 'ms-pack', 3];
  if (code === 'done') return ['●', '已实现', 'ms-code', 2];
  if (code === 'running') return ['◐', '开发中', 'ms-run', 1];
  return ['○', '已声明', 'ms-decl', 0];
}
/* 分层模块泳道图：八层从上到下，模块节点 + depends 虚线箭头（几何自算，SVG 直绘） */
function gmLayersHtml(struct, st) {
  const layers = (struct.layers || []).filter((l) => l && Array.isArray(l.modules) && l.modules.length);
  if (!layers.length) return '';
  const W = 150, GAP = 14, X0 = 14, LBLW = 88, ROWH = 60, RGAP = 14;
  const maxMods = Math.max(...layers.map((l) => l.modules.length));
  const width = X0 + LBLW + maxMods * (W + GAP) + 4;
  const height = layers.length * (ROWH + RGAP) + 18;
  const pos = {};
  layers.forEach((l, li) => l.modules.forEach((m, mi) => {
    pos[m.id] = { x: X0 + LBLW + mi * (W + GAP), y: 14 + li * (ROWH + RGAP), w: W, h: ROWH };
  }));
  const [lamp, lampLabel, lampCls, tier] = moduleStateOf(st);
  const total = layers.reduce((n, l) => n + l.modules.length, 0);
  const doneN = tier >= 2 ? total : 0;
  const nodes = [];
  layers.forEach((l, li) => {
    const y = 14 + li * (ROWH + RGAP);
    nodes.push('<div class="gm-layer-lb" style="left:' + X0 + 'px;top:' + (y + 8) + 'px;width:' + (LBLW - 12) + 'px">'
      + esc(l.name || l.id) + '<br><span class="mono">' + (tier >= 2 ? l.modules.length : 0) + '/' + l.modules.length + '</span></div>');
    l.modules.forEach((m) => {
      const p = pos[m.id];
      const deps = Array.isArray(m.depends) && m.depends.length ? '｜依赖: ' + m.depends.join(', ') : '';
      nodes.push('<div class="gm-mod ' + lampCls + '" title="' + esc((m.desc || '') + deps) + '" style="left:' + p.x + 'px;top:' + p.y + 'px;width:' + p.w + 'px;height:' + p.h + 'px">'
        + '<span class="fn-state ' + lampCls + '"><span class="dot"></span>' + lampLabel + '</span>'
        + '<span class="gm-mod-nm">' + esc(m.name || m.id) + '</span>'
        + (m.desc ? '<span class="gm-mod-ds">' + esc(m.desc) + '</span>' : '')
        + '</div>');
    });
  });
  let paths = '';
  for (const l of layers) for (const m of l.modules) for (const dep of (Array.isArray(m.depends) ? m.depends : [])) {
    const a = pos[m.id], b = pos[dep];
    if (!a || !b || a === b) continue;
    let d;
    if (a.y === b.y) {
      const y = a.y + a.h / 2;
      d = a.x < b.x ? 'M' + (a.x + a.w) + ' ' + y + ' H' + b.x : 'M' + a.x + ' ' + y + ' H' + (b.x + b.w);
    } else if (a.y > b.y) {
      const mid = (a.y + b.y + b.h) / 2;
      d = 'M' + (a.x + a.w / 2) + ' ' + a.y + ' V' + mid + ' H' + (b.x + b.w / 2) + ' V' + (b.y + b.h);
    } else {
      const mid = (a.y + a.h + b.y) / 2;
      d = 'M' + (a.x + a.w / 2) + ' ' + (a.y + a.h) + ' V' + mid + ' H' + (b.x + b.w / 2) + ' V' + b.y;
    }
    paths += '<path d="' + d + '" class="gm-edge"/>';
  }
  const svg = '<svg class="gm-edges" width="' + width + '" height="' + height + '" aria-hidden="true">'
    + '<defs><marker id="gm-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7z" fill="var(--border-2)"/></marker></defs>'
    + paths + '</svg>';
  return '<div class="insp-k" style="margin-top:12px">分层模块图 · 八层词表 · 总进度 <b class="mono">' + doneN + '/' + total + '</b> 模块 · 阶段 ' + lamp + ' ' + lampLabel + '</div>'
    + '<div class="gm-layers"><div class="gm-layers-inner" style="width:' + width + 'px;height:' + height + 'px">' + svg + nodes.join('') + '</div></div>';
}
async function wireGamePanorama() {
  if (!curRun || curRun.kind !== 'run') return;
  const d = await fetchFlowDetail();
  if (!d || curView !== '全景视图') return;
  const st = d.state || {};
  const meta = document.getElementById('gm-meta');
  if (meta) meta.textContent = [st.title, st.template, (st.params || {}).difficulty, (st.params || {}).theme].filter(Boolean).map(esc).join(' · ');
  const body = document.getElementById('gm-body');
  if (!body) return;
  let gdd = '';
  let struct = null;
  try {
    /* GDD 双布局：新=WorkSpace/docs/gdd.md（工作空间交付）；旧=stages/plan/work/docs/gdd.md */
    const gurl = (p) => '/api/run-file?app=' + encodeURIComponent(curApp.dir) + '&run=' + encodeURIComponent(curRun.runId)
      + '&p=' + encodeURIComponent(p);
    gdd = await fetch(gurl('WorkSpace/docs/gdd.md')).then((x) => (x.ok ? x.text() : ''));
    if (!gdd) gdd = await fetch(gurl('stages/plan/work/docs/gdd.md')).then((x) => (x.ok ? x.text() : ''));
    /* 结构清单（v1.0.6 架构全景）：code 交付第 5 件；非法/缺失 → struct=null 全景走 GDD 卡片降级形态 */
    const sTxt = await fetch(gurl('WorkSpace/docs/structure.json')).then((x) => (x.ok ? x.text() : ''));
    try { const j = JSON.parse(sTxt); if (j && Array.isArray(j.layers) && j.layers.length) struct = j; } catch { /* 缺/坏=降级 */ }
  } catch { /* 404=尚未产出 */ }
  if (curView !== '全景视图' || !body.isConnected) return;
  gmDocs = { gdd: { title: 'GDD · 需求文档', body: gdd ? mdLite(gdd) : '<p class="insp-tip">尚未产出。</p>' } };
  if (struct) gmDocs.structure = { title: '结构清单 · structure.json', body: '<pre class="doc-pre">' + esc(JSON.stringify(struct, null, 2)) + '</pre>' };
  body.innerHTML = gdd ? gamePanoramaHtml(gdd, st, struct)
    : '<div class="empty-sm"><b>策划官尚未产出 GDD</b>产出后本页自动呈现游戏结构</div>';
  body.querySelectorAll('[data-doc]').forEach((b) => {
    b.onclick = () => { const doc = gmDocs[b.dataset.doc]; if (doc) { inspDoc = doc; renderInsp(); } };
  });
}
function wireFlowView() {
  if (curView === '启动视图') { wireWizard(); return; }
  if (!curRun || curRun.kind !== 'run') return;
  fetchFlowDetail().then((d) => {
    if (!d) return;
    if (curView === '流程视图') renderFlowCanvas(d);
    else if (curView === '全景视图') wireGamePanorama();
    else if (curView === 'Bot 库') renderBotLib(d);
    else if (curView === '结果视图') renderResultView(d);
    if (inspTab === '节点') renderInsp();   /* 详情到位后补渲染（applyRun 时 renderInsp 先于本 fetch） */
  });
}
const STEP_STATE = { pending: ['等待', 's-pending'], ready: ['就绪', 's-ready'], running: ['执行中', 's-running'], retry: ['重试', 's-blocked'], blocked: ['阻塞', 's-blocked'], 'needs-human': ['待人工', 's-human'], done: ['完成', 's-done'], failed: ['失败', 's-failed'], skipped: ['未扩编', 's-cancelled'], cancelled: ['已取消', 's-cancelled'] };
function renderFlowCanvas(d) {
  const body = document.getElementById('flow-body');
  if (!body) return;
  wireFlowPan();
  const { flow, state, bindings } = d;
  const steps = flow.steps || [];
  const maxX = Math.max(...steps.map((s) => Number(s.x) + 196), ...((flow.lanes || []).map((l) => Number(l.x) + 196)));
  const maxY = Math.max(...steps.map((s) => Number(s.y))) + 150;
  const canvas = document.getElementById('flow-canvas');
  canvas.style.width = (maxX + 40) + 'px';
  canvas.style.height = (maxY + 40) + 'px';
  const botOf = (id) => (flow.bots || []).find((b) => b.id === id) || {};
  const eyebrows = (flow.lanes || []).map((l) => '<div class="stage-eyebrow" style="left:' + Number(l.x) + 'px;top:14px">' + esc(l.label) + '</div>').join('');
  const nodes = steps.map((s) => {
    const st = state.steps[s.id] || {};
    const [sl, sc] = STEP_STATE[st.state] || [st.state || 'pending', 's-pending'];
    const bot = botOf(s.bot);
    const isGate = s.mode === 'human';
    const cta = isGate && st.state === 'needs-human' ? '<div class="node-gate-cta"><button type="button" class="btn primary btn-sm" data-gate="' + esc(s.id) + '" style="width:100%;justify-content:center">🚩 去验收</button></div>' : '';
    return '<div class="fnode' + (flowNode === s.id ? ' is-selected' : '') + (isGate && st.state === 'needs-human' ? ' is-gate' : '') + '" data-node="' + esc(s.id) + '" style="left:' + Number(s.x) + 'px;top:' + Number(s.y) + 'px" role="button" tabindex="0">'
      + '<span class="fn-top"><span class="mode-tag' + (isGate ? ' human' : '') + '">' + esc(s.mode) + '</span>'
      + '<span class="fn-state ' + sc + '"><span class="dot"></span>' + sl + '</span></span>'
      + '<span class="fn-name" style="display:block">' + esc(s.name) + '</span>'
      + '<span class="fn-worker mono">' + esc((bot.avatar || '') + ' ' + bot.name + ' · ' + (st.engine || '')) + '</span>'
      + '<span class="fn-artifact mono">' + esc(st.artifact || s.out || '') + '</span>' + cta
      + '</div>';
  }).join('');
  body.innerHTML = eyebrows + nodes;
  document.getElementById('flow-titleblock').innerHTML =
    '<div class="k">图纸</div><div>' + esc(flow.id + ' v' + (flow.version || '')) + '</div>'
    + '<div class="k">RUN</div><div>' + esc(state.run_id) + '</div>'
    + '<div class="k">进度</div><div>' + (state.progress?.done ?? 0) + '/' + (state.progress?.total ?? 0) + '</div>';
  /* 运行头 */
  const meta = document.getElementById('flow-runmeta');
  if (meta) {
    const [sl, cls] = STATE[state.status] || [state.status, 'c-pending'];
    meta.innerHTML = '<span class="chip ' + cls + '"><span class="cdot"></span>' + sl + '<span class="code">' + esc(state.status) + '</span></span>'
      + '<span>进度 <b class="mono">' + (state.progress?.done ?? 0) + '/' + (state.progress?.total ?? 0) + '</b></span>'
      + '<span>验收轮 <b class="mono">' + (state.round || 1) + '</b></span>'
      + '<span>已用时 <b class="mono">' + fmtElapsed(state.started_at || state.created_at) + '</b></span>';
  }
  body.querySelectorAll('.fnode').forEach((el) => {
    el.onclick = (ev) => {
      if (ev.target.closest('[data-gate]')) return;
      flowNode = flowNode === el.dataset.node ? null : el.dataset.node;
      flowBot = null;
      renderFlowCanvas(FLOW);
      renderInsp();
    };
  });
  body.querySelectorAll('[data-gate]').forEach((el) => { el.onclick = () => openPlayground(); });
  buildEdges(d);   /* 同步绘制（offset 读强制布局）；rAF 在后台页会被节流致连线缺失 */
}
/* 画布鼠标拖动平移：按住任意处拖=移动图纸（含节点上起手）；位移>4px 判为拖动并吞掉本次点击，
   不影响节点单击选中 / 去验收按钮；滚动条拖动不劫持（命中区让位原生滚动） */
function wireFlowPan() {
  const wrap = document.querySelector('.flow-cvwrap');
  if (!wrap || wrap.dataset.panWired) return;
  wrap.dataset.panWired = '1';
  let sx = 0, sy = 0, sl = 0, st = 0, moved = false;
  wrap.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const r = wrap.getBoundingClientRect();
    if (e.clientX >= r.right - 14 && wrap.scrollHeight > wrap.clientHeight) return;   /* 纵向滚动条 */
    if (e.clientY >= r.bottom - 14 && wrap.scrollWidth > wrap.clientWidth) return;    /* 横向滚动条 */
    sx = e.clientX; sy = e.clientY; sl = wrap.scrollLeft; st = wrap.scrollTop; moved = false;
    wrap.classList.add('is-panning');
  });
  window.addEventListener('mousemove', (e) => {
    if (!wrap.classList.contains('is-panning')) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (moved) { wrap.scrollLeft = sl - dx; wrap.scrollTop = st - dy; }
  });
  window.addEventListener('mouseup', () => { wrap.classList.remove('is-panning'); });
  wrap.addEventListener('click', (e) => { if (moved) { moved = false; e.stopPropagation(); e.preventDefault(); } }, true);
}
function buildEdges(d) {
  const svg = document.getElementById('edge-layer');
  const canvas = document.getElementById('flow-canvas');
  if (!svg || !canvas) return;
  const geo = {};
  d.flow.steps.forEach((s) => {
    const el = canvas.querySelector('.fnode[data-node="' + s.id + '"]');
    if (el) geo[s.id] = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
  });
  const stOf = (id) => (d.state.steps[id] || {}).state;
  let out = '<defs>'
    + '<marker id="mk-def" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--border-2)"/></marker>'
    + '<marker id="mk-act" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--fg-2)"/></marker>'
    + '<marker id="mk-hum" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--st-human)"/></marker>'
    + '</defs>';
  for (const e of d.flow.edges || []) {
    const g1 = geo[e.a], g2 = geo[e.b];
    if (!g1 || !g2) continue;
    let cls = 'edge', dd = '';
    const src = stOf(e.a), tgt = stOf(e.b);
    if (src === 'done' && ['running', 'needs-human', 'retry', 'pending'].includes(tgt)) cls += tgt === 'needs-human' ? ' active human' : ' active';
    if (e.branch) cls += ' branch';
    const y1 = g1.y + g1.h / 2, y2 = g2.y + g2.h / 2;
    let loopCx = 0;
    if (e.kind === 'h') dd = 'M' + (g1.x + g1.w) + ' ' + y1 + ' L' + (g2.x - 2) + ' ' + y2;
    else if (e.kind === 'elbow') { const mx = Math.round((g1.x + g1.w + g2.x) / 2); dd = 'M' + (g1.x + g1.w) + ' ' + y1 + ' H' + mx + ' V' + y2 + ' H' + (g2.x - 2); }
    else if (e.kind === 'loop') { loopCx = g2.x + Math.round(g2.w / 2) + (Number(e.off) || 0); dd = 'M' + g1.x + ' ' + y1 + ' H' + loopCx + ' V' + (g2.y + g2.h + 3); }
    else continue;
    const mk = cls.includes('human') ? 'mk-hum' : (cls.includes('active') ? 'mk-act' : 'mk-def');
    out += '<path class="' + cls + '" d="' + dd + '" marker-end="url(#' + mk + ')"/>';
    /* 连线语义标签（v1.0.5）：驳回/通过/按工单重走/修复重跑——图例见左下角。
       回环线标签放各自竖直段中点（off 错开了落点，天然不重叠）；正交流放中点上侧 */
    if (e.label) {
      let lx, ly, anch = 'middle';
      if (e.kind === 'loop') { lx = loopCx + 7; ly = (y1 + g2.y + g2.h + 3) / 2; anch = 'start'; }
      else { lx = (g1.x + g1.w + g2.x) / 2; ly = (y1 + y2) / 2 - 7; }
      out += '<text class="edge-label" x="' + Math.round(lx) + '" y="' + Math.round(ly) + '" text-anchor="' + anch + '">' + esc(e.label) + '</text>';
    }
  }
  svg.setAttribute('width', canvas.offsetWidth);
  svg.setAttribute('height', canvas.offsetHeight);
  svg.innerHTML = out;
}
/* ── Bot 库：本 Run 的 bot 资源库（卡片 + 通信计数，点击看详情）── */
function botLibView(a) {
  if (!curRun || curRun.kind !== 'run') {
    return '<div class="flow-win"><div class="flow-winbody"><div class="panel"><div class="panel-cap"><span>Bot 库</span></div><div class="empty-sm"><b>选择一条 Run 后查看其编制</b></div></div></div></div>';
  }
  return '<div class="flow-win"><div class="flow-winbody"><div class="panel"><div class="panel-cap"><span>Bot 资源库 · ' + esc(curRun.runId) + '</span><span class="mono">bots/*.yaml</span></div>'
    + '<div class="bot-grid" id="bot-grid"><p class="insp-tip">读取编制…</p></div></div></div></div>';
}
function renderBotLib(d) {
  const grid = document.getElementById('bot-grid');
  if (!grid) return;
  grid.innerHTML = (d.bots || []).map((b) => {
    const jobs = (b.stats?.jobs) || 0, msgs = (b.stats?.msgs) || 0;
    return '<button type="button" class="bot-card' + (flowBot === b.id ? ' active' : '') + '" data-bot="' + esc(b.id) + '">'
      + '<span class="bot-av">' + esc(b.avatar || '🤖') + '</span>'
      + '<span class="bot-nm"><b>' + esc(b.name) + '</b><i>' + esc(b.role || '') + '</i></span>'
      + '<span class="bot-tags"><i class="bk-' + esc(b.kind) + '">' + esc(b.kind) + '</i><span class="mono">' + esc(b.engine) + '</span></span>'
      + '<span class="bot-stats mono">任务 ' + jobs + ' · 通信 ' + msgs + '</span>'
      + '</button>';
  }).join('') || '<p class="insp-tip">无编制数据</p>';
  grid.querySelectorAll('[data-bot]').forEach((el) => {
    el.onclick = () => { flowBot = flowBot === el.dataset.bot ? null : el.dataset.bot; flowNode = null; renderBotLib(FLOW); renderInsp(); };
  });
}
/* ── 结果视图：产物清单 + 报告 + 验收历史 ── */
function renderResultView(d) {
  const panel = document.getElementById('run-result-panel');
  const rev = document.getElementById('run-reviews');
  if (!panel) return;
  const fileURL = (name) => '/api/inbox-file?p=' + encodeURIComponent(curRun.dir + '/' + name);
  const disp = (n) => n.replace(/^WorkSpace\//, '');   /* 新布局产物带 WorkSpace/ 前缀：链接用真名，显示剥壳 */
  const acts = (name) => {
    if (name.endsWith('.html')) return '<a class="btn btn-sm" href="' + fileURL(name) + '" target="_blank" rel="noreferrer">▶ 试玩</a>';
    if (name.endsWith('.zip')) return '<a class="btn btn-sm" href="' + fileURL(name) + '&dl=1">下载</a>';
    return '<a class="btn btn-sm" href="' + fileURL(name) + '" target="_blank" rel="noreferrer">查看</a>';
  };
  const list = (d.artifacts || []).filter((x) => !disp(x.name).startsWith('output/build/') && !disp(x.name).startsWith('output/final/'));
  panel.innerHTML = '<div class="panel-cap"><span>产物 · ' + esc(d.state.run_id) + '</span><span class="mono">' + (d.artifacts || []).length + ' 文件</span>'
    + ((curRun && curRun.runId === d.state.run_id) ? '<button type="button" class="btn btn-sm" onclick="openResources()" title="资源台：打包进游戏的运行时资源 + 资源对象 + 对象表（拾取名字可改）">🗄 资源台</button>' : '') + '</div>'
    + (list.length ? '<table class="eng-table"><tr><th>文件</th><th>大小</th><th></th></tr>'
      + list.map((x) => '<tr><td class="mono">' + esc(disp(x.name)) + '</td><td class="mono">' + fmtKB(x.bytes) + '</td><td style="text-align:right">' + acts(x.name) + '</td></tr>').join('') + '</table>'
      : '<div class="empty-sm"><b>尚未产出</b>整线进行到整合打包后，这里出现可试玩的 game.html</div>');
  if (rev) {
    rev.innerHTML = (d.reviews || []).length
      ? d.reviews.map((r) => '<div class="rev-row"><span class="chip ' + (r.verdict === 'accept' ? 'c-done' : 'c-failed') + '"><span class="cdot"></span>' + (r.verdict === 'accept' ? '通过' : '驳回') + '</span>'
        + '<span class="mono">第 ' + r.round + ' 轮</span><span>' + esc(r.reason ? '驳回原因：' + r.reason : '验收通过，发布归档') + '</span><span class="time mono">' + fmtTime(new Date(r.at).getTime()) + '</span></div>').join('')
      : '<p class="insp-tip">尚无验收记录。</p>';
  }
}
/* ── 人工验收 = 调改台（2026-11-20 厂长拍板：验收闸直开调改台，试玩走独立窗口，验收弹窗/打包报告退役）── */
let pgStage = null;
function closePlayground() {
  if (!pgStage) return;
  pgStage.classList.remove('open');
  const m = pgStage;
  pgStage = null;
  if (m._pgremove) m._pgremove();
  setTimeout(() => m.remove(), 170);
}
function openPlayground() {
  closePlayground();
  if (!curRun || curRun.kind !== 'run') return;
  /* 产物前缀双布局（新=WorkSpace/output，旧=output）——服务端 listRuns/flowDetail 给 outPrefix（2026-11-17 修验收 404） */
  const outBase = curRun.dir + '/' + (curRun.outPrefix || 'output');
  const gameURL = '/api/inbox-file?p=' + encodeURIComponent(outBase + '/game.html');
  const m = document.createElement('div');
  m.className = 'pg-overlay';
  m.innerHTML = '<div class="pg-panel" role="dialog" aria-modal="true" aria-label="调改台">'
    + '<div class="pg-head">'
      + '<div class="modal-tt"><div class="modal-name">🎛 调改台 · ' + esc(curRun.runId) + '</div>'
        + '<div class="modal-sub">' + esc(curRun.title || '') + ' · 验收即调改：场景树直改即时生效 · 聊天下单 AI 改并重打包</div></div>'
      + '<div class="pg-headacts">'
        + '<select id="pg-cp" class="pg-cpsel" title="回滚点（每次修改前自动存档）"><option value="">回滚点…</option></select>'
        + '<button type="button" class="btn btn-sm" id="pg-summary" title="开发总结师（v1.2.0）：先自动刷新事实单（零 AI），再让 AI 按五节模板写这一单的开发总结，存进 Develop/Experience/minigame-develop-flow/<Run>/总结.md">📝 写总结</button>'
        + '<button type="button" class="btn btn-sm" id="pg-res" title="资源台：这一局游戏打包进去的运行时资源 + 游戏里的对象表（拾取名字可改）">🗄 资源台</button>'
        + '<button type="button" class="btn btn-sm" id="pg-play" title="独立窗口沉浸试玩，关掉即回">🎮 试玩</button>'
        + '<button type="button" class="btn btn-sm primary" id="pg-accept">✅ 验收通过</button>'
        + '<button type="button" class="btn btn-sm" id="pg-reject">🔁 驳回</button>'
        + '<button type="button" class="btn btn-sm" id="pg-exit">✕ 退出</button>'
      + '</div>'
    + '</div>'
    + '<div class="pg-body">'
      + '<div class="pg-chat">'
        + '<div id="pg-msgs" class="pg-msgs"></div>'
        + '<div id="pg-chips" class="pg-chips"></div>'
        + '<div class="pg-inputrow"><textarea id="pg-input" rows="2" placeholder="对 AI 说怎么改…（选中的元素会随消息附带）"></textarea>'
          + '<button type="button" class="btn primary" id="pg-send">发送</button></div>'
      + '</div>'
      + '<div class="pg-game">'
        + '<div class="pg-toolbar">'
          + '<button type="button" class="btn btn-sm" id="pg-pause" title="停掉 gameloop（画面定格，方便编辑找问题）">⏸ 暂停</button>'
          + '<button type="button" class="btn btn-sm" id="pg-snap" title="截当前画面（原尺寸）发给 AI 看——输入框有话就带着帧一起发，没话就让 AI 对照 GDD 画风标准先评价">📸 截当前帧</button>'
          + '<span class="pg-toolbar-cap">game 运行</span>'
          + '<span class="pg-hookdot" id="pg-hookstate" title="连接中…"></span>'
        + '</div>'
        + '<iframe id="pg-frame" class="pg-frame" src="about:blank" title="game 运行"></iframe>'
        + '<div class="pg-ledger"><div class="insp-k">📋 改动账<span class="pg-ledger-hint">未保存热改在开工确认时统一询问</span></div><div id="pg-ledlist" class="pg-ledlist"></div></div>'
        + '<div class="pg-ledger" id="pg-objs" style="display:none"><div class="insp-k">🗂 资源对象<span class="pg-ledger-hint">点一件=选中，发消息时附它的档案 · 三级链：参考 › 改进 › 代码生成</span><button type="button" class="linklike" id="pg-stash-all" style="margin-left:auto" title="把全部资源对象拷进经验库的回存候选（经验库/<Run>/回存候选/）——只是候选包，还没入库；入库另走资源库的 [入库处理]">📦 全部存回候选</button></div><div id="pg-objlist" class="pg-objlist"></div></div>'
      + '</div>'

    + '</div>'
  + '</div>';
  document.body.appendChild(m);
  pgStage = m;
  requestAnimationFrame(() => m.classList.add('open'));
  wirePlayground(m, gameURL);
}

/* ── 资源台（2026-11-23 厂长拍板「游戏运行时的资源库需要专门的页面」）：一局游戏的三张账 ──
   ① 运行时资源：打包进游戏的每一份资源（路径 / 类型 / 体积 / 进包方式）——这才是玩家真正加载到的东西；
      2026-11-23 实录：清单贴图从未进包，画面一直是素纸兜底，就是因为没人看这张账。
   ② 资源对象：WorkSpace/assets/<对象名>/ 的三级链（参考 › 改进 › 代码生成；当前生效哪一级、取自哪张卡）。
   ③ 对象表：游戏里「这一类」的对象 + 各辅助系统的链接（拾取名字可改、可否拾取、对应资源对象 / 素材卡）。
   数据全走接口：/api/playground-resources · /api/playground-resthumb · /api/playground-assets · /api/playground-ext ── */
let rsStage = null;
function closeResources() {
  if (!rsStage) return;
  const m = rsStage;
  rsStage = null;
  const rb = m.querySelector('#rs-body'); if (rb) rb.dispatchEvent(new CustomEvent('rs-close'));   /* 工作台收尾 */
  m.classList.remove('open');
  document.removeEventListener('keydown', rsKey, true);
  setTimeout(() => m.remove(), 170);
}
const rsKey = (e) => { if (e.key === 'Escape') closeResources(); };
function openResources() {
  closeResources();
  if (!curRun || curRun.kind !== 'run') return;
  const m = document.createElement('div');
  m.className = 'pg-overlay rs-overlay';
  m.innerHTML = '<div class="pg-panel rs-panel" role="dialog" aria-modal="true" aria-label="资源台">'
    + '<div class="pg-head">'
      + '<div class="modal-tt"><div class="modal-name">🗄 资源台 · ' + esc(curRun.runId) + '</div>'
        + '<div class="modal-sub">' + esc(curRun.title || '') + ' · 这一局游戏用到的资源：打包进去的运行时资源 / 资源对象 / 游戏里的对象表</div></div>'
      + '<div class="pg-headacts"><button type="button" class="btn btn-sm" id="rs-refresh">↻ 刷新</button><button type="button" class="btn btn-sm" id="rs-exit">✕ 关闭</button></div>'
    + '</div>'
    + '<div class="rs-head2" id="rs-tabs"></div>'
    + '<div class="rs-body" id="rs-body"></div>'
  + '</div>';
  document.body.appendChild(m);
  rsStage = m;
  requestAnimationFrame(() => m.classList.add('open'));
  document.addEventListener('keydown', rsKey, true);
  const $ = (id) => m.querySelector('#' + id);
  const API = (ep) => ep + '?app=' + encodeURIComponent(curApp.dir) + '&run=' + encodeURIComponent(curRun.runId);
  const get = (ep) => fetch(API(ep)).then((x) => x.json());
  const post = (ep, body) => fetch(API(ep), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ app: curApp.dir, run: curRun.runId }, body)) }).then((x) => x.json());
  const MIME_ZH = { 'image/png': '贴图 PNG', 'image/jpeg': '贴图 JPEG', 'image/webp': '贴图 WebP', 'image/gif': '贴图 GIF', 'model/gltf-binary': '模型 GLB', 'application/json': '清单 JSON' };
  const fmtMB = (b) => b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : (b / 1024).toFixed(1) + ' KB';
  const TABS = [['run', '运行时资源'], ['objs', '资源对象'], ['kinds', '对象表']];
  /* 资源对象工作台的环境（v1.2.2）：接口封装 + 跨页签切换保留的工作台状态 */
  const env = { app: curApp.dir, run: curRun.runId, get, post, rf: (p) => API('/api/run-file') + '&p=' + encodeURIComponent(p), WB: null };
  let cur = 'run';
  const RENDER = {
    async run(body) {
      const j = await get('/api/playground-resources');
      if (!j.ok) throw new Error(j.error);
      const isImg = (r) => String(r.mime || '').startsWith('image/');
      const list = (j.list || []).slice().sort((a, b) => (isImg(a) === isImg(b) ? b.bytes - a.bytes : (isImg(a) ? -1 : 1)));
      const total = list.reduce((s, r) => s + r.bytes, 0), nTab = list.filter((r) => r.mode === 'table').length;
      body.innerHTML = '<div class="rs-sum">共 ' + list.length + ' 项 · ' + fmtMB(total) + ' · 贴图 ' + list.filter(isImg).length + ' 张 · 运行时按路径取用 ' + nTab + ' 项 · 代码里写死引用 ' + (list.length - nTab) + ' 项'
        + (j.manifest ? '' : ' · <span title="这一包是旧版打包器出的，没有资源清单，只列出寻址表里的资源">旧版打包，清单不全</span>') + '</div>'
        + (list.length ? '<div class="rs-grid">' + list.map((r) => '<div class="rs-card">' + (isImg(r)
          ? '<img class="rs-th" loading="lazy" alt="" src="' + API('/api/playground-resthumb') + '&p=' + encodeURIComponent(r.path) + '">'
          : '<div class="rs-th icon">' + (r.mime === 'model/gltf-binary' ? '🧊' : '📄') + '</div>')
          + '<div class="rs-kv"><b>' + esc(r.path) + '</b><span>' + esc(MIME_ZH[r.mime] || r.mime) + ' · ' + fmtMB(r.bytes) + '</span><br><span>' + (r.mode === 'table' ? '运行时按路径取用' : '代码里写死引用') + '</span></div></div>').join('') + '</div>'
        : '<p class="insp-tip">没有读到运行时资源——这一包可能不是新打包器出的。</p>');
    },
    async objs(body) {
      const j = await get('/api/playground-assets');
      if (!j.ok) throw new Error(j.error);
      const os = j.objects || [];
      if (!os.length) { body.classList.remove('wb'); body.innerHTML = '<p class="insp-tip">这一局没有资源对象文件夹。老 Run 的散件资源在「运行时资源」里看。</p>'; return; }
      body.innerHTML = '<div class="rs-wb">'   /* 四栏：左 清单｜中 渲染｜右 用料｜最右 AI */
        + '<aside class="wb-col wb-list" id="wb-list"></aside>'
        + '<section class="wb-col wb-view"><div class="wb-view-h" id="wb-vh"></div><div class="wb-stage" id="wb-stage"><img id="wb-img" alt="" hidden><div class="wb-err" id="wb-err" hidden></div></div></section>'
        + '<section class="wb-col wb-mat"><div class="wb-sec-h">用料账</div><div class="wb-mat-body" id="wb-mat"></div>'
        + '<div class="wb-viewer" id="wb-viewer" hidden><div class="wb-viewer-h"><span class="mono" id="wb-vp"></span><button type="button" class="linklike" id="wb-vx">✕</button></div><div id="wb-vc"></div></div></section>'
        + '<section class="wb-col wb-ai"><div class="wb-sec-h">AI 改这件<b id="wb-ai-obj"></b></div><div class="pg-msgs wb-msgs" id="wb-msgs"></div>'
        + '<div class="pg-inputrow"><textarea id="wb-input" rows="2" placeholder="说怎么改这件（⌘/Ctrl+Enter 发送）· AI 先出理解单，你确认后才动文件"></textarea><button type="button" class="btn primary" id="wb-send">发送</button></div></section>'
        + '</div>';
      rsWorkbench(body.querySelector('.rs-wb'), env, os, !!j.v2);   /* v2=后端已支持资源对象修改单（控制台重启后才有） */
    },
    async kinds(body) {
      const j = await get('/api/playground-ext');
      if (!j.ok) throw new Error(j.error);
      const rows = Object.entries(j.table || {}).sort((a, b) => ((b[1]._meta || {}).hits || 0) - ((a[1]._meta || {}).hits || 0));
      body.innerHTML = '<div class="rs-sum">对象 ' + rows.length + ' 类 · 拾取名字留空=用自动名；改名对这一类的所有对象生效，下次拾取就用新名。'
        + '在调改台里暂停并点画面，新见到的对象会自动补进来。</div>'
        + (rows.length ? '<div class="rs-obj rs-obj-head"><span>对象键</span><span>拾取名字</span><span>资源对象</span><span>取自素材卡</span><span>可拾取</span><span>出现</span></div>'
          + rows.map(([kind, rec]) => { const p = rec.pick || {}, r = rec.res || {}, mt = rec._meta || {};
            return '<div class="rs-obj" data-kind="' + esc(kind) + '"><span class="mono" title="' + esc((mt.autoName ? '自动名：' + mt.autoName : '') + (mt.type ? ' · ' + mt.type : '')) + '">' + esc(kind) + '</span>'
              + '<input type="text" data-f="pick.name" placeholder="' + esc(mt.autoName || '') + '" value="' + esc(p.name || '') + '">'
              + '<input type="text" data-f="res.object" placeholder="—" value="' + esc(r.object || '') + '">'
              + '<input type="text" data-f="res.card" placeholder="—" value="' + esc(r.card || '') + '">'
              + '<input type="checkbox" data-f="pick.off"' + (p.off ? '' : 'checked') + '><span class="mono">' + (mt.hits || 0) + '</span></div>'; }).join('')
          : '<p class="insp-tip">对象表还是空的。在调改台里暂停并点几下画面，游戏里的对象就会出现在这里。</p>');
      body.querySelectorAll('.rs-obj[data-kind]').forEach((row) => {
        row.querySelectorAll('[data-f]').forEach((inp) => {
          inp.onchange = () => {   /* 改完全部走扩展表接口；空值=删该字段（回到自动） */
            const parts = inp.dataset.f.split('.'), patch = {};
            patch[parts[1]] = inp.type === 'checkbox' ? inp.checked : (inp.value.trim() || null);
            post('/api/playground-ext', { kind: row.dataset.kind, system: parts[0], patch }).then((jj) => { if (!(jj && jj.ok)) hintbar('没存上：' + ((jj && jj.error) || '网络异常')); });
          };
        });
      });
    },
  };
  const render = async () => {
    $('rs-tabs').innerHTML = TABS.map(([id, nm]) => '<button type="button" class="rs-tab' + (id === cur ? ' on' : '') + '" data-t="' + id + '">' + nm + '</button>').join('');
    $('rs-tabs').querySelectorAll('.rs-tab').forEach((b) => { b.onclick = () => { cur = b.dataset.t; render(); }; });
    $('rs-body').dispatchEvent(new CustomEvent('rs-close'));   /* 旧工作台收尾（停掉后台检查、销毁小窗口） */
    $('rs-body').classList.toggle('wb', cur === 'objs');
    $('rs-body').innerHTML = '<p class="insp-tip">读取中…</p>';
    try { await RENDER[cur]($('rs-body')); } catch (e) { $('rs-body').innerHTML = '<p class="insp-tip">读取失败：' + esc((e && e.message) || e) + '</p>'; }
  };
  $('rs-refresh').onclick = render;
  $('rs-exit').onclick = closeResources;
  render();
}

/* ══ 资源对象工作台（v1.2.2 · 2026-11-23 厂长定调）：资源台「资源对象」页签 = 四栏
   左 成型物品（按类分组）｜中 渲染效果（资源台自己按统一约定画 / 嵌自带预览页）｜右 用料账（档案要点 + 各级文件，点开看内容）｜最右 AI（调改台同一条确认环，选中哪件就带哪件的档案）。
   不加后端接口：对象清单走 /api/playground-assets，文件内容走 /api/run-file，截帧走 /api/playground-frame，理解单/改单走调改台同两个端点。
   中间窗口和左栏缩略图共用一个「画图壳」（独立小窗口里加载一件对象）——判据与产线的对象入口闸一致：空参数调用 draw，三种摆位 × 两个时刻 × 白底黑底，取最看得清的一种 ── */
const RS_POSES = [{ w: 320, h: 320, sc: 2 }, { w: 320, h: 320, sc: 1 }, { w: 640, h: 360, sc: 1, full: 1 }];
const RS_SHELL = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:transparent}canvas{display:block;width:100%;height:100%}</style><canvas id="c"></canvas><script>'
  + '(function () {'
  + 'var Q = JSON.parse(window.name || "{}"), cv = document.getElementById("c"), x = cv.getContext("2d");'
  + 'var M = null, pose = null, st = { bg: "#efe0c2", zoom: 1, paused: false }, raf = 0, last = 0, acc = 0, dead = false, live = false;'
  + 'var POSES = ' + JSON.stringify(RS_POSES) + ';'
  + 'var send = function (o) { parent.postMessage(Object.assign({ rs: 1, id: Q.id }, o), "*"); };'
  + 'function load(file, cb) { fetch(file, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("读不到脚本（HTTP " + r.status + "）"); return r.text(); })'
  + '.then(function (txt) { var err = ""; try { (0, eval)(txt); } catch (e) { err = String(e && e.message || e); } M = window.__DRAW__; if (!M || typeof M.draw !== "function") return cb(err || "没有 __DRAW__.draw 入口"); cb(""); })'
  + '.catch(function (e) { cb(String(e && e.message || e)); }); }'
  + 'function body(p, t, W, H, g) { g.save();'
  + 'if (p.full) { g.translate(W / 2, H / 2); g.scale(W / 640, H / 360); g.translate(-320, -180); } else { var k = p.sc * Math.min(W, H) / 320; g.translate(W / 2, H * 0.6); g.scale(k, k); }'
  + 'M.draw(g, 0, 0, t, {}); g.restore(); }'
  + 'function paint(p, t, bg, W, H, g) { if (!g) { var c = document.createElement("canvas"); c.width = W; c.height = H; g = c.getContext("2d"); }'
  + 'g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = bg; g.fillRect(0, 0, W, H); body(p, t, W, H, g); return g.canvas; }'
  + 'function ink(c, bg) { var d; try { d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; } catch (e) { return 0; }'
  + 'var b = bg === "#ffffff" ? 255 : 0, k = 0, n = 0; for (var i = 0; i < d.length; i += 16) { n++; if (Math.abs(d[i] - b) + Math.abs(d[i + 1] - b) + Math.abs(d[i + 2] - b) > 60) k++; } return k / n * 100; }'
  + 'function probe() { load(Q.base + "&p=" + encodeURIComponent("WorkSpace/" + Q.file), function (err) {'
  + 'if (err) return send({ kind: "probed", ok: false, err: err });'
  + 'var best = null, first = "";'
  + '[0.13, 0.62].forEach(function (t) { POSES.forEach(function (p) { ["#ffffff", "#000000"].forEach(function (bg) { var c, e = "";'
  + 'try { c = paint(p, t, bg, p.full ? 640 : 320, p.full ? 360 : 320); } catch (y) { e = String(y && y.message || y).slice(0, 200); if (!first) first = e; return; }'
  + 'var v = ink(c, bg); if (!best || v > best.ink) best = { pose: p, ink: v, t: t }; }); }); });'
  + 'var ok = !!best && best.ink >= 0.5, thumb = "";'
  + 'if (best) { try { thumb = paint(best.pose, 0.13, "#efe0c2", 128, 128).toDataURL("image/png"); } catch (y) { /* 截不了图不碍事 */ } }'
  + 'send({ kind: "probed", ok: ok, ink: best ? Math.round(best.ink * 100) / 100 : 0, err: ok ? "" : (first || "空参数调用没画出东西"), pose: best ? best.pose : null, thumb: thumb }); }); }'
  + 'function frame(now) { raf = 0; if (!M || !pose || dead) return; if (!last) last = now; var dt = Math.min(0.1, (now - last) / 1000); last = now; if (!st.paused) acc += dt;'
  + 'var W = Math.max(1, Math.round(cv.clientWidth * (window.devicePixelRatio || 1))), H = Math.max(1, Math.round(cv.clientHeight * (window.devicePixelRatio || 1)));'
  + 'if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }'
  + 'try { x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = st.bg; x.fillRect(0, 0, W, H); x.save();'
  + 'if (st.zoom !== 1) { x.translate(W / 2, H / 2); x.scale(st.zoom, st.zoom); x.translate(-W / 2, -H / 2); }'
  + 'body(pose, 0.13 + acc, W, H, x); x.restore(); } catch (y) { dead = true; return send({ kind: "failed", err: String(y && y.message || y) }); }'
  + 'if (!live) { live = true; send({ kind: "live" }); }'
  + 'raf = requestAnimationFrame(frame); }'
  + 'function run() { if (!raf && !dead) { last = 0; raf = requestAnimationFrame(frame); } }'
  + 'window.addEventListener("message", function (e) { if (!e.data || e.data.rs !== 1) return; var d = e.data;'
  + 'if (d.cmd === "probe") probe();'
  + 'else if (d.cmd === "play") { pose = d.pose; st.bg = d.bg || st.bg; st.zoom = d.zoom || 1; st.paused = !!d.paused; acc = 0; dead = false; live = false;'
  + 'load(Q.base + "&p=" + encodeURIComponent("WorkSpace/" + Q.file), function (err) { if (err) { dead = true; return send({ kind: "failed", err: err }); } run(); }); }'
  + 'else if (d.cmd === "set") { if (d.bg) st.bg = d.bg; if (d.zoom) st.zoom = d.zoom; if (d.paused != null) st.paused = d.paused; run(); }'
  + 'else if (d.cmd === "snap") { try { send({ kind: "snap", png: cv.toDataURL("image/png") }); } catch (y) { send({ kind: "snap", png: "" }); } } });'
  + 'window.addEventListener("resize", run);'
  + 'send({ kind: "ready" });'
  + '})();</script>';

/* 开一个画图壳：file=生效脚本相对 WorkSpace 的路径（如 assets/x/out/draw.js）；onMsg 收它回的消息；warm=后台验一件用（屏外） */
function rsShell(mount, env, file, onMsg, warm) {
  const id = 's' + (++rsShell.seq);
  const el = document.createElement('iframe');
  el.className = 'wb-frame' + (warm ? ' warm' : '');
  el.setAttribute('title', warm ? '' : '对象渲染效果');
  el.name = JSON.stringify({ id, base: env.rf('').replace(/&p=$/, ''), file });
  el.srcdoc = RS_SHELL;
  const h = (e) => { const d = e.data || {}; if (e.origin !== location.origin || !d || d.rs !== 1 || d.id !== id) return; onMsg(d); };
  window.addEventListener('message', h);
  mount.appendChild(el);
  let dead = false;
  return { id, el, send: (o) => { if (!dead) { try { el.contentWindow.postMessage(Object.assign({ rs: 1 }, o), '*'); } catch (err) { /* 已销毁 */ } } },
    kill: () => { dead = true; window.removeEventListener('message', h); el.remove(); } };
}
rsShell.seq = 0;

/* 把一页 HTML 里引用的本地脚本/样式内联进来（外链不动）——预览页靠相对路径找上级目录的库，这里没有目录级地址，只能内联后喂给小窗口 */
async function rsInlinePage(env, rel, depth) {
  const txt = await (await fetch(env.rf(rel), { cache: 'no-store' })).text();
  if ((depth || 0) > 2) return txt;
  const base = 'http://x/' + rel;
  const local = (u) => decodeURIComponent(new URL(u, base).pathname.slice(1));
  const grab = async (u) => (await fetch(env.rf(local(u)), { cache: 'no-store' })).text();
  const sub = async (s, re, fn) => { const ms = [...s.matchAll(re)]; const rs = await Promise.all(ms.map((m) => fn(...m).catch(() => m[0]))); return s.replace(re, () => rs.shift()); };
  let out = await sub(txt, /<script\b[^>]*?\ssrc="([^"]+)"[^>]*>\s*<\/script>/gi, async (m, src) => /^(https?:)?\/\/|^data:/.test(src) ? m : '<script>\n' + (await grab(src)).replace(/<\/script>/gi, '<\\/script>') + '\n</script>');
  out = await sub(out, /<link\b[^>]*?\shref="([^"]+)"[^>]*>/gi, async (m, href) => /^(https?:)?\/\/|^data:/.test(href) ? m : '<style>\n' + (await grab(href)) + '\n</style>');
  out = await sub(out, /(<img\b[^>]*?\ssrc=")([^"]+)(")/gi, async (m, a, src, c) => /^(https?:)?\/\/|^data:/.test(src) ? m : a + env.rf(local(src)) + c);
  return out;
}

/* 左栏分组：先看档案「槽位」的第一个词，认不出再看全文，还认不出归「其他」 */
const RS_GROUPS = [['角色', /角色|人物|玩家|主角|敌人|hero|player|enemy|npc/i], ['场景', /背景|场景|地形|材质|纹理|环境|天空|地面|\bbg|tile|world|background|terrain/i],
  ['道具', /障碍|道具|物品|图标|收集|信件|箱|prop|item|obstacle|icon|pickup/i], ['特效', /特效|粒子|闪|碎|节拍|光|\bfx|effect|particle|flash|fold/i],
  ['界面', /\bui|界面|hud|面板|标题|按钮|字体|卡|panel|card/i], ['音效', /音|声|乐|audio|sound|music/i]];
function rsGroupOf(o) {
  const words = [o.meta && o.meta.slot, o.meta && o.meta.kind].map((v) => String(v || '')).filter(Boolean);
  for (const w of words) { const hit = RS_GROUPS.find((g) => g[1].test(w.split(/[·/（(\s]/)[0])); if (hit) return hit[0]; }
  const hit = RS_GROUPS.find((g) => g[1].test(words.concat(o.name).join(' ')));
  return hit ? hit[0] : '其他';
}
const rsIsImg = (o) => /\.(png|jpe?g|webp|gif)$/i.test(o.active || '');
const rsIsCode = (o) => /\.(js|mjs)$/i.test(o.active || '');
const rsFile = (o) => 'assets/' + o.name + '/' + (o.active || '');   /* 生效文件相对 WorkSpace（接口给的是相对对象夹） */

/* ── 工作台本体：root=.rs-wb（四栏骨架已由页签渲染放好）；objs=接口返回的资源对象数组；WB=跨页签切换保留的状态 ── */
function rsWorkbench(root, env, objs, canEdit) {
  const WB = env.WB || (env.WB = { probes: {}, sel: null, auto: true, mode: 'draw', view: { bg: '#efe0c2', zoom: 1, paused: false } });
  WB.objs = objs;
  if (!WB.sel || !objs.some((o) => o.name === WB.sel)) WB.sel = (objs.find((o) => WB.probes[o.name] && WB.probes[o.name].ok) || objs[0] || {}).name || null;
  const q = (id) => root.querySelector('#' + id);
  const list = q('wb-list'), vh = q('wb-vh'), stage = q('wb-stage'), stageImg = q('wb-img'), errEl = q('wb-err'), mat = q('wb-mat'), viewer = q('wb-viewer'), vp = q('wb-vp'), vc = q('wb-vc');
  const cur = () => objs.find((o) => o.name === WB.sel) || null;
  let viewShell = null, pageFrame = null, pendShow = 0, chat = null, viewLive = null;
  /* 中间窗口画好第一帧（最多等 4 秒）——改完重画后要等它才截得到「改后」 */
  const viewReady = () => Promise.race([viewLive || Promise.resolve(), new Promise((r) => setTimeout(r, 4000))]);

  /* 左栏 */
  const item = (o) => {
    const p = WB.probes[o.name] || {}, m = o.meta || {};
    const bad = p.ok === false, thumb = p.thumb || (o.thumbs && o.thumbs.out) || '';
    return '<div class="wb-item' + (WB.sel === o.name ? ' on' : '') + (bad ? ' bad' : '') + '" data-name="' + esc(o.name) + '" title="' + esc(o.name + (p.err ? ' · ' + p.err : '')) + '">'
      + (thumb ? '<img alt="" src="' + thumb + '">' : '<span class="wb-noimg">' + (bad ? '✗' : '') + '</span>')
      + '<div><b>' + esc(m.name || o.name) + '</b><span>' + esc([m.entry, m.source, m.active ? '用 ' + m.active + ' 级' : ''].filter(Boolean).join(' · ')) + '</span></div></div>';
  };
  const renderList = () => {
    const groups = {};
    for (const o of objs) (groups[rsGroupOf(o)] = groups[rsGroupOf(o)] || []).push(o);
    const order = RS_GROUPS.map((g) => g[0]).concat('其他');
    const seen = objs.filter((o) => WB.probes[o.name]).length, bad = objs.filter((o) => WB.probes[o.name] && WB.probes[o.name].ok === false).length;
    list.innerHTML = '<div class="wb-list-h"><span>成型物品 ' + objs.length + ' 件</span><span>' + (seen < objs.length ? '检查中 ' + seen + '/' + objs.length : '都检查过了') + (bad ? ' · <b class="wb-bad-t">' + bad + ' 件画不出</b>' : '') + '</span></div>'
      + Object.keys(groups).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((g) => '<div class="wb-group"><div class="wb-group-h">' + esc(g) + '<i>' + groups[g].length + '</i></div>' + groups[g].map(item).join('') + '</div>').join('');
    list.querySelectorAll('.wb-item[data-name]').forEach((el) => { el.onclick = () => select(el.dataset.name); });
  };

  /* 右栏：用料账 */
  const openFile = async (rel, btn) => {
    mat.querySelectorAll('.wb-file.on').forEach((b) => b.classList.remove('on'));
    btn.classList.add('on');
    viewer.hidden = false; vp.textContent = rel;
    if (/\.(png|jpe?g|webp|gif|svg)$/i.test(rel)) { vc.innerHTML = '<img alt="" src="' + env.rf('WorkSpace/assets/' + rel) + '">'; return; }
    if (/\.(glb|gltf|bin|wasm|mp3|wav|ogg|ttf|woff2?)$/i.test(rel)) { vc.innerHTML = '<pre>二进制文件，这里只列出不展开。</pre>'; return; }
    try {
      const lines = (await (await fetch(env.rf('WorkSpace/assets/' + rel), { cache: 'no-store' })).text()).split('\n');
      vc.innerHTML = '<pre>' + esc(lines.slice(0, 300).join('\n')) + '</pre>' + (lines.length > 300 ? '<div class="wb-more">只显示前 300 行（共 ' + lines.length + ' 行）</div>' : '');
    } catch (e) { vc.textContent = '读不到：' + (e.message || e); }
  };
  const renderMat = () => {
    const o = cur();
    if (!o) { mat.innerHTML = '<p class="insp-tip">左边选一件。</p>'; viewer.hidden = true; return; }
    const m = o.meta || {}, f = o.files || {};
    const kv = [['中文名', m.name], ['条目', m.entry], ['类型', m.kind], ['槽位', m.slot], ['档位', m.tier], ['来源', m.source], ['取自素材卡', m.card], ['锚点', m.anchor], ['尺寸', m.size], ['墨线', m.ink_px], ['用法', m.usage], ['校准', m.calibration], ['出处', m.origin]];
    const lv = [['成品', (f.out && f.out.length ? f.out : [o.active]).filter(Boolean).map((n) => 'out/' + String(n).replace(/^out\//, '')), 1], ['生成', (f.codegen || []).map((n) => 'codegen/' + n), 0],
      ['改进', (f.derived || []).map((n) => 'derived/' + n), 0], ['配方', m.recipe ? [m.recipe] : [], 0], ['原资源', (f.reference || []).map((n) => 'reference/' + n), 0]];
    mat.innerHTML = '<div class="wb-kv">' + kv.filter((k) => k[1]).map((k) => '<div><i>' + esc(k[0]) + '</i><span>' + esc(String(k[1])) + '</span></div>').join('') + '</div>'
      + '<div class="wb-sec-h2">这份是由什么做成的（点文件看内容）</div>'
      + lv.map((l) => '<div class="wb-lv' + (l[2] ? ' on' : '') + '"><i>' + l[0] + '</i>' + (l[1].length ? l[1].map((n) => '<button type="button" class="wb-file' + (String(n) === String(o.active) ? ' cur' : '') + '" data-p="' + esc(o.name + '/' + n) + '" title="' + esc(String(n)) + '">' + esc(String(n).split('/').pop()) + '</button>').join('') : '<em>没有</em>') + '</div>').join('');
    mat.querySelectorAll('.wb-file[data-p]').forEach((b) => { b.onclick = () => openFile(b.dataset.p, b); });
  };

  /* 中间：渲染效果 */
  const killView = () => { if (viewShell) { viewShell.kill(); viewShell = null; } if (pageFrame) { pageFrame.remove(); pageFrame = null; } };
  const badge = () => {
    const o = cur(); if (!o) return '';
    if (rsIsImg(o)) return '<span class="wb-badge ok">图片</span>';
    if (!rsIsCode(o)) return '<span class="wb-badge">这一类还没做预览</span>';
    const p = WB.probes[o.name];
    return !p ? '<span class="wb-badge">检查中…</span>' : p.ok ? '<span class="wb-badge ok">✓ 能画出自己</span>' : '<span class="wb-badge bad">✗ 画不出自己</span>';
  };
  const renderHead = () => { const o = cur(); vh.innerHTML = (o ? '<b>' + esc((o.meta || {}).name || o.name) + '</b><span class="mono">' + esc(o.name) + '</span>' + badge() : '<b>没有选中的对象</b>')
    + '<span class="wb-view-acts"><span class="wb-seg"><button type="button" data-m="draw"' + (WB.mode === 'draw' ? ' class="on"' : '') + '>资源台画</button><button type="button" data-m="page"' + (WB.mode === 'page' ? ' class="on"' : '') + '>自带预览页</button></span>'
    + '<label>底色 <select id="wb-bg"><option value="#efe0c2">纸色</option><option value="#ffffff">白</option><option value="#808080">灰</option><option value="#000000">黑</option></select></label>'
    + '<label>缩放 <input type="range" id="wb-zoom" min="0.5" max="4" step="0.1" value="1"><i id="wb-zoomv">1×</i></label>'
    + '<button type="button" class="btn btn-sm" id="wb-pause" title="暂停 / 播放动画">⏸</button>'
    + '<button type="button" class="btn btn-sm" id="wb-snap" title="截当前画面（发消息时会自动附上）">📸</button></span>';
    vh.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { WB.mode = b.dataset.m; renderHead(); show(); }; });
    const bg = q('wb-bg'), zm = q('wb-zoom'), zv = q('wb-zoomv'), pb = q('wb-pause');
    bg.value = WB.view.bg; bg.onchange = () => { WB.view.bg = bg.value; if (viewShell) viewShell.send({ cmd: 'set', bg: bg.value }); };
    zm.value = WB.view.zoom; zv.textContent = WB.view.zoom + '×';
    zm.oninput = () => { WB.view.zoom = Number(zm.value); zv.textContent = WB.view.zoom + '×'; if (viewShell) viewShell.send({ cmd: 'set', zoom: WB.view.zoom }); };
    pb.textContent = WB.view.paused ? '▶' : '⏸';
    pb.onclick = () => { WB.view.paused = !WB.view.paused; pb.textContent = WB.view.paused ? '▶' : '⏸'; if (viewShell) viewShell.send({ cmd: 'set', paused: WB.view.paused }); };
    q('wb-snap').onclick = async () => { const png = await snap(); if (png && chat) chat.showShot(png, '当前画面'); else hintbar('现在没有可截的画面'); };
  };
  const show = async () => {
    const o = cur(), seq = ++pendShow;
    killView(); errEl.hidden = true; stageImg.hidden = true;
    viewLive = Promise.resolve();
    if (!o) { errEl.hidden = false; errEl.textContent = '左边选一件。'; return; }
    if (WB.mode === 'page') {
      try {
        const html = await rsInlinePage(env, 'WorkSpace/assets/' + o.name + '/preview/index.html', 0);
        if (seq !== pendShow) return;
        pageFrame = document.createElement('iframe'); pageFrame.className = 'wb-frame page'; pageFrame.setAttribute('title', '自带预览页'); pageFrame.srcdoc = html;
        stage.appendChild(pageFrame);
        /* 打开后看两眼：没有画面元素、或画布全是纯色 = 这张预览页是空白的（交付缺陷）——标出来，别让人对着一片空白猜 */
        const judge = () => {
          if (seq !== pendShow || !pageFrame) return;
          let verdict = '';
          try {
            const d = pageFrame.contentDocument;
            const cs = [...d.querySelectorAll('canvas')], imgs = [...d.images].filter((i) => i.naturalWidth > 0);
            if (!cs.length && !imgs.length) verdict = '这张预览页是空白的：没有画面元素';
            else {
              let n = 0, blank = 0;
              for (const c of cs) { let x = null; try { x = c.getContext('2d'); } catch (e) { /* 非 2D 画布 */ } if (!x) continue; n++;
                try { const px = x.getImageData(0, 0, c.width, c.height).data; if (!px.length) { blank++; continue; } const b = [px[0], px[1], px[2]]; let k = 0, m = 0;
                  for (let i = 0; i < px.length; i += 64) { m++; if (Math.abs(px[i] - b[0]) + Math.abs(px[i + 1] - b[1]) + Math.abs(px[i + 2] - b[2]) > 60) k++; } if (k / m < 0.002) blank++; } catch (e) { /* 读不出像素算有内容 */ } }
              if (n > 0 && blank === n) verdict = '这张预览页是空白的：画布都是纯色';
            }
          } catch (e) { /* 跨域读不到就不判 */ }
          if (verdict && !/没有画面元素|都是纯色/.test(errEl.textContent)) { errEl.hidden = false; errEl.innerHTML = '<b>⚠ ' + verdict + '</b><span class="wb-err-tip">这是交付缺陷（约定：交了预览页就不能空白）。可以让 AI 修——你确认后它才动文件。</span>'; }
        };
        setTimeout(judge, 700); setTimeout(judge, 1600);
      } catch (e) { if (seq === pendShow) { errEl.hidden = false; errEl.textContent = '这件没有自带预览页（或读不到）。'; } }
      return;
    }
    if (rsIsImg(o)) { stageImg.src = (o.thumbs && o.thumbs.out) || env.rf('WorkSpace/assets/' + o.active); stageImg.hidden = false; return; }
    if (!rsIsCode(o)) { errEl.hidden = false; errEl.textContent = '这一类（' + (o.active || '').split('.').pop() + '）的预览还没做——等有这一类的实跑样本再定。'; return; }
    const p = WB.probes[o.name];
    if (!p) { errEl.hidden = false; errEl.textContent = '检查中…（看这件能不能自己画出自己）'; return; }
    if (!p.ok) {
      errEl.hidden = false;
      errEl.innerHTML = '<b>这件自己画不出自己</b><span>' + esc(p.err) + '</span><span class="wb-err-tip">这是交付缺陷。可以让 AI 按三条硬约定修它——你确认后它才动文件。</span>'
        + '<button type="button" class="btn btn-sm primary wb-fixbtn">🛠 让 AI 修这件</button>';
      errEl.querySelector('.wb-fixbtn').onclick = () => { if (chat) chat.ask('这件资源对象自己画不出自己：' + p.err + '。请按「对象入口三条硬约定」修好它的生效脚本（' + o.active + '），只动这一件；修完保证空参数调用 draw 也能画出有代表性的画面。'); };
      return;
    }
    viewLive = new Promise((r) => { viewLive = r; });   /* 等第一帧 */
    viewShell = rsShell(stage, env, rsFile(o), (d) => {
      if (d.kind === 'ready') viewShell.send({ cmd: 'play', pose: p.pose, bg: WB.view.bg, zoom: WB.view.zoom, paused: WB.view.paused });
      else if (d.kind === 'live') { viewLive = Promise.resolve(); }
      else if (d.kind === 'failed' && seq === pendShow) { errEl.hidden = false; errEl.textContent = '画的时候出错：' + d.err; }
    }, false);
  };
  const snap = () => new Promise((ok) => {
    if (!viewShell) return ok('');
    const id = viewShell.id;
    const h = (e) => { const d = e.data || {}; if (e.origin !== location.origin || !d || d.rs !== 1 || d.id !== id || d.kind !== 'snap') return; window.removeEventListener('message', h); ok(d.png || ''); };
    window.addEventListener('message', h);
    viewShell.send({ cmd: 'snap' });
    setTimeout(() => { window.removeEventListener('message', h); ok(''); }, 1500);
  });

  /* 后台逐件验（判据同产线入口闸）：每验完一件就刷新左栏；选中那件验完就显示 */
  const probeOne = (name) => new Promise((ok) => {
    const o = objs.find((x) => x.name === name);
    if (!o) return ok(null);
    if (rsIsImg(o)) { WB.probes[name] = { ok: true, ink: 0, err: '', img: 1 }; return ok(WB.probes[name]); }
    if (!rsIsCode(o)) { WB.probes[name] = { ok: false, err: '这一类（' + (o.active || '').split('.').pop() + '）还没做预览' }; return ok(WB.probes[name]); }
    const s = rsShell(stage, env, rsFile(o), (d) => { if (d.kind === 'ready') s.send({ cmd: 'probe' }); else if (d.kind === 'probed') { s.kill(); ok(d); } }, true);
    setTimeout(() => { s.kill(); ok({ ok: false, err: '检查超时（20 秒）' }); }, 20000);
  });
  const warm = async (i) => {
    for (; i < objs.length; i++) {
      if (!root.isConnected) return;   /* 面板已关 */
      const o = objs[i];
      if (!WB.probes[o.name]) WB.probes[o.name] = await probeOne(o.name);
      if (!root.isConnected) return;
      renderList(); renderHead();
      if (o.name === WB.sel) show();
      /* 用户还没点过：按左栏的分组顺序，自动停在第一件能画出的（一进来就看到有画面的，通常是角色） */
      if (WB.auto) { const best = objs.slice().sort((x, y) => RS_GROUPS.findIndex((g) => g[0] === rsGroupOf(x)) - RS_GROUPS.findIndex((g) => g[0] === rsGroupOf(y))).find((x) => WB.probes[x.name] && WB.probes[x.name].ok); if (best && best.name !== WB.sel) select(best.name, false); }
    }
  };
  const reprobe = async (name) => { delete WB.probes[name]; const r = await probeOne(name); if (r) WB.probes[name] = r; };

  const select = (name, byUser) => {
    WB.sel = name; if (byUser !== false) WB.auto = false;   /* 自动挑的（byUser=false）不算用户点过 */
    renderList(); renderHead(); renderMat(); show();
    q('wb-ai-obj').textContent = (cur() && (cur().meta || {}).name) || name || '';
  };

  /* 最右：AI——调改台同一条确认环（理解单 → 选项 → 开工闸 → 真改），选中哪件就带哪件的档案 */
  chat = rsChat(root.querySelector('.wb-ai'), env, cur, snap, async () => {
    window.__rsViewReady = viewReady;   /* 给 AI 栏等「改后」那一帧用（同一面板内） */
    const j = await env.get('/api/playground-assets');
    if (j && j.ok) { objs = WB.objs = j.objects || []; }
    window.dispatchEvent(new CustomEvent('pg-rebuilt'));   /* 开着的调改台听到就刷新游戏 */
    const name = WB.sel;
    if (name) await reprobe(name);
    if (root.isConnected) { renderList(); renderHead(); renderMat(); show(); }
  }, canEdit);
  if (!canEdit) {   /* 老进程：改单的任务书还不许动资源对象——宁可不让派，也别派了白跑一趟 */
    const ta = q('wb-input'), sb = q('wb-send');
    ta.disabled = true; sb.disabled = true;
    ta.placeholder = '改资源对象的单子要等控制台重启后才能派——其余三栏现在就能用';
    root.querySelector('.wb-ai .wb-sec-h').insertAdjacentHTML('beforeend', '<span class="wb-badge" title="后端已更新，重启控制台服务后生效">等控制台重启</span>');
  }
  q('wb-ai-obj').textContent = (cur() && (cur().meta || {}).name) || WB.sel || '';
  q('wb-vx').onclick = () => { viewer.hidden = true; mat.querySelectorAll('.wb-file.on').forEach((b) => b.classList.remove('on')); };

  renderList(); renderHead(); renderMat(); show();
  warm(0);
  root.parentElement.addEventListener('rs-close', () => { pendShow++; killView(); }, { once: true });   /* 页签切走 / 面板关闭 */
}

/* 工作台最右栏的 AI：复用调改台的确认环与两个端点（understand → 选项卡 → 开工闸 → chat 真改）。
   getSel()=当前选中的资源对象；snap()=截中间窗口当前画面（随单发出，AI 用读图工具看）；onRebuilt()=改完后的刷新 */
function rsChat(box, env, getSel, snap, onRebuilt, canEdit) {
  const msgs = box.querySelector('#wb-msgs'), ta = box.querySelector('#wb-input'), btn = box.querySelector('#wb-send');
  const H = [];   /* 对话（内存，同调改台） */
  let busy = false, cardSeq = 0, pend = null;
  const say = (role, html, cls) => { const row = document.createElement('div'); row.className = 'pg-msg ' + role + (cls ? ' ' + cls : ''); row.innerHTML = '<b>' + (role === 'me' ? '我' : role === 'ai' ? 'AI' : '·') + '</b><span>' + html + '</span>'; msgs.appendChild(row); msgs.scrollTop = msgs.scrollHeight; return row; };
  const sayText = (role, text) => say(role, esc(text).replace(/\n/g, '<br>'));
  const thinking = (label) => { const row = say('ai', label + '<span class="pg-dots"><i></i><i></i><i></i></span>', 'pg-thinking'); return () => row.remove(); };
  const ctxOf = () => { const s = getSel(); return { sel: s ? { id: 'asset:' + s.name, name: s.name, type: 'asset' } : null, scene: '', ledger: '' }; };
  const showShot = (png, cap) => say('me', '<img class="wb-shot" alt="' + esc(cap) + '" src="' + png + '"><i class="wb-shotcap">' + esc(cap) + '</i>', 'wb-shotrow');

  const understand = async (text, isFollow, pick) => {
    if (busy) return;
    if (!canEdit) return hintbar('改资源对象的单子要等控制台重启后才能派');
    busy = true; btn.disabled = true;
    const s = getSel();
    let png = '';
    try { png = await snap(); } catch (e) { /* 截不到就不带 */ }
    let frame;
    if (png) { try { const j = await env.post('/api/playground-frame', { png }); if (j && j.ok) frame = { path: j.path, w: 0, h: 0, texts: [] }; } catch (e) { /* 存不下就不带 */ } }
    say('me', esc((isFollow ? '↳ 补充：' : '') + text.slice(0, 200)) + (s ? ' <i class="wb-tag">正在改：' + esc((s.meta || {}).name || s.name) + '</i>' : '') + (frame ? ' 📸带当前画面' : ''));
    if (png) showShot(png, '发消息时的画面');
    ta.value = '';
    const done = thinking('理解中');
    try {
      const j = await env.post('/api/playground-understand', { message: text, notes: [], history: H.slice(-8, -1), ctx: ctxOf(), pick: pick || undefined, frame });
      if (!j.ok) { say('sys', '理解单失败：' + esc(String(j.error || '')) + '——可直接再发。'); return; }
      let u = j.understand;
      if (!u) { H.push({ role: 'me', text }, { role: 'ai', text: String(j.raw || '') }); sayText('ai', String(j.raw || '（理解单无结构化回执）')); return; }
      if (u.needChange === false) { H.push({ role: 'me', text }, { role: 'ai', text: u.reply || '' }); pend = null; sayText('ai', u.reply || '这条无需改动。'); return; }
      if (u.needChange !== true) { sayText('ai', String(j.raw || '（理解单结构异常——请重发或换种说法）')); return; }
      H.push({ role: 'me', text });
      renderCard(text, u);
    } catch (e) { say('sys', '网络异常：' + esc(e.message)); }
    finally { done(); busy = false; btn.disabled = false; }
  };
  const optBtn = (o, i, ii) => '<button type="button" class="pg-optbtn' + (o.final ? ' primary' : '') + '" data-ii="' + ii + '" data-oi="' + i + '"><b>' + (o.final ? '✅ ' : String.fromCharCode(65 + i) + '、') + esc(o.label || ('选项' + (i + 1))) + '</b>' + (o.desc && o.desc !== o.label ? '<span>' + esc(o.desc) + '</span>' : '') + '</button>';
  const renderCard = (origin, u) => {
    if (Array.isArray(u.items) && u.items.length > 1) return renderMulti(origin, u);
    if (Array.isArray(u.items) && u.items.length === 1) { const it = u.items[0]; u = { summary: it.summary || it.text || '', plan: it.plan || [], options: it.options || [] }; }
    pend = origin;
    const seq = ++cardSeq;
    const plan = (u.plan || []).slice(0, 6).map((p) => '<li>' + esc(String(p)) + '</li>').join('');
    const card = say('ai', '<div class="pg-uq">🤔 ' + esc(u.summary || '请确认改法：') + '</div>' + (plan ? '<ul class="pg-uplan">' + plan + '</ul>' : '')
      + ((u.options || []).length ? '<div class="pg-uopts-v">' + u.options.slice(0, 4).map((o, i) => optBtn(o, i, -1)).join('') + '</div><div class="pg-ucustom">都不是？直接打字说明，AI 重新理解</div>' : ''), 'pg-ucard');
    card.querySelectorAll('button[data-oi]').forEach((b) => {
      b.onclick = () => {
        if (seq !== cardSeq) return;
        cardSeq++;
        const o = (u.options || [])[Number(b.dataset.oi)] || {};
        if (o.final) gate('【已确认】' + (o.desc || o.label || u.summary || origin));
        else understand(origin + '\n（厂长已选：「' + (o.label || '') + '」' + (o.desc ? '——' + o.desc : '') + '，请据此细化理解继续出选项）', true);
      };
    });
  };
  const renderMulti = (origin, u) => {
    pend = origin;
    const seq = ++cardSeq;
    const picks = new Array(u.items.length).fill(null);
    const card = say('ai', '<div class="pg-usum">🤔 共 ' + u.items.length + ' 条意见（逐条确认，或一键采纳推荐）：</div>'
      + u.items.map((it, i) => '<div class="pg-uitem" data-ii="' + i + '"><div class="pg-uq">' + (i + 1) + '. ' + esc(String(it.text || '')) + '</div>'
        + (it.summary && it.summary !== it.text ? '<div class="pg-usum">🤔 ' + esc(String(it.summary)) + '</div>' : '')
        + '<div class="pg-uopts-v">' + (it.options || []).slice(0, 3).map((o, j) => optBtn(o, j, i)).join('') + '</div></div>').join('')
      + '<div class="pg-uopts"><button type="button" class="btn btn-sm" data-all="1">✅ 全部按推荐</button><button type="button" class="btn btn-sm primary" data-go="1" disabled>🚀 确认开工</button></div>'
      + '<div class="pg-ucustom">✏ 不对？直接打字补充，AI 重新理解</div>', 'pg-ucard');
    const go = card.querySelector('[data-go]');
    const sync = () => { card.querySelectorAll('.pg-uitem').forEach((el, i) => el.classList.toggle('done', !!picks[i])); go.disabled = !picks.every(Boolean); };
    card.querySelector('[data-all]').onclick = () => { if (seq !== cardSeq) return; u.items.forEach((it, i) => { picks[i] = (it.options || []).find((x) => x.final) || (it.options || [])[0] || null; }); sync(); };
    card.querySelectorAll('button[data-oi]').forEach((b) => {
      b.onclick = () => {
        if (seq !== cardSeq) return;
        const i = Number(b.dataset.ii), o = ((u.items[i] || {}).options || [])[Number(b.dataset.oi)];
        if (!o) return;
        if (!o.final) { cardSeq++; understand(origin + '\n（第' + (i + 1) + '条厂长已选「' + o.label + '」，请细化该条后重出全部理解）', true); return; }
        picks[i] = o; sync();
      };
    });
    go.onclick = () => { if (seq !== cardSeq || !picks.every(Boolean)) return; cardSeq++; gate('【已确认·' + u.items.length + ' 条】' + picks.map((o, i) => (i + 1) + '. ' + (o.desc || o.label)).join('；')); };
  };
  const gate = (finalText) => {
    pend = null;
    const seq = ++cardSeq;
    const card = say('ai', '<div class="pg-usum">📌 已确认：' + esc(finalText) + '</div><div class="pg-uopts"><button type="button" class="btn btn-sm primary" data-go="1">🚀 开工</button><button type="button" class="btn btn-sm" data-no="1">先不改</button></div>', 'pg-ucard');
    card.querySelector('[data-go]').onclick = () => { if (seq !== cardSeq) return; cardSeq++; card.querySelector('[data-go]').disabled = true; exec(finalText); };
    card.querySelector('[data-no]').onclick = () => { if (seq !== cardSeq) return; cardSeq++; say('sys', '已取消，没动任何文件。'); };
  };
  const exec = async (text) => {
    if (busy) return;
    busy = true; btn.disabled = true;
    let before = '';
    try { before = await snap(); } catch (e) { /* 截不到就不比 */ }
    H.push({ role: 'ai', text: '已确认：' + text });
    const done = thinking('修改中（改这件的文件 + 重打包，约 1~3 分钟）');
    try {
      const j = await env.post('/api/playground-chat', { message: text, notes: [], history: H.slice(-8, -1), ctx: ctxOf() });
      if (!j.ok) { say('sys', '失败：' + esc(String(j.error || ''))); return; }
      H.push({ role: 'ai', text: String(j.reply || '') });
      sayText('ai', (j.reply || '（无回执）') + (j.rebuilt ? '\n〔✓ 已重打包〕' : '\n〔未重打包' + (j.packTail ? '：' + j.packTail : '') + '〕'));
      await onRebuilt();
      let after = '';
      try { if (window.__rsViewReady) await window.__rsViewReady(); after = await snap(); } catch (e) { /* 同上 */ }
      if (before && after) say('sys', '<div class="wb-cmp"><figure><img alt="改前" src="' + before + '"><figcaption>改前</figcaption></figure><figure><img alt="改后" src="' + after + '"><figcaption>改后</figcaption></figure></div>');
    } catch (e) { say('sys', '网络异常：' + esc(e.message)); }
    finally { done(); busy = false; btn.disabled = false; }
  };
  const send = () => {
    const t = ta.value.trim();
    if (!t) return;
    if (pend) understand(pend + '\n（厂长补充：' + t + '）', true);
    else understand(t, false);
  };
  btn.onclick = send;
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } });
  return { ask: (text) => understand(text, false), showShot };
}

function wirePlayground(m, gameURL) {
  const $ = (id) => m.querySelector('#' + id);
  const frame = $('pg-frame');
  const S = { hooked: false, feat: [], paused: false, notes: [], ledger: [], history: [], scene: [], sel: null, searchQ: '', pend: null, cardSeq: 0, frame: null, objs: [] };
  const post = (obj) => { try { frame.contentWindow.postMessage(Object.assign({ __pg: 1 }, obj), '*'); } catch (e) {} };
  const say = (role, text) => {
    S.history.push({ role, text });
    const box = $('pg-msgs');
    const row = document.createElement('div');
    row.className = 'pg-msg ' + role;
    row.innerHTML = '<b>' + (role === 'me' ? '我' : role === 'ai' ? 'AI' : '·') + '</b><span>' + esc(text) + '</span>';
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
    return row;
  };
  /* AI 理解中状态行（2026-11-22 厂长拍板：彩色+动画）——返回可移除的行 */
  const sayThinking = () => {
    const box = $('pg-msgs');
    const row = document.createElement('div');
    row.className = 'pg-msg ai pg-thinking';
    row.innerHTML = '<b>AI</b><span>理解中<span class="pg-dots"><i></i><i></i><i></i></span></span>';
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
    return row;
  };
  /* ── 对象扩展表（2026-11-23 厂长拍板「每个运行对象提供可编辑的拾取名字」+「内部增加扩展链接」）：
     游戏里「这一类」对象（松树 / 纸蝙蝠 / hud_hearts …）的链接——拾取名字、可否拾取、资源台对应哪张卡。存 Run 档案 playground/ext.json，
     游戏侧由独立模块 __PG_EXT__ 持有；这里只做三件事：进场载入、改名写回、把游戏里新见到的类回灌存档 ── */
  const extUrl = () => '/api/playground-ext?app=' + encodeURIComponent(curApp.dir) + '&run=' + encodeURIComponent(curRun.runId);
  const extLoad = () => fetch(extUrl()).then((x) => x.json()).then((j) => { if (j && j.ok) post({ cmd: 'ext.load', table: j.table }); }).catch(() => {});
  const extSave = (kind, system, patch) => fetch(extUrl(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: curApp.dir, run: curRun.runId, kind, system, patch }) })
    .then((x) => x.json()).then((j) => { if (j && j.ok) post({ cmd: 'ext.load', table: j.table }); return j; });
  let extMergeT = 0;
  const extMerge = (table) => {   /* 游戏里见过的类回灌存档：只补缺不覆盖；500ms 合并一次 */
    if (!table) return;
    clearTimeout(extMergeT);
    extMergeT = setTimeout(() => fetch(extUrl(), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ app: curApp.dir, run: curRun.runId, merge: true, table }) }).catch(() => {}), 500);
  };
  const renderChips = () => {
    $('pg-chips').innerHTML = S.notes.length
      ? S.notes.map((p, i) => '<span class="pg-chip" title="' + esc((p.note || '') + ' ' + (p.entity || '')) + '">'
        + (p.thumb ? '<img src="' + p.thumb + '" alt="">' : '◎')
        + (S.rename === i
          ? '<input class="pg-ren" data-ren="1" value="' + esc(p.kindName || p.label || p.name || '') + '" title="给「这一类」对象起拾取名字：回车保存，Esc 取消">'
          : '<i>' + esc(p.entity || p.layer || '标注' + (i + 1)) + '</i>')
        + (p.kind && S.rename !== i ? '<button type="button" class="linklike" data-renb="' + i + '" title="改这一类对象的拾取名字（全类生效，下次拾取就用新名）">✎</button>' : '')
        + '<input placeholder="批注" value="' + esc(p.note || '') + '" data-i="' + i + '">'
        + '<button type="button" class="linklike" data-del="' + i + '">✕</button></span>').join('')
      : '';
    $('pg-chips').querySelectorAll('input[data-i]').forEach((inp) => { inp.onchange = () => { S.notes[Number(inp.dataset.i)].note = inp.value; }; });
    $('pg-chips').querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => { S.notes.splice(Number(b.dataset.del), 1); S.rename = null; renderChips(); syncMarks(); }; });
    $('pg-chips').querySelectorAll('[data-renb]').forEach((b) => { b.onclick = () => { S.rename = Number(b.dataset.renb); renderChips(); const inp = $('pg-chips').querySelector('input[data-ren]'); if (inp) { inp.focus(); inp.select(); } }; });
    const ren = $('pg-chips').querySelector('input[data-ren]');
    if (ren) {   /* 改名：回车保存（写 Run 档案 + 同步进游戏），Esc / 失焦取消 */
      const i = S.rename;
      ren.onkeydown = (ev) => {
        if (ev.key === 'Escape') { S.rename = null; renderChips(); }
        else if (ev.key === 'Enter') {
          const nm = ren.value.trim();
          S.rename = null;
          const p = S.notes[i];
          if (!nm || !p) { renderChips(); return; }
          const old = p.kindName || p.label || p.name || '';
          extSave(p.kind, 'pick', { name: nm }).then((j) => {
            if (!(j && j.ok)) { say('sys', '改名没存上：' + ((j && j.error) || '网络异常')); renderChips(); return; }
            for (const n of S.notes) if (n.kind === p.kind) { n.entity = nm + ((old && n.entity && n.entity.indexOf(old) === 0) ? n.entity.slice(old.length) : ''); n.kindName = nm; }
            say('sys', '「' + old + '」这一类已改名「' + nm + '」——以后的拾取都用新名字');
            renderChips();
          });
        }
      };
      ren.onblur = () => { if (S.rename != null) { S.rename = null; renderChips(); } };
    }
  };
  /* 画面标记点：批注条里带对象的 → 编号圆点画到游戏画面（marks.set 全量同步，钩子覆盖层渲染） */
  const syncMarks = () => {
    let n = 0;
    const list = [];
    for (const note of S.notes) {
      if (note.w) { n += 1; list.push({ w: note.w, bb: note.bb || null, n }); }   // 三维候选：钉在对象身上（世界坐标，对象动钉子跟着走）
      else if (note.rect) { n += 1; list.push({ rect: note.rect, n }); }           // DOM 候选：钉在该元素上（屏幕矩形）
      else if (note.entityId) { n += 1; list.push({ id: note.entityId, n }); }
      else if (note.x != null) { n += 1; list.push({ x: note.x, y: note.y, n }); }   // 三维游戏：纯坐标标记（2026-11-22）
    }
    post({ cmd: 'marks.set', list });
  };
  const renderLedger = () => {
    const kindOf = (k) => (k === 'rebuild' ? '已固化' : k === 'frame' ? '截帧' : '热改');
    $('pg-ledlist').innerHTML = S.ledger.length
      ? S.ledger.slice(-8).map((l) => '<div class="pg-led"><span class="chip ' + (l.kind === 'hot' ? 'c-pending' : 'c-done') + '">' + kindOf(l.kind) + '</span><span>' + esc(l.text) + '</span></div>').join('')
      : '<p class="insp-tip">热改=会话生效；重打包=写进源码。</p>';
  };
  /* 回存候选（v1.2.0 · 2026-11-23 厂长拍板「验收后把资源对象提成卡，先记 candidate」）：把资源对象整夹拷进经验库 实例夹/回存候选/。
     只是候选包——不进 AssetLib、不动黄页台账；真正入库仍由厂长对资源库说 [入库处理]（两次拍板不变） */
  const stash = (name) => fetch('/api/playground-stash', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app: curApp.dir, run: curRun.runId, name: name || undefined }) })
    .then((x) => x.json()).then((j) => {
      if (!j.ok) { hintbar('存回失败：' + j.error); return; }
      hintbar('📦 已存成回存候选 ' + j.stashed.length + ' 件（还没入库——对资源库说 [入库处理] 才进库）');
      say('sys', '📦 回存候选：' + j.stashed.map((s) => s.name).join('、') + ' → ' + j.root);
    }).catch((err) => hintbar('存回失败：' + err.message));
  /* 资源对象面板（v1.2.0 · 2026-11-23 厂长定调「每个对象一个文件夹，游戏层引用即可」）：
     列出 assets/<对象名>/ 的三级链（参考/改进/生成 各有没有、当前用哪级、取自哪张卡）；点一件=选中——发消息时调改工会拿到它的档案 */
  const loadObjs = () => fetch('/api/playground-assets?app=' + encodeURIComponent(curApp.dir) + '&run=' + encodeURIComponent(curRun.runId))
    .then((x) => x.json()).then((j) => {
      const box = $('pg-objs');
      if (!box) return;
      if (!j.ok || !(j.objects || []).length) { box.style.display = 'none'; return; }
      S.objs = j.objects;
      box.style.display = '';
      const LV = { reference: '参考', derived: '改进', codegen: '生成' };
      $('pg-objlist').innerHTML = j.objects.map((o) => '<div class="pg-obj' + (S.sel && S.sel.id === 'asset:' + o.name ? ' on' : '') + '" data-name="' + esc(o.name) + '" title="' + esc([o.meta.usage || '', '来源 ' + (o.meta.source || '?') + (o.meta.card ? ' · 取自卡 ' + o.meta.card : ''), '当前用 ' + (o.meta.active || '?') + ' 级 · 档案 WorkSpace/assets/' + o.name + '/meta.yaml'].join('\n')) + '">'
        + (o.thumbs.out ? '<img src="' + o.thumbs.out + '" alt="">' : '<span class="pg-obj-noimg">无图</span>')
        + '<b>' + esc(o.name) + '</b>'
        + Object.keys(LV).map((lv) => '<span class="chip ' + (o.meta.active === lv ? 'c-done' : '') + '" title="' + (o.files[lv].length ? o.files[lv].join('、') : '没有这一级') + '">' + LV[lv] + (o.files[lv].length ? '✓' : '·') + '</span>').join('')
        + (o.meta.card ? '<span class="pg-obj-card">卡 ' + esc(o.meta.card) + '</span>' : '')
        + '<button type="button" class="linklike pg-obj-stash" data-stash="' + esc(o.name) + '" title="把这件资源对象拷进经验库的回存候选（还没入库——入库另走资源库流程）">存回</button>'
        + '</div>').join('');
      $('pg-objlist').querySelectorAll('[data-stash]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); stash(b.dataset.stash); }; });
      $('pg-objlist').querySelectorAll('.pg-obj').forEach((el) => {
        el.onclick = () => {
          const o = (S.objs || []).find((x) => x.name === el.dataset.name);
          S.sel = o ? { id: 'asset:' + o.name, name: o.name, type: 'asset' } : null;
          $('pg-objlist').querySelectorAll('.pg-obj').forEach((e2) => e2.classList.toggle('on', e2 === el));
          hintbar('已选中资源对象 ' + el.dataset.name + '——发消息时会把它的档案带给 AI');
        };
      });
    }).catch(() => { /* 面板拉不到不阻塞 */ });
  const loadCps = () => fetch('/api/playground-cp?app=' + encodeURIComponent(curApp.dir) + '&run=' + encodeURIComponent(curRun.runId))
    .then((x) => x.json()).then((j) => {
      if (!j.ok) return;
      $('pg-cp').innerHTML = '<option value="">回滚点…</option>' + (j.list || []).map((c) => '<option value="' + c.n + '">cp-' + c.n + ' · ' + esc((c.why || '').slice(0, 18)) + '</option>').join('');
    }).catch(() => {});
  const reloadGame = () => { closePetals(); closePickMenu(); frame.src = gameURL + (gameURL.includes('?') ? '&' : '?') + 'pg=' + Date.now(); S.hooked = false; S.paused = false; const pb = $('pg-pause'); if (pb) { pb.textContent = '⏸ 暂停'; pb.classList.remove('primary'); } loadObjs(); };
  window.addEventListener('pg-rebuilt', () => { if (frame.isConnected) reloadGame(); });   /* 资源台工作台改完一件（v1.2.2）：开着的调改台跟着刷新 */
  const hookDot = (state) => { const d = $('pg-hookstate'); d.className = 'pg-hookdot ' + state; d.title = state === 'on' ? '已连接' : state === 'off' ? '未检测到钩子（旧产物）' : '连接中…'; };
  /* ── 点击目标选择器（二维 canvas2D 游戏用；三维游戏走下方的花瓣选择项）：
     点击处弹出浮层=搜索框+__SCENE__ 全部节点列表（点选=精确标注）+「🖼 AI 看图识别」（图析兜底）。
     选中：note 带 entityId+点击坐标（双保险：AI 拿对象身份、画面标在点处）── */
  let pickMenuEl = null;
  const closePickMenu = () => { if (pickMenuEl) { pickMenuEl.remove(); pickMenuEl = null; } };
  const openPickMenu = (px, py, hitEnt, preHits) => {
    closePickMenu();
    const panelBox = document.querySelector('.pg-panel').getBoundingClientRect();
    const frameBox = $('pg-frame').getBoundingClientRect();
    pickMenuEl = document.createElement('div');
    pickMenuEl.className = 'pg-pickmenu';
    pickMenuEl.innerHTML = '<div class="pg-pm-head">选取目标 <input class="pg-pm-search" placeholder="🔍 搜索…"></div>'
      + '<div class="pg-pm-list"><div class="pg-pm-empty">读取对象列表…</div></div>'
      + '<div class="pg-pm-foot"><button type="button" class="btn btn-sm" id="pg-pm-img">🖼 AI 看图识别这里</button>'
        + '<button type="button" class="btn btn-sm pg-pm-x" id="pg-pm-cancel">取消</button></div>';
    document.querySelector('.pg-panel').appendChild(pickMenuEl);
    const scale = frameBox.width / ($('pg-frame').contentWindow.innerWidth || frameBox.width);
    const left = Math.min(frameBox.left - panelBox.left + px * scale + 12, panelBox.width - 240);
    const top = Math.min(frameBox.top - panelBox.top + py * scale, panelBox.height - 260);
    pickMenuEl.style.left = Math.max(8, left) + 'px';
    pickMenuEl.style.top = Math.max(8, top) + 'px';
    /* 自给自足拉 scene（不依赖全局 onMsg 时序——016 实录：S.scene 竞态空） */
    const wireList = (nodes) => {
      if (!pickMenuEl) return;
      const list = nodes.filter((n) => n.type !== 'config' && n.type !== 'asset');
      const listBox = pickMenuEl.querySelector('.pg-pm-list');
      const itemHtml = (id, nm, tp, tag) => '<div class="pg-pm-item' + (tag ? ' pg-pm-hit' : '') + '" data-id="' + esc(id) + '">'
        + '<span class="pg-pm-nm">' + (tag ? '🎯 ' : '') + esc(nm) + '</span><span class="pg-pm-tp">' + esc(tp || '') + '</span></div>';
      let html = '';
      if (preHits && preHits.length) {
        html += '<div class="pg-pm-sec">此处命中（按遮挡顺序）</div>';
        for (const h of preHits) html += itemHtml(h.id, h.name, h.dist != null ? 'd ' + h.dist : '', true);
        html += '<div class="pg-pm-sec">全部对象</div>';
      }
      html += list.length ? list.map((n) => itemHtml(n.id, n.name, n.type, preHits && preHits.some((h) => h.id === n.id))) : (preHits && preHits.length ? '' : '<div class="pg-pm-empty">此游戏未提供对象列表</div>');
      listBox.innerHTML = html;
      listBox.querySelectorAll('.pg-pm-item').forEach((el) => {
        el.onclick = () => {
          const hitEntry = (preHits || []).find((h) => h.id === el.dataset.id);
          const n = nodes.find((x) => x.id === el.dataset.id) || { id: el.dataset.id, name: hitEntry ? hitEntry.name : el.dataset.id };
          closePickMenu();
          S.notes.push({ layer: n.group || n.type || '', x: px, y: py, note: '', thumb: '', entityId: n.id, entity: n.name });
          renderChips(); syncMarks();
          if (n.type !== 'config' && n.type !== 'asset') post({ cmd: 'hl.set', id: n.id });
          say('sys', '已标注「' + n.name + '」——可继续点选或写批注发送');
        };
      });
      const se = pickMenuEl.querySelector('.pg-pm-search');
      if (se) se.oninput = (e) => {
        const q = e.target.value.toLowerCase();
        listBox.querySelectorAll('.pg-pm-item').forEach((el) => { el.style.display = el.textContent.toLowerCase().includes(q) ? '' : 'none'; });
      };
    };
    (async () => {
      const nodes = await new Promise((res) => {
        const h = (ev) => { if (ev.data && ev.data.__pg && ev.data.kind === 'scene') { window.removeEventListener('message', h); res(ev.data.nodes || []); } };
        window.addEventListener('message', h);
        post({ cmd: 'scene.get' });
        setTimeout(() => { window.removeEventListener('message', h); res(S.scene || []); }, 1200);
      });
      S.scene = nodes;
      wireList(nodes);
    })();
    if (preHits && preHits.length) wireList(preHits.map((h) => ({ id: h.id, name: h.name, type: 'hit' })));   // 先按命中列表渲染（scene 数据随后覆盖全量）
    pickMenuEl.querySelector('#pg-pm-img').onclick = () => { closePickMenu(); imgPick(px, py); };
    pickMenuEl.querySelector('#pg-pm-cancel').onclick = closePickMenu;
  };
  /* 图析兜底（2026-11-20 厂长拍板「点哪 AI 看哪」）：记一条待识别标注，钩子截局部放大图+全帧图 → 存档 → 理解官读图 */
  const imgPick = (px, py) => {
    S.notes.push({ layer: '', x: px, y: py, note: '', thumb: '', entityId: '', entity: '❓(@' + px + ',' + py + ')' });
    renderChips(); syncMarks();
    post({ cmd: 'pick.snap', x: px, y: py });
  };
  /* ── 花瓣选择项（2026-11-23 厂长拍板「点击画面后作出花瓣形的选择项，列出该处待拾取对象」）：
     花心=点击点（钉死不挪位——厂长「点击的点与提示框位置一致」）；花瓣=该处候选，
     顶层在前（首瓣高亮），末瓣固定「🤖 AI 看图」（图析兜底：截图问 AI 这里是什么）；
     中间点=整朵花；贴边点=朝空处开的半朵/扇形，扇区窄就少开几瓣；
     悬停花瓣=游戏画面里高亮对应对象；点中=标注进草稿篮。
     点花心 / Esc=收起；再点画面=原地重开。内联 SVG 花形（零依赖）。 ── */
  let petalEl = null;
  const petalKey = (e) => { if (e.key === 'Escape') closePetals(); };
  const closePetals = () => {
    if (!petalEl) return;
    petalEl.remove(); petalEl = null;
    document.removeEventListener('keydown', petalKey, true);
    post({ cmd: 'hl.pick', i: -1 });
  };
  const textW = (s, fs) => { let w = 0; for (const ch of String(s || '')) w += ch.charCodeAt(0) > 255 ? fs : fs * 0.56; return w; };
  const clipTo = (s, maxW, fs) => { s = String(s || ''); if (textW(s, fs) <= maxW) return s; while (s.length && textW(s + '…', fs) > maxW) s = s.slice(0, -1); return s + '…'; };
  const chooseHit = (px, py, h) => {
    /* kind=「这一类」的对象键、label=这一类的基础名（名字开头那段）：标注条上的 ✎ 按 kind 改名，部件后缀（·前屋顶）保留 */
    S.notes.push({ layer: h.type || '', x: px, y: py, note: '', thumb: '', entityId: h.id, entity: h.name + (h.sub ? '·' + h.sub : ''), kind: h.kind || '', kindName: h.label || h.name || '', name: h.name || '',
      w: h.w || null, bb: h.bb || null, rect: h.rect || null });
    renderChips(); syncMarks();
    say('sys', '已标注「' + h.name + '」——可继续点选或写批注发送' + (h.kind ? '（名字不对可点标注条上的 ✎ 改）' : ''));
  };
  const openPetals = (px, py, hits) => {
    closePetals(); closePickMenu();
    const panel = document.querySelector('.pg-panel');
    const pb = panel.getBoundingClientRect();
    const fb = $('pg-frame').getBoundingClientRect();
    const scale = fb.width / ($('pg-frame').contentWindow.innerWidth || fb.width);
    const tx = fb.left - pb.left + px * scale, ty = fb.top - pb.top + py * scale;   /* 点击处（面板坐标） */
    const MAX = 8;
    let shown = hits.slice(0, MAX), more = hits.length - shown.length, n = shown.length + 1 + (more > 0 ? 1 : 0);   /* +1=看图识别瓣；+1=「还有 N 项」瓣 */
    const R0 = 30, R1 = n <= 3 ? 112 : n <= 5 ? 128 : n <= 7 ? 142 : 152;
    const fit = Math.min(1, (pb.width - 16) / (2 * R1), (pb.height - 16) / (2 * R1));   /* 面板比花还小=整体缩小（花心不动） */
    /* 花心永远钉在点击点，不挪位（2026-11-23 厂长「点击的点与提示框位置一致」）：放不下的方向不开花——
       以点击点为圆心、花半径画圆，落在面板外的方向=被挡；花瓣只铺在最大的自由扇区里：
       点在中间=整朵花；贴边=朝空处开的半朵/扇形（在右上角点=往左下开）。 */
    const TAU = Math.PI * 2, R = R1 * fit, M = 6, blocked = [];
    const block = (c, half) => { if (half > 0.001 && half < Math.PI - 0.001) blocked.push([c - half, c + half]); };
    const halfOut = (room) => Math.acos(Math.min(1, Math.max(0, room / R)));   /* 离边越近，被挡的角越宽 */
    if (tx - R < M) block(Math.PI, halfOut(tx - M));
    if (tx + R > pb.width - M) block(0, halfOut(pb.width - M - tx));
    if (ty - R < M) block(-Math.PI / 2, halfOut(ty - M));
    if (ty + R > pb.height - M) block(Math.PI / 2, halfOut(pb.height - M - ty));
    const norm = (a) => { a %= TAU; return a < 0 ? a + TAU : a; };
    const iv = [];
    for (const [s, e] of blocked) { const a = norm(s), b = norm(e); if (a <= b) iv.push([a, b]); else { iv.push([a, TAU]); iv.push([0, b]); } }
    iv.sort((p, q) => p[0] - q[0]);
    const merged = [];
    for (const it of iv) { const last = merged[merged.length - 1]; if (last && it[0] <= last[1] + 1e-6) last[1] = Math.max(last[1], it[1]); else merged.push([it[0], it[1]]); }
    let win = null;   /* 最大的自由扇区：{ a0 起点, w 角宽, full 整圈 } */
    for (let k = 0; k < merged.length; k++) {
      const s = merged[k][1], e = k + 1 < merged.length ? merged[k + 1][0] : merged[0][0] + TAU, w = e - s;
      if (w > 1e-6 && (!win || w > win.w)) win = { a0: s, w, full: false };
    }
    if (!win) win = { a0: -Math.PI / 2, w: TAU, full: true };
    const MINSTEP = 0.5;   /* 每瓣至少约 29° 才放得下字 */
    const cap = Math.max(2, Math.floor(win.w / MINSTEP));
    if (n > cap) { shown = hits.slice(0, Math.max(0, cap - 2)); more = hits.length - shown.length; n = shown.length + 1 + (more > 0 ? 1 : 0); }   /* 扇区窄=少开几瓣，其余进「还有 N 项」 */
    const step = win.full ? TAU / n : win.w / n, span = Math.min(step - 0.07, 2.6);   /* 每瓣上限 150°（两瓣时左右留缺口，不成两个半圆） */
    /* 读法：整圈=12 点起顺时针；扇形按人的阅读顺序排——朝上/朝下开的从左到右，朝左/朝右开的从上到下 */
    const wm = win.a0 + win.w / 2;
    const asc = win.full || (Math.abs(Math.cos(wm)) >= Math.abs(Math.sin(wm)) ? Math.cos(wm) > 0 : Math.sin(wm) < 0);
    const centerOf = (i) => (win.full ? -Math.PI / 2 + step * i : (asc ? win.a0 + step * (i + 0.5) : win.a0 + win.w - step * (i + 0.5)));
    const NS = 'http://www.w3.org/2000/svg';
    const f1 = (v) => v.toFixed(1);
    petalEl = document.createElementNS(NS, 'svg');
    petalEl.setAttribute('class', 'pg-petal');
    petalEl.setAttribute('width', f1(pb.width)); petalEl.setAttribute('height', f1(pb.height));
    panel.appendChild(petalEl);
    const el = (tag, attrs, parent) => { const x = document.createElementNS(NS, tag); for (const k in attrs || {}) x.setAttribute(k, attrs[k]); (parent || petalEl).appendChild(x); return x; };
    const g0 = el('g', { transform: 'translate(' + f1(tx) + ' ' + f1(ty) + ') scale(' + f1(fit) + ')' });
    const pt = (r, a) => f1(r * Math.cos(a)) + ' ' + f1(r * Math.sin(a));
    const arc = (r, a0, a1, sweep) => 'A ' + r + ' ' + r + ' 0 ' + (Math.abs(a1 - a0) > Math.PI ? 1 : 0) + ' ' + sweep + ' ' + pt(r, a1);
    const petalPath = (a0, a1) => {   /* 圆角环扇形=一片花瓣 */
      const rc = 10, d0 = Math.min(rc / R0, (a1 - a0) / 3), d1 = Math.min(rc / R1, (a1 - a0) / 3);
      return 'M ' + pt(R0 + rc, a0) + ' L ' + pt(R1 - rc, a0) + ' Q ' + pt(R1, a0) + ' ' + pt(R1, a0 + d1) + ' ' + arc(R1, a0 + d1, a1 - d1, 1)
        + ' Q ' + pt(R1, a1) + ' ' + pt(R1 - rc, a1) + ' L ' + pt(R0 + rc, a1) + ' Q ' + pt(R0, a1) + ' ' + pt(R0, a1 - d0) + ' ' + arc(R0, a1 - d0, a0 + d0, 0)
        + ' Q ' + pt(R0, a0) + ' ' + pt(R0 + rc, a0) + ' Z';
    };
    const items = shown.map((h) => ({ kind: 'hit', h })).concat(more > 0 ? [{ kind: 'more', n: more }] : [], [{ kind: 'ai' }]);
    const nameFs = n <= 6 ? 12.5 : 11.5, detFs = n <= 6 ? 9.5 : 9;   /* 瓣多字略小 */
    items.forEach((it, i) => {
      const mid = centerOf(i), a0 = mid - span / 2, a1 = mid + span / 2;
      const rt = R0 + (R1 - R0) * 0.6;   /* 文字放在花瓣偏外侧——那里更宽 */
      const isAi = it.kind === 'ai', isMore = it.kind === 'more', top = it.kind === 'hit' && i === 0;
      const g = el('g', { class: 'pg-petal-g' + (top ? ' top' : '') + (isAi ? ' ai' : '') + (isMore ? ' more' : '') }, g0);
      el('path', { d: petalPath(a0, a1), class: 'pt' }, g);
      const txp = f1(rt * Math.cos(mid)), typ = f1(rt * Math.sin(mid)), maxW = 2 * rt * Math.sin(span / 2) * 0.92;
      const nm = isAi ? '🤖 AI 看图' : isMore ? '还有 ' + it.n + ' 项' : it.h.name;
      const dt = isAi ? '截图问 AI 这里是什么' : isMore ? '展开列表' : [it.h.type && it.h.type !== 'ui' ? it.h.type : '', it.h.sub || (it.h.dist != null ? 'd ' + it.h.dist : '')].filter(Boolean).join(' · ');
      /* 名字放不下=折成两行（先按「·」断，「名（注）」拆成名/注，再对半断），不截字——「房屋·烟囱」截成「房屋·…」就分不清是哪个部件 */
      let lines = [nm];
      if (!isAi && !isMore && textW(nm, nameFs) > maxW) {
        const par = /^(.+?)[（(](.+)[)）]$/.exec(nm), dot = nm.indexOf('·');
        const cut = dot > 0 && textW(nm.slice(0, dot + 1), nameFs) <= maxW ? dot + 1 : par ? -1 : Math.ceil(nm.length / 2);
        const two = (a, b) => [a.replace(/·$/, ''), b.replace(/^·/, '')];   /* 断点上的「·」去掉，两行各自成词 */
        lines = (par && cut === -1 ? [par[1], par[2]] : two(nm.slice(0, cut), nm.slice(cut))).map((s) => clipTo(s, maxW, nameFs));
      }
      if (dt) lines.push(clipTo(dt, maxW, detFs));
      const t = el('text', { x: txp, y: typ, class: 'pg-petal-t' + (isAi || isMore ? ' dim' : ''), 'font-size': n <= 6 ? '' : nameFs }, g);
      lines.forEach((ln, li) => {   /* 行块整体垂直居中；末行是细节行（小字灰色） */
        const isDet = !!dt && li === lines.length - 1;
        const sp = el('tspan', { x: txp, dy: li === 0 ? (-(lines.length - 1) * 0.65).toFixed(2) + 'em' : '1.3em', class: isDet ? 'pg-petal-d' : '' }, t);
        if (isDet && n > 6) sp.setAttribute('font-size', String(detFs));
        sp.textContent = ln;
      });
      g.addEventListener('mouseenter', () => post({ cmd: 'hl.pick', i: it.kind === 'hit' ? i : -1 }));
      g.addEventListener('mouseleave', () => post({ cmd: 'hl.pick', i: -1 }));
      g.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (isAi) { closePetals(); imgPick(px, py); }
        else if (isMore) { const rest = hits.slice(MAX); closePetals(); openPickMenu(px, py, null, rest.map((h) => ({ id: h.id, name: h.name, dist: h.dist }))); }
        else { closePetals(); chooseHit(px, py, it.h); }
      });
    });
    /* 花心：候选数（小一点，少挡点击处）；点它=收起 */
    const hub = el('g', { class: 'pg-petal-g hub' }, g0);
    el('circle', { r: 13, class: 'pt' }, hub);
    el('text', { class: 'pg-petal-hubt', y: '4' }, hub).textContent = String(hits.length);
    hub.addEventListener('click', (ev) => { ev.stopPropagation(); closePetals(); });
    document.addEventListener('keydown', petalKey, true);
  };

  const onMsg = (e) => {
    const d = e.data || {};
    if (!d.__pg) return;
    if (d.kind === 'ready') { S.hooked = true; S.feat = Array.isArray(d.feat) ? d.feat : []; hookDot('on'); post({ cmd: 'scene.get' }); extLoad(); }   /* feat：钩子支持的指令（旧版打包的产物没有）；进场载入对象扩展表 */
    else if (d.kind === 'scene') { S.scene = d.nodes || []; }   /* 选择器数据源（场景树面板已退役，数据仍取） */
    else if (d.kind === 'state') {
      S.paused = !!d.paused;
      $('pg-pause').textContent = S.paused ? '▶ 继续' : '⏸ 暂停';
      $('pg-pause').classList.toggle('primary', S.paused);
    }

    else if (d.kind === 'propset') { const n3 = S.scene.find((x) => x.id === d.id); if (n3 && n3.props) n3.props[d.key] = String(d.value); }
    else if (d.kind === 'pick3d') {   /* 三维候选（按距离=遮挡顺序，顶层在前）→ 花瓣选择项 */
      if (d.err) say('sys', '拾取内部错误：' + d.err);
      openPetals(d.x, d.y, d.hits || []);
      post({ cmd: 'ext.get' });   /* 顺手取回游戏里见过的类（对象表），回灌存档 */
    }
    else if (d.kind === 'ext') extMerge(d.table);
    else if (d.kind === 'pick') {   /* 编辑模式点选（二维 canvas2D 游戏）：此处命中栈（自上而下）+ 全量列表 */
      const stack = Array.isArray(d.stack) ? d.stack : (d.entity ? [d.entity] : []);
      openPickMenu(d.x, d.y, d.entity, stack.map((s) => ({ id: s.id, name: s.name, dist: null })));
    }
    else if (d.kind === 'picksnap') {   /* 图析兜底：两图存 Run 档案 → 自动发理解单让 AI 看图识别 */
      if (!d.zoom && !d.full) { say('sys', '截图失败——请改用场景树选中或文字描述'); return; }
      fetch('/api/playground-pickimg', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ app: curApp.dir, run: curRun.runId, x: d.x, y: d.y, zoom: d.zoom, full: d.full }) })
        .then((x2) => x2.json()).then((j) => {
          if (!j.ok) { say('sys', '图析存档失败：' + j.error + '——请用文字描述'); return; }
          understand('（厂长在画面 (' + d.x + ',' + d.y + ') 处点选了场景树上没有的对象，局部放大图与全帧图已存档）请先看图识别这是什么，再决定怎么处理。', false, j);
        }).catch((err) => say('sys', '图析网络异常：' + err.message));
    }
    else if (d.kind === 'framesnap') {   /* 截当前帧（v1.2.0 厂长「可随时拾取游戏画面」）：存 Run 档案 → 发给 AI 看 */
      fetch('/api/playground-frame', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ app: curApp.dir, run: curRun.runId, png: d.png, w: d.w, h: d.h }) })
        .then((x2) => x2.json()).then((j) => {
          if (!j.ok) { say('sys', '截帧存档失败：' + j.error); return; }
          S.frame = { path: j.path, w: d.w, h: d.h, texts: d.domText || [], blank: !!d.canvasBlank };
          S.ledger.push({ kind: 'frame', text: '📸 截帧 ' + d.w + '×' + d.h + (d.canvasBlank ? '（界面页：画布为空，附界面文字）' : '') }); renderLedger();
          const typed = $('pg-input').value.trim();
          if (typed) { $('pg-input').value = ''; understand(typed, false); }   /* 输入框里有话=带着这张帧一起发 */
          else understand('（厂长截取了当前画面' + (d.canvasBlank ? '——画布还是空的，当前是界面页' : '') + (d.domText && d.domText.length ? '；画面上的界面文字：' + d.domText.join(' / ') : '')
            + '）先看图：对照本单基准的画风节与刻度，说最该改的 3 处。', false);
        }).catch((err) => say('sys', '截帧网络异常：' + err.message));
    }
    else if (d.kind === 'swapped') hintbar('✓ 已换装 ' + d.file + '（未固化，刷新还原）');
    else if (d.kind === 'error') hintbar('调改台：' + d.text);
  };
  window.addEventListener('message', onMsg);
  m._pgremove = () => window.removeEventListener('message', onMsg);
  /* 工具栏（2026-11-20 v4.1：⏸ 暂停回炉=停 gameloop 定格画面方便编辑找问题；点选/截帧仍退役） */
  $('pg-exit').onclick = closePlayground;
  $('pg-pause').onclick = () => { closePetals(); closePickMenu(); post({ cmd: 'pause', on: !S.paused }); };   /* 继续/暂停切换：选取浮层一并关闭（2026-11-22 厂长实录） */
  $('pg-snap').onclick = () => {   /* 截当前帧（v1.2.0）：钩子在游戏画完那一帧里截原尺寸 */
    if (!S.hooked) { hintbar('调改台：未连接到游戏（旧产物没有钩子）——截不了'); return; }
    if (!(S.feat || []).includes('frame.snap')) { hintbar('📸 这个游戏是旧版打包的（钩子里没有截帧指令）——在调教台让 AI 改一次会自动重打包，之后就有了'); return; }
    hintbar('📸 截图中…');
    post({ cmd: 'frame.snap' });
  };
  const stashAll = $('pg-stash-all');
  if (stashAll) stashAll.onclick = () => stash();
  $('pg-summary').onclick = () => {   /* 开发总结师（v1.2.0）：按钮触发——先刷新事实单（零 AI），再派 AI 按五节模板写 总结.md */
    const b = $('pg-summary');
    b.disabled = true; b.textContent = '📝 总结中…';
    const row = sayThinking();
    row.querySelector('span').innerHTML = '开发总结师在写总结<span class="pg-dots"><i></i><i></i><i></i></span>（读事实单与调教记录，约 1~3 分钟）';
    writeSummary((ok, j) => {
      row.remove();
      b.disabled = false; b.textContent = '📝 写总结';
      if (!ok) { say('sys', '总结未成：' + (j.error || j.reply || j.state || '（无回执）')); return; }
      say('ai', '📝 开发总结已写入：' + j.path + '（' + j.chars + ' 字）；事实单：' + j.facts);
    });
  };
  $('pg-play').onclick = () => { window.open(gameURL + (gameURL.includes('?') ? '&' : '?') + 'play=' + Date.now(), '_blank'); };
  $('pg-res').onclick = () => openResources();
  $('pg-cp').onchange = (e) => {
    const cp = e.target.value;
    if (!cp) return;
    const doIt = () => fetch('/api/playground-rollback', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: curApp.dir, run: curRun.runId, cp: Number(cp) }) })
      .then((x) => x.json()).then((j) => {
        hintbar(j.ok ? '✓ 已回滚到 cp-' + cp : '回滚失败：' + j.error);
        loadCps(); reloadGame();
        S.ledger.push({ kind: 'rebuild', text: '回滚到 cp-' + cp }); renderLedger();
      }).catch((err) => hintbar('回滚失败：' + err.message));
    if (confirm('回滚到 cp-' + cp + '？（当前源码会先自动存一档）')) doIt();
    e.target.value = '';
  };
  /* ── 聊天 = 改前确认环（2026-11-20 厂长拍板）：理解卡（相近选项+自定义）反复迭代 → 确定性选项 →
     开工闸（顺带问「保存全部热改？」）→ 才真改。废话/纯提问在理解单就被兜住，不派改单 ── */
  const mkCtx = () => ({
    sel: S.sel ? { id: S.sel.id, name: S.sel.name, type: S.sel.type || '' } : null,
    scene: S.scene.slice(0, 60).map((n) => (n.group ? '[' + n.group + '] ' : '') + n.name + (n.type ? '(' + n.type + ')' : '')
      + (n.type === 'config' && n.props && n.props.value !== undefined ? '=' + n.props.value : '')).join('；').slice(0, 1600),
    ledger: S.ledger.slice(-12).map((l) => (l.kind === 'hot' ? '[未固化]' : '[已固化]') + l.text).join('；').slice(0, 900),
  });
  const understand = (text, isFollow, pick) => {
    const notes = S.notes.filter((n) => true);
    say('me', (isFollow ? '↳ 补充：' : '') + text.slice(0, 120) + (notes.length ? '（附元素 ×' + notes.length + '）' : '') + (S.frame ? ' 📸带截帧' : ''));
    $('pg-input').value = '';
    S.notes = []; renderChips();
    const thinkRow = sayThinking();
    const doneThink = () => { thinkRow.remove(); };
    const btn = $('pg-send');
    btn.disabled = true; btn.textContent = '理解中…';
    const sentFrame = S.frame;   /* 截帧随单发出；成功后才清（失败可重发） */
    fetch('/api/playground-understand', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: curApp.dir, run: curRun.runId, message: text, notes, history: S.history.slice(-8, -1), ctx: mkCtx(), pick: pick || undefined, frame: sentFrame || undefined }) })
      .then((x) => x.json()).then((j) => {
        doneThink();
        btn.disabled = false; btn.textContent = '发送';
        if (!j.ok) { say('sys', '理解单失败：' + j.error + '——可直接再发或点行尾💾固化'); return; }
        if (sentFrame && S.frame === sentFrame) S.frame = null;
        const u = j.understand;
        if (!u) { say('ai', String(j.raw || '（理解单无结构化回执）')); return; }   /* 容错：非 JSON 当纯文本回复 */
        if (Array.isArray(u.items) && u.items.length === 1 && !Array.isArray(u.items[0].options) === false) {
          const it = u.items[0];   // 单条 items 退化为单卡（保持轻流程）
          u = { needChange: true, summary: it.summary || it.text || '', plan: it.plan || [], options: it.options || [] };
        }
        if (u.needChange === false) { S.pend = null; syncPlaceholder(); say('ai', u.reply || '这条无需改动。'); return; }
        if (u.needChange !== true) { say('ai', String(j.raw || '（理解单结构异常——请重发或换种说法）')); return; }
        S.pend = text; syncPlaceholder();
        renderUCard(text, u);
      }).catch((err) => { doneThink(); btn.disabled = false; btn.textContent = '发送'; say('sys', '网络异常：' + err.message); });
  };
  const syncPlaceholder = () => { const ta = $('pg-input'); ta.placeholder = S.pend ? '补充说明你的意思（确认环迭代中）…' : '一行一条意见（Enter 换行，可多条一起发）· ⏸ 后点画面可标记对象…'; };
  /* 理解卡：总结+计划+相近选项；非确定性选项→带着选择再迭代；final 选项→开工闸；多条意见=多议题卡（逐条确认） */
  const renderUCard = (originText, u) => {
    if (Array.isArray(u.items) && u.items.length > 1) { renderMultiCard(originText, u); return; }
    S.cardSeq = (S.cardSeq || 0) + 1;
    const seq = S.cardSeq;
    const box = $('pg-msgs');
    const card = document.createElement('div');
    card.className = 'pg-msg ai pg-ucard';
    const plan = (u.plan || []).slice(0, 6).map((p) => '<li>' + esc(String(p)) + '</li>').join('');
    const opts = (u.options || []).slice(0, 4).map((o, i) => '<button type="button" class="pg-optbtn' + (o.final ? ' primary' : '') + '" data-oi="' + i + '">'
      + '<b>' + (o.final ? '✅ ' : String.fromCharCode(65 + i) + '、') + esc(o.label || ('选项' + (i + 1))) + '</b>'
      + (o.desc && o.desc !== o.label ? '<span>' + esc(o.desc) + '</span>' : '') + '</button>').join('');
    card.innerHTML = '<b>AI</b><span>'
      + '<div class="pg-uq">🤔 ' + esc(u.summary || '请确认改法：') + '</div>'
      + (plan ? '<ul class="pg-uplan">' + plan + '</ul>' : '')
      + (opts ? '<div class="pg-uopts-v">' + opts + '</div>'
        + '<div class="pg-ucustom">都不是？直接打字说明，AI 重新理解</div>' : '')
      + '</span>';
    box.appendChild(card);
    box.scrollTop = box.scrollHeight;
    card.querySelectorAll('button[data-oi]').forEach((b) => {
      b.onclick = () => {
        if (seq !== S.cardSeq) return;   /* 旧卡按钮失效（已被后续迭代取代） */
        S.cardSeq++;
        const o = (u.options || [])[Number(b.dataset.oi)] || {};
        if (o.final) gate(originText, u, o);
        else understand(originText + '\n（厂长已选：「' + (o.label || '') + '」' + (o.desc ? '——' + o.desc : '') + '，请据此细化理解继续出选项）', true);
      };
    });
  };
  /* 多议题卡（草稿篮）：每条独立出选项独立确认，「全部按推荐」一键采纳，全确认后开工 */
  const renderMultiCard = (originText, u) => {
    S.cardSeq = (S.cardSeq || 0) + 1;
    const seq = S.cardSeq;
    const picks = new Array(u.items.length).fill(null);
    const box = $('pg-msgs');
    const card = document.createElement('div');
    card.className = 'pg-msg ai pg-ucard';
    card.innerHTML = '<b>AI</b><span><div class="pg-usum">🤔 共 ' + u.items.length + ' 条意见（逐条确认，或一键采纳推荐）：</div>'
      + u.items.map((it, i) => '<div class="pg-uitem" data-ii="' + i + '"><div class="pg-uq">' + (i + 1) + '. ' + esc(String(it.text || '')) + '</div>'
        + (it.summary && it.summary !== it.text ? '<div class="pg-usum">🤔 ' + esc(String(it.summary)) + '</div>' : '')
        + '<div class="pg-uopts-v">' + (it.options || []).slice(0, 3).map((o, j) => '<button type="button" class="pg-optbtn' + (o.final ? ' primary' : '') + '" data-ii="' + i + '" data-oi="' + j + '">'
          + '<b>' + (o.final ? '✅ ' : String.fromCharCode(65 + j) + '、') + esc(o.label || '') + '</b>'
          + (o.desc && o.desc !== o.label ? '<span>' + esc(o.desc) + '</span>' : '') + '</button>').join('') + '</div></div>').join('')
      + '<div class="pg-uopts"><button type="button" class="btn btn-sm" id="pg-mu-all">✅ 全部按推荐</button>'
        + '<button type="button" class="btn btn-sm primary" id="pg-mu-go" disabled>🚀 确认开工</button></div>'
      + '<div class="pg-ucustom">✏ 不对？直接打字补充（自定义），AI 重新理解</div></span>';
    box.appendChild(card);
    box.scrollTop = box.scrollHeight;
    const refresh = () => {
      card.querySelectorAll('.pg-uitem').forEach((el, i) => {
        el.classList.toggle('done', !!picks[i]);
        const head = el.querySelector('.pg-usum');
        head.textContent = (i + 1) + '. ' + (u.items[i].text || '') + (picks[i] ? ' ✅ ' + picks[i].label : (u.items[i].summary ? ' —— ' + u.items[i].summary : ''));
      });
      card.querySelector('#pg-mu-go').disabled = !picks.every(Boolean);
    };
    card.querySelectorAll('button[data-oi]').forEach((b) => {
      b.onclick = () => {
        if (seq !== S.cardSeq) return;
        const i = Number(b.dataset.ii);
        const o = (u.items[i].options || [])[Number(b.dataset.oi)];
        if (!o) return;
        if (!o.final) { understand(originText + '\n（第' + (i + 1) + '条厂长已选「' + o.label + '」，请细化该条后重出全部理解）', true); return; }
        picks[i] = o; refresh();
      };
    });
    card.querySelector('#pg-mu-all').onclick = () => {
      if (seq !== S.cardSeq) return;
      for (let i = 0; i < u.items.length; i++) {
        const o = (u.items[i].options || []).find((x) => x.final) || (u.items[i].options || [])[0];
        if (o) picks[i] = o;
      }
      refresh();
    };
    card.querySelector('#pg-mu-go').onclick = () => {
      if (seq !== S.cardSeq || !picks.every(Boolean)) return;
      S.cardSeq++;
      gate2('【已确认·' + u.items.length + ' 条】' + picks.map((o, i) => (i + 1) + '. ' + (o.desc || o.label)).join('；'));
    };
  };
  /* 开工闸：确定性选项已选定——有未保存热改先问「保存？（是/否）」（2026-11-20 厂长拍板，替代全局保存按钮） */
  const gate = (originText, u, opt) => {
    gate2('【已确认】' + (opt.desc || opt.label || u.summary || originText));
  };
  const gate2 = (finalText) => {
    S.pend = null; syncPlaceholder();
    const hots = S.ledger.filter((l) => l.kind === 'hot');
    const box = $('pg-msgs');
    const card = document.createElement('div');
    card.className = 'pg-msg ai pg-ucard';
    card.innerHTML = '<b>AI</b><span><div class="pg-usum">📌 已确认：' + esc(finalText) + '</div>'
      + (hots.length
        ? '<div class="pg-usum">💾 检测到 ' + hots.length + ' 条未保存热改（场景树直改，重打包后会丢）</div><div class="pg-uopts">'
          + '<button type="button" class="btn btn-sm primary" id="pg-g-save">💾 保存热改并开工</button>'
          + '<button type="button" class="btn btn-sm" id="pg-g-go">不保存，直接开工</button></div>'
        : '<div class="pg-uopts"><button type="button" class="btn btn-sm primary" id="pg-g-go">🚀 开工</button></div>')
      + '</span>';
    box.appendChild(card);
    box.scrollTop = box.scrollHeight;
    const run = (withHots) => {
      S.cardSeq++;
      let msg = finalText;
      if (withHots) msg += '\n并把以下热改一并固化进源码（写进 GAME_CONFIG 初值/对应资源）：' + hots.map((l) => l.text).join('；');
      if (withHots) for (const l of S.ledger) if (l.kind === 'hot') l.kind = 'rebuild';
      renderLedger();
      execModify(msg);
    };
    const bs = card.querySelector('#pg-g-save');
    if (bs) bs.onclick = () => run(true);
    card.querySelector('#pg-g-go').onclick = () => run(false);
  };
  /* 真改（确认后唯一入口）：走现有改单——存档→调改工改源码→重打包→热载 */
  const execModify = (text) => {
    say('me', text.length > 160 ? text.slice(0, 160) + '…' : text);
    const workRow = sayThinking();
    workRow.querySelector('span').innerHTML = '修改中<span class="pg-dots"><i></i><i></i><i></i></span>（改源码+重打包，约 1~3 分钟）';
    const doneWork = () => { workRow.remove(); };
    const btn = $('pg-send');
    btn.disabled = true; btn.textContent = '修改中…';
    fetch('/api/playground-chat', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: curApp.dir, run: curRun.runId, message: text, notes: [], history: S.history.slice(-8, -1), ctx: mkCtx() }) })
      .then((x) => x.json()).then((j) => {
        doneWork();
        btn.disabled = false; btn.textContent = '发送';
        if (!j.ok) { say('sys', '失败：' + j.error); return; }
        say('ai', (j.reply || '（无回执）') + (j.rebuilt ? '〔✓ 已重打包，热载刷新〕' : '〔未重打包' + (j.packTail ? '：' + j.packTail : '') + '〕'));
        if (j.rebuilt) { S.ledger.push({ kind: 'rebuild', text: text.slice(0, 40) }); renderLedger(); reloadGame(); loadCps(); }
      }).catch((err) => { doneWork(); btn.disabled = false; btn.textContent = '发送'; say('sys', '网络异常：' + err.message); });
  };
  const send = () => {
    /* 草稿篮（2026-11-20 拍板）：一行一条意见，Enter 只换行——多条一次理解逐条出选项，一次开工 */
    const lines = $('pg-input').value.split('\n').map((t) => t.trim()).filter(Boolean);
    if (!lines.length) return;
    if (S.pend) understand(S.pend + '\n（厂长补充：' + lines.join('；') + '）', true);
    else understand(lines.length > 1 ? lines.map((t, i) => (i + 1) + '. ' + t).join('\n') : lines[0], lines.length > 1);
  };
  $('pg-send').onclick = send;
  $('pg-input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); });
  /* 验收裁决（2026-11-20 拍板：验收即调改，裁决就在调改台） */
  const verdict = (action, reason) => fetch('/api/flow-action', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app: curApp.dir, run: curRun.runId, action, reason }) })
    .then((x) => x.json()).then((j) => {
      hintbar(j.ok ? (action === 'accept' ? '✓ 验收通过——发布官归档中' : '↩ 已驳回——返工中') : '提交失败：' + j.error);
      if (j.ok) { closePlayground(); flowKey = ''; refreshRuns(); setFlowPoll(); }
    }).catch((e) => hintbar('提交失败：' + e.message));
  $('pg-accept').onclick = () => { if (confirm('验收通过？发布官归档，流程完结。')) verdict('accept', ''); };
  $('pg-reject').onclick = () => {
    const parts = [];
    for (const n of S.notes) if (n.note) parts.push('「' + (n.entity || n.layer || '未标注') + '」' + (n.x ? '(' + n.x + ',' + n.y + ')' : '') + '：' + n.note);
    for (const l of S.ledger) parts.push((l.kind === 'hot' ? '〔未固化热改〕' : '〔已固化〕') + l.text);
    verdict('reject', parts.length ? '【调改台】' + parts.join('；').slice(0, 180) : '【调改台】见对话记录');
  };
  /* 启动 */
  frame.src = gameURL;
  syncPlaceholder();
  loadObjs();   /* v1.2.0 资源对象面板 */
  /* 会话存档恢复（2026-11-20 厂长拍板「单独存档」）：chat.ndjson 回放，重进调改台不丢历史；AI 上下文同步预填 */
  const ready = () => say('sys', '调改台就绪：场景树选元素（直改即时生效 · 💾 单项固化 · 📌 发给对话）。发意见先出理解卡（选项+自定义反复确认），点确定性选项才开工，开工前会问是否保存热改。🎮 试玩开独立窗口。');
  fetch('/api/playground-history?app=' + encodeURIComponent(curApp.dir) + '&run=' + encodeURIComponent(curRun.runId))
    .then((x) => x.json()).then((j) => {
      if (j.ok && (j.list || []).length) {
        const box = $('pg-msgs');
        for (const h of j.list.slice(-24)) {
          const role = h.role === 'me' ? 'me' : h.role === 'ai' ? 'ai' : 'sys';
          if (role !== 'sys') S.history.push({ role, text: h.text });
          const row = document.createElement('div');
          row.className = 'pg-msg ' + role + ' hist';
          row.innerHTML = '<b>' + (role === 'me' ? '我' : role === 'ai' ? 'AI' : '·') + '</b><span>' + esc((h.ts || '').slice(11, 16) + ' ' + h.text) + '</span>';
          box.appendChild(row);
        }
        const sep = document.createElement('div');
        sep.className = 'pg-msg sys';
        sep.innerHTML = '<span>── 以上为存档历史（会话恢复）──</span>';
        box.appendChild(sep);
        box.scrollTop = box.scrollHeight;
      }
      ready();
    }).catch(() => ready());
  loadCps();
  renderChips(); renderLedger();
  clearTimeout(m._pgTimer);
  m._pgTimer = setTimeout(() => { if (!S.hooked) hookDot('off'); }, 2500);
}

/* ── 终止 Run（两段确认）── */
let abortArmed = false, abortTimer = null;
function abortRun(btn) {
  if (!abortArmed) {
    abortArmed = true;
    btn.textContent = '确认终止';
    hintbar('再点一次「确认终止」—— Run 将标记 cancelled，已产出文件保留');
    clearTimeout(abortTimer);
    abortTimer = setTimeout(() => { abortArmed = false; btn.textContent = '终止'; }, 3200);
    return;
  }
  abortArmed = false;
  clearTimeout(abortTimer);
  btn.textContent = '终止';
  fetch('/api/flow-action', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app: curApp.dir, run: curRun.runId, action: 'abort' }) })
    .then((x) => x.json()).then((j) => {
      hintbar(j.ok ? 'Run 已终止' : '终止失败：' + j.error);
      flowKey = '';
      refreshRuns();
    }).catch((e) => hintbar('终止失败：' + e.message));
}
/* ── 删除 Run（两段确认；非 running/ready 才可删，永久删整个 Run 目录不设回收站）── */
let deleteArmed = false, deleteTimer = null;
function deleteRun(btn) {
  if (!deleteArmed) {
    deleteArmed = true;
    btn.textContent = '确认删除';
    hintbar('再点一次「确认删除」—— 将永久删除该 Run 目录，产物一并删除');
    clearTimeout(deleteTimer);
    deleteTimer = setTimeout(() => { deleteArmed = false; btn.textContent = '删除'; }, 3200);
    return;
  }
  deleteArmed = false;
  clearTimeout(deleteTimer);
  btn.textContent = '删除';
  fetch('/api/flow-delete', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app: curApp.dir, run: curRun.runId }) })
    .then((x) => x.json()).then((j) => {
      if (!j.ok) { hintbar('删除失败：' + j.error); return; }
      hintbar('Run 已删除');
      applyRun(null);
      refreshRuns();
    }).catch((e) => hintbar('删除失败：' + e.message));
}
/* ── 全景轮询：Run 活跃期间 1.6s 拉一次详情，变化才重绘 ── */
function setFlowPoll() {
  clearInterval(flowTimer);
  flowTimer = null;
  const active = uiMode === 'factory' && curApp && curRun && curRun.kind === 'run' && ['running', 'ready', 'needs-human', 'failed', 'cancelled'].includes(curRun.status);
  if (!active) return;
  /* 失败/取消也保持慢速轮询（011 实录教训）：「失败」不是终局——检查器重试/外部 API 随时拉起产线，
     轮询是前端唯一传感器，冻结在旧快照=用户看到假失败；状态翻回 running 后 refreshRuns→setFlowPoll
     自动提速回 1.6s */
  const slow = ['failed', 'cancelled'].includes(curRun.status);
  flowTimer = setInterval(async () => {
    if (!['流程视图', 'Bot 库', '结果视图'].includes(curView)) return;
    const d = await fetchFlowDetail();
    if (!d) return;
    const key = d.state.updated_at + '|' + d.state.status + '|' + d.state.round + '|' + (d.artifacts?.length || 0);
    if (key === flowKey) return;
    flowKey = key;
    refreshRuns();          /* 任务列状态/进度 + 舞台重绘（含本视图） */
    renderInsp();           /* 检查器「节点」页签同步刷新（FLOW 已是最新，fetchFlowDetail 先于 key 比对） */
  }, slow ? 10000 : 1600);
}
/* ── 检查器：流程节点 / bot 详情面板 ── */
function flowNodePanel() {
  const s = (FLOW.flow.steps || []).find((x) => x.id === flowNode);
  if (!s) return '<p class="insp-tip">节点不存在。</p>';
  const st = FLOW.state.steps[s.id] || {};
  const bot = (FLOW.flow.bots || []).find((b) => b.id === s.bot) || {};
  const [sl, sc] = STEP_STATE[st.state] || [st.state, 's-pending'];
  const msgs = (FLOW.events || []).filter((e) => e.from === s.bot || e.to === s.bot).slice(-12).reverse();
  const canRetry = ['failed', 'cancelled'].includes(st.state);
  const tm = (t) => String(t || '').slice(11, 19) || '—';
  return '<div class="insp-title-row"><span class="bot-av">' + esc(bot.avatar || '🤖') + '</span><div><b>' + esc(s.name) + '</b><div class="mono insp-sub">' + esc(s.id) + ' · ' + esc(s.mode) + '</div></div></div>'
    + '<dl class="kv" style="margin-top:10px">'
    + '<dt>状态</dt><dd>' + sl + '（' + esc(st.state || '') + '）</dd>'
    + '<dt>负责 bot</dt><dd>' + esc(bot.name || s.bot || '—') + '</dd>'
    + '<dt>尝试</dt><dd>第 ' + (st.attempt || 0) + ' 次 · ' + esc(st.engine || '—') + '</dd>'
    + '<dt>起止</dt><dd class="mono">' + esc(tm(st.started_at) + ' → ' + tm(st.finished_at)) + '</dd>'
    + '<dt>交付契约</dt><dd>' + esc(s.out) + '</dd>'
    + '<dt>验收</dt><dd>' + esc(s.accept || '—') + '</dd>'
    + '<dt>产物</dt><dd>' + (st.artifact ? esc(st.artifact) : '—') + '</dd>'
    + (st.error ? '<dt>错误</dt><dd class="mono" style="color:var(--st-failed,#c0453e)">' + esc(st.error) + '</dd>' : '')
    + '<dt>日志</dt><dd>' + esc(st.log || '—') + '<button type="button" class="path-btn" data-open="' + esc(curRun.dir + '/stages/' + s.id) + '">打开</button></dd>'
    + '</dl>'
    + (canRetry ? '<div class="actions" style="margin-top:10px"><button type="button" class="btn" id="node-retry-btn" data-node="' + esc(s.id) + '">↻ 重试此节点</button><span class="retry-note">节点回待跑并派生 runner 续走产线</span></div>' : '')
    + '<div class="insp-sec"><div class="insp-k">通信 · 最近 ' + msgs.length + ' 条</div>'
    + '<div class="loglines">' + (msgs.length ? msgs.map((e) => '<div>' + (e.ts || '').slice(11, 19) + ' ' + esc(e.from) + '→' + esc(e.to) + ' ' + esc(e.text || e.kind) + '</div>').join('') : '<div>暂无</div>') + '</div></div>';
}
/* 节点重试：/api/flow-retry（server 守卫：仅 failed|cancelled、runner 存活拒单）→ 拉新详情 + 全列刷新 */
async function retryNode(stepId) {
  if (!curApp || !curRun || curRun.kind !== 'run') return;
  try {
    const j = await fetch('/api/flow-retry', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: curApp.dir, run: curRun.runId, step: stepId }) }).then((x) => x.json());
    if (!j.ok) { alert('重试失败：' + j.error); return; }
    await fetchFlowDetail();
    refreshRuns();
    if (inspTab === '节点') renderInsp();
  } catch (e) { alert('重试失败：' + e.message); }
}
function flowBotPanel() {
  const b = (FLOW.bots || []).find((x) => x.id === flowBot);
  if (!b) return '<p class="insp-tip">Bot 不存在。</p>';
  const jobs = (FLOW.state.steps ? Object.values(FLOW.state.steps).filter((x) => x.bot === b.id && x.state === 'done').length : 0);
  const msgs = (FLOW.events || []).filter((e) => e.from === b.id || e.to === b.id).slice(-12).reverse();
  return '<div class="insp-title-row"><span class="bot-av">' + esc(b.avatar || '🤖') + '</span><div><b>' + esc(b.name) + '</b><div class="mono insp-sub">' + esc(b.id) + ' · bot 卡</div></div></div>'
    + '<dl class="kv" style="margin-top:10px">'
    + '<dt>岗位</dt><dd>' + esc(b.role || '') + '</dd>'
    + '<dt>类别</dt><dd>' + esc(b.kind) + '</dd>'
    + '<dt>引擎</dt><dd>' + esc(b.engine) + '</dd>'
    + '<dt>能力</dt><dd>' + esc(b.caps || '—') + '</dd>'
    + '<dt>战绩</dt><dd>完成任务 ' + jobs + ' · 通信 ' + ((b.stats?.msgs) || 0) + ' 条</dd>'
    + '</dl>'
    + '<div class="insp-sec"><div class="insp-k">通信 · 最近 ' + msgs.length + ' 条</div>'
    + '<div class="loglines">' + (msgs.length ? msgs.map((e) => '<div>' + (e.ts || '').slice(11, 19) + ' ' + esc(e.from) + '→' + esc(e.to) + ' ' + esc(e.text || e.kind) + '</div>').join('') : '<div>暂无</div>') + '</div></div>';
}
/* 引擎模式收尾：脚本载入即接线完成（工厂模式为默认态） */
/* 调试导出（只读）：检查器/排障用 */
window.__dbg = () => ({ curApp: curApp && curApp.dir, curRun: curRun && curRun.runId, kind: curRun && curRun.kind, status: curRun && curRun.status, curView, flowFetching, FLOW: !!FLOW, flowKey });
