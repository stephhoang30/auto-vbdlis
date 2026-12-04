#!/usr/bin/env python3
"""Vẽ logo tiện ích ra icons/icon16.png, icon48.png, icon128.png (không cần thư viện ngoài).

    python3 dev/ve-icon.py            # mẫu A (mặc định) → icons/
    python3 dev/ve-icon.py B          # mẫu B → icons/
    python3 dev/ve-icon.py --sheet f  # bảng so sánh các mẫu → f (PNG)

Mẫu A “Điền”: ô vuông bo góc màu xanh của Land Digitalization, bên trong 4 ô như chữ 田 (điền = thửa ruộng),
ba ô mờ là chỗ chờ điền, một ô trắng có dấu ✓ là ô vừa điền xong.
Mẫu B “Bước”: ba chấm nối nhau 1 → 2 → 3, hai chấm đã xong, chấm thứ ba đang làm.
Bản 128 px có lề trong suốt 16 px theo hướng dẫn của Chrome Web Store (hình 96 × 96).
"""
import struct
import sys
import zlib
from pathlib import Path

# xanh thương hiệu của Land Digitalization (LandColor.brand = #1B6B4A), trên sáng hơn, dưới đậm hơn
TOP = (38, 140, 98)
BOT = (21, 90, 62)
WHITE = (255, 255, 255)


def clamp(v, lo=0.0, hi=1.0):
    return lo if v < lo else hi if v > hi else v


def sd_rrect(x, y, cx, cy, hw, hh, r):
    qx, qy = abs(x - cx) - hw + r, abs(y - cy) - hh + r
    ox, oy = max(qx, 0.0), max(qy, 0.0)
    return (ox * ox + oy * oy) ** 0.5 + min(max(qx, qy), 0.0) - r


def sd_seg(x, y, ax, ay, bx, by, w):
    px, py, dx, dy = x - ax, y - ay, bx - ax, by - ay
    t = clamp((px * dx + py * dy) / (dx * dx + dy * dy))
    ex, ey = px - dx * t, py - dy * t
    return (ex * ex + ey * ey) ** 0.5 - w / 2


def sd_circle(x, y, cx, cy, r):
    return ((x - cx) ** 2 + (y - cy) ** 2) ** 0.5 - r


def layers(kind, size):
    """Các lớp trong hệ toạ độ 128: (hàm khoảng cách, màu, độ đậm)."""
    pad = 16 if size >= 128 else 5 if size >= 48 else 0
    k = (128 - 2 * pad) / 128  # co hình vào trong lề
    T = lambda v: pad + v * k
    out = [(lambda x, y: sd_rrect(x, y, 64, 64, 64 * k, 64 * k, 30 * k), None, 1.0)]
    if kind == 'A':
        gap = 10 if size >= 48 else 14
        inset = 24 if size >= 48 else 20
        cell = (128 - 2 * inset - gap) / 2
        r = 9 if size >= 48 else 6
        for i, (cx, cy) in enumerate([(0, 0), (1, 0), (0, 1), (1, 1)]):
            x0 = inset + cx * (cell + gap) + cell / 2
            y0 = inset + cy * (cell + gap) + cell / 2
            last = i == 3
            out.append((lambda x, y, x0=x0, y0=y0: sd_rrect(x, y, T(x0), T(y0), cell * k / 2, cell * k / 2, r * k), WHITE, 1.0 if last else 0.38))
            if last and size >= 48:
                w = 6.5 * k
                a, b, c = (x0 - 9.5, y0 + 0.5), (x0 - 3, y0 + 7), (x0 + 10, y0 - 7.5)
                out.append((lambda x, y: min(sd_seg(x, y, T(a[0]), T(a[1]), T(b[0]), T(b[1]), w), sd_seg(x, y, T(b[0]), T(b[1]), T(c[0]), T(c[1]), w)), 'tile', 1.0))
    else:  # B
        xs, r = [30, 64, 98], 13
        out.append((lambda x, y: sd_seg(x, y, T(xs[0]), T(64), T(xs[1]), T(64), 7 * k), WHITE, 1.0))
        out.append((lambda x, y: sd_seg(x, y, T(xs[1]), T(64), T(xs[2]), T(64), 7 * k), WHITE, 0.45))
        for i, cx in enumerate(xs):
            out.append((lambda x, y, cx=cx: sd_circle(x, y, T(cx), T(64), r * k), WHITE, 1.0))
        out.append((lambda x, y: sd_circle(x, y, T(xs[2]), T(64), (r - 5.5) * k), 'tile', 1.0))
    return out


def render(kind, size):
    """→ danh sách hàng, mỗi điểm (r, g, b, a) 0…1, chưa nhân alpha."""
    s = size / 128
    ls = layers(kind, size)
    rows = []
    for j in range(size):
        row = []
        for i in range(size):
            x, y = (i + 0.5) / s, (j + 0.5) / s
            t = clamp((y - 8) / 112)
            tile = tuple((TOP[c] + (BOT[c] - TOP[c]) * t) / 255 for c in range(3))
            col, alpha = (0.0, 0.0, 0.0), 0.0
            for fn, color, op in ls:
                cov = clamp(0.5 - fn(x, y) * s) * op
                if cov <= 0:
                    continue
                if color is None:  # nền
                    col, alpha = tile, cov
                else:
                    c = tile if color == 'tile' else tuple(v / 255 for v in color)
                    col = tuple(col[n] * (1 - cov) + c[n] * cov for n in range(3))
            row.append((col[0], col[1], col[2], alpha))
        rows.append(row)
    return rows


def png(rows):
    h, w = len(rows), len(rows[0])
    raw = b''.join(b'\x00' + bytes(int(round(clamp(v) * 255)) for px in row for v in px) for row in rows)
    chunk = lambda tag, data: struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')


def sheet(path):
    """Bảng so sánh: mỗi mẫu một hàng, nền sáng rồi nền tối, cỡ 128 / 48 / 16 (16 phóng 3 lần cho dễ nhìn)."""
    W, H = 640, 330
    img = [[((0.96, 0.96, 0.97, 1.0) if x < W // 2 else (0.07, 0.08, 0.1, 1.0)) for x in range(W)] for _ in range(H)]

    def paste(icon, ox, oy, zoom=1):
        for j, row in enumerate(icon):
            for i, (r, g, b, a) in enumerate(row):
                for zy in range(zoom):
                    for zx in range(zoom):
                        X, Y = ox + i * zoom + zx, oy + j * zoom + zy
                        br, bg, bb, _ = img[Y][X]
                        img[Y][X] = (br * (1 - a) + r * a, bg * (1 - a) + g * a, bb * (1 - a) + b * a, 1.0)

    for n, kind in enumerate('AB'):
        y = 20 + n * 160
        for half in (0, W // 2):
            paste(render(kind, 128), half + 16, y)
            paste(render(kind, 48), half + 160, y + 40)
            paste(render(kind, 16), half + 228, y + 56)
            paste(render(kind, 16), half + 262, y + 40, 3)
    Path(path).write_bytes(png(img))


if __name__ == '__main__':
    args = sys.argv[1:]
    if args[:1] == ['--sheet']:
        sheet(args[1])
    else:
        kind = (args or ['A'])[0].upper()
        out = Path(__file__).resolve().parent.parent / 'icons'
        for size in (16, 48, 128):
            (out / f'icon{size}.png').write_bytes(png(render(kind, size)))
            print(out / f'icon{size}.png')
