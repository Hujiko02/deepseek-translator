#!/usr/bin/env python3
"""生成 DeepSeek 翻译插件的 PNG 图标（纯标准库，无 PIL 依赖）。

设计：蓝色圆角方块背景 + 白色对话气泡，气泡内有三条横线（译文文本）。
"""

import struct
import zlib
import os
import sys

SIZES = [16, 32, 48, 128]
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "icons")


def write_png(path, size, pixels):
    """pixels: list of rows, each row is list of (r, g, b, a) tuples."""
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
    """判断点(x,y)是否在中心(cx,cy)、半宽hx、半高hy的圆角矩形内。"""
    if x < cx - hx or x > cx + hx or y < cy - hy or y > cy + hy:
        return False
    # 四个圆角区域
    corners = [
        (cx - hx + radius, cy - hy + radius),
        (cx + hx - radius, cy - hy + radius),
        (cx - hx + radius, cy + hy - radius),
        (cx + hx - radius, cy + hy - radius),
    ]
    for ccx, ccy in corners:
        if abs(x - ccx) <= radius and abs(y - ccy) <= radius:
            dx, dy = x - ccx, y - ccy
            if dx * dx + dy * dy > radius * radius:
                return False
    return True


def make_icon(size):
    # 圆角比例
    radius = max(2, int(size * 0.22))
    # 背景渐变
    def bg_color(x, y, t):
        # 蓝紫渐变 #4d6bfe -> #7a5cff
        f = t  # 0..1
        r = int(0x4D + (0x7A - 0x4D) * f)
        g = int(0x6B + (0x5C - 0x6B) * f)
        b = int(0xFE + (0xFF - 0xFE) * f)
        return (r, g, b, 255)

    px = []
    # 气泡几何参数（相对尺寸）
    bb = size  # 背景边长
    b_cx, b_cy = size / 2.0, size / 2.0
    b_r = size * 0.5
    for y in range(size):
        row = []
        for x in range(size):
            t = (x + y) / (2.0 * size)
            if in_rounded(x, y, b_cx, b_cy, b_r, b_r, radius):
                color = list(bg_color(x, y, t))
            else:
                color = [0, 0, 0, 0]
            row.append(tuple(color))
        px.append(row)

    # 白色气泡（圆角矩形 + 三角尾巴）
    bubble = {
        "cx": size * 0.52,
        "cy": size * 0.48,
        "w": size * 0.66,
        "h": size * 0.52,
        "radius": max(2, int(size * 0.14)),
    }
    # 三条横线（文本）
    lines = [
        size * 0.30,
        size * 0.44,
        size * 0.58,
    ]
    line_h = max(1.0, size * 0.045)
    line_half = max(0.5, size * 0.10)  # 半宽

    bx0 = bubble["cx"] - bubble["w"] / 2
    by0 = bubble["cy"] - bubble["h"] / 2

    for y in range(size):
        for x in range(size):
            if px[y][x][3] == 0:
                continue
            # 气泡主体
            in_b = in_rounded(x, y, bubble["cx"], bubble["cy"],
                              bubble["w"] / 2, bubble["h"] / 2, bubble["radius"])
            # 气泡尾巴（左下角小三角）
            tail = False
            # 尾巴在气泡右下角
            ty = size * 0.82
            tx_left = bx0 + bubble["w"] * 0.30
            tx_right = bx0 + bubble["w"] * 0.55
            tx_base = bx0 + bubble["w"] * 0.40
            if by0 + bubble["h"] <= y <= ty:
                f = (y - (by0 + bubble["h"])) / (ty - (by0 + bubble["h"])) if ty != by0 + bubble["h"] else 1
                lo = tx_left + (tx_base - tx_left) * f
                hi = tx_right + (tx_base - tx_right) * f
                if lo <= x <= hi:
                    tail = True
            if in_b or tail:
                px[y][x] = (255, 255, 255, 255)
                continue
            # 横线（画在气泡内）
            in_bbox = (bx0 + size * 0.06 <= x <= bx0 + bubble["w"] - size * 0.06 and
                       by0 + size * 0.08 <= y <= by0 + bubble["h"] - size * 0.08)
            if in_bbox:
                for ly in lines:
                    if abs(y - ly) <= line_h and abs(x - bubble["cx"]) <= line_half:
                        px[y][x] = (77, 107, 254, 255)
                        break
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
