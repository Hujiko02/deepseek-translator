#!/usr/bin/env python3
"""生成 DeepSeek 翻译插件的 PNG 图标（纯标准库，无 PIL 依赖）。

设计：主色 #537BEC 圆角方块背景 + 居中白色圆环。
"""

import struct
import zlib
import os
import sys

SIZES = [16, 32, 48, 128]
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "icons")

MAIN_COLOR = (0x53, 0x7B, 0xEC, 255)  # #537BEC
WHITE = (255, 255, 255, 255)
TRANSPARENT = (0, 0, 0, 0)


def write_png(path, size, pixels):
    raw = bytearray()
    for row in pixels:
        raw.append(0)
        for r, g, b, a in row:
            raw.extend((r, g, b, a))
    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        c += struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        return c
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def in_rounded(x, y, cx, cy, hx, hy, radius):
    """判断点(x,y)是否在圆角矩形内（按 9 区域法）。"""
    if x < cx - hx or x > cx + hx or y < cy - hy or y > cy + hy:
        return False
    # 四个圆角区域的圆心（去掉圆角的直线边）
    inner_left = cx - hx + radius
    inner_right = cx + hx - radius
    inner_top = cy - hy + radius
    inner_bottom = cy + hy - radius

    if x >= inner_left and x <= inner_right:
        return True  # 中间竖直带（含整条水平中间带）
    if y >= inner_top and y <= inner_bottom:
        return True  # 中间水平带（含整条垂直中间带）

    # 此时必在某个角落区域
    if x < inner_left and y < inner_top:
        ccx, ccy = inner_left, inner_top
    elif x > inner_right and y < inner_top:
        ccx, ccy = inner_right, inner_top
    elif x < inner_left and y > inner_bottom:
        ccx, ccy = inner_left, inner_bottom
    else:
        ccx, ccy = inner_right, inner_bottom
    dx, dy = x - ccx, y - ccy
    return dx * dx + dy * dy <= radius * radius


def make_icon(size):
    radius = max(2, int(size * 0.20))
    b_cx, b_cy = size / 2.0, size / 2.0
    b_r = size * 0.5

    # 圆角方块背景（纯主色）
    px = []
    for y in range(size):
        row = []
        for x in range(size):
            if in_rounded(x, y, b_cx, b_cy, b_r, b_r, radius):
                row.append(MAIN_COLOR)
            else:
                row.append(TRANSPARENT)
        px.append(row)

    # 白色圆环居中
    ring_outer = size * 0.30
    ring_inner = size * 0.22
    ring_cx, ring_cy = size / 2.0, size / 2.0
    for y in range(size):
        for x in range(size):
            if px[y][x][3] == 0:
                continue
            d2 = (x - ring_cx) ** 2 + (y - ring_cy) ** 2
            if ring_inner ** 2 <= d2 <= ring_outer ** 2:
                px[y][x] = WHITE

    return px


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for size in SIZES:
        path = os.path.join(OUT_DIR, f"icon{size}.png")
        write_png(path, size, make_icon(size))
        print(f"生成 {path} ({size}x{size})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
