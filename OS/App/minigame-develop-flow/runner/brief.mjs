/* 任务书装配（brief.md）：本地 bot 的说明 + 外设 agent 的完整自包含输入。
   组装序 = 档案头 → 需求契约（最高优先级）→ 岗位专业辅助 → 参考资料（assets.yaml）→ 素材卡货架
   → 上游交付 → 驳回原因 → 用户原始输入/参考源（intake/plan 专属）→ intake 契约 schema
   → 上游产物内联 + 执行环境（管家通道） */
import fs from 'node:fs';
import path from 'node:path';
import { parseAssets } from './yamlmini.mjs';
import { scanAssetCards, scanProjectCards } from './cards.mjs';
import { skillEquip, runtimePool } from './skills.mjs';
import { refsDirOf, collectLocalRefPaths } from './refs.mjs';
import { needsOf } from './schedule.mjs';
import { pickBriefLines } from './pick.mjs';

export function briefFor(ctx, step) {
  const b = ctx.BOT[step.bot] || {};
  const lines = [
    '# 任务书 · ' + step.name + '（' + b.name + '）', '',
    '- Run：' + ctx.state.run_id + ' · 游戏《' + ctx.meta.title + '》 · 模板 ' + ctx.meta.template_name,
    '- 参数：难度 ' + (ctx.state.params.difficulty || '') + ' · 主题 ' + (ctx.state.params.theme || '') + (ctx.state.params.grid ? ' · 网格 ' + ctx.state.params.grid : ''),
    '- 风格：画风 ' + ((ctx.state.params.prefs || {}).artstyle || '随参考') + ' · 音效 ' + ((ctx.state.params.prefs || {}).sound || '无'),
    '- 偏好：' + Object.entries(ctx.state.params.prefs || {}).map(([k, v]) => k + '=' + v).join('　') || '（无）',
    '- 交付契约：`' + step.out + '`（' + step.accept + '）',
    '- 工作目录即交付根：把产物按上面相对路径写在本目录内',
    '- 过程纪律：每完成一轮修订，向 `docs/LOG.md` 追加一行（轮次名+做了什么+为什么，如「gold pass：人物占屏 22%→15%，对齐契约刻度」）——断线恢复与故障裁决直读它', '',
  ];
  /* 需求契约（intake 产物，2026-11-18 v1.0.3）：用户原话至高的落地件——契约的裁决基准（各维度档位/温度与
     《最终素材特征表》，v3 基底+修正模型）压过本任务书与岗位灵魂卡里的一切内置缺省，
     四岗（策划/程序/美术/优化策划）必注入 */
  try {
    const cPath = ctx.wsOf('docs/contract.md');
    const cTxt = fs.existsSync(cPath) ? fs.readFileSync(cPath, 'utf8') : '';
    if (cTxt.trim()) {
      lines.push('## 需求契约（最高优先级——契约裁决的基准（各维度档位/温度/《最终素材特征表》）压过你的个人判断与一切内置缺省；未提及的缺省照常生效）', '',
        ...(cTxt.length <= 6000 ? cTxt.trimEnd().split('\n') : ['（契约全文必读：' + cPath + '）']), '');
    }
  } catch { /* 无契约不阻塞（旧 Run / intake 未跑完） */ }
  /* 故障裁决的修复提示（v1.0.4）：上次裁决为本次失败重开出具的绕法——本次执行必须落实 */
  const fixHint = (ctx.state.steps[step.id] || {}).fix_hint;
  if (fixHint) lines.push('## 上次失败修复提示（故障裁决出具——本次必须落实）', '- ' + fixHint, '');
  /* 重派提示（2026-11-23 验证单实录）：自动重试那一跳曾原样重发任务书——岗位不知道上次差在哪、工作区里已有什么，
     第二次又从头做了一遍（工具师两次 60 分钟到时限）。runner/steps.mjs 记 retry_note，这里翻成任务书的一段 */
  const rn = (ctx.state.steps[step.id] || {}).retry_note;
  if (rn) lines.push('## 上次没过的原因（这是第 ' + ((rn.attempt || 1) + 1) + ' 次尝试——先补缺，再谈打磨）',
    '- 上次结局：' + rn.end,
    '- 交付验收缺：' + (rn.miss && rn.miss.length ? rn.miss.join('；') : '（交付文件都在，但形状或内容不合契约——对照下文「交付契约」逐条核）'),
    ...(rn.left ? ['- 上次已留在工作区（接着用，不要从头重做）：' + rn.left] : []),
    '- 这一轮第一件事：把缺的交付按契约形状写出来，再完善其余。', '');
  /* 岗位专业辅助（角色库摘录改写，knowledge/<bot>.md）：每单随任务书注入——SOUL 管常驻人格与纪律，
     这里的专业清单让岗位更专业（画风/音效等风格参数的落地标准也在其中） */
  try {
    const kPath = path.join(ctx.APP, 'knowledge', step.bot + '.md');
    if (fs.existsSync(kPath)) {
      const kText = fs.readFileSync(kPath, 'utf8').slice(0, 4000);
      lines.push(kText.trimEnd(), '');
    }
  } catch { /* 无辅助文件不阻塞 */ }
  /* App 独有参考素材（references/ + assets.yaml 声明；design/ 设计库整目录扫描）——全自动装配无用户勾选：
     bind always 或发起参数命中；任务书只给绝对路径+用途，大脑用读文件工具按需取（素材可大不占注入预算） */
  try {
    const decl = parseAssets(fs.readFileSync(path.join(ctx.APP, 'references', 'assets.yaml'), 'utf8'));
    const prefs = ctx.state.params.prefs || {};
    const bindOk = (bind) => String(bind || 'always').split('|').some((b) => {
      b = b.trim();
      if (!b || b === 'always') return true;
      const m = b.match(/^prefs:([\w-]+)=(.+)$/);
      return m ? String(prefs[m[1]] || '') === m[2] : false;
    });
    const picked = [];
    for (const r of decl) {
      if (r.for !== step.bot || !bindOk(r.bind)) continue;
      if (r.scan) {
        try {
          const dir = path.join(ctx.APP, r.scan);
          for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md') && x !== 'README.md').sort()) {
            const head = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/).find((l) => l.startsWith('# ')) || '';
            picked.push(path.join(dir, f) + '（' + (r.name || r.id) + ' · ' + head.replace(/^#\s*/, '').slice(0, 40) + '）');
          }
        } catch { /* 设计库目录不存在 */ }
      } else {
        for (const f of String(r.files || '').replace(/[[\]]/g, '').split(',').map((s) => s.trim()).filter(Boolean)) {
          picked.push(path.join(ctx.APP, f) + '（' + (r.name || r.id) + '）');
        }
      }
    }
    if (picked.length) {
      lines.push('## 参考资料（App 内置素材——动手前先读列出的文件，其配方优先于你的通用技能库）');
      for (const x of picked) lines.push('- ' + x);
      lines.push('');
    }
  } catch { /* 无声明不阻塞 */ }
  /* 素材卡索引（2026-11-19 v3 甄选接线）：项目 Cards/（卡随实体）+ 旧货架（迁移期双读）——
     策划/程序/美术三岗可见；对照基准=契约第三节《最终素材特征表》，匹配优先级 intent>content>特征>tags。
     2026-11-21 瘦身升级：①行格式压缩（去 status 冗余、source 与 path 去重）②契约相关度置顶
     （intent 词在契约原文出现次数=卡分，命中排前，其余保持原序——全景不裁剪，信噪比优先） */
  if (['planner', 'coder', 'artist', 'fx', 'audio'].includes(step.bot)) {
    try {
      const lib = path.join(ctx.ROOT, 'Develop/Resource/AssetLib');
      const v3 = fs.existsSync(lib) ? scanProjectCards(lib) : [];
      const legacy = ctx.assetCards ? scanAssetCards(path.resolve(ctx.ROOT, ctx.assetCards)) : [];
      if (v3.length + legacy.length) {
        let contractTxt = '';
        try { contractTxt = fs.readFileSync(ctx.wsOf('docs/contract.md'), 'utf8'); } catch { /* 无契约=不排序 */ }
        const score = (c) => {
          if (!contractTxt) return 0;
          let n = 0;
          for (const w of String(c.intent || '').split(/[·,，、;；\s]+/)) if (w.length >= 2 && contractTxt.includes(w)) n += 2;
          for (const w of String(c.content || '').split(/[·,，、;；\s]+/)) if (w.length >= 2 && contractTxt.includes(w)) n += 1;
          return n;
        };
        const sorted = contractTxt ? v3.map((c, i) => [score(c), i, c]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[2]) : v3;
        lines.push('## 素材卡索引（' + v3.length + ' 张 v3 卡随实体 + ' + legacy.length + ' 张旧货架迁移期；与需求契约相关的已置顶）',
          '甄选匹配优先级：intent（场景命中）> content（关键词）> 特征字段（色板/画风等）> tags；对照基准=需求契约第三节《最终素材特征表》。按本单意图挑卡细读卡文件，实体沿卡 source 定点快照。');
        for (const c of sorted) {
          if ((c.card || '').includes('特征卡')) {
            lines.push('- 【特征卡】' + (c.gameStyle || '?') + '｜氛围 ' + (c.atmosphere || '?') + '｜型 ' + (c.gameTypes || '?') + '｜题 ' + (c.theme || '?') + ' ｜ `' + c.path + '`');
          } else {
            lines.push('- [' + (c.major || '?') + '/' + (c.sub || '?') + ']'
              + (c.intent ? ' ' + c.intent : '') + (c.content ? ' ｜ ' + c.content : '') + (c.tags ? ' ｜ #' + c.tags : '')
              + ' ｜ `' + c.path + '`');
          }
        }
        for (const c of legacy) {
          const tags = [c.dim, c.style, c.tech].filter(Boolean).join('·');
          const sel = [c.fits ? '适用 ' + c.fits : '', c.notFor ? '勿用 ' + c.notFor : '', c.budget ? c.budget : '', c.backend ? '后端 ' + c.backend : ''].filter(Boolean).join(' ｜ ');
          lines.push('- [旧:' + (c.type || '?') + '] ' + (c.id || '?') + (tags ? '（' + tags + '）' : '') + (sel ? ' ｜ ' + sel : '') + ' ｜ `' + c.path + '`');
        }
        lines.push('');
      }
    } catch { /* 卡库不可用不阻塞 */ }
  }
  /* 技能装备（v1.2.1 · 2026-11-23 厂长定调「岗位技能提前选定；运行期只选与游戏内容相关的」）：
     常备=本行手艺（skills.yaml standing，每单都带）；运行期=素材卡管理员按本单内容从池里选的（pick.json.skills）。
     此前是 172 项全量清单（~3.3 万字/份，占任务书 58%）——其中 44 项是别的引擎、39 项是通用办公技能。 */
  try {
    const eq = skillEquip(ctx, step.bot);
    if (eq.standing.length || eq.runtime.length) {
      const row = (s) => '- ' + s.via + '·`' + s.name + '`' + (s.missing ? '（**缺**：技能库里找不到这个名字——装备表 skills.yaml 要更新）'
        : '（' + String(s.desc).slice(0, 90) + (s.hits && s.hits.length ? ' · 线索 ' + s.hits.slice(0, 3).join('/') : '') + '）｜ `' + s.path + '`');
      lines.push('## 技能装备（读 SKILL.md 即手法手册。常备=你的本行手艺，每单都带；运行期=素材卡管理员按本单内容选的，只有这几项对口。'
        + '示例代码多是 Godot/Python/Blender——取思路，用本单技术栈落地；依赖 Blender 等的先确认环境可用）');
      for (const s of eq.standing) lines.push(row(s));
      for (const s of eq.runtime) lines.push(row(s));
      lines.push('');
    }
  } catch { /* 技能装备读不出不阻塞 */ }
  /* 取用卡全文（v1.2.0 配料配发）：策划官在 GDD「取自」列定案的卡，按岗配发全文——各岗不必自己翻 100+ 行目录；
     策划官没填取自列时回落配料候选单首选（段头写明「候选」）。预算见 pick.mjs（单份 ≤7000 字） */
  if (['coder', 'artist', 'fx', 'audio'].includes(step.bot)) {
    try { lines.push(...pickBriefLines(ctx, step.bot)); } catch { /* 配发失败不阻塞 */ }
  }
  const ups = needsOf(step).map((n) => ({ step: n, s: ctx.STEP[n] })).filter((u) => u.s);
  if (ups.length) {
    lines.push('## 上游交付', ...ups.map((u) => '- ' + (ctx.BOT[u.s.bot]?.name || u.s.bot) + '：`' + u.s.out + '`（工作空间内）'), '');
  }
  /* 架构清单契约（2026-11-18 架构全景拍板）：code 交付第 5 件——全景分层模块图的数据真源，层覆盖 <6 = 交付不通过 */
  if (step.id === 'code') {
    lines.push('## 代码框架装配（2026-11-19 代码层框架定稿：契约 code-framework.md 为操典，骨架卡为弹匣）',
      '1. 骨架选择两段式：GDD 已指定骨架卡 → 按该卡装配；GDD 未指定 → 按玩法类型从货架「代码框架」卡选（fits/notFor 是选择依据，budget 是硬约束）；',
      '2. 装配纪律：卡内源码段整段落进产物；四层分区顺序即文件段落顺序（配置→资源→框架→玩法→表现）；换玩法只改装配段，骨架不动；',
      '3. 依赖铁律：玩法→框架→配置；跨层联系只走事件总线；表现层走投影+订阅；反向依赖/直连=返工；',
      '4. 交前自检四问：硬编码数值清零？无反向依赖？逻辑不摸视图对象？资源路径只认句柄？',
      '');
    lines.push('## 原型工程直用模式（GDD 技术基线=跟随参考时生效 · 2026-11-21 厂长拍板「用原型的一切，切换玩法」）',
      '- **基底已就位**：WorkSpace/src=参考工程全量拷贝（runner 开单前拷好）——你**不重写引擎，不整文件重造**；',
      '- 只做两件事：①按 GDD 新增清单写 `src/game/` 玩法模块（create<Feature>(ctx) 接口，挂进事件总线）；',
      '  ②**最小接线**改 `src/main.js`（挂/摘玩法模块、替换世界内容生成），其余冻结清单模块一律不动；',
      '- 纪律：不降级技术栈（参考用 three.js 你就 three.js）；不把多文件工程压回单文件（打包由整合台 vite 分支处理）；',
      '  交付说明列「改了哪些文件、动了哪些接线」；GDD 冻结清单里的文件出现 diff=本步不通过（人工复核）。', '');
    lines.push('## 场景树注册契约 v2（指错地图 · 2026-11-20 厂长拍板「所见即所树」）：按 GDD《场景树规划》（docs/scene-map.json）注册 `window.__SCENE__ = { nodes: [...] }`',
      '- **树上每一项=画面上看得见、点得着的对象**（地图/实体/UI 三类）——不是所有对象的详细列表；',
      '- 每节点：{ id, name:『中文名』, type: map|entity|ui, group（只能是『地图』『实体』『UI』三值之一）, parent（父节点 id，撑层次树）, asset, x, y, w, h（画布点选反查+高亮描边定位）, props: { 可改参数 } }；',
      '- **粒度=用户能指着屏幕说「就是它」的视觉单元**（玩家/一种敌人/计分板），全树 ≤30 节点为宜；内部变量、每项配置不注册；',
      '- **同类重复实体注册群节点**（如 id=mosquitoes，name=蚊子群）：个体运行时动态注册（id=mosquito-1..n，parent=mosquitoes，同步增删）；',
      '- **props 用 getter/setter 存取器绑真实游戏变量**（如 `get speed(){return SPEED}, set speed(v){SPEED=v}`）——调改台属性直改才能真改到游戏；',
      '- **必须声明逻辑视口** `__SCENE__.view = { w: 480, h: 720 }`（节点 xywh 所用的坐标基准）：游戏做自适应缩放（canvas.width=CSS 尺寸）时，点击命中与高亮标记按 view 换算才不偏移——漏声明=点选错位 1.6 倍（2026-11-20 实测坑）；',
      '- **scene-map 对账（本步校验）**：scene-map.json 里每个 id 必须在源码中出现（注册或引用）——漏了/多了=返工；',
      '- 没有它=验收调改台看不见你的元素（树面板只剩配置/资产）——和 structure.json 一样是交付的一部分。', '');
    lines.push('## 拾取契约 v3（调改台花瓣选择项 · 2026-11-23 厂长拍板「拾取要准确」）：验收时厂长暂停游戏点画面，点击处开出花瓣列出该处对象——点哪必须准',
      '- 分工：**调改台钩子管判定**（射线逐命中、贴图透明像素穿透、按遮挡排序、遇不透明面截断、DOM 界面识别）；**游戏侧只交两样**：',
      '  ① 三维接口 `window.__PICK3D__ = { scene, camera, raycaster: new THREE.Raycaster(), v2: (x,y)=>new THREE.Vector2(x,y) }`（钩子非 esm——类由游戏侧代劳）；',
      '  ② 解析器 `__PICK3D__.resolve(hit) -> { id, name, type, sub, key } | false | null`——把一次命中翻译成「这是什么」。**谁生成的东西谁来翻译**：',
      '     批网格/实例网格（BatchedMesh/InstancedMesh）按 `hit.batchId` / `hit.instanceId` 查自己的生成台账，落到「哪块地的哪个部件 / 第几只怪」；',
      '     name=中文名（≤6 字），sub=定位信息（地块坐标/位置/血量），type=map|entity|ui|fx；',
      '     同一物的多个部件（正反两片卡、身体各块）给**同一个 key**（任意对象或字符串）→ 合成一瓣；纯辅助面（描边/光晕/投影）返回 false；',
      '     没意见返回 null（钩子回落 userData.__pick / 自动命名）。原型冻结模块不改——只调它对外的只读接口（如 world.activeTiles()、animals.list()）。',
      '- **不要求包装所有对象**：场景图就是对象总表，钩子自己遍历；只在「需要叫出名字」的生成处写解析器（建议单独一个 `src/game/pickDebug.js`）。',
      '- **UI（DOM）**：元素加 `data-pick-id / data-pick-name / data-pick-type="ui"`（不加也能拾取，自动按「标签.类名」命名）。',
      '- **对象键**（2026-11-23 续）：解析器每条再给 `kind`（「这一类」的稳定键，如 `part:pine` / `enemy:bat`——一种东西一类；厂长在调改台改一次拾取名字，全类生效）',
      '  与 `label`（这类的基础名；部件后缀如「·前屋顶」接在它后面保留）；并提供 `__PICK3D__.kinds()` 枚举所有类（调改台资源台的对象表一开场就列全）。',
      '- **调试层开关**：场景树注册、拾取解析器等调试模块的入口统一写 `if (__PG_DEBUG_BUILD__) …`；vite 工程在 vite.config.js 里',
      '  `define: { __PG_DEBUG_BUILD__: !process.env.PG_RELEASE }`（单文件游戏由打包器做文本替换）。整合台验收期出调试版，发布步出干净版——调试代码不进发布成品。',
      '- 验证自问：**暂停后点画面上任意一样东西，花瓣第一瓣就是它**；点到的地方不该出现「大类」（如「地图」「场景」）这种笼统名字。', '');
    lines.push('## 架构清单契约（第 5 交付件：`docs/structure.json`——层覆盖 <6 本步不通过）',
      '写完代码后对照实际结构填这份清单（不许先编清单后写码）。八层词表取用 ≥6 层：',
      '配置层 / 世界层 / 实体层 / 渲染层 / 玩法层 / 管理层 / 资源生成 / 资源管理。schema：',
      '```json',
      '{ "layers": [',
      '  { "id": "config", "name": "配置层", "modules": [',
      '    { "id": "diff-table", "name": "难度表", "desc": "速度与刷新参数", "depends": [] },',
      '    { "id": "params",     "name": "参数表", "desc": "全局常量",     "depends": [] } ] },',
      '  { "id": "entity", "name": "实体层", "modules": [',
      '    { "id": "snake", "name": "蛇实体", "desc": "移动与成长", "depends": ["params"] } ] } ] }',
      '```',
      '纪律：模块 id 稳定唯一（全游戏粒度 8~24 个为宜）；depends 只引用存在的模块 id；desc 一句话职责。', '');
  }
  if (step.id === 'art') {
    lines.push('## 资源对象文件夹制（v1.2.0 · 厂长定调「每个对象一个文件夹，游戏层引用即可，可任意编辑」）',
      '- 每件资产建 `assets/<对象名>/`：`meta.yaml`（对象档案）+ `out/`（当前生效的那一份）+ 用到的 `reference/` `derived/` `codegen/`；字段见上文《岗位专业辅助 · 资源对象文件夹》。',
      '- 游戏句柄=`__ASSETS__[\'<对象名>\']`（整合台只内联 out/）；代码生成那一级默认打包时跑（meta.codegen + meta.out + codegen_params）。',
      '- 收工时 runner 自动把各对象档案汇总成 `assets/manifest.json`——不必手写总表；小单仍可按下面的老方式交散件 + 总表。',
      '- **纯代码画的条目**（不落图片）：`out/` 放 `draw.js`——在浏览器里把绘制接口挂到 `window.__DRAW__`，至少提供 `draw(ctx, x, y, t, s)`；`meta.yaml` 里写 `access`（程序怎么调：签名、锚点、状态枚举）。整合台会把它装成句柄 `__ASSETS__[\'<对象名>\']`（与图片同一句柄，值是带 draw 的对象）；脚本必须能解析，否则本步不通过。`meta.yaml` 的注释独立成行，值后面不要写行内注释。',
      '- **多个代码对象共用的绘制库放 `assets/_kit/`**（公共件，不是资源对象，不写 meta.yaml）：整合台装任一代码对象时，先把 `_kit/*.js` 按文件名顺序各装一次，再装对象脚本——库里挂到 `window` 上的量直接用，`draw.js` 只写自己的配方，别每个对象内联一整套库。**除了 `_kit/` 之外不得依赖别的文件**（整合台与单件验证都只会先装 `_kit/*.js`）。', '');
    lines.push('## 交付契约强化（2026-11-19 v3）：assets/manifest.json 逐件必填 file+source（缺任一=本步不通过）',
      '- source 五值：reference（参考原文件）/library（素材库）/derived（改造，origin 填基底文件）/recipe（配方生成，origin 填配方卡 id）/original（自创）；',
      '- 每件附 usage（给谁用/色彩空间/重复方式级说明）；契约第三节有校准刻度的方面附 calibration（旧值→新值+刻度依据，gold pass 留痕）；',
      '- GDD 美术清单条目表逐条交付；缺口写 manifest 的 missing，不得拿生成图冒充现成资产。', '');
  }
  if (step.id === 'art') lines.push('## 对象入口三条硬约定（收工后产线自动开浏览器逐件验——不过=本步打回，重派提示里会列出没过的件和原因）',
    '- ① 单独加载即可用：绘制库要么自己内联进 `out/draw.js`，要么放共享的 `assets/_kit/`（见上一节）——除了 `_kit/*.js`，页面里不先加载别的文件也要能跑（产线单件验证与整合台都只会先按文件名顺序装 `_kit/*.js`）。内联进来的每一段都必须真的执行——写成 `(function (root) { … })(<库对象名>);`，漏了括号里的实参=整段没执行（2026-11-23 实录：14 件全漏，入口一调就报「R.drawXxx is not a function」）。',
    '- ② 空参数也要画出自己：`window.__DRAW__.draw(ctx, x, y, t, s)` 在 `s = {}` 时必须画出这件有代表性的画面（角色=默认姿态；背景=完整一屏；碎屑/闪光=演示一簇/一次；节拍曲线=画一条示意曲线）。只在特定状态才出画面的，在入口里给默认演示参数；不要抛「请改用 xxx」这类说明性错误。',
    '- ③ 预览页可选：交了 `preview/index.html` 就必须自己打开验过有画面（引用的脚本要真实存在——预览页的上一级是对象夹，写 `../out/draw.js`）。',
    '- 产线怎么验：无头浏览器先装 `_kit/*.js`、再单独加载每件的生效脚本，`draw(ctx, 0, 0, t, {})` 白底黑底各画，非底色像素 ≥ 0.5% 才算画出；预览页打开看两眼不能是空白/纯色。缩略图存 `docs/eyes/objects/<对象名>.png`（资源台左栏用）。', '');
  /* 扩编工位（S2）：特效/音效=首席程序的上游模块供应商——交模块代码+manifest，总装整段并入 */
  if (step.id === 'art-fx' || step.id === 'art-audio') {
    const isFx = step.id === 'art-fx';
    lines.push('## 交付契约（' + (isFx ? 'src/fx.js 特效函数族' : 'src/audio.js 音频接口') + ' + ' + (isFx ? 'assets/fx-manifest.json' : 'assets/audio-manifest.json') + '——缺任一=本步不通过）',
      '- 模块代码：纯 JS、零依赖、不得操作 DOM（只暴露函数/对象，由总装调用）；文件头注释写 usage（接口清单+调用时机+参数）；',
      '- manifest 逐件带 file（=src/fx.js 或 src/audio.js 的功能块名）+ source（reference/library/derived/recipe/original）+ usage；',
      (isFx ? '- 特效按 GDD 条目表的特效行做（粒子/屏震/闪白/后处理）；浓度与强度取条目参数；canvas2D 实现。'
            : '- 音频按 GDD 音效节做：WebAudio 振荡器合成（事件→波形/包络/音色参数表），暴露 play(name) 接口；不引音频文件。'), '');
  }
  if (step.id === 'art-tool') {
    const t = (ctx.state.expand || {}).tool || {};
    lines.push('## 工具师任务（工位扩编单点名——任务源，自包含）',
      '- 工具：' + (t.card ? '`' + t.card + '`（先读它：输入/输出/依赖/fits·notFor）' : '（扩编单未指定——从任务书「技能库」索引按任务自选并在交付说明注明）'),
      '- 任务清单：' + ((t.tasks || []).length ? t.tasks.map((x) => '「' + x + '」').join(' ') : '按 GDD 条目表标「需工具」的条目'),
      '## 交付契约（assets/tool/ 产出资产 + assets/tool-manifest.json——缺任一=本步不通过）',
      '- 产出放 assets/tool/，**图片与非图片都算**：图片（png/webp…）由整合台内联成句柄（键=tool/<相对 assets/ 的路径>）；非图片（js 片段/数据表/参数表）只归档，由程序岗、美术官按路径取用。任务要的是片段或参数表就交片段或参数表，不要为了「像资产」另造图片。',
      '- manifest **固定写在 `assets/tool-manifest.json`**，形状固定：`{"assets":[{"file":"tool/<相对 assets/ 的路径>","source":"tool","origin":"<工具卡或技能名>","usage":"<给谁用+参数+注意事项>"}]}`——扩编单的每条任务至少对应一件；写进 assets/tool/ 里换个名字、换个形状（如只有片段列表没有 assets）都算没交。',
      '- **先写清单再打磨**：开工就把 manifest 落盘（哪怕先只有一行），之后每产出一件补一行。',
      '- 纪律：先核工具卡 deps——依赖不满足（如缺 Blender/MCP）就写 manifest 的 missing 如实上报，**不硬跑不凑数**；短平快 CLI 工具优先（长建模活有会话超时风险）。', '');
  }
  if (String(step.id).startsWith('mod-')) {
    const x = ctx.state.expand || {};
    const mine = (x.mods || []).find((m) => m && m.id === step.id);
    lines.push('## 模块工位任务（工位扩编单点名——本工位唯一任务源，自包含）',
      mine ? ('- 标题：' + (mine.title || step.id) + '\n- 任务：' + (mine.brief || '（扩编单未写明——按 GDD 对应章节自主设计并在交付说明注明）')) : '- （扩编单条目缺失——按 GDD 对应章节自主设计并在交付说明注明）',
      '- 交付：`' + step.out + '` 纯 JS 模块（零依赖、不操作 DOM、只暴露接口）；文件头注释写 usage（接口+调用时机+参数）；',
      '- 边界纪律：只写本模块，不碰 index.html/游戏主循环——总装（首席程序）负责集成。', '');
  }
  if (step.id === 'code') {
    lines.push('## 上游模块整合纪律（S2 扩编配套）',
      '- 上游交付里出现 `src/fx.js` / `src/audio.js` / `src/modules/*.js` 时：模块内容**整段并入** index.html 脚段（保持模块头注释），按其文件头 usage 调用；',
      '- 模块接口不满足总装需要时：在交付说明里写明缺口，不得静默重写模块语义；',
      '- 未扩编的单子（这些文件不存在）：按原方式自行实现特效/音频。', '');
  }
  if (step.id === 'rework') {
    lines.push('## 驳回原因（本轮返工唯一依据）', (ctx.state.review.last_reason || '（见 review/ 目录）'), '');
    /* 当前产物状态 = 分配 redo 的依据（2026-11-18 返工环 v2：优化策划按情况调整和分配） */
    const prod = ['code', 'art', 'pack'].map((id) => {
      const s = ctx.state.steps[id] || {};
      return '- ' + id + '（' + (ctx.BOT[id]?.name || id) + '）：' + (s.state || '?') + ' · 交付 ' + (ctx.STEP[id]?.out || '?');
    });
    lines.push('## 当前产物状态（范围裁决的依据——认可过的部分尽量保留，redo 最小化）', ...prod, '');
    const gddPath = fs.existsSync(ctx.wsOf('docs/gdd.md')) ? 'WorkSpace/docs/gdd.md' : 'stages/plan/work/docs/gdd.md';
    lines.push('## 返工工单 schema（交付 `rework-order.json`——你的裁决书）',
      '```json',
      '{ "redo": ["code", "art"],    // 重做岗位，只能从 code/art 选；整合+验收必然重走不用点；范围最小化',
      '  "params": { "difficulty": "简单|普通|困难", "theme": "墨绿|橙红|海蓝", "grid": 24 },   // 参数修订（无关键不写）',
      '  "gddPatch": "## 返工修订\\n- …",   // 方向级驳回才写：追加进 GDD 的 md 片段（当前 GDD：' + gddPath + '）',
      '  "note": "一句话裁决说明，带轮次名（如 fixer pass #2：诊断 → 范围 → 理由）" }',
      '```',
      'params 与 gddPatch 至少其一；口味/难度/配色类小改只动 params + 单岗位 redo；玩法方向不对才写 gddPatch 并全量 redo。', '');
  }
  /* 故障裁决（v1.0.4 失败路由）：验出失败移交优化策划——读失败日志与产物状态，出修复工单 retry/stop */
  if (step.id === 'triage') {
    const failed = ctx.flow.steps.filter((s) => ctx.state.steps[s.id]?.state === 'failed');
    lines.push('## 失败详情（裁决唯一依据）');
    for (const s of failed) {
      const st = ctx.state.steps[s.id] || {};
      let logTail = '';
      try { logTail = fs.readFileSync(path.join(ctx.S('stages/' + s.id), 'log.txt'), 'utf8').split('\n').filter(Boolean).slice(-6).join('\n'); } catch { /* 无日志 */ }
      lines.push('- ' + s.id + '（' + s.name + '）· 第 ' + (st.attempt || 0) + ' 次尝试 · 引擎 ' + (st.engine || '?') + ' · 交付 `' + (ctx.STEP[s.id]?.out || '?') + '`',
        '  错误：' + (st.error || '?'),
        ...(st.left ? ['  工作区现状（岗位已留下的东西——修复提示里写明「接着用，勿从头重做」）：' + st.left] : []),
        ...(logTail ? ['  日志尾：', '```', logTail, '```'] : []));
    }
    lines.push('',
      '## 修复工单 schema（交付 `repair-order.json`——你的裁决书）',
      '```json',
      '{ "action": "retry | stop",  // retry=按你的修复提示重跑失败节点；stop=救不了，停线留人工',
      '  "targets": ["code"],      // action=retry 必填：从上方失败清单里选（可多个）',
      '  "fix": "给该岗位的修复提示（注入其下次任务书），带轮次名与旧值→新值+理由（如 fixer pass #2：判定 32px→24px，手感偏松）：根因诊断 + 具体怎么绕开",',
      '  "note": "一句话裁决说明（根因 → 为什么这么修）" }',
      '```',
      '裁决纪律：先读日志定位根因再决定；通道类故障（exit=121/125/126 且产物可能已在管家侧）runner 有产物直通，',
      '不确定就 retry 空手提示「先核对产物再续写，勿从头重做」；同一根因第二次裁决仍救不了 → stop 留人工。', '');
  }
  /* 用户原始输入（发起表单原样材料）：需求理解/策划步骤的整理分析输入——参考游戏/画风/自定义提示全文 + 配图清单
     （refs 双布局：新=WorkSpace/refs；旧=Run 根 refs/）。intake 是裁决人、plan 是设计人——都必读原话全文 */
  if (step.id === 'plan' || step.id === 'intake') {
    /* 骨架选择两段式（2026-11-19 代码层框架定稿）：策划在设计段定骨架——程序岗照单装配 */
    if (step.id === 'plan') {
      lines.push('## 代码骨架选择（写进 GDD 的「技术方案」节，程序岗照单装配）',
        '- **技术基线标记行（机器对账·2026-11-21 厂长拍板）**：GDD「技术方案」节首行必须是且只能是——',
        '  `- 技术基线：跟随参考 <引擎名>（复用 Snapshot 工程）`（契约裁决技术栈/画面还原参考时**必须**用这行）；',
        '  或 `- 技术基线：新建 canvas2d`（仅当契约**未绑定**参考技术栈/画面为新建时允许）。',
        '  **契约裁决「还原参考」而 GDD 写新建=本步交付不通过**（013 实录：GDD 打圆场选 canvas2d 骨架卡，产线只能产出重绘神似版）。', '');
      lines.push('## 原型工程直用（技术基线=跟随参考时的强制装配模式·2026-11-21 厂长拍板）',
        '- 契约绑定参考且参考是可运行工程（Snapshot 有 src/ + package.json）时：**复用原型的一切，只换玩法**——',
        '  runner 会先把 `Snapshot/src`+`package.json`+`vite.config.js` 拷进 WorkSpace/src（板载动作，你开单前就位）；',
        '- GDD 技术方案写两份清单：**冻结清单**（core/render/world/audio/camera 等引擎模块——禁止修改）+',
        '  **新增清单**（game/ 玩法模块：波次/战斗/掉落/升级 + main.js 接线改动点）；',
        '- 程序岗任务书=「只写新增清单里的模块 + 最小接线」；美术清单=原型资产已够用的条目标「用原型」，新增条目才出卡。',
        '- 本段不适用（契约未绑定参考/参考非工程）时忽略。', '');
      /* 配料候选单（v1.2.0 素材卡管理员）：板载查架的逐槽候选——定案由策划官写进条目分配表「取自」列 */
      try {
        const pp = ctx.wsOf('docs/pick.md');
        if (fs.existsSync(pp)) {
          const pt = fs.readFileSync(pp, 'utf8');
          lines.push('## 配料候选单（素材卡管理员已按契约逐槽查架——**候选≠定案**，由你定；分数=查词打分不是质量）');
          if (pt.length <= 14000) lines.push(pt.trimEnd(), '');
          else lines.push('（全文必读：' + pp + '）', '');
        }
      } catch { /* 无候选单（旧 Run）不阻塞 */ }
      lines.push('## 美术清单 = 条目分配表（2026-11-19 v3：美术官按条目作业，条目可判定才可验收）',
        '- GDD「美术清单」节写成条目表：条目 / 素材槽（挂分类型）/ 基底资源（契约第四节绑定）/ 档位+温度（契约第三节）/ 可判定参数（尺寸 px·帧数·触发时机·色板十六进制）/ 校准刻度 / **取自**。',
        '- **「取自」列（v1.2.0 配料留字据·机器读，表头就写「取自」两字）：填素材卡 id**——从「配料候选单」里挑，也可换成素材卡索引里别的卡；多张用 + 分隔；没有可用的卡写 内置 / 参考 / 自创 之一。'
        + '这一列是程序/美术/特效/音频四岗领卡全文的**唯一依据**，也是 Run 用法账的字据——不填，下游只能按候选单首选配发，账上记「策划官未填」。',
        '- 素材槽按游戏类型识别表（00 标准第十节）带出，逐槽对照契约——有基底资源的槽写「用基底+档位」，没有的写「按④/⑤创造+特征方向」。',
        '- 契约第三节有校准刻度的方面，把刻度抄进对应条目参数（美术官 gold pass 对它校准）。', '');
      lines.push('## 场景树规划（指错地图 · 2026-11-20 厂长拍板：验收调改台的地基，随 GDD 交付 `docs/scene-map.json`）',
        '- 站在**用户指错**的视角规划：树上每一项=游戏画面上看得见、点得着的对象；源头=美术清单条目+玩法结构。',
        '- schema：`{ "nodes": [{ "id": "player", "name": "玩家·纸鹤", "type": "entity", "group": "实体", "parent": "", "cluster": false }] }`',
        '- group 只用三值：**地图**（背景/地形/静态环境）、**实体**（玩家/敌人/道具）、**UI**（HUD/按钮/面板）；parent 撑父子层次（如 蚊子群→蚊子个体）。',
        '- 粒度=「用户能指着屏幕说就是它」的视觉单元；全树 ≤30 节点；同类重复实体（蚊子×20）只规划一个群节点（cluster:true，个体由程序运行时挂）。',
        '- 验证标准自问：**用户 3 秒内能在这棵树上找到画面上看到的任何东西**。程序岗按此注册 __SCENE__（本步交付有对账校验）。', '');
    }
    const refsDir = refsDirOf(ctx);
    const rawHead = step.id === 'intake'
      ? '## 用户原始输入（发起表单原样材料——逐条解读进需求契约；原话是最高优先级，一字不得无视或改写）'
      : '## 用户原始输入（发起表单原样材料——需整理分析后写进 GDD，不得无视）';
    try {
      const files = fs.readdirSync(refsDir).sort();
      if (files.length) {
        lines.push(rawHead);
        for (const f of files) {
          if (f.endsWith('.md')) lines.push('### ' + f, fs.readFileSync(path.join(refsDir, f), 'utf8').slice(0, 3000), '');
          else lines.push('- 图片材料：' + path.join(refsDir, f) + '（绝对路径，可直接查看）');
        }
        lines.push('');
      }
      /* 参考源分流（2026-11-17）：URL 行已在开工时预抓成 refs/web-*.md 快照（上面照常输出）；
         这里把「本地项目路径」提升为必读段——现场按 references/extract-7d.md 七维格式提炼
         （配方一元化：中间产物留本单不进库；类型配方由 assets.yaml scan genres 挂索引自选）。
         清洁室措辞按岗分流（2026-11-18 v1.0.3）：plan 提红线；intake 是裁决人——只给事实，是否适用由它契约定 */
      const local = collectLocalRefPaths(refsDir, files);
      if (local.size) {
        const cleanNote = step.id === 'plan'
          ? '清洁室红线：抽参数与思路、不逐行搬运源码、不复制美术音频资产（契约裁决允许复用的部分除外——按契约第二/四节执行）'
          : '该路径是否允许复用代码/资产由你的契约裁决（原话明示可复用即在第二节写明；参考在场时资产优先 拷贝>衍生>生成，采纳程度按第四节标定）';
        lines.push('## 参考源（必读——按 references/extract-7d.md 七维格式现场提炼' + (step.id === 'plan' ? '进 GDD' : '其要点进契约') + '；笔记留本单 WorkSpace 不进库。' + cleanNote + '）');
        for (const p of local) lines.push('- 本地项目：`' + p + '`（用读文件工具实地分析：先列目录，再挑入口/主逻辑/样式关键文件）');
        lines.push('');
      }
    } catch { /* 无 refs 目录（老 Run） */ }
  }
  /* 工具箱（v1.2.0：点将的人要看得见工具箱）：工位扩编单 tool.card 由需求理解师点名——工具卡 + 游戏技能库/对口技能 */
  if (step.id === 'intake') {
    try {
      const lib = path.join(ctx.ROOT, 'Develop/Resource/AssetLib');
      const tools = fs.existsSync(lib) ? scanProjectCards(lib, { includeTool: true }).filter((c) => (c.card || '').includes('工具技能类')) : [];
      const skills = runtimePool(ctx);   /* 运行期技能池全表（skills.yaml runtime）——与本单内容对口的技能只能从这里出 */
      const blender = skills.filter((s) => /^blender-/.test(s.name));   /* Blender 工具链并成一行（点名时写具体 SKILL.md 路径） */
      const skills1 = skills.filter((s) => !/^blender-/.test(s.name));
      if (tools.length || skills.length) {
        lines.push('## 工具箱（运行期可点名的全部：工具卡 + 运行期技能池——扩编单 tool.card 只能从这里抄反引号里的绝对路径；与本单内容无关的不要点；都不对口就不开工位）');
        for (const c of tools) {
          lines.push('- 工具卡 `' + (c.name || c.id || c.folder || '?') + '`：' + String(c.use || '').slice(0, 90)
            + ' ｜ 适用 ' + String(c.fits || '—').slice(0, 50) + ' ｜ 依赖 ' + String(c.deps || '—').slice(0, 50)
            + ' ｜ ' + (c.status || 'candidate') + ' ｜ `' + c.path + '`');
        }
        for (const s of skills1) lines.push('- 技能 `' + s.name + '`：' + String(s.desc || '').slice(0, 70) + ' ｜ 给 ' + s.roles.join('/') + ' ｜ `' + s.path + '`');
        if (blender.length) lines.push('- Blender 工具链 ' + blender.length + ' 项（' + blender.map((s) => s.name.replace(/^blender-/, '')).join('·') + '）｜ 给 toolman ｜ 目录 `' + path.dirname(path.dirname(blender[0].path)) + '/<技能名>/SKILL.md`（本单是三维或要建模才点；先核 Blender 与 MCP 可用）');
        lines.push('');
      }
    } catch { /* 工具箱不可用不阻塞 */ }
  }
  /* 需求契约 schema（intake 专属，2026-11-19 v3）：你的裁决书——全产线最高法（基底+修正模型） */
  if (step.id === 'intake') {
    lines.push('## 你的交付 · 需求契约（`docs/contract.md`）——按此结构写',
      '```',
      '# 需求契约 · 《' + ctx.meta.title + '》',
      '',
      '> 优先级声明：本契约由发起人原始输入裁决而成。第二节的裁决与第三节的《最终素材特征表》= 本单执行基准，',
      '> 全产线（策划/程序/美术/优化策划）按表领任务，不得以个人判断替换契约裁决。',
      '',
      '## 一、原话逐条解读（每条：原话 → 意图 → 影响岗位）',
      '- …',
      '',
      '## 二、基底与修正裁决（四空逐槽：采了什么 / 不采什么 / 为什么）',
      '- 原型槽：是否全维基底；各方面采它哪些特征',
      '- 画面槽：采了哪些画面特征（其余维度不采——维度过滤提取）',
      '- 玩法槽：采了哪些玩法特征（类型/机制/节奏）',
      '- 想法槽：逐条微调清单',
      '',
      '## 三、最终素材特征表（每方面一行——全产线领任务的基准表）',
      '| 方面 | 素材类型 | 特征方向 | 档位+温度 | 保留特征 | 替换特征 | 校准刻度 |',
      '|---|---|---|---|---|---|---|',
      '| 画面资产 | 贴图 | 纸纤维+墨描边 | ②基底改进·低温 | 纤维质感 | 配色 | 人物占屏 15% |',
      '（档位：①使用原始资源/②原资源基底改进/③改进素材库已有/④按配方创新/⑤纯创新；温度：低=贴基准逐特征遵守/中=特征族内发挥/高=只守类型与气质；校准刻度只在有参考时出——美术官 gold pass 的标尺）',
      '',
      '## 四、资源标定与分配',
      '- 粗标（全部输入资源：格式/类型归 major-sub/画风倾向）；细标（只对被采纳为基底的，带文件行号证据）',
      '- 逐方面绑定：方面 → 原资源 → 起步档（匹配度标定：直接可用①/可当基底②/库内相近③/有配方卡④/都没有⑤）',
      '- 缺口清单：无依凭的素材槽如实上报，按④/⑤创造，不假装有基底',
      '',
      '## 五、冲突裁决记录 + 需求要点（原话 vs 缺省 → 裁决+理由；给策划官的设计输入：玩法/画风/技术栈/不许动的部分）',
      '- …',
      '```',
      '',
      '## 你的交付二 · 工位扩编单（`docs/expand.json`——可选工位点名，S2 并行扩编）',
      '```json',
      '{ "fx": 0,                  // 1=拆特效工位（GDD 特效条目 ≥3 或原话强调特效才开）',
      '  "audio": 0,               // 1=拆音频工位（音效+音乐条目合计 ≥3 才开；默认 8-bit 小活由总装自理）',
      '  "tool": null,             // 条目表标「需工具」才开：{ "card": "<工具卡或SKILL.md路径>", "tasks": ["瓦片图集烘焙 12×12"] }（tasks 最多 2 条，每条一句话一个交付物——工具师一回合 60 分钟）',
      '  "mods": [                 // 大单才开（玩法实体 ≥5 类）：并行模块工位任务书，最多 3 条；小单留空数组',
      '    { "id": "mod-a", "title": "敌人 AI 行为机", "brief": "交付 seek/patrol/flee 三态机+参数表，接口约定…" } ] }',
      '```',
      '不开工位的单子也要写这份文件（全 0 + 空 mods）——它是可选节点的开关真源；模块 brief 必须自包含（工位看不到你的契约原文）。',
      '裁决纪律见任务书前段《岗位专业辅助》；维度枚举/游戏类型识别表/场景词表在 00 标准（`Develop/1-项目开发/游戏素材化/00-游戏素材特征标准.md`，读文件工具按需取）。三条底线：原型是全维基底、其余输入只是部分修正（维度过滤提取）；原话没明说的不得推定增删；拿不准的按保守取低档并在第五节记录存疑。', '');
  }
  /* 外设 agent 自包含：内联小尺寸上游产物（GDD 等）+ 执行环境段（绝对工作目录与收工规则） */
  const engine = (ctx.bindings[step.bot] || {}).engine || 'local-exec';
  if (engine !== 'local-exec') {
    for (const u of ups) {
      const p = ctx.wsOf(u.s.out);
      try {
        const txt = fs.readFileSync(p, 'utf8');
        if (txt.length <= 12000) lines.push('## 上游产物内联 · ' + u.s.out, '```', txt, '```', '');
      } catch { /* 二进制产物跳过 */ }
    }
    lines.push('## 执行环境（管家通道）',
      '- 绝对工作目录：' + ctx.WS + '（工作空间——把产物按契约相对路径写到这里，文件是唯一真源，仅回复文字不算交付）',
      '- 完成即结束回合并附一句交付说明；不要向人提问：无人应答，提问即停单',
      '- **交付先行**：先把契约要求的交付文件写出来（可以之后覆盖完善），再打磨、再自检——作业时限到了这一轮会被叫停（时限是真时限），交付文件不在就白做，还会被带着「上次差在哪」重派一次（2026-11-23 验证单实录：美术官、工具师都是 60 分钟到时限才收尾）。留足收尾时间，宁交八成再改。',
      '- **交付说明末尾单独一行写用法账**（Run 账本要记，格式固定、方括号别丢）：`用法：卡=[卡id, …] 技能=[技能名, …]`——'
      + '卡 id 取自任务书「取用卡全文」或「素材卡索引」，技能名取自「技能库」；没用到就写 `用法：卡=[] 技能=[]`。', '');
  }
  return lines.join('\n');
}
