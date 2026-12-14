#!/bin/bash
cd "$(dirname "$0")"
PORT=4173
URL="http://127.0.0.1:$PORT"
if command -v python3 >/dev/null 2>&1; then
  python3 -m http.server "$PORT" >/dev/null 2>&1 &
elif command -v python >/dev/null 2>&1; then
  python -m http.server "$PORT" >/dev/null 2>&1 &
else
  echo "这台电脑没有 Python，请直接双击「打开我.html」"
  read -r -p "按回车关闭"
  exit 1
fi
sleep 0.4
open "$URL"
echo "已打开 $URL"
echo "看完后关闭这个窗口即可停止。"
wait
