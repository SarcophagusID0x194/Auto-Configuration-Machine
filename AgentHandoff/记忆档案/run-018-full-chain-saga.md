---
name: run-018-full-chain-saga
description: RUN-1126-018 连环七坑修复全程+11-28 终局（018/020 终止重发 021/022；021 三连环死锁 abort、022 动态三闸拦真缺陷 failed 待人工）+常驻测试浏览器三层方案全落地+browser-cop 客户端稽查功能上线+双 Run 抢岗与重试双预算机制——细节全在项目 DevLog，此处记仓库里看不出的状态与非显然机制
metadata:
  node_type: memory
  type: project
  originSessionId: sess_e7a81fc8-7fe4-4674-99d0-c7e2341ef585
---

RUN-1126-018（papertrails 原型+弹壳特攻队换玩法，v1.3.1 新流程首单）从 ck-prog 卡 52 分钟起连环挖出七个坑，全部修在产线源头，过程与细节全在 `Develop/App/minigame-develop-flow/DevLog/2026-11-26-manifest形状契约修复-fx音频连环失败.md`（五~八节）。此处只记状态与非显然机制。

**七坑与修复（均已落盘）**：①fx/audio manifest 被判缺——任务书没写顶层键名、验收 manifestOk 死认 `assets`、岗位写了更好的 `blocks` → manifestOk 双认+manifestMissWhy 诚实三分（没交/键名不对/逐件缺）+brief 补形状样例+souls/fx、audio 加「清单形状不自创」纪律 ②game.js 副本——任务书没要求+验收 `catch→true` 放行+打包硬要 → srcPairInSync 修+契约补「并完必交副本」+018 确定性抽取 `__GAME_BOOT__` 块 63977 行 ③体检器把 three.js JSDoc 注释当运行期网络请求 → 静态匹配前剥注释；audit 对账 assets||blocks 双认（同款键名病第三处）④**原型直用 EISDIR 雷（最重）**：`wsOf` 是单参数函数，`wsOf('refs','input.json')` 第二参被丢弃实际读目录→异常被吞→**原型直用机制自写入从未工作过**（016 实录「漏拷=材质纯色」是同雷另表现）→改 `wsOf(path.join(...))` 并实测可达 ⑤裁决岗两轮拿失败时存的旧谎话文案误诊→stop 留人工——诚实文案只救未来失败，老失败靠人（时序盲区）⑥**画面定格真 bug**：敌人三维替身按 `r2.m0/m1/m2` 数组读台账，mod-a 写的是标量轴字段（m0x…）→第一个敌人出生起 fromArray(undefined) 每帧炸 98 条→渲染帧帧夭折定格在开局 2 秒（rAF 60fps 活着，错在渲染中途断）→按 writeCard 同一数学就地组装矩阵（PIVOT=π/2 折页混合）⑦整单停线复活走控制台设计通道 `POST /api/flow-retry`（节点须 failed、runner 须死、attempt 保留→attempt>1 走 deliverCheck 直通不进管家——消费点在 `OS/Platform/proxy/dispatch.mjs:119`；018 复活两次各 1 秒）。

**关键 gotcha（会再咬人的）**：
- **packer 单文件模式下 `src/index.html` 的内联脚本才是活代码，`src/game.js` 只是调改台副本**——补丁必须两份同打，只改 game.js=改了等于没改（016 调改台曾栽过同坑）；重打包=`node bots/packer.mjs --run <runDir>`（整合台 local-exec，副本流程无 AI）。
- **runner 波次制调度**：一批并行步骤全部落定才进下一拍，triage 兜底天然滞后全波——不是卡死。
- **裁决书「失败详情」是失败时刻快照**：源头修文案后新失败才带真相。
- **体检器 3s/7s 截帧可能都是定格帧**——静态体检对「画面定格」类 bug 全盲，动态三闸（一期方案）的必要性实证。
- 调试探针最短路径：总装暴露 `window.__GAME__={combat,waves,hud,start,...}`（目前无契约保证下一单还有，一期已立为契约）→ `waves.enemies` 查出生、场景遍历数 InstancedMesh `.count` 查「画没画」。

**018 现状（验收闸 needs-human）**：厂长拍板收程序化版（真纹理=下一单验证点），计划走**调改台 AI 对话**继续完善+试玩；人工验收前产物被人工补丁+重打包过（定格修复+敌人可见为空心描边），验收员应知情。修复后仍剩三缺陷（已列清单待处理）：敌人脸贴图空壳（kindCard 贴图接口疑未对齐）、HUD 倒计时不走（总装主循环漏调 `hud.update(dt)`，mod-b 文件头自己写明每帧要调）、原版真纸纹理缺失（工作区没有 public/）。

**018 改名收尾（11-27）**：11-26 执行期改名「纸异世界」被旧代码 runner 23:23 转待人工的最后一次写账本冲掉 state.title（run.yaml 不被 runner 碰、纸异世界完好留档——印证「修复救不了已在跑的进程」）；runner 已死后直接修 state.json title→纸异世界（python 断言 status=needs-human 防误修），curl 复核 flow-inputs 回填已返回新名。ledger save 吸收修复对验收通过/驳回 spawn 的新 runner 与后续所有新单生效。DevLog 补记在同篇。

**产线验收升级一期方案（厂长 11-27「我同意」，成文待「执行」动代码）**：文档=`Develop/App/minigame-develop-flow/DevLog/2026-11-27-产线验收升级一期方案-契约真源-fail-fast-动态三闸.md`。三病=①契约有三张嘴（业界名=Schema Drift，解=契约测试/单一真源）②失败被静默吞（业界名=Silent Failure，解=Fail Fast，Fowler；分层=管道必须响、岗位可降级须留痕）③只验静态（业界名=Visual Regression/Golden Image，解=间隔截帧+diff；本地 ohmygame 五档协议原话「a successful build is not a playtest」、papertrails 量化校准早已在架）。四件：contract.yaml 契约真源（首批 9 条含新立 `__GAME__` 句柄契约）、fail-fast 两层制（普查 44 处 catch 分类，管道 6 处先动，新抓 techBaselineInSync `steps.mjs:191` catch→true 同款雷）、长眼睛三闸（帧差<0.1% 拦定格/错误数>20 拦/`__GAME__` 可玩性断言，改走有头 Chrome——无头 rAF 数秒必停摆实测救不稳）、vite 分支首跑+tsc -noEmit 闸。

**11-28 终局：018/020 终止、同题重发 021/022（v1.4.1 在跑）→ 021 又死锁终止**：018/020 按「不修旧项目·当矿搜」终止（产物保留）同题重发=RUN-1128-022/021。**021 再陷三连环死锁（整机卡死 load 500 事故）**：①对象入口闸 14/15 不放行→美术任务书 20s 重发死循环②每轮 spawn 有头 Chrome（detached+随机端口+/tmp/r1128021 独立 profile）→bot 撞 20s 杀手/timed-out(7187s) 被杀→**Chrome 无人收割成孤儿**（父进程=launchd 实证）→堆 330+ 进程③双 Run 抢同一管家岗位=3600s 死等（「首席程序被另一 Run 占用」日志实证）。处置：厂长拍板 abort 021（正规通道 cancelled 产物保留）+pkill 清 Chrome，022（98630）独占岗位继续跑，load 500→6.4。**产线三 bug 待修（改 runner 对在跑单无效，等 022 跑完）**：Chrome 收割机制/入口闸重发限流退避/岗位按 Run 排队。DevLog=`Develop/App/minigame-develop-flow/DevLog/2026-11-28-整机卡死排查-021死锁连环与Chrome泄漏.md`。排查口诀：整机卡+乱弹浏览器先查 `grep -c remote-debugging-port`。

**11-28 续：abort 后遗孤复发+厂长三点（改造包已呈待「开始」）**：abort 021 后浏览器仍弹——是死循环在 abort 前 spawn 的最后一批孤儿（**归属靠 profile 目录辨认**：`/tmp/r1128021`=021、`r1128_022`=022；022 从未开过浏览器）——再清一轮即绝根（终态 3 主进程/10 进程、load 回 2.9）。**教训：abort/杀循环后必须再 pkill 一轮**——循环死前最后一批 spawn 不受 abort 管，父进程已死（launchd）只能按 profile/端口辨认。**厂长三点回应**：①问「是否可去掉美术自检」→我建议**不删、改造成失败不堵线**（重发≤2 次带退避→仍失败留痕放行偏差清单交验收；依据=018 实证 0/19 进包教训+papercraft「量是闸门不是证明」+Game-UI-Reference-Cli 三轮审计；去不去待厂长定）②浏览器弹窗=遗孤已根治③**厂长提议「人工审查时把美术偏差列在 AI 浏览框中」**→方案=入口闸自检结果落盘 run 目录（逐件 pass/fail+差在哪）→调改台 openPlayground 打开自动读→**AI 对话栏首条=美术偏差清单**（厂长可直接指名改哪件；改动≈几十行：runner 落盘 1 处+console.js 注入 1 处）。**改造包三件=闸重发限流+失败留痕放行+偏差清单进验收框；改 runner 对在跑 022 无效，动手时机=022 跑完验收后，等执行词**。

**11-28 续 2：钥匙串弹窗真凶铁证=bot 即兴写的 CDP 脚本（三层方案已呈待点头）**：厂长发弹窗截图「找不到用于存储 Chrome 的钥匙串」（取消/还原为默认两钮）。深挖——**项目代码 grep remote-debugging-port 只命中 _eyes（无头）/autoplay/_study（有头 mg-live-）/drawcheck（无头 mg-draw-）四处，但实弹的 profile=`/tmp/r1128021/y-*|m-*|final-*|prof-*` 与四处全不匹配**；真凶=`/tmp/r1128021/cdp.mjs`——**美术岗 bot 即兴用 bash 自写的 CDP 驱动脚本**（迭代 4 版 chrome.log~chrome4.log；`--user-data-dir=/tmp/r1128021/prof-<随机port>`+spawn 后从不 kill）。源头=**任务书 brief.md 原文「收工后产线自动开浏览器逐件验」被 bot 理解成自己动手开**；022 的 bot 同病（/tmp/r1128_022、r1128-022 两种即兴命名并存）。**钥匙串弹窗机理=每个独立临时 profile 首次启动 macOS Safe Storage 都弹一次**；**处置纪律=点「取消」，切勿点「还原为默认」**（还原会重置 Chrome 钥匙串条目，可能毁浏览器已存密码/登录态）。**三层方案已呈**：①常驻测试浏览器=固定 profile+固定调试端口+`--use-mock-keychain`（跳过钥匙串永不弹，自动化标准 flag）+CDP connectOverCDP 复用（同窗口开 tab 测完关 tab；用户手动关掉下次自动重启自愈）②任务书红线「验证画面一律走产线脚本（_eyes/autoplay），禁止自 spawn Chrome/写 CDP 脚本」（对 022 后续步骤与新单生效）③口语指令「清测试浏览器」。改动量≈60 行共享模块+4 脚本（_eyes/autoplay/_study/drawcheck）各 1 行+brief 红线 2 行；**bots/*.mjs 是执行时加载的文件级脚本——改完对在跑 022 立即生效**（不同于 runner 模块缓存）。

**11-28 续 3：三层方案全部落地+browser-cop 客户端功能上线（厂长「可以」+「做进客户端，独立清晰，清点所有 task 的相关操作并停止」）**：
- **常驻测试浏览器 `OS/App/minigame-develop-flow/bots/_chrome.mjs`（新，~60 行）**：双实例 EYES_PORT=9777 无头（量数/体检）、LIVE_PORT=9778 有头（动态三闸，窗口固定 40,40）；固定 profile（/tmp/mg-eyes-home、mg-live-home）+`--use-mock-keychain`+`ensureChrome()` 探活复用+`closeAllTabs()` 测完关 tab 浏览器常驻；冒烟 5 项全 PASS（首起 reused:false/二次复用/调试口/关 tab/关后浏览器仍活）。**4 spawn 点全接入**（各自删随机端口+临时 profile+kill/rm）：_eyes/autoplay/_study 即时生效（bots 是执行时加载），drawcheck（runner 模块）下单生效。
- **任务书浏览器红线（runner/brief.mjs 通用段，所有岗位）**：验证一律走产线脚本，禁止自 spawn Chrome/写 CDP 脚本/open -a 浏览器，违反=本步作废重派；brief 由 runner 进程生成——对 022 无效、新单生效。
- **browser-cop 客户端稽查**（`Shell/console/server/src/browser-cop.mjs` 独立脚本 list/kill/kill-abnormal，CLI 可跑）：归属判定=9777/9778 常驻（留）/`/tmp/r<MMDD><NNN>`=Run 泄漏（bot 即兴/旧版）/`mg-*-`=旧版泄漏/其余未知；API=GET /api/test-browsers（byRun 聚合）+POST /api/test-browsers/kill（{pids}或{abnormal:true}）；前端=顶栏「🧪 浏览器」按钮→浮层列表（pid/时长/归属/异常红标/逐项终止/终止所属 Run=abort 产物保留/全杀异常，常驻标留）；launchd kickstart 上线实测过。DevLog=《2026-11-28-常驻测试浏览器落地-Chrome泄漏与钥匙串根治》。
- **022 终局（与改动无关，日志实证）**：01:26:28 转 **failed**——autoplay 体检正常完成但「拦截 2 条」真缺陷（exit 2=动态三闸 fail-fast 设计行为），重试耗尽按设计停线待人工；拦截项=动态 import 断链（17 条 Failed to fetch dynamically imported module）+资源没加载（与 018 同病）。按「不修旧项目」不修；同题重发新单吃全部修复。
- **双 Run 抢岗=设计如此**（dispatch.mjs:79「同岗位跨 Run 串行」——岗位 bot 单实例防上下文污染，像专家同时只接一案）；真问题=**长任务无让位**（022 程序岗 2h 超时把 021 干等 3600s 拖死）。
- **runner 重试双预算存在**：attempt<2（steps.mjs:481 步内重试 1 次，重派带 retry_note）+repair_count<2（runner.mjs:91-131 失败路由→triage 裁决→applyRepair 重置 attempt=1）；021 仍 20s/轮循环=有绕过路径（events 无 triage 记录），待全量事件定位——修限流前必须先搞清循环走的是哪条边。
- **待修两项厂长已同意**：①入口闸失败重派限流+退避②岗位长任务让位；另「闸失败留痕放行+偏差清单进调改台 AI 框」改造包也已批。改完跑电池 18/18 回归。

**TS 交付形态（厂长 11-27 再问，已确认）**：TS 工程→vite build→单文件 game.html 对且合理=11-24/11-25 已拍板口径；packer vite 分支（package.json→npm install+vite build→dist 内联）将随原型直用修复首次真实启用；TS 类型检查正是 m0/m0x 这类接口错位的闸；代价=npm install 网络+时长、类型标注 token 成本、loose tsconfig 起步。

**调改台/管理台核实（11-26 深夜，均完善）**：人工验收=调改台（console.js openPlayground）——AI 对话栏（说改→理解单确认→点「改」才动文件→回滚点可撤）+试玩独立窗+截帧发 AI+资源台+写总结+验收通过/驳回；后端 `/api/playground-understand|-chat|-rollback` 全在。管理台 8930（`Develop/Resource/ControlPlatform/管理台/server.mjs`，默认 8930 仅听 127.0.0.1）此前没在跑，agent 已拉起并冒烟（/api/load、/api/cards 115 张过）；厂长待办不变=黄页删三旧分区行+词表新五值。

**试玩截图方法（配合 [[iab-runtime-testing-workflow]]）**：IAB rAF 即使 visible 也被挂起（游戏页 evaluate-with-rAF 直接超时），game.html 单文件经 `python3 -m http.server 8899` 起临时服务走 http 才可导航；「开战」按钮坐标 (640,425)@1280×800；真正跑游戏截战斗帧=有头 Chrome+CDP（`bots/_eyes.mjs` 的 openPage/CHROME_CANDIDATES 可直接 import 复用）。

**11-27 续（取代上文「一期方案成文待执行」「调改台均完善」两处说法——均已过时）**：
- **产线验收升级一期已执行**（DevLog《产线验收升级一期执行》）：`contracts/contract.yaml`（10 条）+`runner/contracts.mjs`（manifestCheck/manifestWhy/manifestBriefLine/golden）；steps.mjs 的 fx/audio/tool 验收改契约驱动，techBaselineInSync 与 srcPairInSync 的 `catch→true` 清零，protoCopyErr 进交付缺件；brief 加「调试句柄必暴露 `window.__GAME__`」；autoplay 动态三闸（liveGates 有头试跑：帧差<0.1% 拦定格/错误>20 拦/句柄与敌出生，HUD 不走暂为软观察）——018 真产物三闸全绿。未做：vite 首跑+tsc 闸（随下一单）、接口对账脚本、44 处账本层 catch 白名单。
- **提示词精简 A/C 组已执行**（DevLog《提示词精简AC组执行》；厂长的参照要求见 [[changes-need-professional-reference]]）：卡索引瘦身（置顶 6 张+侧车 `docs/cards-index-full.md`）、`contracts/golden-examples.md` 金样例库（018 真实交付提炼的 ✓/✗ 对照）、`preflight.mjs`/`brieflint.mjs`/`brief-snapshot.mjs` 三脚本；同数据实测任务书 plan -34%/code -46%/art -54%/fx -60%。改 brief.mjs 的规程=改前拍快照→改→再拍→`diff -r`。**「只认本单不混记忆」已进 briefFor 公共头**（31 份任务书各一行，快照 diff 证明只多这一行）。待做：B 组上游引用化（reconcile/plan1-merge 仍 68~90KB）。
- **调改台三修**（DevLog《调改台三修》；运维口令见 [[console-8830-launchd-service]]）：①发一句话崩整个控制台——请求体带整帧截图 base64（018 一帧≈1.07MB）超 256KB，且调改台一族 9 个接口没接 catch；修=前端 `frOut` 白名单只发路径（体 2MB→1.7KB）+服务端 readBody 不掐连接回 413+9 处 `.catch(bodyErr(res))`+unhandledRejection 兜底。服务端那一半经厂长令「重启」已生效（kickstart 50362→65510 约 1 秒回 200；300KB 超限请求在正式服务上回 413 带人话、进程没换、服务仍 200——运维见 [[console-8830-launchd-service]]）；②回车=换行；厂长随后纠正「与 AI 对话只有点击发送才发送出去」→我自作主张的 ⌘/Ctrl+回车快捷键全撤，发送只认 ↑ 按钮、不挂任何键盘监听（DevLog 第七节，自省=需求只说「回车不发送」就不该多加）；③拾取钩子 `deepAll()` 进 Shadow DOM（018 的 HUD 在 `#mod-b-root` 的 Shadow DOM 里，修前点血条/波次/金币全是三维候选）+全屏容器过滤；钩子是打包时注入→018 已重打包（旧成品备份 `/tmp/fix-console-1127/game.before-repack.html`）。厂长点 (20,35)：1280×800 下在血条卡片左缘外 1px，窄视口下在卡内→修后首候选「生命纸卡」。
- **AI 通道已实测恢复+故障明确标注已落地**：厂长发首句（「开始界面为什么有重影📸」）撞上大脑瞬时抖动，回的是报错「管家无可用大脑：就绪位 []」而非理解卡——机制与处置见 [[openmausbot-reference]] 的「大脑就绪位是瞬态的」条；我另发最小自检单真过 AI=4 秒 deepseek 回「通道正常」。厂长随后定调「底层 AI 问题需要回复明确、标注明显」→ **通道故障标注机制已落地**：服务端理解单派单失败改回 `{ok:false, kind:'channel', error, state}`（不再塞 raw 冒充 AI 回答）；前端 aibox 识别 kind='channel' → **红色系统报错卡**「⚠ 系统通道报错（这不是 AI 的回答）」+原因+处理指引（重发/引擎页看灯），不占「AI」名分；状态灯红「通道故障」保持到下一次发送成功自动回「就绪」；CSS `.ab-status.fail`；真改路径同款亮灯。两阶段注入实测过（红卡+故障灯→恢复+就绪）。**8830 已再重启**（65510→76022）使服务端 kind:channel 生效——至此通道故障时用户能一眼分清「系统坏了」vs「AI 这么说」。厂长页签空闲时已刷新到最新前端（提示文字按他要求=「↑ 发送」）。018 的 chat.ndjson 仍未被测试污染。
- **我的一处错误已在 DevLog 勘误**：把控制台死因写成「随终端断开」是猜的，真因=请求体超限崩溃（教训见 [[claim-only-what-was-fixed]]）。
- 018 仍停验收闸；剩余缺陷清单不变（敌人空壳/HUD 倒计时/真纹理/金币不涨），厂长打算用调改台 AI 对话边改边测。
- **11-27 下午「画面不像」定论（对照原游戏实拍后）**：原型素材 19 件 18.8MB 按内容哈希对回 018 成品 **0/19**——树/房子/石头全是白卡，色板与相机倒是对的（研究写了带出处参数且进了成品）；018 走的是 packer 普通单文件分支（src 无 main.js/package.json），该分支无运行时资源寻址表。对照图 `/tmp/v2g-plan-1127/out/pair-018-6000.jpg`（临时）。处置选项与「先在 /tmp 副本试修」的建议、相关产线方案（P1~P4，厂长基本同意、待执行词）见 [[video-to-game-reference]] 续 5/续 6。

相关：[[app-flow-2026-11-26-status-and-plan]]、[[minigame-upgrade-roadmap-2026-11-24]]、[[iab-runtime-testing-workflow]]、[[ohmygame-reference]]、[[papercraft-reference]]、[[node-typescript-capabilities-2026-11-25]]。

**2026-11-28 终局**：018 已终止（cancelled，产物保留）——界面硬闸修复后按厂长令同题重发为 **RUN-1128-022**（v1.4.1 全链：界面设计师+照稿机检+进场体检）；「箭头2」020 同样终止重发为 **RUN-1128-021**。审查发现的硬闸问题（跳转闸死、兜底空壳过检、程序岗无照稿要求、驳回回不到界面稿、服务端名单缺 ui）已全部修复并电池验证 18/18——细节见 DevLog《2026-11-28-界面硬闸修复与两单重跑-规划执行》。**续（11-28 晚间最新，细节全录 [[minigame-pipeline-v141-ui-and-gates]] 续节）**：021 被厂长人工取消（01:00）；022 二次 failed——晨间靶校验补丁有缺陷（把裁决**正确**指向 code 的工单强纠回 autoplay 量数岗）+**salvage 第二变形**（deliverCheck skipDraw=true 对验收失败后的自动重试假完成，021 美术 22 秒判死真相）——两小修方案已呈待厂长「开始」；厂长令重审 App+跑箭头2 验证**完全复刻还原**（判定可行：许可允许 40 图标 1:1 导出+关卡 JSON 直取+机制照搬，C# 只学不搬，7 wav 换 8-bit=唯一故意不像；021 研究对 Unity 工程静态挖掘质量空前还纠正契约三错）。**厂长已用按钮把 022 改名「纸异世界」并在跑 runner 下落稳（吸收修复实战顶住）——游戏名以他的按钮为准，agent 不代写**。
