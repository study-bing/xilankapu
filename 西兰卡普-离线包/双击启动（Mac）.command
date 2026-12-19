#!/bin/bash
# 学生电脑不一定装 Python：macOS 自带 Ruby 也能起静态服务，按 python3 → python → ruby 依次尝试。
cd "$(dirname "$0")" || exit 1
PORT=4173
URL="http://127.0.0.1:$PORT"

if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "端口 $PORT 已被占用，可能上一次的窗口还没关。"
  echo "先直接打开 $URL 试试；不行就关掉旧窗口再双击本脚本。"
  open "$URL"
  read -r -p "按回车关闭"
  exit 0
fi

echo "正在启动展厅服务：$URL"
( sleep 1; open "$URL" ) &

if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "$PORT" --bind 127.0.0.1
elif command -v python >/dev/null 2>&1; then
  exec python -m http.server "$PORT" --bind 127.0.0.1
elif [ -x /usr/bin/ruby ]; then
  exec /usr/bin/ruby -run -e httpd . -p "$PORT" -b 127.0.0.1
else
  echo "这台电脑没有可用的本地服务（python3 / python / ruby 都没找到）。"
  echo "可以先用浏览器打开「打开我.html」看图文版，3D 需要另找一台电脑演示。"
  read -r -p "按回车关闭"
  exit 1
fi
