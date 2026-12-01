/* __PLAYGROUND__ 运行时钩子 v5（调改台 · 2026-11-20 场景树=指错地图）：packer 在 <body> 开Tag 后立即注入（先于游戏脚本）。
   本版定位（厂长拍板「所见即所树」）：树是用户指错的地图，不是数据清单——
   - scene.get 快照带 parent（前端组层次树）；GAME_CONFIG/资产降级为「⚙系统」组节点（props.value 仍直绑真实配置）；
   - 覆盖层（透明 canvas 盖游戏上，pointer-events:none）：hl.set 高亮描边+名字标签、marks.set 编号标记点——
     用 rawRaf 独立循环重画，游戏暂停时依然显示；
   - pause = 编辑模式：rAF 挂起停摆 gameloop + 画布可点选（xywh 命中，后注册=上层）→ send pick（前端树选中+标记）；
   - prop.set 直改即生效（实体走存取器、配置走 setPath）；asset.swap 即时换装。
   与父页 postMessage 通讯（协议 {__pg:1, cmd|kind}）；无父页（试玩独立窗口）时静默无害。 */
export const PLAYGROUND_SRC = `
(function () {
  if (window.__PLAYGROUND__) return;
  var P = window.__PLAYGROUND__ = { paused: false, held: [], step: 0, on: false, hl: null, marks: [], pickHl: null, lastPick: null, v3: null, pickErr: '' };
  /* WebGL 截帧保障（v1.2.0 · 2026-11-23）：调改台在场时 WebGL 上下文一律 preserveDrawingBuffer——绘制缓冲区帧间不清空，
     drawImage(canvas) 随时能取到最后一帧（否则只有帧内那一瞬能截，暂停/定格后截到的是黑的）。只在调改台里生效：独立试玩窗口无钩子。 */
  (function () {
    var wrap = function (proto) {
      if (!proto || !proto.getContext || proto.__pgWrapped) return;
      var orig = proto.getContext;
      proto.getContext = function (type, attrs) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') attrs = Object.assign({}, attrs || {}, { preserveDrawingBuffer: true });
        return orig.call(this, type, attrs);
      };
      proto.__pgWrapped = 1;
    };
    try { wrap(HTMLCanvasElement.prototype); if (typeof OffscreenCanvas !== 'undefined') wrap(OffscreenCanvas.prototype); } catch (e) {}
  })();
  /* 编辑态专用十字光标（2026-11-22 厂长拍板「选取时鼠标换一种样式」）：⏸ 进入选取态——
     隐藏游戏自绘准星（.pt-cursor），显示调改台十字（青色细线+中心圈，与游玩态金色准星区分） */
  (function () {
    var st = document.createElement('style');
    st.textContent = '.pg-edit .pt-cursor{display:none!important}' +
      /* 选取态=游戏界面整体不吃鼠标（2026-11-23 厂长实录「点 UI 不弹候选，选取鼠标与 UI 有了反应」）：
         界面元素一律 pointer-events:none——点击穿透到画布（拾取处理只认画布上的点击）、悬停样式失效；系统光标隐藏，只留调改台十字。
         游戏画布（.pg-gamecanvas，进选取态时打标）恢复可点 */
      '.pg-edit *{pointer-events:none !important;cursor:none !important}' +
      '.pg-edit canvas.pg-gamecanvas{pointer-events:auto !important}' +
      '.pg-editcur{position:fixed;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none;z-index:98;display:none}' +
      '.pg-editcur.on{display:block}' +
      '.pg-editcur svg{display:block;width:34px;height:34px;overflow:visible;filter:drop-shadow(0 0 3px rgba(140,220,255,.9))}' +
      '.pg-editcur .cc{transform-origin:17px 17px;transform-box:view-box;animation:pgccspin 3.2s linear infinite}' +
      '@keyframes pgccspin{to{transform:rotate(360deg)}}';
    document.head.appendChild(st);
    var cur = document.createElement('div');
    cur.className = 'pg-editcur';
    cur.innerHTML = '<svg viewBox="0 0 34 34"><g class="cc">' +
      '<line x1="17" y1="2" x2="17" y2="11" stroke="#8cdcff" stroke-width="2"/>' +
      '<line x1="17" y1="23" x2="17" y2="32" stroke="#8cdcff" stroke-width="2"/>' +
      '<line x1="2" y1="17" x2="11" y2="17" stroke="#8cdcff" stroke-width="2"/>' +
      '<line x1="23" y1="17" x2="32" y2="17" stroke="#8cdcff" stroke-width="2"/>' +
      '<circle cx="17" cy="17" r="3.4" fill="none" stroke="#8cdcff" stroke-width="2"/></g></svg>';
    document.body.appendChild(cur);
    P.editCur = cur;
    window.addEventListener('pointermove', function (e) {
      if (!P.on || !cur) return;
      cur.style.left = e.clientX + 'px';
      cur.style.top = e.clientY + 'px';
    }, { passive: true, capture: true });   /* 捕获阶段（window）：要先于下方「编辑态输入静默」拿到移动——静默在 document 捕获阶段就掐断传播 */
  })();
  /* 资源寻址层已拆成独立脚本（bots/_pgaddr.mjs，打包器在调试版/发布版里都注入）——它属于打包运行时，不属于调试层。
     2026-11-23 实录：放在钩子里时发布版（不注入钩子）贴图全丢、世界又变回素纸。 */
  var send = function (obj) { try { parent.postMessage(Object.assign({ __pg: 1 }, obj), '*'); } catch (e) {} };
  /* rAF 包裹：暂停=游戏整体停摆（gameloop 回调不再被调用，画面定格）；恢复=续跑 */
  var rawRaf = window.requestAnimationFrame.bind(window);
  /* 截当前帧（v1.2.0 · 2026-11-23）：请求挂 P.snapReq，等游戏画完这一帧再截——WebGL 画布的绘制缓冲区帧间会被清空，
     事后截是黑的，必须在游戏回调之后、同一帧里 drawImage */
  /* 深度遍历（2026-11-27）：body 下全部元素，连同开放中的 Shadow DOM 里面的。
     界面库常用 Shadow DOM 隔离样式，querySelectorAll 进不去——018 实录：点血条/生命数/经验条/波次/金币，
     候选全是界面后面的三维场景（page、纸片批次、旅人），界面元素一个都不出来，厂长只能选「看图识别」被带偏 */
  var deepAll = function () {
    var out = [];
    var walk = function (node) {
      for (var n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType !== 1) continue;
        out.push(n);
        if (n.shadowRoot) walk(n.shadowRoot);
        walk(n);
      }
    };
    try { walk(document.body); } catch (e) {}
    return out;
  };
  /* 页面上看得见的界面文字（DOM：标题/按钮/HUD）——画布截图里没有它们；标题页常是「空画布 + DOM 界面」（2026-11-23 实测踩坑） */
  var visibleTexts = function () {
    var out = [];
    try {
      var all = deepAll(), TAGS = { H1: 1, H2: 1, H3: 1, P: 1, SPAN: 1, BUTTON: 1, A: 1, LABEL: 1, DIV: 1, LI: 1, TD: 1 };
      for (var i = 0; i < all.length && out.length < 16; i++) {
        var el = all[i];
        if (!TAGS[el.tagName]) continue;
        var own = '';
        for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3) own += n.nodeValue;
        own = own.replace(new RegExp('[ ' + String.fromCharCode(9, 10, 13) + ']+', 'g'), ' ').trim();   /* 钩子源码在模板字符串里，正则不能写 \s（反斜杠会被吃成 s+，把字母 s 换成空格）——2026-11-23 修 */
        if (!own || own.length > 40) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
        if (out.indexOf(own) < 0) out.push(own);
      }
    } catch (e) {}
    return out;
  };
  var snapNow = function (final) {
    if (!P.snapReq) return;
    var mode = P.snapReq;
    try {
      var sc = document.querySelector('canvas');
      if (!sc) { P.snapReq = 0; send({ kind: 'error', text: '无 canvas 可截' }); return; }
      var oc = document.createElement('canvas'); oc.width = sc.width; oc.height = sc.height;
      var og = oc.getContext('2d'); og.drawImage(sc, 0, 0);
      var d = og.getImageData(0, 0, oc.width, oc.height).data, opaque = 0;
      for (var si = 3; si < d.length; si += 3988) if (d[si] > 8) opaque++;   /* 抽样：有可见像素才算截到 */
      var texts = opaque ? [] : visibleTexts();
      if (!opaque && !texts.length) {
        if (!final) return;                                    /* 还没到最后一试：留着请求，等下一帧/下一次重试 */
        if (mode === 'direct') { P.snapReq = 1; return; }     /* 暂停态直截是空的：转成等补帧 */
        P.snapReq = 0; send({ kind: 'error', text: '截到的是空画面——让游戏跑起来（▶ 继续）再截' }); return;
      }
      P.snapReq = 0;
      if (!opaque) {   /* 画布是空的但页面上有界面：出一张「页面底色 + 画布」的帧，界面文字随帧带给 AI（别当失败） */
        var bgc = ''; try { bgc = getComputedStyle(document.body).backgroundColor || ''; } catch (e2) {}
        var bgI = bgc.lastIndexOf(','), bgClear = !bgc || (bgI > 0 && parseFloat(bgc.slice(bgI + 1)) === 0);   /* 透明底色判定（同理不写正则） */
        og.fillStyle = bgClear ? '#ffffff' : bgc;
        og.fillRect(0, 0, oc.width, oc.height);
      }
      var url = oc.toDataURL('image/png'), type = 'png';
      if (url.length > 6 * 1024 * 1024) {   /* 超大帧缩到 1280 宽再送（理解单请求体上限） */
        var k2 = 1280 / oc.width, c2 = document.createElement('canvas'); c2.width = 1280; c2.height = Math.max(1, Math.round(oc.height * k2));
        c2.getContext('2d').drawImage(oc, 0, 0, c2.width, c2.height); url = c2.toDataURL('image/jpeg', 0.9); type = 'jpeg';
      }
      send({ kind: 'framesnap', png: url, w: oc.width, h: oc.height, type: type, domText: texts.slice(0, 16), canvasBlank: !opaque });
    } catch (e) { P.snapReq = 0; send({ kind: 'error', text: '截帧失败：' + String((e && e.message) || e).slice(0, 120) }); }
  };
  /* 截帧时机：这一帧的所有回调都跑完之后（排在后面的才是真正画画的那个）——WebGL 缓冲区已保留（见顶部 getContext 包裹），晚一拍截也在 */
  var snapAfterFrame = function () { if (P.snapReq) setTimeout(function () { snapNow(true); }, 0); };
  window.requestAnimationFrame = function (cb) {
    if (!P.paused) return rawRaf(function (t) { cb(t); snapAfterFrame(); });
    if (P.step > 0) { P.step -= 1; return rawRaf(function (t) { cb(t); snapAfterFrame(); }); }   /* 暂停中补帧：放行一拍 */
    P.held.push(cb);
    return P.held.length;
  };
  var resumeAll = function () { var batch = P.held.splice(0); for (var i = 0; i < batch.length; i++) { try { batch[i](performance.now()); } catch (e) {} } };
  /* 暂停期间画布被重设（窗口缩放/自适应重算会清空 WebGL 画布，停摆的循环不会再画——画面一直空到点继续，2026-11-23 实录）
     → 补走两帧把画面画回来（游戏时间只前进 ≤0.1s） */
  window.addEventListener('resize', function () {
    if (!P.paused || !P.held.length || P.step > 0) return;
    P.step = 1;
    resumeAll();
  });
  var flatCfg = function (o, pre, out) {
    for (var k in o) {
      var v = o[k], key = pre ? pre + '.' + k : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) flatCfg(v, key, out);
      else out[key] = Array.isArray(v) ? '[' + v.join(',') + ']' : String(v);
    }
    return out;
  };
  var getPath = function (root, path) {
    var ks = path.split('.'), x = root;
    for (var i = 0; i < ks.length; i++) { if (x == null) return ''; x = x[ks[i]]; }
    return x;
  };
  var setPath = function (obj, path, val) {
    var ks = path.split('.'), o = obj;
    for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) return; o = o[ks[i]]; }
    var k = ks[ks.length - 1], old = o[k];
    if (typeof old === 'number') { var n = parseFloat(val); if (!isNaN(n)) o[k] = n; }
    else if (typeof old === 'boolean') o[k] = val === 'true' || val === true;
    else if (Array.isArray(old)) { try { o[k] = JSON.parse(val); } catch (e) {} }
    else if (typeof old === 'string') o[k] = String(val);
  };
  var sceneNodes = function () {
    try { return (window.__SCENE__ && Array.isArray(window.__SCENE__.nodes)) ? window.__SCENE__.nodes : []; }
    catch (e) { return []; }
  };
  var cfgNodes = function () {
    var flat = {};
    try { if (window.GAME_CONFIG) flatCfg(window.GAME_CONFIG, '', flat); } catch (e) {}
    return Object.keys(flat).map(function (k) {
      var node = { id: 'cfg:' + k, name: k, type: 'config', group: '⚙ 系统', asset: '', x: 0, y: 0, w: 0, h: 0, props: {} };
      Object.defineProperty(node.props, 'value', { enumerable: true,
        get: function () { return getPath(window.GAME_CONFIG, k); },
        set: function (v) { setPath(window.GAME_CONFIG, k, v); } });
      return node;
    });
  };
  var assetNodes = function () {
    var out = [], A = window.__ASSETS__;
    if (A && typeof A === 'object') {
      for (var k in A) out.push({ id: 'asset:' + k, name: k, type: 'asset', group: '⚙ 系统', asset: k, x: 0, y: 0, w: 0, h: 0, props: {} });
    }
    return out;
  };
  var allNodes = function () { return sceneNodes().concat(cfgNodes()).concat(assetNodes()); };
  var snapNode = function (n) {
    var props = {};
    try { for (var k in (n.props || {})) { var v = n.props[k]; props[k] = (typeof v === 'function') ? 'ƒ' : String(v); } }
    catch (e) {}
    return { id: n.id, name: n.name || n.id, type: n.type || '', group: n.group || '', asset: n.asset || '', parent: n.parent || '',
      x: n.x || 0, y: n.y || 0, w: n.w || 0, h: n.h || 0, props: props };
  };
  /* ── 逻辑视口（2026-11-20 修点击偏移/标记错位）：游戏自适应后 canvas.width=CSS 尺寸（如 290），
     而注册节点 xywh 用游戏逻辑坐标（如 480×720 基准）——两者差 scale 倍。__SCENE__.view={w,h} 声明逻辑视口，
     点击换算与覆盖层绘制都按 view 基准对齐；未声明回落 canvas.width 基准（无自适应的老游戏自洽） ── */
  var viewOf = function (c) {
    try {
      if (window.__PICK3D__) return { w: c.clientWidth || c.width, h: c.clientHeight || c.height };   /* 三维游戏没有逻辑视口：点击坐标=画布 CSS 像素（花瓣/标记按它定位） */
      var v = window.__SCENE__ && window.__SCENE__.view;
      if (v && v.w > 0 && v.h > 0) return v;
    } catch (e) {}
    return { w: c.width, h: c.height };
  };
  /* ── 覆盖层：高亮框+标记点（指错地图的可视面）。独立 canvas 盖游戏上，rawRaf 自循环重画——
     游戏暂停时依然显示（这是它存在的意义：定格帧上指认对象）；每帧与 canvas 显示区严格对位 ── */
  var overlay = null, octx = null;
  var ensureOverlay = function () {
    if (overlay) return overlay;
    var c = document.querySelector('canvas');
    if (!c || !c.parentNode) return null;
    overlay = document.createElement('canvas');
    overlay.width = c.width; overlay.height = c.height;
    var host = c.parentNode;
    try { if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; } catch (e) {}
    host.insertBefore(overlay, c.nextSibling);
    octx = overlay.getContext('2d');
    drawOverlay();
    return overlay;
  };
  /* ── 三维投影小工具（2026-11-23 精确拾取）：钩子不是 esm、拿不到 THREE 类——全部靠克隆命中点（真 Vector3）代劳 ── */
  var P3 = function () { try { return window.__PICK3D__ || null; } catch (e) { return null; } };
  var projW = function (wp, M3, c) {   /* 世界点 [x,y,z] → 覆盖层设备像素 */
    if (!wp || !M3 || !M3.camera || !P.v3) return null;
    try {
      var v = P.v3.clone().set(wp[0], wp[1], wp[2]).project(M3.camera);
      if (v.z > 1) return null;   /* 相机背后 */
      return { x: (v.x * 0.5 + 0.5) * c.width, y: (-v.y * 0.5 + 0.5) * c.height };
    } catch (e) { return null; }
  };
  var rectOf = function (bb, M3, c) {   /* 世界 AABB（6 数）→ 覆盖层矩形 */
    if (!bb || bb.length < 6) return null;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var ci = 0; ci < 8; ci++) {
      var pp = projW([bb[ci & 1 ? 3 : 0], bb[ci & 2 ? 4 : 1], bb[ci & 4 ? 5 : 2]], M3, c);
      if (!pp) return null;
      if (pp.x < x0) x0 = pp.x; if (pp.x > x1) x1 = pp.x; if (pp.y < y0) y0 = pp.y; if (pp.y > y1) y1 = pp.y;
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  var pin = function (x, y, n, col) {
    octx.beginPath(); octx.arc(x, y, 9, 0, 7); octx.fillStyle = col; octx.fill();
    if (n != null) { octx.fillStyle = '#fff'; octx.font = 'bold 11px sans-serif'; octx.textAlign = 'center'; octx.fillText(String(n), x, y + 4); octx.textAlign = 'left'; }
    else { octx.beginPath(); octx.arc(x, y, 3, 0, 7); octx.fillStyle = '#fff'; octx.fill(); }
  };
  var drawOverlay = function () {
    rawRaf(drawOverlay);
    if (!overlay || !octx) return;
    var c = document.querySelector('canvas');
    if (!c) return;
    /* 与 canvas 显示区严格同位同尺寸（CSS 像素级对齐，杜绝标记偏移） */
    var rs = c.getBoundingClientRect();
    if (overlay.width !== c.width || overlay.height !== c.height) { overlay.width = c.width; overlay.height = c.height; }   /* 游戏自适应改了画布尺寸：覆盖层跟着改 */
    overlay.style.cssText = 'position:absolute;left:' + (c.offsetLeft - (c.offsetParent ? 0 : 0)) + 'px;top:' + c.offsetTop + 'px;width:' + rs.width + 'px;height:' + rs.height + 'px;pointer-events:none;z-index:9';
    octx.clearRect(0, 0, overlay.width, overlay.height);
    var V = viewOf(c), k = c.width / V.w;   /* 逻辑坐标 → 设备坐标 */
    var M3 = P3();
    var ns = sceneNodes(), byId = {};
    for (var i = 0; i < ns.length; i++) byId[ns[i].id] = ns[i];
    if (P.hl && byId[P.hl]) {
      var n = byId[P.hl];
      var hx = (n.x || 0) * k, hy = (n.y || 0) * k, hw = (n.w || 0) * k, hh = (n.h || 0) * k;
      octx.strokeStyle = '#ffd54a'; octx.lineWidth = 3;
      octx.strokeRect(hx - 3, hy - 3, hw + 6, hh + 6);
      octx.font = 'bold 12px sans-serif'; octx.fillStyle = '#ffd54a';
      octx.fillText(n.name || n.id, hx - 3, Math.max(10, hy - 7));
    }
    /* 花瓣悬停高亮（hl.pick）：候选对象的屏幕矩形 + 命中点 + 名字 */
    if (P.pickHl) {
      var cd = P.pickHl, rc = null;
      if (cd.rect) rc = { x: cd.rect[0] * c.width / (c.clientWidth || c.width), y: cd.rect[1] * c.height / (c.clientHeight || c.height), w: cd.rect[2] * c.width / (c.clientWidth || c.width), h: cd.rect[3] * c.height / (c.clientHeight || c.height) };
      else rc = rectOf(cd.bb, M3, c);
      if (rc) { octx.strokeStyle = '#ffd54a'; octx.lineWidth = 3; octx.strokeRect(rc.x - 3, rc.y - 3, rc.w + 6, rc.h + 6); }
      var hp = cd.w ? projW(cd.w, M3, c) : (rc ? { x: rc.x + rc.w / 2, y: rc.y + rc.h / 2 } : null);
      if (hp) pin(hp.x, hp.y, null, '#ffd54a');
      if (cd.name) { octx.font = 'bold 12px sans-serif'; octx.fillStyle = '#ffd54a'; octx.fillText(cd.name, rc ? rc.x - 3 : (hp ? hp.x + 12 : 8), Math.max(12, rc ? rc.y - 8 : (hp ? hp.y - 10 : 12))); }
    }
    for (var m = 0; m < P.marks.length; m++) {
      var mk = P.marks[m];
      var bx = null, by = null, mbb = null, mrct = null;
      if (mk.w) { var mp = projW(mk.w, M3, c); if (mp) { bx = mp.x; by = mp.y; } mbb = mk.bb; }   // 三维候选：世界坐标钉在对象身上（对象动钉子跟着走）
      else if (mk.rect) { mrct = { x: mk.rect[0] * k, y: mk.rect[1] * k, w: mk.rect[2] * k, h: mk.rect[3] * k }; bx = mrct.x; by = mrct.y; }   // DOM 候选：元素的屏幕矩形
      else if (byId[mk.id]) { bx = byId[mk.id].x * k; by = byId[mk.id].y * k; }                   // 场景树节点（2D 游戏）
      else if (mk.x != null) { bx = mk.x * k; by = mk.y * k; }                                     // 纯坐标标记（三维游戏·2026-11-22 厂长拍板：暂停即标）
      if (bx == null) continue;
      var mr = mbb ? rectOf(mbb, M3, c) : mrct;
      if (mr) { octx.setLineDash([5, 4]); octx.strokeStyle = '#e8536f'; octx.lineWidth = 2; octx.strokeRect(mr.x - 2, mr.y - 2, mr.w + 4, mr.h + 4); octx.setLineDash([]); }
      pin(bx + 6, by + 6, P.marks[m].n, '#e8536f');
    }
  };
  /* ── 画布点选（编辑模式）：换算到逻辑坐标（view 基准）再 xywh 命中，后注册=上层（返回自上而下的命中栈） ── */
  var hitStack = function (x, y) {
    var ns = sceneNodes(), out = [];
    /* 三维/占位判定（2026-11-21 厂长拍板）：所有节点 xywh 全等（0,0,W,H 占位）=没有真实屏幕矩形
       （three.js 立体世界）——xywh 命中失效，拾取交由图析兜底（点哪 AI 看哪） */
    var placeholder = false;
    if (ns.length) {
      placeholder = true;
      for (var pi = 0; pi < ns.length; pi++) {
        var pn = ns[pi];
        if (pn.x !== ns[0].x || pn.y !== ns[0].y || pn.w !== ns[0].w || pn.h !== ns[0].h) { placeholder = false; break; }
      }
    }
    if (placeholder) return out;
    for (var i = ns.length - 1; i >= 0 && out.length < 8; i--) {
      var n = ns[i];
      if (n && n.w && n.h && x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h) out.push({ id: n.id, name: n.name || '', group: n.group || '', asset: n.asset || '' });
    }
    return out;
  };
  /* ── 精确拾取 v2（2026-11-23 厂长「拾取要准确」）：候选落到最小可见单元，顶层在前 ──
     ① DOM：带 data-pick-id 的元素优先（rect 命中，不依赖 pointer-events），其次任意可见 DOM（标签.类名 自动命名）；
     ② 三维：射线逐命中——InstancedMesh.instanceId / BatchedMesh.batchId 区分到「第几个实例」，
        镂空材质与贴图精灵按贴图 alpha 剔掉透明像素（点到透明处=穿透，和画面一致），不可见/全透明的跳过；
        身份 = 游戏解析器 __PICK3D__.resolve(hit) › 沿 parent 链的 userData.__pick › 自动命名（对象名 + 实例号）。
     候选随 pick3d 发给父页（花瓣选择项）；对象引用留在 P.lastPick 供 hl.pick 悬停高亮。 ── */
  var chainVisible = function (o) { for (var p = o; p; p = p.parent) { if (p.visible === false) return false; } return true; };
  var matOf = function (o) { return !o ? null : (Array.isArray(o.material) ? o.material[0] : o.material); };
  var texCache = [];
  var texData = function (tex) {   /* 贴图像素（alpha 采样用）；取不到=按不透明处理 */
    for (var i = 0; i < texCache.length; i++) if (texCache[i].t === tex) return texCache[i].d;
    var d = null;
    try {
      var im = tex.image, w = im.width || 0, h = im.height || 0;
      if (w > 0 && h > 0 && w * h <= 4194304) {
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var g = cv.getContext('2d'); g.drawImage(im, 0, 0);
        d = g.getImageData(0, 0, w, h);
      }
    } catch (e) { d = null; }
    var pending = false;
    try { pending = !!tex.image && tex.image.tagName === 'IMG' && tex.image.complete === false; } catch (e2) { pending = false; }
    if (!pending) texCache.push({ t: tex, d: d });   /* 图片没解码完不缓存（下次再试） */
    return d;
  };
  var opaqueAt = function (o, uv) {   /* 命中处贴图是否可见：true 可见 / false 透明像素（穿透）/ null 不适用 */
    var m = matOf(o);
    if (!m || !m.map || !uv) return null;
    var custom = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');   /* 自定义着色器：贴图通道含义不明，不做软透明判定 */
    var cut = m.alphaTest > 0, soft = m.transparent && m.opacity > 0 && !custom;
    if (!cut && !soft) return null;
    var d = texData(m.map);
    if (!d) return null;
    var t = m.map, u = uv.x * t.repeat.x + t.offset.x, v = uv.y * t.repeat.y + t.offset.y;
    if (t.wrapS === 1000 && t.wrapT === 1000) { u -= Math.floor(u); v -= Math.floor(v); }
    else { u = Math.min(0.9999, Math.max(0, u)); v = Math.min(0.9999, Math.max(0, v)); }
    var px = Math.min(d.width - 1, Math.max(0, Math.floor(u * d.width)));
    var py = Math.min(d.height - 1, Math.max(0, Math.floor((t.flipY === false ? v : 1 - v) * d.height)));
    var a = d.data[(py * d.width + px) * 4 + 3];
    return cut ? a >= Math.round(m.alphaTest * 255) : a > 12;
  };
  var instOf = function (hit) { return hit.instanceId != null ? hit.instanceId : hit.batchId; };
  var stripInst = function (id) { var i = id.lastIndexOf('#'); return (i > 0 && /^[0-9]+$/.test(id.slice(i + 1))) ? id.slice(0, i) : id; };   /* 「这一只」的 id 去掉实例号=「这一类」的对象键 */
  var autoName = function (o) {
    var nm = '';
    for (var p = o; p && !nm; p = p.parent) { if (p.name) nm = String(p.name).replace(/^.*__/, '').replace(/^tiles:/, '批·'); }
    return nm || o.type;
  };
  var worldBox = function (o, inst) {   /* 候选世界包围盒（6 数 AABB；取不到=空）——悬停高亮与标记描边用 */
    try {
      if (o.isSprite || !o.geometry) {
        var v = P.v3 ? o.getWorldPosition(P.v3.clone()) : o.position;
        return [v.x - o.scale.x / 2, v.y - o.scale.y / 2, v.z - 0.05, v.x + o.scale.x / 2, v.y + o.scale.y / 2, v.z + 0.05];
      }
      var g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      var box = g.boundingBox.clone(), m = o.matrixWorld.clone();
      if (inst != null) {
        if (o.isBatchedMesh) { if (!o.getBoundingBoxAt(o.getGeometryIdAt(inst), box)) return null; }
        var lm = m.clone(); o.getMatrixAt(inst, lm); m.multiply(lm);
      }
      box.applyMatrix4(m);
      return [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
    } catch (e) { return null; }
  };
  /* DOM 候选：按「界面单元」收——点击处自下而上的每个可见元素各自归到它所属的界面单元，嵌套的单元只留最里层
     （2026-11-23 厂长实录：点一张升级卡列出「说明文字/卡片/卡排」三瓣，其实是同一个界面元素）。
     单元判定：自己带 data-pick-id=自己；否则沿「自己→上级」找第一个有身份（id 或非状态类）的元素——
     它的上层有带标的=归那个带标元素（不单列）；否则它就是单元；一路无名但自己有文字=自己算一个。 */
  var ST_CLS = { on: 1, off: 1, active: 1, open: 1, show: 1, hide: 1, hidden: 1, selected: 1, sel: 1, disabled: 1 };
  var identOf = function (q) {   /* 有身份=有 id，或有非状态类（on/active 是状态不是名字——提示条曾被叫成「div.on」） */
    if (q.id) return '#' + q.id;
    if (q.classList) for (var k = 0; k < q.classList.length; k++) if (!ST_CLS[q.classList[k]]) return '.' + q.classList[k];
    return '';
  };
  var pickDom = function (x, y, c) {
    var units = [], res = [];
    try {
      var all = deepAll();
      var vw = window.innerWidth, vh = window.innerHeight, cr = c.getBoundingClientRect(), cl = cr.left, ct = cr.top;
      for (var i = 0; i < all.length && units.length < 12; i++) {
        var el = all[i];
        if (el === c || el === overlay || el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'CANVAS') continue;
        if (el.closest('.pg-editcur')) continue;   /* 调改台自己的十字光标（含其 svg/g/circle 子元素）永远压在点击点上——不算游戏对象（实录：花瓣里冒出 circle/g.cc/svg） */
        var er = el.getBoundingClientRect();
        if (er.width < 2 || er.height < 2 || (er.width >= vw - 2 && er.height >= vh - 2)) continue;   /* 全屏容器不算 */
        if (x < er.left || x > er.right || y < er.top || y > er.bottom) continue;
        var es = getComputedStyle(el);
        if (es.display === 'none' || es.visibility === 'hidden' || es.opacity === '0') continue;
        var pid = el.dataset ? (el.dataset.pickId || '') : '', u = pid ? el : null;
        for (var q = pid ? el.parentElement : el; q && q !== document.body; q = q.parentElement) {
          var qid = identOf(q);
          if (!qid) continue;
          u = u || q;
          for (var p2 = q.parentElement; p2 && p2 !== document.body; p2 = p2.parentElement) if (p2.dataset && p2.dataset.pickId) { u = null; break; }   /* 上层有带标元素：归它，不单列 */
          break;
        }
        if (!u && !pid && !el.childElementCount && (el.textContent || '').trim()) u = el;   /* 一路无名但自己有文字：自己算一个单元 */
        if (u && units.indexOf(u) < 0) units.push(u);
      }
      for (var a = 0; a < units.length; a++) {
        var nested = false;
        for (var b = 0; b < units.length && !nested; b++) if (b !== a && units[a].contains(units[b])) nested = true;
        if (nested) continue;   /* 嵌套的单元只留最里层 */
        var st = getComputedStyle(units[a]), pid2 = units[a].dataset ? (units[a].dataset.pickId || '') : '';
        var bg = st.backgroundColor || '', bgA = bg.lastIndexOf(',') >= 0 ? parseFloat(bg.slice(bg.lastIndexOf(',') + 1)) : 1;
        /* 空盒子不算（实录：多出一瓣「div.hud-leave」——没内容、没底色底图、没边框的占位容器肉眼看不见）；显式打了 data-pick-id 的不受此限 */
        if (!pid2 && !units[a].childElementCount && !units[a].textContent.trim() && bgA === 0 && st.backgroundImage === 'none'
          && st.borderTopWidth === '0px' && st.borderLeftWidth === '0px' && st.boxShadow === 'none') continue;
        var idn = identOf(units[a]), base = units[a].tagName.toLowerCase() + idn;   /* 「标签#id」或「标签.类」 */
        var txt = pid2 ? '' : (units[a].textContent || '').trim().slice(0, 20);     /* 元素上的文字带进 sub */
        var name = (units[a].dataset && units[a].dataset.pickName) || pid2 || (idn ? base : (txt ? '「' + txt.slice(0, 10) + '」' : base));
        var ur = units[a].getBoundingClientRect();
        if (!pid2 && ur.width >= vw - 2 && ur.height >= vh - 2) continue;   /* 铺满全屏的容器不算（Shadow DOM 的根常是一个铺满的容器——看得见它之后要挡掉） */
        res.push({ id: pid2 || 'dom:' + name, name: name, type: (units[a].dataset && units[a].dataset.pickType) || 'ui', dist: null, kind: pid2 ? 'ui:' + pid2 : 'dom:' + name,
          sub: (txt && name.indexOf(txt.slice(0, 8)) < 0) ? '「' + txt + '」' : '', rect: [ur.left - cl, ur.top - ct, ur.width, ur.height] });
      }
    } catch (e4) { /* DOM 探测失败忽略 */ }
    res.reverse();   /* 文档序靠后=视觉更上层，排前 */
    return res.slice(0, 4);
  };
  document.addEventListener('click', function (e) {
    if (!P.on) return;
    var c = document.querySelector('canvas');
    if (!c) return;
    var r = c.getBoundingClientRect();
    /* 落在游戏画面区域内就处理，不管事件目标是谁（2026-11-23 厂长实录「点 UI 不弹候选」：可点击的界面元素自己接住点击，
       目标不是画布就被漏掉——不可点击的 HUD 反而能弹）。界面元素在选取态本就 pointer-events:none，这里兜底 */
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    if (e.target !== c && !(e.target && e.target.nodeType === 1 && !e.target.closest('.pg-editcur'))) return;
    e.stopPropagation(); e.preventDefault();
    var V = viewOf(c);
    var x = Math.round((e.clientX - r.left) * (V.w / r.width));
    var y = Math.round((e.clientY - r.top) * (V.h / r.height));
    var list = pickDom(e.clientX, e.clientY, c), nDom = list.length;
    var M3 = P3(), is3d = !!(M3 && M3.raycaster && M3.camera);
    if (is3d) {
      try {
        var nx = ((e.clientX - r.left) / r.width) * 2 - 1;
        var ny = -((e.clientY - r.top) / r.height) * 2 + 1;
        M3.raycaster.setFromCamera(M3.v2 ? M3.v2(nx, ny) : { x: nx, y: ny }, M3.camera);
        var raw = M3.raycaster.intersectObjects(M3.scene.children, true);   /* 已按距离升序=遮挡顺序 */
        if (raw.length && !P.v3) P.v3 = raw[0].point.clone();
        var k1s = [], k2s = [], cnt = {};
        for (var hi = 0; hi < raw.length && list.length - nDom < 12; hi++) {
          var hit = raw[hi], o = hit.object, inst = instOf(hit);
          if (!chainVisible(o)) continue;
          var mt = matOf(o);
          if (!mt || mt.visible === false || (mt.transparent && mt.opacity <= 0)) continue;
          if (opaqueAt(o, hit.uv) === false) continue;
          var info = null;
          if (typeof M3.resolve === 'function') { try { info = M3.resolve(hit); } catch (e5) { info = null; } }
          if (info === false) continue;   /* 解析器判定「不算可拾取」 */
          var k1, k2 = inst, id, name, type = '', sub = '', kind = '', lbl = '';
          if (info && typeof info === 'object') {
            k1 = info.key != null ? info.key : info;
            id = String(info.id); name = String(info.name || info.id); type = info.type || ''; sub = info.sub ? String(info.sub) : '';
            kind = info.kind ? String(info.kind) : stripInst(id);   /* 对象键=「这一类」（解析器给了用它的；没给=实例 id 去掉实例号） */
            lbl = info.label ? String(info.label) : '';   /* 这一类的基础名（名字开头那一段） */
          } else {
            var tag = null;
            k1 = o;
            for (var up = o; up; up = up.parent) { if (up.userData && up.userData.__pick) { tag = up.userData.__pick; k1 = up; break; } }
            if (tag) { id = tag.id; name = tag.name || tag.id; type = tag.type || 'entity'; }
            else { name = autoName(o); id = 'auto:' + name; }
            kind = (tag && tag.kind) || stripInst(id);
            if (inst != null) { name += ' #' + inst; id += '#' + inst; }
            sub = (o !== k1 && o.name ? String(o.name).replace(/^.*__/, '') + ' · ' : '') + '位置(' + hit.point.x.toFixed(1) + ',' + hit.point.z.toFixed(1) + ')';
          }
          var dup = false;
          for (var kj = 0; kj < k1s.length; kj++) if (k1s[kj] === k1 && k2s[kj] === k2) { dup = true; break; }
          if (dup) continue;
          k1s.push(k1); k2s.push(k2);
          cnt[id] = (cnt[id] || 0) + 1;
          if (cnt[id] > 1) { name += ' #' + cnt[id]; id += '#' + cnt[id]; }
          list.push({ id: id, name: name, type: type, dist: Math.round(hit.distance * 10) / 10, sub: sub, kind: kind, label: lbl,
            w: [hit.point.x, hit.point.y, hit.point.z], bb: worldBox(o, inst) });
          if (mt.transparent !== true) break;   /* 不透明表面之后的东西在这个像素上完全看不见——不算「该处的对象」，到此截断 */
        }
      } catch (e3) { P.pickErr = String((e3 && e3.message) || e3).slice(0, 160); }
    }
    /* 对象扩展槽（2026-11-23 厂长拍板；独立模块 bots/_ext.mjs，可选依赖——不在=老产物，照常工作）：
       拾取系统里改过名字的用新名字；标了「不可拾取」的整类剔除；顺手登记见过的类（资源台据此列全对象） */
    try {
      var EX = window.__PG_EXT__;
      if (EX) for (var li = list.length - 1; li >= 0; li--) {
        var cd = list[li], pk = EX.get(cd.kind, 'pick');
        if (pk && pk.off) { list.splice(li, 1); continue; }
        if (pk && pk.name) {   /* 改过的名字替换「这一类的基础名」，部件后缀（·前屋顶）保留：红瓦房·前屋顶 */
          var nn = String(pk.name) + (cd.label && cd.name.indexOf(cd.label) === 0 ? cd.name.slice(cd.label.length) : '');
          if (nn !== cd.name) { cd.autoName = cd.name; cd.name = nn; }
        }
        EX.meet(cd);
      }
    } catch (e6) { /* 扩展槽异常不影响拾取 */ }
    P.lastPick = list;
    if (is3d) {
      send({ kind: 'pick3d', x: x, y: y, err: P.pickErr || undefined, hits: list.map(function (h) { return { id: h.id, kind: h.kind, label: h.label || '', name: h.name, type: h.type, dist: h.dist, sub: h.sub, w: h.w || null, bb: h.bb || null, rect: h.rect || null }; }) });
      return;
    }
    var stack = hitStack(x, y);   /* 无 __PICK3D__（二维 canvas2d 游戏）回落 xywh 矩形命中栈 */
    send({ kind: 'pick', x: x, y: y, entity: stack[0] || null, stack: stack });
  }, true);
  /* 编辑模式=游戏输入全静默（2026-11-20：游戏业务收不到任何输入——防点选时误触游戏内暂停/按钮；
     click 由上面单独处理，这里拦其余全部输入事件）
     2026-11-23 补鼠标移动类：此前只拦点击类，选取态下游戏的悬停逻辑（指针移到卡片上高亮/变热）照常响应——厂长实录「选取鼠标与 UI 有了反应」 */
  ['mousedown', 'mouseup', 'click', 'contextmenu', 'pointerdown', 'pointerup', 'keydown', 'keyup', 'touchstart', 'touchend',
    'pointermove', 'mousemove', 'pointerover', 'mouseover'].forEach(function (t) {   /* click/contextmenu 2026-11-22 补——HUD 卡片监听 click，漏拦则暂停时按钮仍响应（厂长实录） */
    document.addEventListener(t, function (e) {
      if (!P.on) return;
      e.stopPropagation(); e.preventDefault();
    }, true);
  });
  /* 自适应自愈（2026-11-20 厂长报「画面只剩左上角」）：调改台进场动画期间 iframe 尺寸在变，
     游戏的自适应可能在中间态算错且不再重算——ready 后延时补发两次 resize 逼它重算；
     另每 2s 巡检：canvas 明显移出视口（rect 负偏 >60px）也补发（自愈，不依赖一次时机） */
  var healResize = function () { try { window.dispatchEvent(new Event('resize')); } catch (e) {} };
  setTimeout(healResize, 500); setTimeout(healResize, 1200);
  setInterval(function () {
    try {
      var c4 = document.querySelector('canvas');
      if (!c4) return;
      var r4 = c4.getBoundingClientRect();
      if (r4.left < -60 || r4.top < -60 || r4.right > innerWidth + 60 || r4.bottom > innerHeight + 60) healResize();
    } catch (e) {}
  }, 2000);
  window.addEventListener('message', function (e) {
    var d = e.data || {};
    if (!d.__pg) return;
    if (d.cmd === 'pause') {
      P.paused = !!d.on; P.on = !!d.on;   /* 暂停=编辑模式：停摆+画布点选开 */
      document.body.style.cursor = d.on ? 'crosshair' : '';
      document.body.classList.toggle('pg-edit', !!d.on);   /* 编辑态：隐藏游戏准星+显示调改台十字 */
      try { var gc = document.querySelector('canvas'); if (gc) gc.classList.toggle('pg-gamecanvas', !!d.on); } catch (eGc) {}   /* 游戏画布打标：选取态界面全不吃鼠标，只有它可点 */
      if (P.editCur) P.editCur.classList.toggle('on', !!d.on);
      if (!P.paused) { resumeAll(); P.step = 0; P.hl = null; P.marks = []; P.pickHl = null; }   /* 继续游戏=画面标记退场（厂长拍板 2026-11-20） */
      send({ kind: 'state', paused: P.paused });
    }
    else if (d.cmd === 'hl.set') { P.hl = d.id || null; if (P.hl) ensureOverlay(); }
    else if (d.cmd === 'hl.pick') {   /* 花瓣悬停：高亮第 i 个候选（-1=清除） */
      P.pickHl = (d.i >= 0 && P.lastPick) ? P.lastPick[d.i] : null;
      if (P.pickHl) ensureOverlay();
    }
    else if (d.cmd === 'marks.set') { P.marks = Array.isArray(d.list) ? d.list.slice(0, 20) : []; if (P.marks.length) ensureOverlay(); }
    else if (d.cmd === 'scene.get') {
      send({ kind: 'scene', nodes: allNodes().map(snapNode) });
    }
    else if (d.cmd === 'prop.set') {
      var ns = allNodes(), hit = null;
      for (var q = 0; q < ns.length; q++) { if (ns[q] && ns[q].id === d.id) { hit = ns[q]; break; } }
      if (hit && hit.props) {
        var old = hit.props[d.key], v = d.value;
        if (typeof old === 'number') { var num = parseFloat(v); if (!isNaN(num)) v = num; }
        else if (typeof old === 'boolean') v = (v === 'true' || v === true);
        hit.props[d.key] = v;   /* 存取器约定：此赋值即真改游戏变量 / GAME_CONFIG */
        send({ kind: 'propset', id: d.id, key: d.key, value: v });
      } else send({ kind: 'error', text: '节点或属性不存在：' + d.id + '.' + d.key });
    }
    else if (d.cmd === 'asset.swap') {
      var A = window.__ASSETS__ || {};
      if (A[d.file] && A[d.file].src !== undefined) { A[d.file].src = d.dataUrl; send({ kind: 'swapped', file: d.file }); }
      else send({ kind: 'error', text: 'asset 不存在: ' + d.file });
    }
    else if (d.cmd === 'pick.snap') {
      /* 图析兜底（2026-11-20 厂长拍板「点哪 AI 看哪」）：未命中场景树的点击——截局部放大+全帧缩略两张图，
         前端存 Run 档案后交理解官读图识别（不依赖游戏注册，老游戏也能指错） */
      var c3 = document.querySelector('canvas');
      if (!c3) send({ kind: 'error', text: '无 canvas 可截' });
      else {
        var V3 = viewOf(c3), k3 = c3.width / V3.w, S3 = Math.max(40, Math.round(160 * k3));
        var sx3 = Math.max(0, Math.min(c3.width - S3, Math.round(d.x * k3) - S3 / 2));
        var sy3 = Math.max(0, Math.min(c3.height - S3, Math.round(d.y * k3) - S3 / 2));
        var zoomU = '', fullU = '';
        try {
          var z3 = document.createElement('canvas'); z3.width = S3; z3.height = S3;
          z3.getContext('2d').drawImage(c3, sx3, sy3, S3, S3, 0, 0, S3, S3);
          zoomU = z3.toDataURL('image/png');
        } catch (e3) {}
        try {
          var fw3 = 240, fh3 = Math.max(1, Math.round(240 * c3.height / c3.width));
          var f3 = document.createElement('canvas'); f3.width = fw3; f3.height = fh3;
          f3.getContext('2d').drawImage(c3, 0, 0, fw3, fh3);
          fullU = f3.toDataURL('image/png');
        } catch (e4) {}
        send({ kind: 'picksnap', x: d.x, y: d.y, zoom: zoomU, full: fullU });
      }
    }
    else if (d.cmd === 'frame.snap') {
      /* 截当前帧（v1.2.0 · 2026-11-23 厂长「可随时拾取游戏画面」）：原尺寸。游戏在跑=下一帧整帧画完后截（见 rAF 包裹）；
         页面不产帧时（后台/被遮挡的 webview——动画帧不触发，2026-11-23 实测踩坑）隔 1.5s 直截重试，最多等 6s，仍空才报错；
         暂停态先直接截（画布内容还在），空的就放行一拍补帧 */
      P.snapReq = P.paused ? 'direct' : 1;
      snapNow(false);
      if (P.paused && P.snapReq) P.step = Math.max(P.step || 0, 1);
      var tries = 0;
      var retry = function () {
        if (!P.snapReq) return;
        tries++;
        snapNow(tries >= 4);
        if (P.snapReq) setTimeout(retry, 1500);
      };
      setTimeout(retry, 1500);
    }
    else if (d.cmd === 'ext.load') { try { if (window.__PG_EXT__) window.__PG_EXT__.load(d.table); } catch (e7) {} }   /* 对象扩展表：宿主从 Run 档案载入 */
    else if (d.cmd === 'ext.get') {   /* 取对象表：先让游戏把「所有类」枚举一遍（可选接口 __PICK3D__.kinds()），对象表不必等点过才全 */
      var EXg = window.__PG_EXT__, M3g = P3();
      try { if (EXg && M3g && !P.kindsDone && typeof M3g.kinds === 'function') { var ks = M3g.kinds() || []; for (var ki = 0; ki < ks.length; ki++) EXg.meet(ks[ki], false); P.kindsDone = 1; } } catch (e8) {}
      send({ kind: 'ext', table: (EXg && EXg.table) || null });
    }
    else if (d.cmd === 'ping') send({ kind: 'pong' });
  });
  send({ kind: 'ready', feat: ['frame.snap'] });   /* feat=本版钩子支持的指令：前端据此判断产物是不是旧版打包的 */
})();
`;
