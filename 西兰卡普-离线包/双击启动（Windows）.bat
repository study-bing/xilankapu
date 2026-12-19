@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PORT=4173
set PY=
where python >nul 2>nul && set PY=python
if not defined PY (
  where py >nul 2>nul && set PY=py
)
if not defined PY (
  echo 这台电脑没有找到 Python，无法启动本地服务。
  echo 请先安装 Python（python.org），或双击「打开我.html」先看图文版。
  pause
  exit /b 1
)
echo 正在启动展厅服务：http://127.0.0.1:%PORT%
start "" cmd /c "timeout /t 2 >nul & start "" http://127.0.0.1:%PORT%"
%PY% -m http.server %PORT%
