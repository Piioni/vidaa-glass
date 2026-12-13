#!/usr/bin/env python3
"""Derived wallpaper assets for Minimal Glass.

- build/blur/<file>:  480x270, blurred and slightly saturated, for the frosted surfaces (no backdrop-filter on Cobalt).
- build/thumb/<file>: 800x450 sharp thumbnail, for the Wallpaper picker and the Preferences preview pane.
- build/thumb/gallery.jpg: a 2x2 mosaic standing for the rotating gallery.
Every wallpaper is centre-cropped to 16:9 like `background-size: cover`. `tv.sh assets` uploads both folders.
"""
import sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter

BLUR = (480, 270)
THUMB = (800, 450)
MOSAIC = ["beach-path.jpg", "cloud-coffee.jpg", "lighthouse-2.jpg", "sunset.jpg"]


def cover(src, size):
    im = Image.open(src).convert("RGB")
    s = max(size[0] / im.width, size[1] / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    left, top = (im.width - size[0]) // 2, (im.height - size[1]) // 2
    return im.crop((left, top, left + size[0], top + size[1]))


def main(src_dir, out_dir):
    src_dir, out_dir = Path(src_dir), Path(out_dir)
    blur_dir, thumb_dir = out_dir / "blur", out_dir / "thumb"
    blur_dir.mkdir(parents=True, exist_ok=True)
    thumb_dir.mkdir(parents=True, exist_ok=True)
    files = sorted(src_dir.glob("*.jpg"))
    for f in files:
        im = cover(f, BLUR).filter(ImageFilter.GaussianBlur(10))
        ImageEnhance.Color(im).enhance(1.2).save(blur_dir / f.name, quality=85)
        cover(f, THUMB).save(thumb_dir / f.name, quality=82)
    mosaic = Image.new("RGB", THUMB)
    half = (THUMB[0] // 2, THUMB[1] // 2)
    for i, name in enumerate(MOSAIC):
        mosaic.paste(cover(src_dir / name, half), ((i % 2) * half[0], (i // 2) * half[1]))
    mosaic.save(thumb_dir / "gallery.jpg", quality=82)
    print("wrote %d blurred copies and %d thumbnails (+ gallery mosaic) under %s" % (len(files), len(files), out_dir))


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    main(sys.argv[1] if len(sys.argv) > 1 else root / "wallpapers",
         sys.argv[2] if len(sys.argv) > 2 else root / "build")
