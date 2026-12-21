---
name: zcode-webremotecontrol-reference
description: ZCode Desktop WebRemoteControl 机制与排障（云中继
  zcode.z.ai/设备配对/客户端验证）；日志与设置文件位置；2026-11-24 回家连不上事件的诊断结论
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_dd4dd7f4-ec3b-463d-95a4-1fbe31891142
---

用户用 ZCode Desktop 的 WebRemoteControl 从家里连办公室 Mac。2026-11-25 排障实证的机制与结论：

- **架构**：宿主（办公室 Mac 的 ZCode Desktop）向云中继 `https://zcode.z.ai` 注册 deviceSid（存 `~/.zcode/v2/setting.json` 的 `webRemoteControlRelayV2Device`；`webRemoteControlLastEnabledContext` 记最近启用的 workspace）。家里设备=客户端（浏览器/手机），**必须完成「客户端验证」（配对）才能接入**；凭证绑定账号+设备，换浏览器/清数据/无痕都要重新验证——这是安全机制不是故障。
- **宿主侧状态机**（日志可查）：`connecting → device token acquired → authenticating → waiting_terminal（等客户端）→ paired`。宿主 1 秒内走到 waiting_terminal = 宿主与中继全通，卡住必在客户端侧验证未完成。
- **排障入口**：宿主日志 `~/.zcode/v2/logs/YYYY-MM-DD.log`（grep `web-remote-control`；注意排除混在里面的 setting.json 全量 dump 行，grep `writing settings` -v）；实现字符串在 `/Applications/ZCode.app/Contents/Resources/app.asar`（WebRemoteControlPair/DeviceStorage/Relay/Heartbeat/RetryPolicy/V2ConnectionError 等）；`~/.zcode/v2/certs/zcode-network-ca` 本地 CA（asar 内有 verifyClientCertificates/mTLS 痕迹）。
- **验证方法与免验证条件（官方 UI 文案实证 2026-11-25）**：「客户端验证」=客户端登录**同一 ZCode 账号**（原话「手机和电脑需登录同一账号」）；配对成功后凭证持久保存，以后同设备直接用——前提：同一台设备同一浏览器、不清 Cookie/站点数据、不退出登录、**只开一个页面**（官方明说同一时间只支持一个手机页面）。报错对照：「需要先登录」→登录同一账号；「被其他页面占用」/「relay 已踢出这次配对」→关掉旧页面+桌面端**重新生成二维码**再扫。
- **2026-11-24 事件**：晚 23:00~23:46 五次重连全部停在 waiting_terminal（客户端验证没做完），11-25 17:04 paired/matched 成功、workspace bridge 激活——结论：看到「客户端验证」当场完成即可，反复重连无用。
- **隐患**：`keepAwakeWhileRunning: false`——Mac 睡眠后中继断，远程表现为连不上假死；建议开启或系统插电防睡眠。
- **防睡眠设置落点（2026-11-25 已查清并核实本机状态）**：①macOS 笔记本无「永不睡眠」下拉，图形开关=「系统设置→电池→选项…→防止在显示器关闭时自动进入睡眠」（仅插电源生效，等价 pmset AC sleep=0）；②ZCode 侧开关=设置→常规→「保持电脑运行」（`keepAwakeWhileRunning`，官方文案「阻止系统因空闲进入休眠（仍可手动睡眠/合盖休眠）」）；③**合盖必睡是硬件行为，任何设置拦不住**——下班三动作=插电源+盖子开着+远程控制状态非「未开启」。本机（MacBook Air M3）pmset 实测：AC 档 sleep=0 已生效（无需再设）、电池档 sleep=1；验证命令 `pmset -g custom` 看 AC Power 段 sleep 是否为 0。
- **概念澄清（用户问「回家怎么控制公司电脑」）**：WebRemoteControl 是**文字遥控**——家里发消息，由公司 Mac 上的 ZCode agent 在那台机器上执行（读写文件/跑命令/查日志/重启服务），不是远程桌面；对话本身就是控制。要亲眼看屏幕/手动鼠标键盘得另用 macOS 屏幕共享、向日葵、ToDesk（需公司网络可达/VPN，与 ZCode 无关）。
- 顺带：ZCode Desktop userData（`~/Library/Application Support/ZCode/`）无日志；`~/.zcode/cli/log/zcode-acp-*.log` 是 agent 协议日志，不含远程控制内容。另见 [[console-web-design-v1]] 的 boot.mjs 非 detached 坑（会话进程树拉起的 server 会随会话死）。
- **坑**：对 100MB+ 的 app.asar 做全文 `re.findall(r'[A-Za-z0-9_.]*…')` 这类无界字符类正则会慢到超时（120s 都不够）；用 `data.find(b'关键词')+切片` 逐段提取秒级完成。
