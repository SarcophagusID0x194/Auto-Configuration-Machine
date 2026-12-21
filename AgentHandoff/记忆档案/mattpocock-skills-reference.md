---
name: mattpocock-skills-reference
description: mattpocock/skills（32万星）技能写作方法论：writing-for-agents 双载荷/信息阶梯/leading
  words/no-op 测试是技能库编写规范的最佳范本
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_ab93ff48-6bde-40d4-843d-0d06ebcb17a6
---

mattpocock/skills（"Skills for Real Engineers"，MIT，32.4 万星，2026-02 建，持续活跃）= Matt Pocock 个人 .agents 目录，25 个工程/生产力技能。分发走插件市场（claude plugin install / codex plugin marketplace / skills.sh / npx skills）。克隆：Develop/调研/参考项目/mattpocock-skills。

**writing-for-agents 技能**（skills/productivity/writing-for-agents/）是技能写作方法论最佳范本：
1. **Context pointer**：指针的措辞（非目标）决定触发可靠性；前置 leading word、每分支一个触发词、删正文已有的身份信息。
2. **两种载荷**：context load（常驻 token）vs cognitive load（人做索引）；指针换来的披露材料免 context load。
3. **信息阶梯**：in-file step → in-file reference → disclosed reference；渐进披露=保护阶梯（分支测试：所有分支需要的内联，部分分支到达的推到指针后）；co-location 同文件聚合；sprawl 是失败模式。
4. **完成判据**：clarity（能判 done）+ demand（穷尽性，"every rule applied"）；premature completion 靠锐化判据或跨上下文边界隐藏后置步骤。
5. **Leading words**：用预训练里已有的紧凑概念（red/tracer bullet/tight/relentless）锚定行为，省 token 且招募先验；自造词不招募先验。
6. **否定式是反模式**："don't think of an elephant"；写正面目标行为，禁令只作硬护栏且配正面表述。
7. **No-op 测试**：每句问"相对模型默认是否改变行为"（model-relative）；环境（package.json/目录布局）是真源，复述环境=缓存；文档不做修剪会沉淀为 sediment。

**调用模型**：user-invoked（disable-model-invocation:true + openai.yaml policy.allow_implicit_invocation:false，description 写给人看、无触发词列表）vs model-invoked（description 写给模型、富触发短语）；user-invoked 可调 model-invoked 但永不调 user-invoked；技能间依赖写"Call the Skill tool with X"（每调用一个技能），不写相对链接或 /mention（harness 中立）；每个技能配 agents/openai.yaml（同 OpenSkills 格式）。

**库治理**：生命周期分区 skills/{engineering=稳定, in-progress, deprecated, misc}；.out-of-scope/ 8 篇被拒设计（含理由）；.agents/adr/ 设计决策；setup 技能一次性配置仓库环境（issue tracker/labels/文档位置）实现技能家族参数化；SKILL.md 极小（tdd 仅 38 行）；reference 式正文 + 支撑文件（tests.md/mocking.md/PHASE-BOUNDARIES.md 等）渐进披露。

关联：[[v2-research-conclusions]] [[pixelcafe-openskills-reference]] [[role-library-references]]
