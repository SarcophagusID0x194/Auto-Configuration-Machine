@echo off
chcp 65001 >nul
title 像素图完美化
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo 未找到 Node.js —— 请先安装 18 或以上版本：https://nodejs.org
  echo 装好后重新双击本文件即可。
  pause
  exit /b 1
)

echo 正在启动像素图完美化…（浏览器会自动打开操作页面）
echo 关闭服务：在本窗口按 Ctrl+C，或直接关闭本窗口。
node app\server.mjs
echo.
echo 服务已退出
pause
