# 雷达 · 开源游戏全景（open source games 摸底）

- 状态：矿脉索引（不入库实体；按需走取料线单件开采）
- 一句话：开源游戏世界三层地图——大型社区游戏 / 官方开源老代码 / 重实现与克隆，另有 JS 浏览器游戏层与我们靶最对口。
- 全景数字（2026-11-25 查证）：OSGL 数据库 **1708 款开源游戏 + 325 款引擎**持续更新；三大清单入口 = bobeff/open-source-games（18.6k★，110+ 精选按 17 类型）· trilarion OSGL（最全）· Open Source Game Clones（商业游戏→开源克隆映射）。

## 三层地图

1. **大型社区游戏**（工程/内容管线教科书，非我们赛道）：0 A.D.、OpenTTD、Mindustry（单人维护巨作）、Veloren、The Battle for Wesnoth、Cataclysm DDA、Shattered Pixel Dungeon（开源游戏长期演化活教材）、SuperTuxKart。多为 GPL 系。
2. **官方开源老代码**（历史文献级）：id Software Doom/Quake 全系、C&C——**专有 license 不可商用**，只能读不能搬。
3. **重实现/克隆**（⚠️ 代码碰不得）：OpenMW、DevilutionX、OpenRA、OpenRCT2、sm64 反编译、zelda3——原厂 IP+反编译来源，只可设计级参考（同 Slotbound 口径：复刻机制不碰码）。
4. **JS 浏览器游戏**（与我们 game.html 靶对口）：BrowserQuest（Mozilla MMO demo）、micropolisJS、2048（MIT）、Hextris、Clumsy Bird、wipEout 网页重制（PhobosLab）、IsoCity（NextJS）、142 合一浏览器游戏仓库。

## 宪法视角·三层许可风险

- GPL 代码：我们零依赖+不搬码 → 设计级参考安全；引入源码即传染，禁。
- 素材常与代码不同许可（GPL 代码 + CC-BY-NC 素材常见）→ 取素材单独核。
- 反编译/重实现：代码与商标都碰不得，玩法机制可学。

## 对我们的行动价值

- **玩法范本矿**：JS 层单件开采走取料线（minigame-feed-flow 正规流程），同 Slotbound 模式入 AssetLib/游戏/玩法范本。
- **玩法复刻选题库**：Open Source Game Clones 清单 = 找"什么玩法被验证过"的地图。
- **规则即数据活样本**：Unciv（文明规则 JSON 化）、Shattered PD 数据表——阶段 3 框架"规则全是 YAML/JSON"的旁证。
- 大型社区游戏不入库：厚重桌面向、GPL、与小游戏靶不符。
- 复访条件：取料线某单需要玩法对标时按此图索矿。
- 来源：github.com/bobeff/open-source-games · trilarion.github.io/opensourcegames · github.com/topics/open-source-games（2026-11-25 调研）
