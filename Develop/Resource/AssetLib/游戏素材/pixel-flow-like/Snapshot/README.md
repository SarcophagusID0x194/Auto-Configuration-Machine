# Pixel Dash 3D · 像素冲冲队

双击 [index.html](index.html) 即可离线游玩，分享时只需要这一个文件。使用支持 WebGL 2 的现代浏览器可看到 Three.js 立体棋盘。无法创建 WebGL 2 上下文时会切换到 Canvas 2D。[classic.html](classic.html) 单独保留了上一个版本。

## 怎么玩

- 在棋盘上左右拖动旋转，竖向拖动调整倾斜角度，双击恢复初始视角。点击顶部立方体按钮可以在俯视、斜视和默认视角之间切换。
- 点击每列最前面的发射器，或用数字键 1–4 选择对应列。最多可同时出发 5 个。
- 发射器绕行一圈，自动瞄准每行或每列最外侧的同色方块。数字是剩余弹量。
- 有余弹的发射器会返回候场区。点击候场区里的发射器可以再次出发。优先派出能命中外层的颜色，避免 5 个位置同时占满。
- 清空画面即可过关。支持 1× / 2× 速度、静音、暂停和重玩。按 Esc 暂停或关闭弹窗。
- 共 8 关。浏览器允许本地存储时会记住关卡编号、倍速和音效设置。刷新会从当前关的开头重新开始。

## 本地开发

使用 Node.js 22 或 24。在 Windows PowerShell 中可执行以下命令。

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
npm.cmd run test:browser
npm.cmd run preview
```

预览地址为 [http://127.0.0.1:4173](http://127.0.0.1:4173)。浏览器测试使用本机 Chrome，可用环境变量 `CHROME_PATH` 指定可执行文件。

- `src/levels.js` 定义原创像素画与色表。
- `src/game.js` 处理出队、射线检测、弹量、候场和胜负。队列由模拟消除生成。
- `src/three-board.js` 处理透视相机、光影、3D 角色、弹道和飞散的方块。棋盘画布最大边长为 1110 像素，静止时停止逐帧绘制。
- `src/solids.js` 搭建轨道、底座和倒角方块，读取 Blender 模型并以 InstancedMesh 批量渲染。队列头像由同一个模型在启动时一次绘制。
- `src/art.js` 和 `src/render.js` 提供标志和兼容模式画面。`src/main.js` 处理输入、动画、存档与 Web Audio 音效。
- `build.js` 将代码、样式和 Three.js 许可声明写入独立 HTML。游戏运行时无需网络、外部字体、贴图或音频文件。

## Blender 模型

[model/Launcher.blend](model/Launcher.blend) 是带可编辑部件和倒角修改器的发射器源文件。游戏已内嵌网格，玩家不用安装 Blender。

如要通过脚本重新生成，修改 `model/launcher.py` 后在项目根目录执行下列命令。第一条会覆盖现有的 `Launcher.blend` 和 `mesh.js`，请先另存手工编辑的模型。

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe' --background --factory-startup --python-exit-code 1 --python model/launcher.py
npm.cmd run build
```
