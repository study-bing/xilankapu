#!/usr/bin/env python3
"""
把离线包目录打成 zip 交付包。

为什么不用系统自带的 zip：macOS 的 zip 在 POSIX locale 下存中文文件名时不会设置
UTF-8 标志位（bit 11），Windows 资源管理器解压出来就是「ΦÑ┐σà░…」这种乱码。
这里用 zipfile 写包，非 ASCII 名字会自动带 UTF-8 标志，同时保留 .command 的可执行位。

用法：
  python3 scripts/make-zips.py <离线包目录> <输出.zip> [压缩包内的根目录名]
"""
import os
import sys
import time
import zipfile

EXEC_SUFFIX = ('.command', '.sh')


def add_dir(zf, src_dir, arc_root):
    for base, dirs, files in os.walk(src_dir):
        dirs.sort()
        rel_dir = os.path.relpath(base, src_dir)
        for name in sorted(files):
            if name == '.DS_Store':
                continue
            full = os.path.join(base, name)
            rel = name if rel_dir == '.' else os.path.join(rel_dir, name)
            arcname = os.path.join(arc_root, rel) if arc_root else rel
            arcname = arcname.replace(os.sep, '/')
            info = zipfile.ZipInfo(arcname, date_time=time.localtime(os.path.getmtime(full))[:6])
            info.compress_type = zipfile.ZIP_DEFLATED
            mode = 0o755 if name.endswith(EXEC_SUFFIX) else 0o644
            info.external_attr = (0o100000 | mode) << 16
            with open(full, 'rb') as fh:
                zf.writestr(info, fh.read(), compresslevel=6)
    # 目录条目：便于 Windows 解压后有文件夹层级
    seen = set()
    for name in list(zf.namelist()):
        parts = name.split('/')[:-1]
        for i in range(len(parts)):
            d = '/'.join(parts[:i + 1]) + '/'
            if d in seen:
                continue
            seen.add(d)
            info = zipfile.ZipInfo(d, date_time=time.localtime()[:6])
            info.external_attr = (0o040000 | 0o755) << 16 | 0x10
            zf.writestr(info, b'')


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    src_dir = os.path.abspath(sys.argv[1])
    out_zip = os.path.abspath(sys.argv[2])
    arc_root = sys.argv[3] if len(sys.argv) > 3 else ''
    if not os.path.isdir(src_dir):
        print('目录不存在：', src_dir)
        sys.exit(1)
    if os.path.exists(out_zip):
        os.remove(out_zip)
    with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED, allowZip64=True) as zf:
        add_dir(zf, src_dir, arc_root)
    size = os.path.getsize(out_zip) / 1024 / 1024
    print(f'{out_zip}  {size:.0f} MB')


if __name__ == '__main__':
    main()
