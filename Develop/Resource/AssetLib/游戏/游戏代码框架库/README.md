# 游戏代码框架库 · 库协议

代码层骨架与内核的**实体源**（矿）。素材卡（本库各 item `Cards/代码框架/`，卡随项目）从这里提炼——库=矿、卡=弹匣、契约（App references/code-framework.md）=操典，三处各司其职不许混。

## 收什么

1. **外部框架项目实体**：经 [调研]→[入库处理] 全流程入六件套（Snapshot=清洗源码；>10M 可指针档，单份原则）；
2. **自研标准件**：一件一 item——
   - `meta.yaml`（id/type: standard-piece/category: 游戏代码框架库/license: 项目自研/meaning）
   - `Core/骨架.md`：**可整段粘贴进单文件 game.html 的成品源码** + 装配契约（接口签名/依赖/体积/渲染后端标记 backend: canvas2d|gles3|webgpu）
   - `Source/说明.md`：设计结论与取舍（为何这样、不适用场景）。

## 不收什么

- 素材卡（在各 item Cards/，协议见 00 标准）；契约/规则文档（在 App references）；直接可玩的游戏产物（那是产线 Run 的事）。

## 纪律

- 清洁室红线：抽思路与参数，不逐行搬运外部源码（MIT 且用户点名内嵌的除外，须在 meta 标注）；
- 卡的版本随库走：库内标准件升级 → 货架卡同步改 + 卡尾 Changelog 追记；
- 加件门槛 = 卡质量即产品质量：没有产线验证过的想法不转正（candidate 纪律同货架）。

## 已收清单

| item | 内容 | 状态 |
|---|---|---|
| fsm-skeleton | 状态机表驱动骨架（四层分区版） | 自研 v1 |
| ecs-micro | 百行 ECS 薄内核 | 自研 v1 |
