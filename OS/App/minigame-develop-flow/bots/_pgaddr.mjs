/* 运行时资源寻址层（2026-11-23）：打包器把 dist 资源内联成单文件后的「取资源」那一半——属于打包运行时，调试版和发布版都注入。
   背景（厂长「画面和原游戏不一致」的主因）：游戏取贴图常是运行时拼接地址（'./textures/' + entry.file、iconsUrl + '.json'、模板串），
   字面量替换碰不到；清单里的贴图因此从未加载，世界一直用素纸兜底。打包器把「相对路径 → data URI」表挂在 window.__PG_RT，
   本层在 fetch / XHR / 图片 src / 音视频 src / new Audio 处按表把相对路径换成内联数据，并修「相对前缀 + data:」的拼接残片。
   注意：① 源码在模板字符串里，正则不能带反斜杠；② 绝不能放进调改台钩子——发布版不注入钩子，放进去=发布版贴图全丢（2026-11-23 实录）。 */
export const PGADDR_SRC = `
  /* ── 运行时资源寻址层（2026-11-23 实录：016 的清单贴图全程没加载过）──
     打包器把 dist 资源内联成单文件：字面量引用已直接换成内联数据；运行时拼接的地址
     （'./textures/' + entry.file、iconsUrl + '.json'、模板串）则靠文首的寻址表 window.__PG_RT（相对路径 → data URI）。
     本层在 fetch / XHR / 图片 src / 音视频 src / new Audio 处把「相对路径」按表换成内联数据；
     另修「相对前缀 + data:」的拼接残片（截回 data: 本体）。清单贴图缺失曾让世界一直用素纸兜底
     （厂长「画面和原游戏不一致」的根因之一）。注意：钩子源码在模板字符串里，正则不能带反斜杠。 ── */
  (function () {
    var RT = window.__PG_RT || null;
    var isAbs = function (u) { return /^[a-z][a-z0-9+.-]*:/i.test(u) || u.slice(0, 2) === '//'; };
    var fix = function (u) {
      if (typeof u !== 'string') return u;
      var i = u.indexOf('data:');
      if (i > 0 && !isAbs(u.slice(0, i))) return u.slice(i);   /* './textures/data:image/…' → 'data:image/…' */
      if (!RT || isAbs(u)) return u;
      var k = u.split('?')[0].split('#')[0];
      while (k.slice(0, 2) === './') k = k.slice(2);
      if (k.charAt(0) === '/') k = k.slice(1);
      return RT[k] || u;
    };
    var wrapFn = function (obj, name, pre) {
      try { var orig = obj[name]; if (typeof orig !== 'function') return; obj[name] = function () { return orig.apply(this, pre(arguments)); }; } catch (e) {}
    };
    wrapFn(window, 'fetch', function (a) { if (typeof a[0] === 'string') a[0] = fix(a[0]); return a; });
    wrapFn(XMLHttpRequest.prototype, 'open', function (a) { a[1] = fix(a[1]); return a; });
    var patchSrc = function (proto) {
      try {
        var d = Object.getOwnPropertyDescriptor(proto, 'src');
        if (!d || !d.set || d.set.__pgFix) return;
        var set = function (v) { var f = fix(v); if (f !== v) this.crossOrigin = null; return d.set.call(this, f); };   /* 内联数据不需要跨域属性 */
        set.__pgFix = 1;
        Object.defineProperty(proto, 'src', { get: d.get, set: set, configurable: true, enumerable: d.enumerable });
      } catch (e) {}
    };
    patchSrc(HTMLImageElement.prototype); patchSrc(HTMLMediaElement.prototype);
    try {
      var OA = window.Audio;
      window.Audio = function (src) { var a = new OA(); if (src != null) a.src = fix(src); return a; };
      window.Audio.prototype = OA.prototype;
    } catch (e) {}
  })();
`;
