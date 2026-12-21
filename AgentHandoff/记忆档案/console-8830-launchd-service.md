---
name: console-8830-launchd-service
description: 控制台 8830 自 2026-11-27 起由 launchd 常驻（登录自启+崩溃约 3
  秒拉起）——重启/停用口令、日志位置、哪些改动不用重启、「服务没了」的排查顺序；重启仍须先确认无 runner 并征得厂长同意
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_e7a81fc8-7fe4-4674-99d0-c7e2341ef585
---

工厂控制台（`Shell/console/server/src/index.mjs`，http://127.0.0.1:8830）2026-11-27 起是用户级 LaunchAgent：

- plist：`~/Library/LaunchAgents/com.xxminigame.console8830.plist`（Label `com.xxminigame.console8830`，RunAtLoad + KeepAlive，PATH 注入 homebrew node）
- 日志：`Runtime/logs/console-8830.log`（stdout+stderr 同文件；Runtime 不进 git）
- 重启：`launchctl kickstart -k gui/$(id -u)/com.xxminigame.console8830`；停用：`launchctl bootout gui/$(id -u)/com.xxminigame.console8830`；看状态：`launchctl list | grep console8830`（第二列=上次退出码，1=崩过）
- 不要再用 nohup/前台 `node index.mjs` 起 8830——会和 launchd 抢端口。

**哪些改动不用重启**：`Shell/console/web/console.js`、`console.css` 按请求直供且 `cache-control: no-cache`——改完厂长刷新页面即生效；`server/src/index.mjs` 必须重启才加载。验证「线上是新版」用 `curl -s http://127.0.0.1:8830/console.js | grep <新代码特征>`。

**重启规矩不变**（厂长长期指令）：先确认没有 runner 在跑（`pgrep -f runner.mjs`），并征得厂长同意。

**2026-11-27 已实战**：厂长令「重启」→ 确认无 runner → kickstart（50362→65510，约 1 秒回 200，管家 reused）。随后在正式服务上验证调改台加固：POST 300KB 超限请求打 `/api/playground-understand` → `413 {"ok":false,"error":"请求体超上限（上限 256 KB）"}`、进程没换、`/api/runs` 仍 200——旧代码同样请求会让整个进程退出。印证「server/src 改动必须 kickstart 才加载」。重启时若厂长调改台开着会打断——本次他没开着，页面重连无需刷新。

**「控制台没了/页面 Failed to fetch」排查顺序**：`curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8830/` → `launchctl list` 看退出码 → `tail` 日志找堆栈 → 再读代码。别凭印象猜死因：11-27 我曾把死因写成「随终端会话断开」，日志证明是调改台请求体超限（带整帧 base64）打崩了进程——代码已修（前端只发截图路径；服务端超限回 413、9 处接口补 catch、进程级兜底），详见项目 DevLog《调改台三修》。

**相邻服务**：资源管理台 8930（`Develop/Resource/ControlPlatform/管理台/server.mjs`）**不是**常驻服务，要用时手动起（`nohup node server.mjs &`）；内置浏览器打不开 `file://`，看单文件游戏用 `python3 -m http.server 8899` 在产物目录起临时静态服务（临时的，用完可停）。

相关：[[run-018-full-chain-saga]]、[[iab-runtime-testing-workflow]]、[[console-web-design-v1]]。
