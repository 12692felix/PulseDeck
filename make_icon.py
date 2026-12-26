import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parent / "frontend"
BG = bytes((15, 20, 32))
LINE = bytes((61, 220, 151))
POINTS = [(0.10, 0.55), (0.32, 0.55), (0.42, 0.28),
          (0.56, 0.76), (0.66, 0.55), (0.90, 0.55)]


def distance(px, py, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)))
    return ((px - a[0] - t * dx) ** 2 + (py - a[1] - t * dy) ** 2) ** 0.5


def chunk(kind, data):
    return (struct.pack(">I", len(data)) + kind + data
            + struct.pack(">I", zlib.crc32(kind + data)))


def make(size):
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            on = any(distance(x / size, y / size, a, b) < 0.035
                     for a, b in zip(POINTS, POINTS[1:]))
            rows += LINE if on else BG
    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    png = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
           + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b""))
    (OUT / f"icon-{size}.png").write_bytes(png)


make(192)
make(512)
print("Icons created in frontend/")