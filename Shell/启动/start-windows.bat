@echo off
rem XX_MiniGame2 - Windows 启动入口（参数透传给 boot.mjs）
cd /d "%~dp0"
where node >nul 2>nul || (echo [XX_MiniGame2] 未找到 node——请先安装 Node.js ≥ 18 https://nodejs.org & pause & exit /b 1)
node boot.mjs %*
pause
