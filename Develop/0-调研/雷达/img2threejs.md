# 雷达 · img2threejs（图片→代码化 Three.js 模型，省 token 范式）

- 状态：厂长「查看」（抖音马化云科技论帖：为什么它这么省 token——脚本干活，模型只做判断）。范式参照，未拍板入库。
- 2026-11-28 API 实测：github.com/img2threejs/img2threejs · **22,032★** · 1,871 fork · Apache-2.0 · Python3.10 stdlib 零依赖 · 2026-07-15 建、11-25 仍活跃 · v2.0.1 · 官网 img2threejs.io（在线 gallery，每个模型=生成的源码跑在浏览器里，无 mesh 文件）· 同类生态：plugin-interior 275★ / showcase 240★ / plugin-pixi2d 45★（PixiJS 2D 重建！）
- 一句话：给一张参考图，产出 TypeScript `THREE.Group` 工厂函数——用 primitives/程序化 shader/生成几何重建对象，**带 runtime 层级（pivot/socket/collider）可直接动画**；不是 photogrammetry，不是网格提取，不是下载素材包。

## 核心机制（和我们昨天定的参数表路线高度同构）

1. **八段流水线**：blockout → structural → form → material → surface → lighting → interaction → optimization——一次只解锁一段（pass-gated generation），模型不重读整个模型，每步小而局部
2. **脚本干活，模型只判断**（省 token 真因）：Python 脚本管校验/门禁/spec 起草/PBR 提取/对照图打包/管线状态——**脚本从不给视觉打分**；模型 token 只花在看**一张**「参考 vs 渲染」并排图上决定 pass/fail。零 pip/numpy/PIL/Playwright（PNG 读写都用 struct+zlib）
3. **fail fast 前置门禁**：`validate_sculpt_spec.py --strict-quality` 在写第一行 Three.js 前拦住浅 spec——不为欠规格的模型花渲染 token
4. **细节清单（detailInventory）**：代码生成前枚举身份定义级小细节（光泽/倒角/铆钉/刻线/污渍磨损），**每个细节必须映射到真实组件或材质条目**，清单不全门禁不放行
5. **材质逐区域验收**：每个可见材质区域裁切→分析→对版本化 Three.js 材质注册表→渲染受控机位→逐区对照门禁才接受
6. **多视图轮廓雕刻**（可选）：≥2 张正交剪影求交成有界焊接体素网格，**未见区域记低置信度而非编造**
7. **诚实边界**：单图看不到背面——明说近似/风格化/低模，镜像可见面推断隐藏面；「这张图达不到要求保真度」是合法预期结果
8. **输出是文本不是二进制**：可 diff 的 TypeScript + JSON spec，不是几 MB 网格——正好是「最终留下的是数据」

## 省 token 五招（可直接抄进我们工具师/美术岗）

①脚本强制+模型判断（模型只做视觉判断）②零依赖零安装噪音 ③pass-gated 一次一段 ④代码前 strict-quality 门禁 ⑤一次评审只看一张对照图。净效果=模型上下文预算留给判断和代码而非记账。

## 与我们的对位

- **detailInventory** ≈ 我们昨天 spec.yaml 的每一项「带出处」纪律的强化版——可加进参数表 schema
- **一张并排图判 pass/fail** ≈ video-to-game 的 side-by-side 对照图——两个独立项目同一结论，互相印证
- **strict-quality 门禁** ≈ 我们「交付验收闸前置」的思路，且它明确「不出浅 spec 不写代码」
- **输出 TS+JSON spec 可 diff** ≈ 我们参数表即真值、可复现
- **plugin-pixi2d（45★）**：PixiJS 2D 图片重建插件——对我们 Canvas2D/2D 赛道可能对口，值得单独看
- 与 Blender 的关系：它走 code-only Three.js 路线，不产 GLB 不产 Blender 文件——与厂长「模型材质只有 Blender」并不冲突：可把它当**参数表/细节清单方法学**吸收，资产仍由 Blender 落地；或评估某些件直接用代码重建省掉 Blender

## 不对口/风险

- 针对「单个物体/角色」重建，不是整场景/整游戏——补我们资产生成环节的零件层
- 角色是风格化重建非照片级；hard-surface 最强
- 需要 agent 有视觉能力（原生读图/浏览器 MCP）——我们管家侧 deepseekAgent 岗有工具但视觉能力待验
- 零依赖脚本是优点（可直接拷进我们三小工具），但 forge/ 约 90 模块，全量吸收过重——按缺口摘
