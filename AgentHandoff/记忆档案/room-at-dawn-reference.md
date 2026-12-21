---
name: room-at-dawn-reference
description: room-at-dawn（Leonxlnx，代码 MIT/音频 CC BY 不可默认搬）纯代码程序化 3D 晨光房间 walking
  sim：路径追踪烘焙/风场顶点动画/HDR 管线/attract 循环全参数级技法库
metadata:
  node_type: memory
  type: reference
  originSessionId: sess_3035657d-9bf9-49a6-b05b-f743213380cf
---

room-at-dawn（实体=AssetLib/游戏/JS范本/room-at-dawn，19M 清洗档）——Leonxlnx（95★）纯代码程序化 3D 晨光房间：4.8×4.0×2.5m 卧室零文件资产（几何/贴图/光照全生成），CPU 路径追踪把黎明天光烘进每顶点。**许可分层**：代码 MIT 可自由搬；**音频不可默认搬**（Kevin MacLeod/Gravity Sound=CC BY 4.0 须署名，鸟鸣公有领域；meta「MIT 已核」仅覆盖代码）——替换素材须同步维护 CREDITS.md 格式。**耦合边界**：three r187 ShaderChunk 字符串替换强耦合（升级可能静默失效）；烘焙确定性锁死（改种子/细分/mesh 命名即 gi.bin stale，256spp 约 20-30 分钟）；WebGL2+HalfFloat+Pointer Lock 无 canvas2D 回退。

2026-11-20 已素材化：特征卡+10 参数级素材卡（卡随项目）。核心技法速查：
- **程序化材质库**：wallNormal 1024²（13000 木屑）/floorMaps 2048²（每板独立年轮参数表+1.7mm 倒角）；`normalData()` 高度场→切线法线公式（中心差分+0.5 偏置）可移植 canvas2D
- **光照预计算**：CPU 路径追踪 worker 只追踪穿窗天光——portal NEE+余弦 MIS、两趟烘焙（pass0 低 spp+`clean(...,3)` 网格去噪→pass1 全 spp）；gi.bin=JSON 清单+half-float payload，applyBake 按 key+count 校验 stale 填 0.06 平光兜底
- **风场=uTime 纯函数**（可离线采样快门）：三层 wSway 正弦叠加+wGust 噪声阵风；室内叶只「呼吸」尖端位移 <2.5mm；`动画=uTime 纯函数` 便于确定性回放
- **HDR 管线**：自研 AO（14 采样黄金角螺旋+IGN 噪声）→6 级 mip bloom→Uchimura 调色（a=1,m=0.22,l=0.4,c=1.33）+分区 tint/叶绿度 vibrance；LOOK 全表（exposure 19/shadowTint 冷蓝/wb 偏蓝=黎明）；SDR/HDR 双档窗外曝光分离
- **SKY 一参两用**：解析梯度+fbm 双层云同一份参数喂光照与显示（display 0.3 比照明暗 70% 防裁剪）
- **FP 控制器**：AABB 滑动碰撞（R=0.2 跳过低矮物）+`vel.lerp(wish,1-exp(-dt*9))`+头摆 sin(bob)*0.011+看向窗自适应曝光（时间常数 1.6s）+自适应分辨率（>24ms×0.88/<12.5ms×1.08，1.5s 冷却）
- **parts 组装协议**：`export const order/label; build(ctx)→Group`，ctx 含 mulberry32 种子化 RNG+colliders+animated；layout.js footprint 数据表——零资产场景骨架范本，RNG/noise 工具箱零依赖可整搬
- **attract 循环**：45s 七镜头表（SHOTS 含 pos/target/fov/focus/aperture）Catmull-Rom+首尾 smoothstep 淡入出；表格驱动改参即得新运镜
- 浏览器音频启动范式：点击解锁+双 loop 分层（环境 0.85/音乐 0.5）

关联：[[curation-library]]、[[papertrails-reference]]（同程序化赛道）
