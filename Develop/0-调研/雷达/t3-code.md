# 雷达 · T3 Code（Theo / pingdotgg）

- 状态：观察（不进系统；可厂长个人自用）
- 一句话：多编码 agent 的统一控制台（"harness for your AI harnesses"）——管家壳，不是管家。
- 关键事实：
  - MIT 开源（74.9k★，2026-10 爆发）；不卖 token，驱动你本机已登录的 agent：Claude Code/Codex/Cursor/OpenCode/Grok Build 等 10 provider + ACP 通用。
  - 自定义端点（2026-11-24 查证修正）：自身无填 key 字段，但可借底层 agent 环境变量捅进去（Claude Code 设 ANTHROPIC_BASE_URL/ANTHROPIC_AUTH_TOKEN 指向兼容端点，v0.1.7+；pi 可 /login 填 key）——端点能力属底层 agent 非 T3。
  - 结构：Environment(本地服务器) → Project → Workspace(git worktree 隔离) → Thread → Turn(每轮 git checkpoint)；桌面/网页/手机同服同步。
  - 亮点：手机锁屏审批、跨 provider 委派 delegate_task、中途换脑"可移植交接"（上下文预算化传输）、四级权限、四范围 diff+内置浏览器、PR Watch（CI 失败唤醒）、request_secret 不进聊天记录。
  - 有 app-owned MCP endpoint（orchestration-v2）与 headless 模式——可被外部程序驱动，但单元是 Thread 非命名 bot。
- 对本项目：**不进系统**（2026-11-24 拍板）：
  1. 层级错位：它干的事=管家干的事；插哪层都是 harness 套 harness（轻通道/聚合插口刚删，不加层）。
  2. 契约不符：thread 制，无 roster/命名 bot/人格/playbook——过不了 butler 契约测试；适配它=把聚合插口的活再干一遍。
- 借鉴五点（设计级）：worktree-per-thread 并行隔离（→并行 Run）· 可移植交接（→降级链换脑不重发全量）· request_secret（→派单 brief 不带凭证）· 四级权限（→guarded/full 分级）· PR Watch（→needs-human 唤醒）。
- 复访条件：管家重选型且 T3 补上 roster/bot 模型再评（其方向是编码监督，概率低）。
- 自用评估（2026-11-24，「个人单窗代替多 agent」）：**值得试**——claude/codex/opencode 三个编码脑全是它一等公民；主场=并行 worktree+中途换脑+统一 diff 审查；免费 MIT，成本≈1 小时上手。清醒剂：只管编码线程不管闲聊问答（gemini/grok 的问答用法本就不在此场景）；deepseek/workbuddy 端点模型归管家不归它；新线程默认 Full access 要收紧；并行两线程起 dev server 会撞端口（本项目 8787/8830 固定端口尤甚）；0.1.x 更新会打断会话。
- 来源：github.com/pingdotgg/t3code · flaviocopes.com/t3-code（2026-11-24 调研）
