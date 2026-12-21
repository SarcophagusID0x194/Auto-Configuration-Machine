---
name: code-framework-library-proposal
description: 2026-11-19 游戏代码框架库（四层+事件系统+MVVM 表现层+GLES3.0 渲染后端；微信宪法已废除）——两库在 AssetLib/游戏/ 下、已有自研标准件（ecs-micro、fsm-skeleton、sfx-8bit；2026-11-25 核实不是空目录），条目磁盘格式与 Core/Snapshot 不一致见正文
metadata:
  node_type: memory
  type: project
  originSessionId: sess_81f262d3-3e9f-4059-bea3-9fe84b82c483
---

2026-11-19 用户发起代码层框架讨论（定框架 → 提炼一系列框架不断更新+运行时 AI 选择 → 参考虚幻定对外契约），经三轮拍板演进：**①三层骨架建议 → ②用户拍板四层对外契约（配置层/资源层/框架层（世界+实体）/玩法层，参考虚幻）+ 并入 M1 → ③用户补充：加表现层（MVVM 模式）+ 事件系统（负责联系），并废除微信宪法（底层只需支持 WebGPU 或 GLES3.0 级渲染层；微信只是后期可能发布平台，不进规则）**。修订版契约呈后用户回「可以，重新列一下」→ M1 清单已列并获修订确认。相关：[[project-v2-state]]（八层词表/structure.json/素材卡货架/微信前向兼容旧条款——**已作废**）、[[gamedev-resource-recommendations]]、[[curation-library]]。

## 落地载体已建：AssetLib 两新库（2026-11-19 用户自建空目录，方案已呈待拍板）

**2026-11-25 实查更正：两库已不空，路径多一层 `游戏/`。** `Develop/Resource/AssetLib/游戏/游戏代码框架库/` 下有 `README.md`（库协议：库=矿、卡=弹匣、契约=操典；自研标准件「一件一 item」）＋ **`ecs-micro`**（百行 ECS 薄内核，自研 v1，2026-11-19；entity=id、component=Map、system=纯函数、内建事件总线）＋ **`fsm-skeleton`**（状态机表驱动骨架，四层分区版，自研 v1；当时产线的默认推荐骨架）；`游戏代码生资源库/` 下有 `sfx-8bit`。两件各有货架卡 `Cards/代码框架/<id>/真源.md`，产线经 coder 灵魂卡引用。**条目在磁盘上的格式全库统一是 `meta.yaml` + `Snapshot/`（本体）+ `Source/`（说明）+ `Cards/` + `Icon/`（四件套）；全库没有 `Core/` 目录**——框架库 README 和两件 meta.yaml 的 `location: Core/…` 与磁盘不符（旧写法，待修，没动）。**新引擎底座条目照磁盘惯例走 `Snapshot/`**（见 [[minigame-upgrade-roadmap-2026-11-24]] 的「存放位置」条）。

用户在 `Develop/Resource/AssetLib/` 下新建 **`游戏代码框架库/`** 与 **`游戏代码生资源库/`**（建时为空，与现有九类型目录并列；黄页分区=目录同名，管理台/资源库视图自动认出）。我给出的具体方案（**等拍板：①按 8 步开工 ②M2 调研单是否同时发车 ③库名「生资源库」是否改「生成资源库」**）：

- **两库定位**：框架库=骨架与内核实体源（①外部框架项目实体走 [调研]→[入库处理] ②自研标准件每件一个 item，Core=源码+契约）；生资源库=JS 生成资源配方实体（生音效/贴图/模型生成器：源码+参数+示例输出）。**不收**：卡（卡在 App 货架）、App 契约文档（规则住 App references，库只存矿）。
- **数据流（三处各司其职）**：库=矿 → asset-carding 提炼（清洁室）→ App 货架卡（AI 可读成品源码段，source 字段回指库内 item）→ 产线运行挑选 → Run 验证 → verified 晋升 + Changelog 回写库内实体版本。**库=矿、货架=弹匣、契约=操典**。
- **8 步执行顺序**（合并 M1）：①两库 README 定协议 ②契约文档（App references/代码框架/四层契约）③状态机表驱动骨架→框架库首 item→提炼货架骨架卡① ④百行 ECS→item→骨架卡② ⑤卡协议升级（fits/notFor/budget/backend/Changelog）+提炼上架 ⑥brief 选择指引+soul/知识卡改写（去微信改渲染后端）+snake/catch 模板骨架化 ⑦生资源库首件回填（8-bit 音效合成配方实体化，卡 source 回指；后续从 abyssal-garden 提炼贴图/音景）⑧uses.yaml 消费登记+测试单验证。
- **首批装载清单**：框架库=状态机表驱动(M1)/百行 ECS(M1)/littlejs(M2)/bitecs+js13k-ecs(M2 小实体或指针档)；生资源库=8-bit 音效配方(回填)/程序化贴图配方(M2)/模型生成配方(后续)。

## 修订版架构（六面体：四层 + 两系统）

```
表现层（Presentation · MVVM）   ★用户新增
玩法层（Gameplay）
框架层（世界 + 实体）
资源层（Assets）
配置层（Config）
事件系统（EventBus · 横切总线）  ★用户新增：层间联系唯一通道
```

- **表现层（MVVM）**：参考 UE UMG+ViewModel(MVVM 插件)/Slate、Unity UI Toolkit 绑定、Godot Control+Signal——取同一思想：**ViewModel=状态投影**（玩法/框架只写状态），**View=渲染器+UI 组件**（订阅投影）；逻辑只改状态，长相自动反映。
- **事件系统**：统一事件总线，**跨层联系只走总线**（资源装载完成/实体死亡/得分/特效全事件化）；总线自身不依赖任何层，任何层只发布/订阅——与依赖铁律配合才成立。
- **依赖方向铁律**：玩法→框架→配置；玩法/框架→资源（句柄）；表现层读框架状态投影，玩法层经总线发事件驱动特效；反向一律禁止。**UE 架构真正值得抄的是单向依赖=「稳定可升级」的根：骨架卡可代代换（实现面），契约与依赖方向永不变（稳定面）**。
- **不搬的 UE 件**：UPROPERTY 反射、异步加载/打包/引用计数（单文件已内联）、Controller/Possession（单玩家用不上）、完整 GAS 对象模型（做三张纯数据表：属性/效果/技能）。
- **生命周期钩子**：init / tick(dt) / destroy / onEvent（对齐 UE beginPlay/tick/endPlay 语义）。
- **渲染宪法（替代微信宪法）**：渲染层接口按 **GLES 3.0 能力集**建模（=WebGL2 一档），后端可选实现：`canvas2d` 兜底（每单必带保体积）+ `webgpu`/`gles3` 后端位（预算允许时按模块卡注入）。
- **四层↔八层词表映射**（全景图不冲突）：配置层→配置；资源生成+资源管理→资源层；世界+实体+渲染→框架层（渲染是 world.systems 成员）；玩法+管理→玩法层。四层=源码物理分区，八层=逻辑维度。

## M1 修订版清单（等确认后按序开工）

1. 契约文档（references/代码框架/）：四层+事件系统+MVVM 表现层+渲染后端接口（GLES3.0 级）+依赖方向图+生命周期钩子+八层映射；
2. 框架卡协议：fits/notFor/budget/**backend**（渲染后端标记）/wx 降为后期发布标记 + Changelog 段；
3. 骨架卡①状态机表驱动（snake/catch 模板骨架化）②百行 ECS 薄内核（均 canvas2d 兜底后端版）；
4. 产线接线：选择指引（planner GDD 定骨架→coder 按卡装配→无设定兜底默认骨架）+ coder 灵魂卡/知识卡改写（四层分区+依赖铁律+**去微信条款**+渲染后端表述）+ 模板骨架化；
5. 验证：语法/断言+轻量测试单看 AI 按六面契约产出+产线无回归。

**微信废除连锁（已列给用户）**：knowledge/coder.md 平台兼容条、souls/coder.md 硬契约、ui-hud.md「HUD 画进 canvas」全部改写为渲染后端抽象表述；货架微信适配资料卡保留（给后期 wx 后端适配卡用）；宪法记忆旧条款作废。

## 不变项与后续

M2=调研单发车（littlejs 首选/bitecs/js13k-ecs/kaplay，**「全 MIT」有误：bitECS=`NateTheGreatt/bitECS` 是 MPL-2.0 只看不搬，koota 是 ISC**；2026-11-24 已作为「小游戏取料流」首单 RUN-1124-001 真发车，见 [[minigame-upgrade-roadmap-2026-11-24]]；走 [调研]/[入库处理]）提炼事件驱动骨架+模块包卡；M3=GAS 三表标准件+狂热类打样——内容不变，**M2 发车待用户点头**。防膨胀纪律不变：**骨架收敛 3~4 套封顶、模块发散**；卡=能直接粘的成品源码段非链接；candidate→Run 验证→verified 闭环。诚实声明已给：完整 ECS+GAS 对小游戏是牛刀，取规范不取重量（骨架 ~150 行内），价值在 AI 产出确定性/模块可插拔/契约对齐。
