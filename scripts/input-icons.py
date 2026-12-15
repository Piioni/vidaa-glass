#!/usr/bin/env python3
"""Render the input-source icons for Minimal Glass (400x240 PNG, full-bleed 5:3 tile).

Output goes to minimal-glass/build/inputs/; upload to /APPS/launcher/wallpapers/inputs/
so the bridge serves them at http://127.0.0.1:8770/wallpapers/inputs/<name>.png.
"""
import math
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

SS = 4                      # supersampling factor
W, H = 400, 240             # final size; the home clips the corners
K, OX, OY = 1.15, 85, 5     # glyphs are drawn on a 200x200 grid, scaled and centred
# Noto Sans SemiBold: the Linux system copy, or build/fonts/ on macOS (see scripts/app-icons.py)
FONT = next((str(p) for p in (Path("/usr/share/fonts/google-noto/NotoSans-SemiBold.ttf"),
                              Path(__file__).resolve().parent.parent / "build" / "fonts" / "NotoSans-SemiBold.ttf")
             if p.exists()), "NotoSans-SemiBold.ttf")
WHITE = (255, 255, 255, 255)

GRADIENTS = {
    "tv": ("#3B82F6", "#1E40AF"),
    "hdmi": ("#64748B", "#1E293B"),
    "av": ("#3F3F46", "#18181B"),
    "airplay": ("#A78BFA", "#5B21B6"),
    "mirror": ("#2DD4BF", "#0F766E"),
    "media": ("#FB923C", "#C2410C"),
    "music": ("#F472B6", "#BE185D"),
}


def hex_rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def tile(kind):
    w, h = W * SS, H * SS
    top, bottom = hex_rgb(GRADIENTS[kind][0]), hex_rgb(GRADIENTS[kind][1])
    grad = Image.new("RGBA", (w, h))
    px = grad.load()
    for y in range(h):
        for x in range(w):
            t = (x / (w - 1) + y / (h - 1)) / 2
            px[x, y] = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,)
    return grad


def s(*v):
    return [(c * K + (OX if i % 2 == 0 else OY)) * SS for i, c in enumerate(v)]


def glyph(kind, d, number=None):
    w = 9 * SS
    if kind == "tv":
        d.rounded_rectangle(s(46, 62, 154, 132), radius=12 * SS, outline=WHITE, width=w)
        d.line(s(86, 44, 100, 60), fill=WHITE, width=w)
        d.line(s(114, 44, 100, 60), fill=WHITE, width=w)
        d.line(s(76, 150, 124, 150), fill=WHITE, width=w)
    elif kind == "hdmi":
        dy = 0 if number else 26
        d.polygon(s(56, 52 + dy, 144, 52 + dy, 144, 76 + dy, 128, 94 + dy, 72, 94 + dy, 56, 76 + dy), outline=WHITE, width=8 * SS)
        d.line(s(76, 70 + dy, 124, 70 + dy), fill=WHITE, width=6 * SS)
        if number:
            font = ImageFont.truetype(FONT, 62 * SS)
            d.text(tuple(s(100, 140)), str(number), font=font, fill=WHITE, anchor="mm")
    elif kind == "av":
        for x, color in ((62, "#FACC15"), (100, "#F8FAFC"), (138, "#EF4444")):
            d.ellipse(s(x - 18, 82, x + 18, 118), fill=color)
            d.ellipse(s(x - 7, 93, x + 7, 107), fill="#18181B")
    elif kind == "airplay":
        d.line(s(76, 126, 56, 126, 56, 54, 144, 54, 144, 126, 124, 126), fill=WHITE, width=w, joint="curve")
        d.polygon(s(100, 106, 128, 148, 72, 148), fill=WHITE)
    elif kind == "mirror":
        d.rounded_rectangle(s(52, 50, 96, 150), radius=10 * SS, outline=WHITE, width=8 * SS)
        d.line(s(68, 136, 80, 136), fill=WHITE, width=6 * SS)
        for r in (26, 46):
            d.arc(s(100 - r, 100 - r, 100 + r, 100 + r), start=-48, end=48, fill=WHITE, width=8 * SS)
    elif kind == "media":
        d.rounded_rectangle(s(48, 58, 152, 142), radius=14 * SS, outline=WHITE, width=w)
        d.polygon(s(88, 80, 88, 120, 122, 100), fill=WHITE)
    elif kind == "music":
        d.polygon(s(86, 62, 144, 48, 144, 66, 86, 80), fill=WHITE)
        d.line(s(90, 62, 90, 136), fill=WHITE, width=8 * SS)
        d.line(s(140, 50, 140, 122), fill=WHITE, width=8 * SS)
        d.ellipse(s(62, 124, 94, 150), fill=WHITE)
        d.ellipse(s(112, 110, 144, 136), fill=WHITE)
    elif kind == "game":
        # gamepad: rounded body, d-pad on the left, two buttons on the right
        d.rounded_rectangle(s(36, 66, 164, 136), radius=34 * SS, outline=WHITE, width=w)
        d.line(s(60, 101, 88, 101), fill=WHITE, width=8 * SS)
        d.line(s(74, 87, 74, 115), fill=WHITE, width=8 * SS)
        d.ellipse(s(118, 84, 134, 100), fill=WHITE)
        d.ellipse(s(132, 102, 148, 118), fill=WHITE)
    elif kind == "pc":
        d.rounded_rectangle(s(46, 50, 154, 124), radius=10 * SS, outline=WHITE, width=w)
        d.line(s(100, 124, 100, 144), fill=WHITE, width=w)
        d.line(s(74, 148, 126, 148), fill=WHITE, width=w)


GLYPH = 128   # glyph-<kind>.png: the glyph alone on transparency, for tiles whose label home.js draws itself


def render_glyph(kind):
    img = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    glyph(kind, ImageDraw.Draw(img))
    img = img.crop(img.getbbox())
    k = (GLYPH - 8) / max(img.size)
    img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
    out = Image.new("RGBA", (GLYPH, GLYPH), (0, 0, 0, 0))
    out.alpha_composite(img, ((GLYPH - img.width) // 2, (GLYPH - img.height) // 2))
    return out


def render(kind, number=None):
    img = tile(kind)
    glyph(kind, ImageDraw.Draw(img), number)
    return img.resize((W, H), Image.LANCZOS)


def main(out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    names = []
    for kind in ("tv", "av", "airplay", "mirror", "media", "music", "hdmi"):
        render(kind).save(out / (kind + ".png"))
        names.append(kind)
    for n in range(1, 5):
        render("hdmi", n).save(out / ("hdmi%d.png" % n))
        names.append("hdmi%d" % n)
    glyphs = ("tv", "av", "airplay", "mirror", "media", "music", "hdmi", "game", "pc")
    for kind in glyphs:
        render_glyph(kind).save(out / ("glyph-" + kind + ".png"))
    sheet = Image.new("RGBA", (6 * 420, 4 * 260), (30, 30, 34, 255))
    for i, name in enumerate(names):
        icon = Image.open(out / (name + ".png"))
        sheet.paste(icon, ((i % 6) * 420 + 10, (i // 6) * 260 + 10), icon)
    for i, kind in enumerate(glyphs):
        icon = Image.open(out / ("glyph-" + kind + ".png"))
        sheet.paste(icon, ((i % 6) * 420 + 146, (2 + i // 6) * 260 + 66), icon)
    sheet.save(out / "_sheet.png")
    print("wrote %d icons and %d glyphs to %s" % (len(names), len(glyphs), out))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).resolve().parent.parent / "build" / "inputs"))
