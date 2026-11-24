#!/bin/bash
# XX_MiniGame2 · macOS 启动入口（参数透传给 boot.mjs：--restart 停旧起新）
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "[XX_MiniGame2] 未找到 node——请先安装 Node.js ≥ 18（https://nodejs.org）"; exit 1; }
node -e 'process.exit(parseInt(process.versions.node) >= 18 ? 0 : 1)' || { echo "[XX_MiniGame2] Node 版本过低（当前 $(node -v)），需 ≥ 18"; exit 1; }
exec node boot.mjs "$@"
