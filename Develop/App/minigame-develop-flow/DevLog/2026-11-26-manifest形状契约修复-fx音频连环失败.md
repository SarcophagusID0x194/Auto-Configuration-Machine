# 2026-11-26 · 制作段连环翻车诊断与修复：manifest 形状契约三处补齐（厂长令「查明原因，要修改我们的角色和系统」）

> RUN-1126-018 制作段特效/音频两岗连环失败。诊断实锤：**任务书从未规定 manifest 顶层键名，验收却写死只认 `assets`**——岗位自由发挥写了更好的结构（顶层 `blocks`），文件在、内容全，却被判「缺」，重试一轮还是死同处。本轮系统+角色两侧修复。

## 一、根因链（全部实查）

1. **验收函数死键名**：`runner/steps.mjs` 的 `manifestOk` 只读 `m.assets`——`Array.isArray(m.assets) ? m.assets : []`。fx/audio 岗把清单写成顶层 `blocks`（fx 12 块、audio 3 块，**每块全带 file+source**，还多出 calibration/gdd/usage 对账字段，内容比要求的还好）→ `list=[]` → 判 false → 报「缺」。
2. **错误信息撒谎**：报文是「缺：assets/fx-manifest.json」，但文件 18:57 就在工作区。岗位 attempt 2 回执原话「上次验收说缺 manifest，但这个文件在本轮就已经写进工作区了」——**岗位自己都懵了**，重试无从对症。
3. **契约与验收不同一张嘴**：同一次迭代里，工具师段（brief.mjs 工具契约）把形状样例写死了（`{"assets":[…]}`）所以 art-tool 一次过闸；fx/audio 段只写「manifest 逐件带 file+source」没写顶层键——岗位按自己审美写 `blocks`，验收按死键名判。三段契约不一致是这口坑的根。
4. **时序**：fx attempt1（18:47→18:55 判缺）→ attempt2（18:55→18:57 补了 1.0.1 清单，仍 blocks）→ **failed**（重试上限 2 次用完）；audio attempt1（18:47→19:14 判缺）→ attempt2（19:14→19:20）→ **failed**。两岗的活（fx.js 33KB/audio.js 完整 20 cue 配方表）实际质量都很高，**输在一张清单的顶层键名上**。
5. **兜底在位**：两步 failed 后 `triage`（故障裁决）按设计激活（`computeReady`：anyFailed 且 repair_count<2）。018 的救回通道=triage 现装新任务书裁决 → 修复工单 fix 注入重试任务书 → 岗位按形状改清单 → 旧验收认 assets 放行。

## 二、修改清单（全部副本流程+node --check）

| 文件 | 改了什么 |
|---|---|
| `runner/steps.mjs` | ① `manifestOk` 宽容化：`assets` **或** `blocks` 都认（严格度不变：逐件 file+source）——给未来单当保险；② 新增 `manifestMissWhy`：缺件文案诚实三分（没交=给固定形状样例 / 顶层键不对=指出实际顶层键 / 逐件缺=点名缺几件），fx/audio 两处 `deliverMiss` 换用；文案统一说死「验收只认 assets 顶层键」 |
| `runner/brief.mjs` | ① fx/audio 交付契约补形状样例（`{"assets":[{"file":"src/fx.js#功能块名","source":"derived","usage":"…"}]}`）+「先写清单再打磨：开工先落盘一行，产出一件补一件」——与工具师段同待遇；② triage 段加**形状类失败速判**：报「缺」但文件在=形状不合规不是没交，修复提示写明目标形状（顶层 assets 数组，现行验收只认 assets），**活已干完别让岗位重做** |
| `souls/fx.md`、`souls/audio.md` | 纪律第 0 条：**清单文件形状不自创**——manifest 顶层键就是 `assets` 的数组（别自创 blocks 等别的顶层键名），逐件 file+source+usage；任务书有样例逐字照抄 |

**关键约束（自我纠偏记录）**：正在跑的 runner 进程内存里是旧 `manifestOk`（只认 assets），所以给岗位的一切指引（契约样例/裁决提示/缺件文案）**统一说死顶层 assets**，不提 blocks——宽容化只留在验收函数里当保险，不出现在任务书文字里。三处补丁打了两次才收敛（初版写了「assets 或 blocks 都行」，会让 018 重试保留 blocks 再撞一次墙，已全部改正）。

## 三、生效边界与 018 走向

- `steps.mjs`/`brief.mjs` 都是**每次派单现装**：briefFor/dispatch 现读盘 → 018 的 triage 派单、其后 fx/audio 重试派单**立即吃新任务书**，无需重启。`manifestOk` 宽容化只对新发起的 Run 生效。
- 018 预期救回链：triage（新裁决任务书，带形状速判）→ repair-order.retry targets=[art-fx,art-audio] → 两岗按 fix 改清单顶层为 assets（活不重做）→ 旧验收 `m.assets` 过闸 → 制作段续走 pack→autoplay→accept。若 triage 两轮救不回 → stop 留人工（设计内行为）。
- 回归验证：拿 018 工作区真实两份清单跑新判定——旧判定 false×2 → 新判定 **true×2**（fx 12 块/audio 3 块全合规）。

## 四、教训（产线契约设计纪律）

**「契约怎么写」和「验收怎么判」必须是同一张嘴**：要么任务书给死形状样例+验收照样例判（工具师模式，这次过了闸），要么验收宽容+岗位自由发挥（但缺件文案必须诚实说「形状不对」而不是「缺」）。最坏的组合是任务书不说、验收死判、报文撒谎——岗位干完了活、重试还找不到方向。已按前者统一。

## 五、后续实录：裁决两轮、预算用尽停线、控制台通道复活（同日 20:20~20:50）

**自动救回链实际走出来的样子**（与前节预判的偏差全记录）：

1. 波次收口后 triage 第 1 轮（30 秒）：裁决书 retry **art-fx**，修复提示已自己悟到「不是没做工，是清单文件被同名 manifest 混淆」——方向对但没点到 assets 键名；applyRepair 把 fx 回 pending（attempt 重置 1→派单变 2）。fx 这轮撞的是**管家通道层失败**（exit=121，3 分钟，非验收）。
2. triage 第 2 轮（40 秒，预算内第 2 次）：**stop 留人工**——它的诊断依据是失败时存下的旧错误文案（「缺 assets/manifest.json」的谎话版），误判成「验收只认美术那份固定路径」并把音频段镜像进美术总表；`applyRepair` stop 分支置 status=failed → **整单停线**（repair_count=2 预算用尽）。**它拿到的是旧谎话文案**——诚实文案补丁是失败之后才落的，这笔账记在时序上，不记在补丁无效。
3. **deliverCheck 直通链核实**：消费点在 `OS/Platform/proxy/dispatch.mjs:119`（waitBotIdle 之后、派管家之前）——「重试先验产物」承诺真实有效，steps.mjs 只是构造方。
4. **复活走的是控制台设计通道**（非手改 state）：`POST /api/flow-retry`（节点须 failed、runner 须死、attempt 保留、下游 cancelled 一并复活、spawnRunner 重开）。runner 已退出（status=failed）→ 备份 state 到 /tmp → 依序 retry art-fx、art-audio。新 runner 进程吃**新 manifestOk（认 blocks）**→ 两步 attempt 3 走 deliverCheck 直通（fx 1 秒、audio 1 秒，均「上次派单产物已就位」，不进管家不双跑）→ **程序总装（code）20:49:56 自动发车**，后续 pack→autoplay→accept（人工闸）。

**本轮验证到的两件系统事实**：①波次制调度=一批并行步骤全部落定才进下一拍，triage 兜底天然滞后于全波（不是卡死）；②裁决岗两轮判例暴露「失败详情快照」的时序盲区——裁决看到的是失败时刻的错误文案，源头修文案后**新失败**才带真相，老失败靠人。

## 六、续：game.js 副本契约 + 体检器两处假警报（23:15~23:25，一路修到验收闸）

程序总装完成（index.html 6.7MB 全内联，画面真跑起来了）→ 打包秒败「上游缺 src/game.js」。第三处同款病灶：**任务书没让写 game.js 副本、验收 `srcPairInSync` 在文件缺失时 `catch→true` 放行（注释称「交由其它检查拦」但无人拦）、打包台硬要它**。处置：

- `steps.mjs`：`srcPairInSync` 改判——index.html 在而 game.js 缺=副本契约破（不再 catch 放行）；对账目标从「Play.newRun/GAME_CONFIG 标记块」改为「与任一内联块对齐」（018 主脚本无标记词，旧启发式会抓错目标）；`deliverMiss` 缺件文案分叉（缺副本=教你怎么补）。
- `brief.mjs` 代码岗契约：「**并完必交副本**——index.html 内联主脚本原样写一份到 src/game.js（打包硬上游+调改台读取源）」。
- 018 现单：确定性抽取（node 脚本从 index.html 提取 `__GAME_BOOT__` 块 63977 行写 game.js）→ 控制台 retry pack → **打包过**（output/game.html 6.8MB + build.zip + report.md）。

试玩体检初跑拦「运行期网络请求」——**假警报**：three.js 的 JSDoc 注释行 `see [XMLHttpRequest.withCredentials](https://…)` 被静态正则命中；真实 fetch（`./textures/manifest.json` 纸艺材质可选升级）带协议守卫（file:// 直接 return）+try/catch，本就不在正则范围。处置 `bots/autoplay.mjs` 两处：①硬门静态匹配前**剥注释**（块注释+行内 //，排除 `https://` 冒号）；②`audit` 清单对账 `assets||blocks` 都认（与 runner manifestOk 同一决定，之前 fx/audio 报 0 件即此因）。修注释时引入过一处孤儿行语法错+零宽字符，已当场清理并 node --check 复核。

**终局**：体检重跑 **✅ 通过——硬门全过**（画面 32 件/架构 9 层 27 模块/文档齐/零外链），长眼睛截 2 帧+AI 看图三问（纸艺俯视射击、角色偏小偏暗是唯一改进建议），23:23 整单进 **needs-human 人工验收闸**。用法账：26 卡/14 技能/5 缺口槽；管家账本 35 回合·4154 模型步·427 分钟。**018=v1.3.1 新流程第一张全链答卷**（两次策划/找料两段/五路核对/预演/裁决×2/停线复活/体检闸全部真跑过）。

## 七、续：画面为何不像原游戏——原型直用机制静默死亡（厂长试玩后问，23:5x）

**现象**：018 画面是程序化纸艺（好看但不是原版质感）；原版 papertrails 带真纸纹理 12 张（Snapshot/public/textures/paper/ 的 albedo/normal/noise）。工作区里没有 public/，游戏里 `selfLoad` 的 `./textures/manifest.json` 升级通道永远落空 → 程序化纤维纹理兜底。

**根因（一个字符级的雷）**：`runner/steps.mjs` 原型直用块写的是 `ctx.wsOf('refs', 'input.json')`，而 `wsOf` 是**单参数**函数（runner.mjs:42）——第二参被丢弃，实际读 `WorkSpace/refs` **目录** → `readFileSync(dir)` → **EISDIR**，被 try/catch 吞掉只发一条「基底拷贝检测异常」消息。两次 code 尝试全中。后果链：基底工程（src+public 纹理+package.json+vite.config）从未进工作区 → 程序岗只能照 GDD 凭手艺重建（架构像但实现全新）→ 无 package.json → 打包走单文件模式而非 vite 构建 → 真纹理彻底无缘进包。

**修复**：`wsOf(path.join('refs', 'input.json'))`——用 018 真实 input.json 验证修正后 protoPath/Snapshot/src/public 全部可达。全 runner 扫描仅此一处多参误用。**原型直用机制自写入以来从未真正工作过**（此前 Run 的「漏拷=材质纯色」实录其实是同一雷的另一种表现）。

**对 018 的含义（待厂长拍板）**：验收闸上的成品是「无基底」的重实现版。要原版真纹理有两个途径：①验收通过但记一条改进（后续单受益于修复后的机制）；②驳回附「复用原工程重建」→ 返工单重跑 code——修复后的机制会把 papertrails 基底+纹理真正铺进工作区，打包走 vite 构建，出真质感的游戏（代价：再来一轮总装工期）。

## 八、续：厂长要战斗截图——顺藤摸出「画面定格」真 bug 并修复（11-27 0:20~0:50）

**起因**：厂长要看怪物攻击和战斗的画面。试玩发现游戏开局约 2 秒后**画面定格**（波次倒计时不走、按键无反馈）——之前所有截图（含 AI 体检员的）截到的都是定格后的同一帧。

**根因（实锤+修复）**：敌人三维替身模块（createEnemyProxies）按 `r2.m0/m1/m2`（16 元素矩阵数组）读台账，而 mod-a 波次台账写的是**标量轴字段**（`m0x/m0y/m0z…`，writeCard 纸卡路径正确消费的那套）——第一个敌人出生起，`Matrix4.fromArray(undefined)` **每帧抛 TypeError（实查 98 条）**，渲染在半途夭折 → 画面永远停在最后成功的一帧。rAF 本身 60fps 活着（探针实查），错在渲染中途断，不在循环停。
**修复**：在替身 update 里就地按 writeCard 同一数学组装矩阵（X=m0 轴，Y/Z=m1 朝向与 m2 上轴按折页弹簧 PIVOT=π/2 混合，平移=gy+hover，缩放=sx·sy×fade），src/game.js 与 src/index.html 双份同补 → 重打包。修复后帧帧不同（世界活了），波次真推进（1/3→2/3）、生命 3/5→4/5、敌人落地（场景探针：enemy-box-face count=8）。

**诊断方法论沉淀**：无头 Chrome 里 rAF 会在数秒后停摆（反节流 flag/beginFrame/screencast 都救不稳），但**有头 Chrome + CDP 驱动**稳定；探 `window.__GAME__`（总装暴露的调试句柄：combat/waves/hud/start）+ 场景遍历数 InstancedMesh.count 是定位「画没画」的最短路径。

**修复后仍可见的三件缺陷（新清单，待厂长定处理方式）**：
1. 敌人纸卡的脸贴图没画出来（场景里是空心描边方块）——替身材质 map=B2.kindCard(kind) 的贴图接口疑似同样没对齐；
2. HUD 波次倒计时不走——总装主循环漏调 `hud.update(dt)`（mod-b 文件头自己写明「每帧调一次，倒计时只在这里推进」），HUD 数字停在初值 90s；
3. 原版真纸纹理缺失（第七节的 EISDIR 雷，机制已修，本单工作区没有）。
另：金币计数 0（击杀掉落未入账）与「剩 90s」显示口径一并归入清单，交返工/调改台逐条核。
