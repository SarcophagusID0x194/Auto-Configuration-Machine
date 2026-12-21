---
name: changes-need-professional-reference
description: 厂长 2026-11-27 规矩——产线出了问题先判断是不是通用病，查
  GitHub/业界标准加本地库，给带专业参照的建议，拿到执行词再改；提示词精简、规则标准化、把规律活脚本化尤其如此（判据：同输入必同输出=脚本，要判断=留给
  AI）
metadata:
  node_type: memory
  type: feedback
  originSessionId: sess_e7a81fc8-7fe4-4674-99d0-c7e2341ef585
---

2026-11-27 厂长连环四句定下的工作方式：「通过问题查找流水线的问题，如何保证我们的工作更准确有效呢？」→「这是通用的问题吗？可以查找 github 和我们本地库，看看有没有专业标准的方案？」→「我们是否对我们的提示词进行精简化？规则更明确、更详细、给出 demo，会好些吗？一些标准化的东西是否可以做成脚本？…可以在我们的流程里查找那些固定的、准确的、有规律的事情，是否可以脚本化？**这些要修改，一定要有 github 上边的专业性的项目作为参考才行。先不改。给出建议。**」→ 看过建议后「按照你的建议走」。

**Why:** 他要的是有出处的工程做法，不是我拍脑袋的设计；他要先看建议再放行，不要边想边改。

**How to apply**（遇到产线/提示词类问题时的顺序）：
1. 把问题归成「病」并用实测数据量化（任务书体积、catch 计数、请求体大小等），不空谈。
2. 标出病的业界名字和出处。这次用过的：契约三张嘴=Schema Drift→契约测试（Pact、Schema Registry）；静默吞失败=Silent Failure→Fail Fast（Fowler）；只验静态=金标图/视觉回归测试（Argos、Percy、虚幻截图对比）；提示词回归=promptfoo（26.9k★ MIT）；提示词写法=Anthropic 官方最佳实践（结构化分段、3~5 个样例、稳定前缀）加本地 mattpocock/skills。
3. 同时盘点本地库已有什么（这次：ohmygame 五档试玩协议、papertrails 量化校准、craft-anything 的 Check 闭环），答案常已在架上，缺的是接成闸口。
4. 给分组建议（纯脚本 / 需评测护航的提示词重构 / 闸），等「执行」类词再动代码。
5. 脚本化判据与安全阀：**同样输入必同样输出=脚本；需要判断=留给 AI**。参照 godogen 的演进史（删光编排脚手架）——脚本化只接走确定性劳动，不吞设计判断；瘦身后每单盯产物质量，变差就回滚。

**本轮据此落地的件**（细节在项目 DevLog《提示词精简AC组执行》《产线验收升级一期执行》）：`contracts/contract.yaml` 契约真源、体检动态三闸、`preflight.mjs` / `brieflint.mjs` / `brief-snapshot.mjs` 三个脚本、`contracts/golden-examples.md` 金样例库、素材卡索引瘦身。状态见 [[run-018-full-chain-saga]]。

相关：[[design-proposals-need-mechanism-detail]]、[[minigame-flow-audit-2026-11-23]]、[[gamedev-skills-mining-2026-11-20]]（godogen）、[[mattpocock-skills-reference]]。
