@echo off
cd /d "%~dp0"
set PORT=4173
start http://127.0.0.1:%PORT%
python -m http.server %PORT%
if errorlevel 1 py -m http.server %PORT%
