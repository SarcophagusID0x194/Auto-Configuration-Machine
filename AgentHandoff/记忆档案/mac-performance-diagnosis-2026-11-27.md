---
name: mac-performance-diagnosis-2026-11-27
description: 2026-11-27「电脑为什么这么卡」实查诊断——本机 MacBook Air M3/16G 的结构性资源压力来源（ZCode
  渲染进程/Chrome/屏幕共享常开/十几个长期不关的开发服务器）+ 排障命令 + 清理红线（哪些进程不能杀）。诊断未动手，用户没授权清理
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_dd4dd7f4-ec3b-463d-95a4-1fbe31891142
---

2026-11-27 用户问「查下为什么现在电脑这么卡」，实查后给的诊断（**只诊断未清理，用户没授权动手**）。机器=MacBook Air M3（Mac15,12）/16GB/macOS 25.6；16G 内存易被打爆是结构性的，卡顿=内存挤爆→swap thrashing 与 CPU 多户叠加两条同时发生。

- **读数快照（瞬时值会变，只作证据）**：load avg 5min 曾到 28.8（瞬时 12→9.6→5 一路回落=高峰刚过）；swap 7.2G/8G 已用、空闲内存一度 ~60MB；`memory_pressure` free 46%（诊断时已缓解）。判据：load >10 即异常（正常 Mac <5）。
- **CPU 大户**：ZCode Renderer（PID 966，12~20% 持续、峰值 147%——最大户，疑界面疯狂重绘）、WindowServer 36%（被图形负载带动）、Chrome Aperitif Renderer 16% + Chrome 全家 15 个 helper、zcode-cli 18123（cwd=A-ZhanHun）18%。
- **图形负担**：屏幕共享 Screen Sharing（PID 16095）已开 18 小时，持续强制屏幕刷新，把 WindowServer/ZCode/Chrome 负载往上顶。
- **常驻老开发服务器（12~18 小时没人管，单个 0.1~0.7% 但数量多）**：vite 29692、gateway 72747(:4702)/46489(:4700)、mock-server 71030(:4600)/87083(:4351)、workbench 32977(:4360)、console server 65510、codex app-serve 2496、OpenMausBot 19524；另有多个 zcode-cli（1233/18123/51974/42730）。
- **给用户的建议（按收益排序，均未执行）**：①关掉不用的屏幕共享（图形负载主推手，界面上手动关，agent 替不了）②收 Chrome 标签页 ③确认后清一批老 dev server。**清理红线**：当前会话的 zcode-cli（杀了就断对话）、OpenMausBot、8830 控制台服务都不碰。
- **排障命令备查**：`uptime`/`sysctl -n vm.loadavg`（负载）、`ps -Ao %cpu,pid,comm -r`、`ps -Ao %mem,pid,comm -m`（CPU/内存榜）、`memory_pressure`/`memory_pressure -Q`、`sysctl vm.swapusage`（内存压力与 swap）、`ps -Ao pid,etime,command | grep -E 'node|vite|gateway|mock'`（找老服务器）。

**Why:** 这类卡顿会反复出现，具体数字是瞬时的但结构性来源（16G M3 Air + Chrome 15 进程 + 屏幕共享常开 + 一堆不关的 dev server）会重现；且「哪些进程不能杀」是每次都要重新判断的红线。

**How to apply:** 下次用户报卡，先用上面命令复测当前读数别照抄旧数；判断是不是同一批常驻户；动手清理前必须用户点头，且避开三个红线进程。**第一嫌疑=产线测试浏览器泄漏**：`ps -Ao command | grep -c 'remote-debugging-port'`（正常 ≤2 常驻实例）——客户端稽查入口=控制台顶栏「🧪 浏览器」按钮或 `node Shell/console/server/src/browser-cop.mjs list|kill-abnormal`（独立脚本，归属判定 9777/9778 常驻留·/tmp/rMMDDNNN=Run 泄漏·mg-*=旧版）。8830 控制台运维见 [[console-8830-launchd-service]]。

**11-27 执行结果（用户授权「请清理，不要影响开发」后）**：复测 load 已回落到 3.2 正常区间、swap 6.5G。用 `lsof -nP -p <pid> | grep ESTABLISHED` 判活——6 个新战魂2 老 server 全 0 连接=残留，SIGTERM 清掉（留底可重启）：vite 29692(vite.config.js)、gateway 72747(:4702→zh.eglsnew.cn:50001)/46489(:4700→:4600)、mock-server 71030(:4600)、workbench 32977(:4360)、mock-passport 87083(:4351)，cwd 全是 `DCG/Work/A-ZhanHun/Develop/8-探讨-新战魂2/JS客户端`。**保留**：8930 管理台（PID 75384，cwd=XX_MiniGame2/Develop/Resource/ControlPlatform/管理台，当前项目常驻服务）、8830（HTTP 200）、管家 19524（活着）、8830/8930 均 HTTP 200 复核通过。屏幕共享 16095 需用户手动关（agent 未替关）。**判活口诀**：LISTEN 但 0 ESTABLISHED=可清；有连接或属当前项目常驻=留。

**11-28 复发（根因不同=产线死锁，事故全录 [[run-018-full-chain-saga]]）**：load 5min 峰值 **500**（本机史上最高）、swap 10.4G/11.2G（系统扩容过）、Chrome 332 进程——全是产线 RUN-1128-021 死锁循环的 bot 泄漏 Chrome。**新增判别知识**：①macOS 反复弹「找不到用于存储 Chrome 的钥匙串」=某进程在用**独立临时 profile** 开 Chrome（每 profile 首启都弹）——弹窗点「取消」勿点「还原为默认」（会重置 Chrome 钥匙串条目）；②Chrome 泄漏判别=父进程成 launchd（PID 1）+随机调试端口+独立 profile = spawn 它的脚本已死、无人管的孤儿，可批量 pkill「remote-debugging-port」；③孤儿归属靠 profile 目录名辨认（/tmp/r1128021=021 的 bot、r1128_022=022 的 bot）；④循环死前最后一批 spawn 不受 abort 管，**abort/杀循环后必须再 pkill 一轮**才绝根；⑤bot（AI 岗）会即兴写 spawn Chrome 的脚本且从不清理——项目脚本管不住它，要靠任务书红线。
