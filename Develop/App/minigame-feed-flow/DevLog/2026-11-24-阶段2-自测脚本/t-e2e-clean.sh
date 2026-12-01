#!/bin/zsh
# 阶段 2 端到端测试的收尾清理：只删本 App 的测试残留；删之前先列出来看一眼。
set -u
R=/Users/dongchunguang/DCG/Work/XX_MiniGame2
T=$R/Runtime/tasks
echo "── ① 取料流的执行器进程（应为空）"; pgrep -fl "minigame-feed-flow/runner.mjs" || echo "  无"
echo "── ② 停测试实例 8833"; P=$(lsof -ti :8833); if [ -n "$P" ]; then kill $P && echo "  已停 8833（$P）"; else echo "  8833 没在跑"; fi
echo "── ③ 要删的测试残留（先列出来）"
for x in $T/minigame-feed-flow-RUN-1124-001 $T/minigame-feed-flow $T/minigame-feed-flow.seq; do
  if [ -e "$x" ]; then echo "  $x  $(du -sh "$x" 2>/dev/null | cut -f1)  $(find "$x" -type f 2>/dev/null | wc -l | tr -d ' ') 文件"; fi
done
if [ "${1:-}" != "--yes" ]; then echo "（看清了再加 --yes 才删）"; exit 0; fi
for x in $T/minigame-feed-flow-RUN-1124-001 $T/minigame-feed-flow $T/minigame-feed-flow.seq; do [ -e "$x" ] && rm -rf "$x" && echo "  已删 $x"; done
echo "── ④ 核实"
echo "  任务目录里取料流的残留：$(ls $T | grep -c 'minigame-feed-flow')（应为 0）"
for d in $(ls $T | grep -E "^minigame-develop-flow-RUN-.*-01[67]$"); do (cd $T/$d && echo "  $d 指纹 $(find . -type f | sort | xargs shasum 2>/dev/null | shasum | cut -c1-16)（$(find . -type f | wc -l | tr -d ' ') 文件）"); done
echo "  经验库里取料流的目录：$(ls $R/Develop/Experience | grep -c 'minigame-feed-flow')（应为 0）"
echo "  8830：HTTP $(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:8830/)（进程 $(lsof -ti :8830 | tr '\n' ' ')，启动器记的是 $(cat $R/Runtime/server/server.pid)）"
