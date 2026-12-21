---
name: v2-architecture-synthesis
description: 2026-11-14 用户架构陈述整合：OS-App-智能外设模型 + 编译多靶设计 + 第11条模块档案规范（module.yaml 意义/来源/升级 + 接口化可切换实现）
metadata:
  node_type: memory
  type: project
  originSessionId: sess_ab93ff48-6bde-40d4-843d-0d06ebcb17a6
---

用户 2026-11-14 明确四点架构陈述（较上午心智模型的增量锐化）：

1. **Skill 统一定义为 app**：不区分 flow/tool、agent 驱动/本地脚本——那只是**调度目标不同**（板载设备=本地脚本 execa vs 智能外设=算力 agent），定义与调度解耦
2. **项目=操作系统**；**算力 agent=智能外设**（用户原话；比"可更换硬件系统"更准——外设有意志，驱动需比硬件驱动多三件事：能力协商 probe / 行为约束注入 / 结果验证 Trigger 0 artifact-first）
3. **Develop 维护三库**（知识库/调研库/升级库）持续从网络吸收项目进化——概念清晰、层次清晰是前提
4. **编译多靶**（第 4 点，核心）：每个 app 真源最终编译成适配不同外设类型的产物

**编译四层设计**（agency-agents tools.json 模式升格为架构层）：
- App 真源（唯一）：SKILL.md 基础层 + manifest.yaml 扩展层（能力需求/IO schema/资源声明）+ references/ + assets/
- 靶合同声明式（学 tools.json）：format/installKind(per-agent|roster|plugin)/detect/dest；新外设类型=新增 renderer+一行合同，零改真源与老靶
- 编译器：纯函数+lint+CI 三方一致性校验（学 check-divisions.sh）；SKILL.md 基础层所有外设保底可编译
- 安装器：探测→选择→配对→装载→健康检查
- v1 靶清单（已被修订收敛）：claude-code(identity 直通)/codex(toml)/openclaw(一拆三)/mcp-server(协议面工具表)/local-exec(板载最实时)/pachat(配对+群规注入)/bundle(单文件 HTML，workstation-BOSS 式分发)
- **2026-11-14 修订（bot 宿主为主路径，靶清单收敛）**：AI 外设改为两类 = **bot 代理（宿主托管型）** 与 **聚合代理（单 agent=N=1 特例；OpenClaw/Pachat 网关、Dify/Langflow 平台聚合为 N≥1 形态）**；**本地脚本执行不是外设**（调度器原生 execa，driver-local 已删除，模块 12→11）。靶清单收敛为 2 主靶：**local-exec + bot-profile:openmausbot**（worker 运行态在宿主平台，产物=bot profile+注册脚本），其余延后靶保留靶合同随时加回。驱动包生命周期（内置 bundled/动态安装 driver.pkg.yaml 注册即用/升级契约测试过再替换）归 device-manager；选品评分卡入宪法 §5.1，首发内置=OpenMausBot（核实结论详见 [[openmausbot-reference]]）。分期 M1 原生→M2 bot 宿主→M3 聚合 N=1→M4 网关靶
- **升级=全量重编译+回归，产物不手改**（手改产物=脱离真源=升级即丢失）

参考仓库落地状态（2026-11-14 终）：CCGS/agency-agents/OhMyGame(15.4MB codeload ZIP,1569 文件)/mattpocock-skills(39 SKILL.md)/workstation-BOSS 均入库 `Develop/0-调研/参考项目/`（目录已重组）；Pachat 仅线上调研。GitHub git 协议当日不稳，大仓库用 codeload ZIP 备选。

**2026-11-14 终版增补（推翻本文件两处旧设计，详见 [[project-v2-state]]）**：
- **真源构成改定**：App 真源不再是"SKILL.md 基础层+manifest.yaml 扩展层"，而是 **APP.yaml（档案）+ flow.yaml（我们的 flow 思路：主bot/workers 分配方案、步骤、预期产物、验收判据、失败出口）** + tools/skills/resources + workspace/；SKILL.md 降为 skills/ 内的技能内容层
- **编译层留存**（曾短暂决定休眠后恢复）：**每 bot 引擎一个编译器零件 + 靶合同**，首发 openmausbot（输出 dist/openmausbot/team.md，格式=openmausbot-teams FORMAT.md）→ 驱动 apply；local-exec 原生不走编译。每引擎"编译器+驱动"一对零件
- **磁盘路径已重组**：根四区 Develop/Shell/OS/Runtime；System/* → **OS/Platform/***；App 拆双目录 = Develop/App（开发真源）+ **OS/App（发布目录，dist/<engine>/team.md+release.yaml，永不手改）**；OS/{Engine 待语义拍板, User}；轮子普查=自研仅 Platform 调度器/账本/编译器+User 薄层

**第 11 条框架要求（2026-11-14 用户提出）：模块档案规范 + 接口化可切换实现**——每个系统/模块（尽量小）/资源组都标注 意义/来源/升级，因为未来大模块可能有更好的 GitHub 项目替代，要求很快换血；每个模块都是接口，实现可切换：
- **module.yaml 统一 schema 四段**：meaning（干什么+为什么+**强制声明所属 OS 层**，层次清晰可校验）/ interface + contract_tests（契约文件与契约测试路径）/ source（kind: original|derived|vendored|dependency，非 original 必填 derived_from: repo+快照锚点+take(设计|代码|资产)+license——许可合规自动化，CI 缺 license 挂）/ upgrade（upstream/pinned/watch 节奏/how 写成给 AI 的操作指令/last_checked）
- **档案位置**：代码模块=目录下 module.yaml；app=manifest.yaml 的 provenance 段；资源组=_meta.yaml；index.yaml 聚合 + CI 三方一致性校验（agency-agents check-divisions 模式；last_checked 超期只警告）
- **接口化判定**：预期被社区替代才接口化——驱动/provider 客户端/存储引擎/编译靶 renderer/唤醒通道必须；真源/schema/领域纯函数不包（它们本身就是接口）
- **契约最小构成**：TS 类型+TypeBox schema、契约测试（**升级速度取决于契约测试完备度**，不取决于替换动作）、README 语义边界。首次真实演练=storage-ledger：文件实现为第一实现，二期 sqlite 派生索引为第二实现，切换零改调用方
- **换血 SOP**：新实现落盘（不动调用方）→ 契约测试 → 重编译+全量回归 → 改档案+台账登记 → 删旧实现留 release tag 便于回滚
- **模块粒度规则**：一个模块=一个可能独立演化的决策（因不同原因变化→拆；可能被整体替代→必须独立建档）；初期仅 8~12 个核心模块建档（调度器/存储账本/协议面/四类驱动/编译器/控制台服务端/技能库加载器），防台账爆炸

关联：[[project-v2-state]]、[[v2-worker-flow-recommendations]]、[[v2-research-conclusions]]
