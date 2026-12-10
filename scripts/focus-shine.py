#!/usr/bin/env python3
"""Render the tvOS-style focus shine overlay (500x300 = 2x a 250x150 tile, rounded like the tile).

A soft white diagonal highlight from the top-left plus a thin light edge along the top.
Output: minimal-glass/build/shine.png; `tv.sh assets` uploads it next to the wallpapers.
"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

W, H, RADIUS = 500, 300, 36
PEAK = 0.30          # opacity at the top-left corner
REACH = 0.55         # fraction of the diagonal where the highlight fades out
EDGE = 0.38          # opacity of the top light edge


def render():
    img = Image.new("RGBA", (W, H), (255, 255, 255, 0))
    px = img.load()
    for y in range(H):
        for x in range(W):
            t = (x / W) * 0.6 + (y / H) * 0.4
            a = max(0.0, PEAK * (1 - t / REACH))
            if y < 4:
                a = max(a, EDGE * (1 - y / 4))
            px[x, y] = (255, 255, 255, round(a * 255))
    mask = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, W - 1, H - 1), radius=RADIUS, fill=255)
    out = Image.new("RGBA", (W, H), (255, 255, 255, 0))
    out.paste(img, (0, 0), mask)
    return out


if __name__ == "__main__":
    dst = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "build" / "shine.png"
    dst.parent.mkdir(parents=True, exist_ok=True)
    render().save(dst)
    print("wrote", dst)
