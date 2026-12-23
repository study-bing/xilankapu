#!/bin/bash

fail() {
    printf '%s\n' "$1"
    read -r -p '按回车键退出。'
    exit 1
}

cd "$(dirname "$0")" || fail '无法打开程序目录。请将整个压缩包解压到桌面后再试。'
for resource in 市场调研.py 织锦集市.html home.css 首页资源.zip 商品缩略图.zip; do
    if [[ ! -f "$resource" ]]; then
        fail "缺少 ${resource}。请将整个压缩包解压后再双击启动。"
    fi
done

for runner in /usr/local/bin/python3 /opt/homebrew/bin/python3 /Library/Frameworks/Python.framework/Versions/Current/bin/python3 python3; do
    if "$runner" -I -c 'import sys; sys.exit(sys.version_info < (3, 9))' >/dev/null 2>&1; then
        echo '正在打开调研首页，请保留此窗口。使用结束后按 Ctrl+C 退出。'
        "$runner" -I -B 市场调研.py || fail '程序运行出错。请保留上方信息并查看“使用说明.txt”。'
        exit 0
    fi
done
fail '未找到可用的 Python 3.9 或更高版本。请按“使用说明.txt”安装 Python 后重新双击。'
