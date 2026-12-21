---
name: iab-runtime-testing-workflow
description: IAB 内嵌浏览器做运行时（真 JS 执行）验证的可靠套路与坑——iframe 不可用须整页导航、evaluate
  传参/函数式写法、消息监听竞态（父页监听/一拍落地）、暂停断言用同步探针（rAF 节流：visible+hasFocus=false
  也 0 帧）、rAF shim 救不了断链须前台实玩、导航后旧页探针全失效改用游戏自曝钩子+Node stub 复跑抓栈、
  new Function 栈行号 preamble+2 偏移、连环 ReferenceError 逐层修（grep 要覆盖对象简写形态）
metadata:
  node_type: memory
  type: feedback
  originSessionId: sess_e7a81fc8-7fe4-4674-99d0-c7e2341ef585
---

IAB（内嵌浏览器）里验证**真运行时行为**（如 __PLAYGROUND__ 钩子、游戏脚本）的工作流——2026-11-19 调改台复查实战沉淀。

**Why**：字符串断言（grep 产物里有某段代码）≠ 代码真的按预期执行；钩子类改动必须真跑一遍。而 IAB 对 iframe 有硬限制，常规做法全失效。

**How to apply**：
1. **iframe 不可用于执行**：srcdoc 与 blob: URL 的 iframe 都拿不到执行权——contentDocument 是 OOP 占位文档（readyState complete 但 body 空、脚本不跑）。**运行时测试必须整页导航**。
2. **整页导航载体**：走 console server 静态路由（web/ 目录 + 路由白名单加临时文件名，如 `__pg.html`）；路由必须 try/catch 兜 404——readFileSync 无守卫时文件缺失会**崩掉整个 server 进程**（复查实锤修过）。
3. **evaluate 写法**：传「函数表达式字符串」不会自动调用（返回 `{}`）——必须写成 IIFE `(async () => {...})()`；大 payload（如整页 HTML）先用一步 evaluate 存 `window.__x`，再在 IIFE 里取（两步传参）。
4. **页内消息自测**：页面即被测体时，钩子 post 给 parent=self 可页内自发自收；**先挂 message 监听再 post**（测试脚本晚挂监听会误报"回执丢失"——产品代码常驻监听无此问题，先分清是测试瑕疵还是真 bug）。
5. **暂停/帧断言**：rAF 暂停后在途一帧（≈16ms）仍会落地——halt 断言要「暂停后等 settle 再两次采样相等」，不能 pause 前后直接比（会把在途帧误判为没停住）；`held` 数组长度=1 是自调度循环正确停摆的特征证据。
6. 与既有 IAB 坑同族（见 [[console-web-design-v1]]）：合成 click 被抑制须直调元素 onclick、evaluate 3s 上限、每 cell 重新 bootstrap agent。
7. **跨 iframe postMessage 的监听位置**：子页钩子 `parent.postMessage(...)` 发到父页——要断言 pick/state 类回执必须在**父页** `window.addEventListener('message')`；挂在 iframe 自己的 contentWindow 上永远收不到（post 目标不是自己）。同源 iframe 的 canvas/DOM/变量可直读（contentWindow.X），但消息按 post 目标走。
8. **postMessage 一拍落地**：dispatchEvent 同步触发处理器里的 post 后，**同帧同步读对端状态必是旧值**——等 300~400ms 再断言（直改/高亮/标记三次踩同坑，已成习惯）。退出按钮类 170ms 拆除动画同理。
9. **IAB 页 rAF 节流——visible 也节流（2026-11-22 精确实测）**：`document.hidden=false、visibilityState='visible'` 但 `hasFocus=false` 时 **rAF 2 秒 0 帧**——节流不看 visibilityState，hasFocus=false 即压帧。挂计数器验证「暂停停摆」/游戏 loop 推进会全程 0 帧假阴性——改用**同步探针**：挂回调读 `__PLAYGROUND__.held` 长度（挂起=1、不执行），恢复后读执行位标志；探针写 `window.__wv={waveT,q,n}` 逐级定位「update 被调但 dt=0」vs「update 根本没被调」。
10. **rAF shim 救不了断链**：游戏 loop 是自调度链（tick 内 rAF(tick)）——链挂在被节流的 rAF 上后，覆盖 `window.requestAnimationFrame=setTimeout 版` **无效**（链上没有新回调可消费，tick 静默挂起）——必须 reload 重建页面或在 boot 序列前装 shim；已有断链只能**委托真实前台实玩验证**（游戏 loop 动态可玩性验证在 IAB 不可行——产线方法论：可玩性验收=厂长前台实玩）。
10. **iframe 内 rect 勿与宿主 frame rect 相减（跨坐标系假偏移）**：iframe 文档里 `getBoundingClientRect()` 已以 iframe 自身视口为原点——再减宿主页里 iframe 元素的 rect 会得出「-263px 偏移」这类假象（追查数轮+对照实验全白费）；量 iframe 内容布局直接读 rect 即可。**视觉类争议先 screenshot 拿真值**再下结论，别只信数值测量。
11. **IAB 页签跨轮释放**：被接管页签回合结束可能释放（tabs.list 与 user.openTabs 双空、get 报 unavailable）——新一轮须 `tabs.new()` 重开+重走页面状态；不是浏览器坏了。
12. **导航后旧页探针全失效**：error/console 探针挂在旧页面，goto 后随文档销毁——重定向 console.error 的抓法必空。判定「脚本跑完没有」用**游戏自曝钩子**（如 `window.__PTF__` 在脚本尾部：不存在=同步炸死在中途）；抓真实栈用 **Node stub 复跑**：stub window/navigator(需 defineProperty)/document(getElementById/querySelector/createElement canvas Proxy)/Image/AudioContext/localStorage/requestAnimationFrame，`new Function(main)` catch 拿栈——比浏览器探针稳。
13. **V8 new Function 栈行号 preamble 偏移**：栈行号≈body 行号+2（`function anonymous(){` 占 2 行）——按栈行号取源码行必须双向校准 ±2；产物里第一个 `<script>` 是注入钩子，找 main script 按**内容特征**（`includes('Play.newRun')`）不按序号。
14. **连环 ReferenceError 逐层修**：首帧炸点修掉后复跑会推进到下一处（一次改名半成品可散布 `hash2(c,r)`/`c * T`/对象简写 `{ c, r }` 多形态）——grep pattern 必须覆盖**对象简写形态**（`\bc, r,` 这种），逐修逐复跑直到 `__PTF__` 类钩子出现=全通。
15. **「boot 前装 shim」的落地做法（2026-11-23 实战，补第 10 条）**：给正式产物做一份测试副本——在 `<head>` 开Tag 后插一段
    `requestAnimationFrame=setTimeout(33)` 的脚本（须在钩子 `__PG_HOOK__` 之前，钩子开头的 rawRaf 才会抓到 shim），放到
    `Runtime/tasks/<run>/stages/…/game.shim.html`，经 `/api/inbox-file?p=Runtime/tasks/…` 整页导航（该路由放行 Runtime/tasks
    子树任意文件）。正式产物不动，测完删副本。这样游戏 loop、覆盖层、暂停/补帧都能在 IAB 里真跑。
16. **IAB 受控页签的定时器也被压**（2026-11-23 实测：`setTimeout(0)` 600ms 只走 8 次，rAF 0 帧）——加载 30MB 单文件、世界展开
    都慢好几倍，等待要按 20~30s 计；一次 evaluate 里的多步等待会撞 3s 上限，拆成多个 evaluate。
17. **暂停截图取证前先关 CSS 过渡**：无帧时 `transition` 不推进，遮罩/面板会停在半透明中间态（截图像「面板透明叠在主页上」）。
    截图前直接置 `el.style.transition='none'; opacity/transform 终值`。另：**WebGL 画布在暂停（loop 停摆）期间一遇 resize 就被清空**，
    截图全黑/全背景色不等于渲染坏了——恢复后对照一张再下结论（产品侧已修：暂停中补两帧）。
18. **合成点击的边界**：页内 `canvas.dispatchEvent(new MouseEvent('click',{clientX,clientY,bubbles:true}))` **能触发**钩子的
    document 捕获监听（拾取链路可测）；第 6 条说的「被抑制」针对的是经自动化通道的元素级 click——两者别混。
19. **取证节奏**：覆盖层画在定时器里、合成器出帧更晚——post 完等 ≥2.5s 再截图，否则截到的是上一帧（误判「没画出来」）。
20. **无头 Chrome 跑游戏 rAF 数秒后停摆（2026-11-27 实测，018 截战斗帧全程实录）**：`--headless=new` 下页面 rAF 60fps 只活 ~2s，随后全停——反节流 flag 组（disable-background-timer-throttling 等）、`HeadlessExperimental.beginFrame`（449k 次全空转）、`Page.startScreencast`、`Emulation.setFocusEmulationEnabled`（hasFocus 变 true 但救不了帧）全部无效；`Page.captureScreenshot` 每次只逼出一帧。**稳定方案=有头 Chrome**（真窗口，会在用户屏幕闪一个窗约 40s，须说明）+同 CDP 驱动。截图经 `file://` 不行时用 `python3 -m http.server <port>` 起临时服务走 http。
21. **Chrome/CDP 截图驱动可直接复用产线件**：`bots/_eyes.mjs` export 的 `openPage(port)`（CDP WebSocket 封装：send/waitEvent/events）与 `CHROME_CANDIDATES`——import 即用，别重写。
22. **「游戏在跑但画面没动」的判别法（018 定格 bug 实录）**：连抓帧**字节数完全相同**=渲染冻结；再分层探针=①evaluate 内 500ms rAF 计数（浏览器层活不活）②`window.__GAME__`（总装调试句柄：combat/waves/hud/start）读 `waves.enemies` 活体数（模拟层活不活）③场景遍历数 InstancedMesh `.count`（绘制层画没画）。冻结根因当时=替身模块 `fromArray(undefined)` 每帧抛 TypeError（console 错误 98 条、rAF 照常 60fps）——**错误计数+rAF 计数+实例 count 三探针缺一不可**。
23. **canvas 游戏合成点击要打在按钮真实像素位**：标题卡按钮位置随布局变（「开战」@1280×800=640,425），点早了（场景未接收输入）或点偏了都白点；点击后验证方式=HUD 元素出现/场景切换，URL 不变不算数。

24. **按键行为必须用真 Chrome 的真实按键事件测（2026-11-27）**：内置浏览器的 `locator.press('Enter')`/cua.keypress 是合成事件——不会真往 textarea 插换行，「回车换行 / ⌘Ctrl+回车发送」这类改动在内置浏览器里测不出真假。稳定做法=有头 Chrome+CDP：`Input.insertText` 输入、`Input.dispatchKeyEvent` 按键（keyDown 带 `text:'\r'`，modifiers 2=Ctrl / 4=⌘ / 8=Shift），再读 `textarea.value` 断言。
25. **测控制台/调改台这类带副作用的页面**：①内置浏览器两次 js 调用之间页面可能被重载（window 上的标记全丢）——**一次调用内做完 建页签→装拦截→操作→断言→close**；②带副作用的 POST 在页内 monkey-patch `window.fetch` 拦下返回假回执，别写真数据（测试前后比对厂长的对话存档 mtime/大小）；③**别动厂长正在用的页签**——内置浏览器里我开的受控页签可能就是他当下的操作页：操作前先在页内装标记并校验，清理只关「不在前台+没开面板+输入框没字」的，刷新前台页前同样先确认闲置；④页签句柄会失效（get 报 tab unavailable）——重新 `tabs.list()` 发现再绑定，别拿旧 id 硬试。
26. **服务端改动先在旁路端口验证**：`node Shell/console/server/src/index.mjs --port 8831` 起临时实例（同目录放个改名副本，测完删），重放故障请求形状（超限/正常/各接口），确认不崩再谈重启在跑的实例。
27. **截图 bytes 别塞进返回对象**：`out.shot = await tab.screenshot()` 会把 Uint8Array 序列化成百万级数字数组撑爆工具输出（4MB 实录）——截图一律当步 `nodeRepl.emitImage(...)`，返回对象里只放断言数据。
28. **先查测试操作本身，再怀疑被测代码**（2026-11-27 通道报错卡补测实录）：第二次点击「没发请求」差点误判成新缺陷——实为我忘了填输入框，空输入被页面自身的空守卫拦下（控制台 `send('')` 直接 return）。排除法顺序=复现操作是否有效（值填了吗/目标唯一吗）→ 页内日志（拦截器里 push call# 计数）→ 才是被测代码。另：调改台 `send()` 在 `ask()` 启动即返回 true 并清空输入框，**点击发送后输入框必然为空**——连续两次发送测试必须每次重填。

关联：[[output-corruption-workflow]]（传输乱码时的文件级验收）、[[explanation-style-plain-flows]]、[[console-8830-launchd-service]]。
