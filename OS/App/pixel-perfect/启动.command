#!/bin/bash
# 像素图完美化·工具包启动（macOS 双击运行）
cd "$(dirname "$0")" || exit 1

if ! command -v node >/dev/null 2>&1; then
  echo "✗ 未找到 Node.js——请先安装（18 或以上）：https://nodejs.org"
  echo "  装好后重新双击本文件即可。"
  read -rp "按回车关闭窗口…" _
  exit 1
fi
MAJOR=$(node -p 'parseInt(process.versions.node)' 2>/dev/null)
if [ "${MAJOR:-0}" -lt 18 ]; then
  echo "✗ Node 版本过低（$(node -v)）——需要 18 或以上：https://nodejs.org"
  read -rp "按回车关闭窗口…" _
  exit 1
fi

echo "正在启动像素图完美化…（浏览器会自动打开操作页面）"
echo "关闭服务：在本窗口按 Ctrl+C，或直接关闭本窗口。"
node app/server.mjs
RC=$?
echo ""
echo "服务已退出（代码 $RC）"
read -rp "按回车关闭窗口…" _
