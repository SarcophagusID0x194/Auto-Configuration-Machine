# caps · 机读能力清单

一条命令读出引擎现在有什么，出一份 JSON（给 AI）和一份表格（给人）。给 AI 用：动手前先看清单，库里有的直接用，没有的才自己写。

```
node Develop/GameEngine/skills/caps/scripts/caps.mjs                       # 直接在屏幕上出表
node Develop/GameEngine/skills/caps/scripts/caps.mjs --json caps.json --md caps.md
node Develop/GameEngine/skills/caps/scripts/caps.mjs --check caps.json     # 比对：少了东西就报错
```

清单里有什么：骨架版本、导出、类型、算子、取值写法、挑对象的算子、自带动作、基本事件；四件模块的版本、状态、提供什么、有没有自测和说明；技能和样例；还有一张「还没有的」清单（告诉 AI 别自己造一整套）。

**只读源码文本，不执行会进游戏的代码。** 出清单前先过契约检查，不过就不出。

新加一件模块或技能，把文件夹和 README 补上，清单里就自动有了。
