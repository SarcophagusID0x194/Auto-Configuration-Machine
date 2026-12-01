---
name: butler-upgrade
description: 管家（OpenMausBot）升级运行手册——用户说「升级管家/管家升级/看看管家有没有新版」时使用。规则化两次实战（2026-11-17→0.1.165、2026-11-23→0.1.177）沉淀的 SOP：前置检查、两段式升级（npm 先行/源码树后台）、engine.yaml 暂存回放、孤儿进程清理、契约冒烟、六处归档。
---

# butler-upgrade · 管家升级（OpenMausBot）

把管家升级全链规则化，任何 agent 装载后按同一套纪律操作。核心铁律：**engine.yaml 暂存回放（11-17 误删教训）· 重启必清孤儿 · 契约面只认实测 · 版本差如实登记**。

## 认路（真源与实体）

| 路径 | 角色 |
|---|---|
| `OS/Engine/OpenMausBot/` | 源码实体唯一档（Snapshot 空=单份原则定调）+ `engine.yaml`（我方档案，**不在上游树**） |
| `/opt/homebrew/lib/node_modules/openmausbot` | 全局 CLI = 实际运行码（`serve` 无头，8799） |
| `~/.openmausbot/` | bot 数据（messages/runtime/bursts.db）——**不在任何升级路径，永不动** |
| `OS/Platform/proxy/` | lifecycle.mjs（stop/ensure）· mcp.mjs（butlerSnapshot）· dispatch.mjs（ensureTeam） |
| `Develop/Resource/AssetLib/引擎与管家/openmausbot-source/` | 资源档案家：meta.yaml（version/last_checked）+ Source/指针档 |
| `Develop/BotEngine/OpenMausBot/DevLog/` | 每次升级一份日期文档 |

## 第 0 步 · 前置检查（不做这些不动手）

```bash
npm view openmausbot version                     # 上游最新
openmausbot --version                            # 本地 CLI
curl -s http://127.0.0.1:8799/api/health         # 运行实例（app+version+pid）
python3 -c "import json;print(json.load(open('OS/Engine/OpenMausBot/package.json'))['version')"  # 源码树
```

安全前提：MCP `butlerSnapshot` 确认 **busy=0**（有 bot 在跑→等或报告，不硬升）。三处同版且等于上游→无事可做，回报即可。

## 第 1 步 · 拉源（通道分流）

- **npm 通道**（registry CDN，通常正常）：`npm install -g openmausbot@<版>`，EBADENGINE 警告（Node 22 vs 标称 ≥24）=已知常态，能跑。
- **GitHub 通道**（codeload/git，可能拥堵 60KB/s 级）：
  ```bash
  mkdir -p /tmp/omb-<v> && cd /tmp/omb-<v>
  curl -sL -o omb.tar.gz "https://codeload.github.com/milind-soni/OpenMausBot/tar.gz/refs/tags/v<版>" && tar xzf omb.tar.gz
  # tarball 反复断（<20M 即断）→ 改浅克隆，可 run_in_background 慢慢跑：
  git clone --depth 1 --branch v<版> https://github.com/milind-soni/OpenMausBot.git repo
  ```
- **两段式**（GitHub 慢时）：运营面（CLI+重启+冒烟+归档）先行落账，源码树同步后台续跑，完成后再补 rsync+归档——版本差如实写「同步中」，不阻塞交付（有 11-16/11-23 两次先例）。

## 第 2 步 · 源码树同步（暂存回放铁律）

```bash
cp OS/Engine/OpenMausBot/engine.yaml /tmp/engine.yaml.stash      # ① 先暂存（11-17 被 rsync --delete 误删的教训）
rsync -a --delete --exclude=.git --exclude=enterprise \
  --exclude=docs/verification --exclude=docs/screenshots \
  --exclude=docs/keep-chatting --exclude=docs/pr-screenshots \
  /tmp/omb-<v>/OpenMausBot-<版>/ OS/Engine/OpenMausBot/           # ② 剔 .git/enterprise/演示媒体四目录
cp /tmp/engine.yaml.stash OS/Engine/OpenMausBot/engine.yaml       # ③ 回放
python3 -c "import json;print(json.load(open('OS/Engine/OpenMausBot/package.json'))['version'])"  # ④ 验版本
node --input-type=module -e "import{parseEngineYaml}from'./OS/Platform/proxy/lifecycle.mjs';import fs from'node:fs';console.log(parseEngineYaml(fs.readFileSync('OS/Engine/OpenMausBot/engine.yaml','utf8')).serve_args)"  # ⑤ 必须 'serve'
```

## 第 3 步 · 重启（必清孤儿）

```bash
node --input-type=module -e "import{stopButler}from'./OS/Platform/proxy/lifecycle.mjs';console.log(JSON.stringify(stopButler('<ROOT>')))"
sleep 4; lsof -ti :8799 && lsof -ti :8799 | xargs kill; sleep 1   # 服务子进程常成孤儿占端口，不清则 ensure 误报 reused 旧版
node --input-type=module -e "import{ensureButler}from'./OS/Platform/proxy/lifecycle.mjs';console.log(JSON.stringify(await ensureButler('<ROOT>')))"
curl -s http://127.0.0.1:8799/api/health   # 验 app+新版本号；ps 查 butler.pid 进程参数必须是裸 `serve`（engine.yaml 正源）
```

## 第 4 步 · 契约冒烟（一键）

```bash
node Develop/Skill/butler-upgrade/scripts/smoke.mjs [期望版本]
```

脚本断言：health 身份 ✓ / engines 数 ✓ / MCP 三工具通 ✓ / 契约锚点（实例 `snapshot.state` 存在、**available 位必有顶层 `models.default`**——dispatch.mjs 挑脑依据）/ busy 位 / bot 存活清单。任一断言挂→查契约漂移，**不许静默改我方代码适配**，先报差异。

team apply 幂等补验（用 App 使用源）：

```bash
node --input-type=module -e "import{ensureTeam}from'./OS/Platform/proxy/dispatch.mjs';console.log(JSON.stringify(await ensureTeam('<ROOT>','<ROOT>/OS/App/minigame-develop-flow/build/openmausbot')))"
# 预期 state:'applied'，detail 含 "No changes."（bot not in file (kept) = 正常，team.yaml 只管编制内）
```

## 第 5 步 · 归档（六处）

1. `OS/Engine/OpenMausBot/engine.yaml` — status 块更新（源码树 tag 版 + 运行实例 CLI 版 + 日期）
2. `AssetLib/引擎与管家/openmausbot-source/meta.yaml` — version / upgrade.last_checked / 事件记录
3. 同 item `Source/指针档-原调研档.md` — 版本现状一句
4. `Develop/1-项目开发/需求/采纳台账.md` — 追加「升级回访」行（含契约结论与坑）
5. `Develop/BotEngine/OpenMausBot/DevLog/YYYY-MM-DD-管家升级<版>.md` — 全过程+坑+经验
6. 记忆 `openmausbot-reference.md`（+MEMORY.md 行）— 版本事实与经验

收尾：`rm -rf /tmp/omb-<v> /tmp/engine.yaml.stash`。

## 坑账（历史教训，勿再踩）

- **engine.yaml 会被 rsync --delete 误删**——它是我方档案、不在上游树（11-17）。
- **stopButler 只杀 butler.pid 记录的包装进程**，服务子进程成孤儿占 8799，ensureButler 见端口健康即 reused 旧版（11-17/11-23 两次复现）。
- `serve` 无 `--no-open` 旗（serve 本身即无头）；engine.yaml 缺失时 lifecycle 兜底串 `serve --no-open` 意外能跑——别被骗，看进程参数。
- 0.1.165 起 `snapshot` 只剩 `{state}`、`models.default` 在实例顶层、`opencode`→`opencodeGo`——契约以 smoke.mjs 实测为准，不背旧记法。
- 升级不改 `~/.openmausbot` 数据；bot/团队/记忆天然存活，冒烟只验不迁。
