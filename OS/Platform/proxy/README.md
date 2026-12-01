# 管家接入规约（OpenMausBot · proxy 区）

唯一管家：项目提供、内部指定不切换。本规约 = 各 App / 平台接入管家的**项目侧约定**——写"我们怎么用管家"，
不复制管家自身文档（内容以管家本体为准）。只增不改；变更走 DevLog（Develop/BotEngine/OpenMausBot/DevLog）。

## 1. 生命周期

- server listen 就绪 → `ensureButler`：管家在 = 复用；不在 = 拉起 `openmausbot serve --no-open`（端口 8799）；本体未装载 = not-provided 优雅降级。
- 健康面免鉴权：`GET :8799`（health / engines）。控制台「后台 · 引擎」经 `/api/butler/overview` 聚合展示。

## 2. 控制面三分

| 面 | 归属 | 说明 |
|---|---|---|
| 编排 | 本项目 runner 持有 | flow 型 App 的产线状态机（六段、needs-human 闸、驳回返工）。管家编排（Chief / delegate_bot）是接入后的第二形态，**产物契约验收不变** |
| 宿主面 | 有界 | MCP 只读快照（proxy/mcp.mjs：list_bots / list_channels / list_available_models）+ 派活操作组（proxy/dispatch.mjs：建岗位 bot / 建会话 / 派单 send_id 幂等 / 续等 / 回执；大脑白名单 + 死脑降级链） |
| 大脑 | 完全 | 「管家识别 Agent」页勾选 → `proxy/agents-enabled.json`（停用名单，缺文件 = 全允许）= 管家调度白名单真源 |

## 3. 角色（bot）接入路径

1. **选型**：资源库「角色库」标签（agency-agents-personas = 326 岗位 persona，MIT；ccgs-roles = 协作协议 + 74 产物模板）。
2. **改写**：persona → 岗位任务书（writing-for-agents 七条：完成判据 / 信息阶梯 / 否定式反模式）。
3. **编译**：按 openmausbot-team-format 编 team 导入 .md（Chief of Staff + bots playbook；人格入 SOUL.md）。
4. **导入**：`openmausbot team apply` → 「管家识别 Agent」页确认就绪位。

状态：**最小闭环已走通（2026-11-17 · 策划官）**——runner 管家通道（bindings.engine=OpenMausBot）经
proxy/dispatch 派单：任务书全文 → 管家岗位 bot「策划官」（section 小游戏工厂）→ 大脑写产物进 work/ →
Trigger 0 契约验收不变。端到端 RUN-1117-004：管家策划 45.8s（死脑降级链 claude→opencodeGo→deepseek）→
板载 程序/美术/整合 → 人工闸 needs-human。注意：MCP 快照 available ≠ 能干活（CLI 登出仍报 available），
真伪由派单结果说话——dispatch 对 state=failed 自动换下一脑（needs-user / timed-out 不换）。
**persona 编译已通（2026-11-17 二验）**：App 使用源 build/openmausbot/{team.yaml, souls/planner.md}
（团队「小游戏工厂」铁律 + 策划官 SOUL，改写自角色库 game-designer）——runner 派单前 ensureTeam 自动
`openmausbot team apply`（幂等·零感知；实测 dispatch 后手动 apply 答 No changes.）；失败/缺文件降级为
任务书内联 persona。**编制（2026-11-17 扩编）**：策划官/首席程序/修正手 三岗入队并全 AI 闭环验证
（含驳回→AI 返工→回灌→重做→归档 2 rounds）。写文件岗位的 SOUL 必带**防迷路段**——管家给每任务默认
工作区 `~/.openmausbot/task-workspaces/<id>`，无纪律的大脑会在默认区打转不交付（实测 35min 零产出；
SOUL 加「直接写文件一次成稿/只认任务书绝对路径/不 cd 不读图」后同脑 3.3min 成稿）。美术官待生图
路径拍板后入队。

**装载自动化（2026-11-17 拍板：用户零感知）**：runner 派单前自动 `ensureTeam`（build/<管家>/team.yaml 存在即
子进程 `openmausbot team apply`，幂等、每进程一次；缺文件/失败=降级，岗位 bot 由 MCP 即建、persona 走任务书）。
**岗位复用语义**：bot 不绑工作目录——cwd 永不进 bot 档案（team.yaml 不写），Run 目录只随任务书走（绝对路径）；
bot=岗位（人格+模型），任务=独立会话（create_task），跨 Run 复用、占用由 busy 位串行（waitBotIdle）。
跨会话的只有记忆通道（管家 MEMORY.md / auto-recall / 近期工作简报——岗位经验延续是特性）；串味风险由三层
护栏兜：任务书绝对路径 + SOUL「旧材料只作参考」句 + 契约验收 Trigger 0（写错目录=验收必败）。

## 4. 编排边界（管家熔断，默认值）

委派深度 ≤ 4；任务预算 24 请求 / 48 执行 / 48 唤醒；任务树 4h 无进展判失败；单回合 20min 停滞终止。
推论：**长周期循环不压同一条委派链**——每轮迭代 = 独立 Room 会话，由 Routine / Analyst 反馈重新发起 Root 任务；
条件分支与循环 = 自然语言指令写入 Chief SOUL.md（管家不是图形化工作流引擎）。

## 5. 产物契约（不变量）

flow.yaml 契约验收（Trigger 0 先验 artifact）> 一切自然语言汇报。AI 岗位产物不合格 → 驳回返工（round+1）→ 预算内重试 → 停线待人工。

## 6. 迭代与成果

Run 目录 = 物理成果（refs/ + stages/ + output/ + 账本四件）；返工参数回灌 run.yaml。
管家侧共享工作文件夹 / MEMORY.md / Git 检查点为宿主能力——接入时映射到 Run 目录与档案（待接入）。

## 7. App 接入清单（新 flow 型 App 检查表）

- [ ] flow.yaml bots 声明（id / name / avatar / role / kind: ai | tool | human）
- [ ] AI 岗位绑定：默认 local-exec（板载保底）；外设 = OpenMausBot（实验通道标注）
- [ ] 产物契约写清（artifact 路径 + 验收标准）
- [ ] 人工闸（needs-human）+ 终止 / 驳回动作可用
