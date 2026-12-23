# 果园游乐社

大厅和每个游戏的计分栏都提供 2D / 3D 开关。首次打开默认显示 3D，之后优先使用浏览器记住的选择。可在地址末尾加 `#2d` 或 `#3d` 指定打开时的视图。缺少 WebGL 2 时自动退回 2D。切换视图保留本局选择、进度与撤销栈。雪山冲刺在切换时暂停，点击继续即可。

从仓库根目录打开 `index.html`。点击游戏标题选关，系统记住已通关的关卡。进度存放在浏览器本地，隐私模式或文件 URL 下可能无法保留。解谜类支持静音、撤销最近 40 步、重开及提示。雪橇为实时操作，提供暂停和重开。提示只推荐当前可行操作，随意操作后不保证剩余步数足够。

| 模式 | 规则 | 复用单元 |
| --- | --- | --- |
| cooler · 冰柜大作战 | 表层的三件全部取完才整排补货，暗影不可取。当前订单优先，待选区六格放满失败。 | 货架队列、订单交付、自动补单、商品模型 |
| merge · 二合 | 拖动或点选两个同级物品。移动到空位不耗步，合成扣一步，补至多两个新水果。 | 同级判定、空位投放、递增目标 |
| match · 三消 | 点击两格或滑动交换。交叉匹配去重，逐列下落并连消，无可走交换则重排。 | 邻接、扫描、重排、连消帧 |
| stack · 叠层消除 | 只取未被压住的牌，七格满前凑三消除。先结算三张再判满。 | 覆盖判定、暂存、可解发牌 |
| arrows · 箭头 | 点击折线任一段，沿箭尖检查整条射线，其他箭头的身体也会挡路。撞击扣一颗心。 | 路径剥离、占格射线、轨迹动画 |
| bus · 巴士停车场 | 点击可直行出场的巴士。队首优先上同色车辆，三车位、每车两人。 | 复用箭头的整条射线判断，增加座位守恒与队首调度 |
| yarn · 毛线绕绕 | 从四列线团或五格线架选一个绕行，收取外层同色针脚。 | 复用 Pixel Flow 的 Game、track、图案和射线时序，新增针织渲染与整圈撤销 |
| blocks · 方块拼消 | 拖动备选积木到 8×8 棋盘，或选中后点左上角落点。填满整行整列得分。 | 多格占位、去重消行、手牌补充 |
| gates · 彩块出逃 | 按水平或垂直方向拖动，或选中后点亮格。到达同色门即可离场。 | 整体碰撞、路线搜索、单段移动 |
| water · 彩虹倒水 | 连续倒出顶部同色液体，只能倒进空瓶或同色顶部。装满单色的一瓶锁定。 | 倒水、液体、颜色分类、容量 |
| flowers · 花园串串 | 点击或拖动花串末端连续的同色花，集齐四朵后收束并释放位置。 | 花串、花朵、分类、消除 |
| cats · 猫咪领地 | 每行、每列、每一色区放一只猫，禁止对角相邻，可做排除标记。 | 猫咪、逻辑推理、唯一解、区域 |
| mahjong · 竹林对对碰 | 配对两张同图牌，选牌要求上方无遮挡且左右至少一边敞开。 | 麻将、配对、遮挡、叠层 |
| room · 暖屋收纳 | 寻找两个收纳篮指定的物品，先移开遮挡物，暂存最多四件。 | 收纳、寻物、订单、暂存 |
| sled · 雪山冲刺 | 在三条雪道间换道，跳过松树，收集星星，跳台触发翻转和加速。 | 雪橇、跑酷、滑行、换道 |

## 构建与测试

在根目录运行，无需安装 npm 包。本地用 Node 24 验证。无参数重建大厅；指定游戏名输出独立离线 HTML，生成物位于 `Runtime/classics/<模式>/game.html`，不提交到 Git。

```powershell
node Develop/GameEngine/packs/classics/build.mjs --all
node Develop/GameEngine/packs/classics/build.mjs 饮料柜
node Develop/GameEngine/packs/classics/build.mjs
node Develop/GameEngine/packs/classics/build.mjs 二合
node Develop/GameEngine/packs/classics/build.mjs 三消
node Develop/GameEngine/packs/classics/build.mjs 叠层三消
node Develop/GameEngine/packs/classics/build.mjs 箭头
node Develop/GameEngine/packs/classics/build.mjs 巴士停车场
node Develop/GameEngine/packs/classics/build.mjs 毛线轨道消除
node Develop/GameEngine/packs/classics/build.mjs 方块拼图消除
node Develop/GameEngine/packs/classics/build.mjs 彩色方块出逃
node Develop/GameEngine/packs/classics/build.mjs 倒水分类
node Develop/GameEngine/packs/classics/build.mjs 花朵分类
node Develop/GameEngine/packs/classics/build.mjs 猫咪逻辑推理
node Develop/GameEngine/packs/classics/build.mjs 麻将配对消除
node Develop/GameEngine/packs/classics/build.mjs 房间整理寻物
node Develop/GameEngine/packs/classics/build.mjs 雪橇滑行跑酷
node --test Develop/GameEngine/packs/classics/cooler.test.mjs Develop/GameEngine/packs/classics/garden.test.mjs Develop/GameEngine/packs/classics/rules.test.mjs Develop/GameEngine/packs/classics/playset.test.mjs "Develop/Resource/AssetLib/游戏素材/pixel-flow-like/Snapshot/test/game.test.js"
```

## 冰柜大作战

三柜并排，每柜六行，每行三列，黄灯数表示剩余层数。前排饮料上方偏右露出下一层的包装边缘。取走前排后可看清该位置的暗影，清空同排三件才能拿取下一层。三张顾客卡显示剩余需求，卡底绿条表示已经交付的数量。五关分别完成 6、9、12、15、18 单，达到目标就能通关，无需清空所有货架。

`coolerGame(level)` 创建关卡，`drinkAt(s,i)` 只读表层，`takeDrink(s,i)` 执行取货。位置编号按柜、行、列排列，均从零起算，公式为 `柜号 * 18 + 行号 * 3 + 列号`。返回的 `flights` 记录本次点击和随后从待选区发出的所有交付，`advance` 表示这一行确实有后一层补上。视图只消费事件，无需再推断计分和补货。

## 复用 3D 视图

`--all` 生成大厅与所有独立页。每页内嵌 2D 和 3D 两套视图，不需要 CDN。单独试玩页可直接复制到本机其他目录打开。大厅中另两个像素冲冲队链接仍引用原快照。

- `app.mjs` 只在开局时生成状态。切换视图只重绘，保留选择、提示和历史记录。计分、工具和下方操作区继续使用 HTML。
- `diorama.mjs` 用正交相机绘制立体棋盘。棋盘宽 100 个单位，横向为 X，向下为 Y，离开桌面的高度为 Z。输入层纵向缩放与 30° 相机倾角对应，叠层牌还要按高度校正。拖动时分别计算横纵格距。按模式共享材质、几何体和文字贴图，退出或换关时释放。
- `models.mjs` 提供按单位宽度建模的水果、花朵、巴士、猫、麻将图案和九类收纳物件。新模型可组合已有圆角盒、球、杆、圆环和标签。模型不改写游戏状态。
- `ski3d.mjs` 使用透视相机。让 `snow.mjs` 驱动唯一的 60 Hz 模拟循环，渲染器读取当前距离、换道、跳跃和翻转状态。禁止在视图层重复计算碰撞或奖励。
- 构建使用本地 Pixel Flow Like 工程中的 Three.js 0.187.0，MIT 许可见 `vendor/three.LICENSE.txt`，也随 HTML 分发。已包含预构建模块。需要更新模块时，在能解析 three 和 esbuild 的环境中，从本目录运行 `esbuild vendor/entry.js --bundle --minify --global-name=MiniThree --format=iife --outfile=vendor/three.min.js`。

在安装了 Python Playwright 与 Chrome 的环境中，先运行 `--all` 构建，再从仓库根目录执行 `python Develop/GameEngine/packs/classics/check_views.py`。脚本检查 75 关场景加载、每款首关一次操作后双向切换、撤销或暂停、15 个独立页和禁用 WebGL 时的回退。

## 在新游戏中复用

本包采用共享规则与表现层组装，命中已有模式时直接构建。没有把每次试玩交给 AI，也没有替换原有开发流。十五组已知名称可直接打包，其他需求仍走原有控制台。模块为独立 JavaScript，未挂载到 TypeScript 引擎 World。

```js
import { create, hint, play } from './rules.mjs'
const state = create('match', 1)
const [from, to] = hint(state)
const frames = play(state, from, to)
```

- 状态可序列化。关卡 1–5 使用固定种子，可传第三个整数生成试验布局。新增布局需重新检查可解性。
- `play` 原地更新。无效动作返回 null，有效动作返回事件数组。三消每帧含 board、hit，箭头被挡时 events.blocked 为真；读取 state.status 判断 play、won、lost。
- 二合和三消传两个格子的行优先序号，叠层与箭头传单个 tiles 或 paths 数组下标。撤销要在操作前复制整个状态，包含随机数种子。
- 用 `score` 的增量向其他玩法发奖励时要区分含义。二合记录最高合成等级索引，三消记录去重消除数，叠层记录已拾取数，箭头记录已移出路径数。

### 第二批玩法

```js
import { makeSet, advise, moveSet } from './playset.mjs'
const state = makeSet('bus', 1)
const action = advise(state)
if (action) console.log(moveSet(state, ...action))
```

状态可序列化，合法动作返回结果对象，非法动作返回 null。巴士传车辆编号，毛线传 0–4 线架或 5–8 待发列，拼消传手牌编号与左上角目标格，出逃传方块编号与目标锚点。编号从零开始，格子按行优先。拼消和出逃共用 `footprint`。巴士分数是上车人数，毛线是已收针脚，拼消是消除行列数，出逃是离场方块数。

### 第三批玩法

```js
import { gardenGame, gardenHint, gardenMove } from './garden.mjs'
const state = gardenGame('water', 1)
const input = gardenHint(state)
if (input) console.log(gardenMove(state, ...input))
```

前五款解谜游戏共享这个接口。倒水和花串输入起点、终点编号，麻将输入两张牌的编号，房间整理和猫咪输入一个编号。猫咪用 `gardenMove(state, i, 'note')` 切换标记。颜色分类提示采用有限搜索，偏离初始解法后可能找不到下一步，可以撤销。

雪橇用 `gardenGame('sled', 1)` 建局，`steer(state, direction)` 的方向参数分别传负一、零、正一，表示左移、跳跃、右移。每个 1/60 秒调用一次 `downhill(state)`，帧绘制由 snow.mjs 负责。键盘左右方向键变道，上方向键或空格跳跃，Esc 暂停。触屏左右滑动变道，点雪道跳跃。

## 资源和经验

- [Pixel Flow Like 快照](../../../Resource/AssetLib/游戏素材/pixel-flow-like/Snapshot/README.md) 保留历史 classic.html 和新版 index.html，源代码与模型对应新版。两版共享轨道射击消除机制。资源取自 D 盘「各种新尝试」里的 Web 工程。未导入 Unity 素材商店示例、依赖目录或临时检查截图。
- 构建器直接读取快照 src/levels.js 的九色色板，当前水果为原创 SVG。新旧内容合计十九张卡，进入 AssetLib 的素材检索。第二、三批十份经验位于 Develop/Experience/minigame-develop-flow/PACK-*。
- [排队和关卡经验](../../../Experience/minigame-develop-flow/IMPORT-PFL-ORBIT/总结.md) 与 [相机和渲染经验](../../../Experience/minigame-develop-flow/IMPORT-PFL-VIEW/总结.md) 经原 expbrief 模块按词检索。标记为 imported，未虚构验收或耗时。
