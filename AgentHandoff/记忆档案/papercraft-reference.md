---
name: papercraft-reference
description: papercraft（xikhar/papercraft，233★/MIT）＝papertrails 同作者的方法论 Skill：作者工作循环 8 步（process.md）+量化风格规范 8 条+measure.py 验收尺+积木模板；2026-11-23 已归位 AssetLib/游戏技能库/papercraft（新主类型）+Codex 软链+工具卡 3 张+已接入小游戏开发流 App 技能索引（skillLibs 四根，172 项）；godogen/effekseer 是否迁入待厂长定
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

xikhar/papercraft（2026-11-21 建，233★，MIT；与 papertrails 同一作者——游戏本体与方法论 Skill 的上下篇）。`npx skills add xikhar/papercraft`。Snapshot 3.3M：SKILL.md + references **16 篇**（含 process.md 467 行=作者工作循环）+ scripts **4 个**（measure.py / capture.py / ab_sheet.py / paper_textures.py）+ assets（lib：paperkit-2d/3d、paper-life/motion/sound；templates：popup-2d/popup-3d；examples；gallery 11 图）。双模板 Canvas 2D 与 three.js（CDN）；纯代码生成。

**作者工作循环（process.md 原文，2026-11-23 读源）**：①风格卡先写（一页，标出老板已锁定的决定）②目标图先量（measure.py 量参考图）③先在测试卡上验材质/切口/影子 ④内容 ⑤确定性截图（固定种子与时钟，两次截图一致）⑥量（PASS/WARN 表）⑦评审与修正（盲测 A/B、一轮一个修正者）⑧老板终审。优先级：老板原话 > 风格卡 > 目标图 > 其他参考 > 评审 > 指标。尺子的定位是「闸门，不是证明」。

**measure.py 真值（读源核对）**：5 组约 30 项指标（影调/光照/镜头/纸感/调色）；profile 四档 storybook/dusk/night/flat；`--target` 对照目标图、`--palette` 须带参数、`--strict` 任一 WARN 退出码 1。storybook 闸门：focusHeight ≥0.35、barePct ≤58（清晰带内无边缘无印刷的格子占比，非整图空地）、flatPct ≤70、paletteDE ≤9.0。SKILL.md 的建议落点（focusHeight 0.55–0.75、barePct 约 ≤55）比代码闸门严。闸门按已上线纸艺游戏标定，换画风须自建目标或 ranges。

**现状（2026-11-23 厂长拍板「papercraft 新建游戏技能库，对项目和 App 都有帮助」）**：item=`AssetLib/游戏技能库/papercraft/`（从 游戏APP 整体迁入；meta category=游戏技能库；Icon 四件套已补齐，star=0 待厂长在管理台打 ★）；Codex 软链 `~/.codex/skills/papercraft` 已重指新路径；黄页 **§4 游戏技能库** ✓；工具卡 3 张平铺（papercraft--纸艺风格方法论 / 纸艺验收尺 / 纸艺积木库），全 candidate。资源库 App（console 8830）实测已显示新分类与名称「纸艺立体书方法论 Skill」（console 显示名=intro 第一行里第一个冒号/括号之前的字——一句话价值要以名字开头）。

**已接入小游戏开发流 App**：`APP.yaml skillLibs` 现为四根（Develop/App/Skills | OS/App/minigame-develop-flow/Skills | Develop/Resource/AssetLib/技能库 | Develop/Resource/AssetLib/游戏技能库）；用 runner 自带解析与扫描模块实测技能索引 171→172 项，papercraft 在列（给 artist/coder/fx/audio/toolman 五岗；描述只取前 90 字符，看不出是纸艺风，多半靠点名）。工具技能类卡按卡种设计不进素材甄选（scanProjectCards 跳过），由岗位点名。

**2026-11-23 勘误（已改，台账有勘误行）**：验收尺卡的用法与阈值、meta 的篇数（6→16）与无出处星数、黄页行落错分区。「gold pass 蒸馏」是我自己的概括，不是作者术语（gold pass 是 papertrails 的轮次名）。

**对产线的判断与已呈建议**（详见 [[minigame-flow-audit-2026-11-23]]）：产线已有「校准刻度+美术官 gold pass 留痕」（analyst/artist knowledge），缺的是确定性截图、量画面、盲测，以及量的人不独立。

**待厂长定**：godogen、effekseer-vfx-skill 两个游戏向技能是否也从 技能库 迁入 游戏技能库；是否补一张覆盖 process.md 的工具卡。

**How to apply**：讲这个 skill 按上面 8 步讲，不要再套「gold pass→…」五步链。写进库的用法、阈值、篇数一律先读源码再落笔；说某个 skill「已接进产线」之前先实测 APP.yaml skillLibs 与 scanSkillIndex。关联 [[papertrails-reference]] [[gamedev-skills-mining-2026-11-20]] [[curation-library]] [[explanation-style-plain-flows]]


**2026-11-23 续**：godogen 与 effekseer-vfx-skill 已迁入 游戏技能库（不再待定）；★ 仍待厂长评。
