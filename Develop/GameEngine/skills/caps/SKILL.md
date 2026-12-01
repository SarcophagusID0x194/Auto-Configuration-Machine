---
name: caps
description: 机读能力清单。动手前查一遍引擎有什么、没有什么，库里有的直接用，没有的才自己写。要查引擎能力时用。
---

# caps · 机读能力清单

一条命令读出引擎现在有什么，出一份给 AI 的 JSON 和一份给人的表。只读源码文本，不执行会进游戏的代码；出清单前先过契约检查。

## 用法

```
node Develop/GameEngine/skills/caps/scripts/caps.mjs                       # 屏幕出表
node Develop/GameEngine/skills/caps/scripts/caps.mjs --json caps.json --md caps.md
node Develop/GameEngine/skills/caps/scripts/caps.mjs --check caps.json     # 比对：少了东西就报错
```

## 什么时候用

写任何模块、任何游戏逻辑之前：**先查清单**。库里有的直接用；「还没有的」那一栏里列的，不要自己造一整套，先用现有能力拼，确实要造就走取料流程。

清单列的每项能力都在 `modules/` 或 `core/src/` 里，照各自的 README 或说明书用。
