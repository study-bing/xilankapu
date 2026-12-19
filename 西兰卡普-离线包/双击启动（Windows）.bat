@echo off
rem ASCII-only on purpose: cmd parses .bat in the system code page (936 on zh-CN),
rem non-ASCII bytes here can corrupt the last line. Chinese hints live in serve.ps1.
setlocal
cd /d "%~dp0"
set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS%" set "PS=powershell.exe"
"%PS%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1"
if errorlevel 1 (
  echo.
  echo Startup failed. Screenshot this window and send it to your teacher.
  echo Fallback: double-click any html file in this folder to browse text and images.
  pause
)
