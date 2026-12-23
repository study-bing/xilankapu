@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0" || goto incomplete
for %%F in ("市场调研.py" "织锦集市.html" "home.css" "首页资源.zip" "商品缩略图.zip") do if not exist "%%~F" goto incomplete

set "runner=py -3"
%runner% -I -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>&1
if "%errorlevel%"=="0" goto launch
set "runner=python"
%runner% -I -c "import sys; sys.exit(sys.version_info < (3, 9))" >nul 2>&1
if "%errorlevel%"=="0" goto launch
echo 未找到可用的 Python 3.9 或更高版本。请按“使用说明.txt”安装 Python 后重新双击。
goto failed

:launch
echo 正在打开调研首页，请保留此窗口。使用结束后按 Ctrl+C 退出。
%runner% -I -B "市场调研.py"
if "%errorlevel%"=="0" exit /b 0
echo 程序运行出错。请保留上方信息并查看“使用说明.txt”。
goto failed

:incomplete
echo 程序文件不完整。请先将整个压缩包全部解压，再从解压后的文件夹双击启动。

:failed
pause
exit /b 1
