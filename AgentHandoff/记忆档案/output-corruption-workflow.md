---
name: output-corruption-workflow
description: 本环境偶发传输层乱码（写入与显示两端都会花）时的可靠写码/验收工作流
metadata:
  node_type: memory
  type: feedback
  originSessionId: sess_3035657d-9bf9-49a6-b05b-f743213380cf
---

2026-11-18 会话实测：Write/Edit/inline JS（node -e）/bash heredoc/perl 补丁均可能输出乱码；含中文+反引号+嵌套引号的多行代码最易中招。且**显示与落盘两端可能各自独立撒谎**——显示花的文件可能落盘干净，显示正常的 repr 也可能是花掉的显示（实锤：黄页行「黄」字真写成 \x04 控制字节，先误判为显示错）。

**Why**：多轮返工浪费大量轮次；乱码若静默落盘会损坏代码/数据。

**How to apply**：
1. 大段代码 → Write 成独立「内容块文件」（坏了就整体重写，重试常能落干净）→ `node -e "new Function(依赖参数列表, body)"` 纯语法判定 → 再用**纯 ASCII 微型补丁器**（中文字符串一律 `\uXXXX` 转义）做插入/替换，断言锚点防静默错位。
2. 验收只信**文件级判定**：`grep -qF` 逐项退出码、python 结构等式比较（如分区头列表全等、表格 pipe 数一致）、消费链回归（sync dry 无待移除/console 条数）；显示输出乱 ≠ 文件坏，先 grep 再下结论。
3. URL 编码测试用 `curl --get --data-urlencode`（不手拼）；修中文单行优先 python 按行号定位重写（sed 转义地狱易翻车）。
4. heredoc 写含反引号的 JS 必碎（历史坑复现）；perl 多行中文插入也中过招——块文件+补丁器最稳。
5. **并发写+引号坑（2026-11-18 blender-skills 批次实测新增）**：①python 双引号字符串内嵌半角双引号＝SyntaxError 整脚本不执行（parse 期失败，前面语句全没跑）——heredoc 内联 python 的行内容一律用中文引号「」或单引号串；②管理台开着+并行会话改同一文件→黄页/台账锚点漂移、Edit 工具 File-modified 频发、写后复验遇撕裂读——正道=python「读→验锚→改→写→复验」一气呵成，断言失败立即重读现态重试，不硬刚旧锚点；③断言标准先核对目标表结构再写（台账 4 列=5 管道、黄页 8 列=9 管道——曾把台账按黄页 8 列标准验，虚惊一场浪费一轮）。

关联：[[curation-library]]
