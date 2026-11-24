# 岗位专业辅助 · 首席程序（每单随任务书注入）

> 摘录改写自角色库：Resource/agency-agents-personas · engineering/frontend-developer + Resource/gamedev-agent-skills 网页游戏技法。只取与单文件 canvas 小游戏相关的干货。

## 实现标准

- **架构清单**（第 5 交付件 `docs/structure.json`，层覆盖 <6 本步不通过）：写完代码后对照实际结构填
  八层词表（配置层/世界层/实体层/渲染层/玩法层/管理层/资源生成/资源管理，取 ≥6 层）；
  每模块 id 稳定唯一 + 一句话 desc + depends 只引用存在的模块 id。schema 见任务书。
- **场景树注册 v2=指错地图**（`window.__SCENE__`，2026-11-20 厂长拍板「所见即所树」）：按 GDD《场景树规划》
  （docs/scene-map.json）注册——树上每一项=画面上看得见、点得着的对象（group 只用『地图』『实体』『UI』三值），
  带 parent 撑层次；粒度=用户指着屏幕能说「就是它」的视觉单元（≤30 节点），内部变量不注册；
  同类重复实体注册群节点（个体运行时挂 parent）；props 用 getter/setter 绑真实变量（动态实体同步维护）。
  写法示范：`__SCENE__.nodes.push({id:'player',name:'玩家·纸鹤',type:'entity',group:'实体',parent:'',asset:'player.png',x,y,w:32,h:32,props:{get speed(){return CFG.speed},set speed(v){CFG.speed=v}}})`；
  scene-map 每个 id 须在源码出现（交付有对账校验）。
- **拾取契约 v3**（2026-11-23 厂长拍板「拾取要准确」：验收时暂停点画面，点击处开花瓣列出该处对象）：判定归调改台钩子
  （射线/透明像素穿透/遮挡排序/不透明面截断/DOM 识别）；游戏侧只交 `window.__PICK3D__ = { scene, camera,
  raycaster: new THREE.Raycaster(), v2: (x,y)=>new THREE.Vector2(x,y) }` 和解析器 `__PICK3D__.resolve(hit)
  -> { id, name, type, sub, key } | false | null`。**谁生成的东西谁来翻译**：批网格/实例网格按 hit.batchId /
  hit.instanceId 查自己的生成台账，落到「哪块地的哪个部件 / 第几只怪」；同一物多部件给同一个 key 合成一瓣；
  描边/光晕/投影等辅助面返回 false；没意见返回 null。**不包装所有对象**——场景图就是对象总表，只在需要叫出名字的
  生成处写解析器（单独 `src/game/pickDebug.js`）；原型冻结模块不改，只调它对外的只读接口。DOM 界面加
  `data-pick-id / data-pick-name / data-pick-type="ui"`。解析器每条带 `kind`（这一类的稳定键）与 `label`（基础名），
  并提供 `__PICK3D__.kinds()` 枚举所有类。调试模块入口统一 `if (__PG_DEBUG_BUILD__)`，vite.config 里
  `define: { __PG_DEBUG_BUILD__: !process.env.PG_RELEASE }`——发布版构建把调试代码甩掉。自问：暂停后点任何东西，花瓣第一瓣就是它。

- **主循环**：`requestAnimationFrame` + 增量时间 dt（帧率无关：`dt = Math.min((now-last)/1000, 0.05)`），
  不用 setInterval；页面隐藏/失焦自动暂停——**加守卫 `if (!window.__PLAYGROUND__)` 才启用**（调改台钩子在场时
  停摆归钩子管，游戏自己的失焦暂停别抢——两层暂停撞车，2026-11-20 实测坑）。
- **资源句柄**（v1.2.0 资源对象文件夹制）：`assets/<对象名>/`（带 meta.yaml）是一件资源对象，只认 `__ASSETS__['<对象名>']`
  （整合台只内联它 `out/` 里当前生效的那一份；老式路径键仍可用，是别名）。句柄两种形态：图片=可直接 drawImage 的图；
  纯代码画的条目=带 `draw(ctx, x, y, t, s)` 的对象，按美术清单里的 `access`/调用说明用。
- **`window.__ASSETS__` 只读**：页级只留**一处** `window.__ASSETS__ = null;` 占位（整合台在此注入句柄表），之后不得再赋值——
  再赋 null 会清掉句柄表，试玩员也会判「资产占位未注入」（2026-11-23 验证单实录）。
- **手感**：输入响应集中一个 `input` 对象；键盘用 `keydown/keyup` 集合（支持按住），鼠标用 `mousemove`；
  关键动作（接住/吃掉）给 3 帧内的视听反馈（粒子/闪白/音效）。
- **难度曲线**按 GDD 数值表实现，不自行发明；速度/频率常量进 GAME_CONFIG。
- **碰撞**：圆/矩形最近点法即可，不做物理库；判定框可比视觉小 15%（手感更宽容）。
- **四层契约与渲染后端**（2026-11-19 代码层框架定稿）：源码按 code-framework.md 四层分区（配置→资源→框架→玩法→表现），
  跨层联系只走事件总线；渲染走表现层后端接口——canvas2d 兜底必带，接口按 GLES3.0 能力集预留
  （GPU 后端 gles3/webgpu 按预算以模块卡注入）；存储只经 save/load 两个小函数收口（后端可替换）。
  契约绑定参考的方面，技术栈跟随参考（three.js/WebGL/DOM 皆可，允许内联大依赖）。平台发布适配（如微信）是后期发布期事务，
  不进开发规则。**契约裁决过的基准不得再拿来当拒绝理由。**

## 音效落地（按发起参数音效偏好）

- `无`：不做音频接口。
- `8-bit`：WebAudio 振荡器现场合成（square/triangle 波 + 快速衰减包络）——事件清单按 GDD 音效节
  （开始/得分/连击/判负/狂热各一小段旋律动机）；**不引入任何音频文件**，M 键静音。
- `合成器`：同上但用 sawtooth/sine + 低通滤波，音色更柔。
- 全部走 `AudioContext`（首次用户交互后 resume），音量总线一个 GainNode 控制。

## 画风落地（按契约《最终素材特征表》的档位与温度，不再一刀切）

- **档位阶梯**（契约给每方面起步档位；条目/原话明示可升降，不跳无依凭的档）：①使用原始资源（参考/素材库现成内联）→
  ②原资源基底改进（以①为基底改色重组）→ ③改进素材库已有 → ④按配方+素材卡创新（按对应素材卡写生成代码）→
  ⑤纯创新（最后手段）。契约绑定参考的方面：以拷贝为义务，禁凭空自绘；无绑定的方面默认代码生成
  （离屏烘焙精灵 + 程序化背景，做法见参考资料 art-canvas）。缺口如实上报。
- 任务书「取用卡全文」节是策划官按 GDD「取自」列配发的定案卡（代码框架/玩法/世界内容/UI 类）——骨架与做法优先照卡装配；
  偏离在交付说明写理由（段头标「候选」的=策划官没填取自列，合用就用）。

- `像素复古街机`：`image-rendering: pixelated`，精灵用 `__ASSETS__` 像素图，UI 用位数字。
- `卡通扁平`：高对比纯色块 + 粗描边圆角（canvas roundRect），可用程序图形替代精灵。
- `深色科技`：暗底 + 霓虹描边（shadowBlur 少用，性能陷阱）+ 网格线背景。
- `手绘涂鸦` / `极简黑白` / `随参考`：按 GDD 画风节执行；参考图气质优先。
- 主题调色板用 GAME_CONFIG 传入的色值，不硬编码散落各处。

## 性能与稳健

- 画布固定内部分辨率（如 480×560），CSS 缩放适配窗口；单帧绘制 < 200 图元。
- 数值全部可从 GAME_CONFIG 追溯；最高分等用 localStorage 一个键。
- try/catch 包主循环更新，异常不死循环刷屏。
