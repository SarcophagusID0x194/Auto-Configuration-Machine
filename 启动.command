#!/bin/bash
# XX_MiniGame2 根目录唯一启动入口（通用脚本）
# 覆盖：macOS 双击 · Linux ./启动.command · Windows 经 WSL/Git Bash
#   Windows 原生双击请用 Shell/启动/start-windows.bat
# 具体启动逻辑全部在 Shell/启动/：boot.mjs（核心）+ 各平台薄壳
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "[XX_MiniGame2] 未找到 node——请先安装 Node.js ≥ 18（https://nodejs.org）"; exit 1; }
node -e 'process.exit(parseInt(process.versions.node) >= 18 ? 0 : 1)' || { echo "[XX_MiniGame2] Node 版本过低（当前 $(node -v)），需 ≥ 18"; exit 1; }
exec node "Shell/启动/boot.mjs" "$@"
