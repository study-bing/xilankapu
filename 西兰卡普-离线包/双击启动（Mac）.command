#!/bin/bash
cd "$(dirname "$0")" || exit 1
PORT=4173
if command -v python3 >/dev/null 2>&1; then
  PY=python3
elif command -v python >/dev/null 2>&1; then
  PY=python
else
  echo "这台电脑没有找到 Python，无法启动本地服务。"
  echo "请安装 Python（python.org）后再双击本脚本，或双击「打开我.html」先看图文版。"
  read -r -p "按回车关闭"
  exit 1
fi

if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "端口 $PORT 已被占用，可能上一次的窗口还没关。"
  echo "先直接打开 http://127.0.0.1:$PORT 试试；不行就关掉旧窗口再双击本脚本。"
  open "http://127.0.0.1:$PORT"
  read -r -p "按回车关闭"
  exit 0
fi

echo "正在启动展厅服务：http://127.0.0.1:$PORT"
( sleep 1; open "http://127.0.0.1:$PORT" ) &
"$PY" -m http.server "$PORT"
