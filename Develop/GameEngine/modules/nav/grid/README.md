# grid · 网格寻路

八方向 A*。给一张格子地图（0 能走、非 0 挡住），返回从起点到终点的格子路径。

```ts
import { createNav } from '<引擎根>/modules/nav/grid/src/index.ts';
const nav = createNav();
nav.grid({ w: 20, h: 20, cells: [...] });
const path = nav.path([0, 0], [19, 19]); // [x,y][]，走不通返回 []
```

同输入同路径（邻居顺序写死）。斜着走要求两边都通，不穿墙角。开放集现在是数组线性找最小，小地图够用；地图大了换成堆。路径是数据，交给帧处理去走。
