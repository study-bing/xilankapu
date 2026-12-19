@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动展厅服务：http://127.0.0.1:4173
echo 看的时候不要关掉这个窗口，看完再关。
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
if errorlevel 1 (
  echo.
  echo 启动失败。可以把这窗口截图发给老师；也可以先双击「打开我.html」看图文版。
  pause
)
