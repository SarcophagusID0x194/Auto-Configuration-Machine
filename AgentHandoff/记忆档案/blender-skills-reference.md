---
name: blender-skills-reference
description: blender-skills（4.2k★ MIT，中文圈马甲「大豪AI美术组」）＝94 技能库分类学范本；已入正式 item AssetLib/技能库/blender-skills 并完成 Codex 本机接线（96 软链+MCP 配置；用户拍板实体家直用不建池），Blender 插件待装/5.2 兼容性待实测
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_eb8515eb-80c0-40d3-bfab-987b164f4168
---

arjun988/blender-skills（94 个 Blender 技能 × Claude Code/Codex/Cursor/Kiro，经 BlenderMCP 直接操作 Blender；**4,215★/382 forks，MIT，v1.3.0（2026-11-18 核，两日 +436 热度正盛）**；中文圈包装名「**大豪AI美术组/AI美术工作台**」＝UP 主马甲，上游同一仓库）。`.claude/skills/` 主源 + `.cursor/skills/` 同步镜像 + `.mcp.json`，同一技能库多客户端复制/软链分发；**Codex 官方支持**=技能拷贝至 Codex skills path + BlenderMCP（README 明载）。

分类学 11 组：编排（blender-director 唯一路由技能→技能链如 hard-surface→uv→materials→export）／建模／生产／技术／管线（qa-review、unity·unreal·godot-export）／核心风格／扩展风格／恐怖包／世界氛围／游戏类型（shooter/rpg/soulslike/metroidvania…）／时代（visual-console-eras）。**风格/世界/类型/时代＝游戏画像四个正交轴**；导出前 qa-review 清单校验。

**Why**：角色库第三范本（前双雄见 [[role-library-references]]：CCGS 协作 + agency-agents 编译分发），分类学维度最全；director 路由 ≈ 管家分派（与 image-blaster 的「无路由、规则写死」互为对照）；多客户端镜像分发＝编译零件多靶先例。
**How to apply**：借四轴分类骨架做角色画像/技能目录；MIT 可 L4 选摘。仓库仅 **0.7MB**（2026-11-18 核）。档案原在 Develop/0-调研/blender-skills/（2026-11-17 删除风暴已清，结论沉淀各文档）；黄页 §3 技能库 2026-11-18 重登记（入库留空）、台账有调研行。

**已执行（2026-11-18 用户拍板「①共享池方案否决——Develop/App/Skills/ 不建摘编，直接用实体家，需要时直接将技能给到角色；②装 Codex 测试」）**：
- item=**AssetLib/技能库/blender-skills/** 六件套（Snapshot 3.3M 全量 96 技能目录+175 参考文件 / Source 调研结论 / meta / Cards / Icon）；黄页 §3 行升级资产库+入库✓；台账记
- **Codex 本机接线**：96 技能**软链** `~/.codex/skills/`（单份原则新实例=实体为本源、软链消费，删实体须同步清软链）+ `config.toml` 追加 `[mcp_servers.blender]`（uv tool run blender-mcp，TOML 合法已验）
- 本机环境：uv ✓（~/.local/bin）、Blender 5.2.3 LTS ✓、codex CLI 不在 PATH 但 ~/.codex 家健在（疑走桌面/IDE 通道；skills=平铺一目录一 SKILL.md 惯例）
- **待办**：BlenderMCP addon.py 已备 ~/Downloads/blender-mcp-addon.py 待 Blender UI 安装（老式 addon × 5.2 兼容性待实测，退路=4.x LTS 并存）→ 装好后重启 Codex→N 面板连接→一句话开做

**风险旗（产线接入前必查）**：管家 mcpSession 20s 杀手 vs Blender 分钟级长操作（会话参数须放宽）；bots 加载 SKILL.md 机制未在源码验证（运行实体在 OS/Engine/OpenMausBot）；canvas2D 产物需 spritesheet 导出＝自写 blender-to-spritesheet（上游没有，接产线钥匙缺口）；94 全塞给 bot=噪声，岗位专注每 bot 2-3 篇；试点过了再谈 art 岗接线条或 game-autoflow「3D 素材工位」节点。
