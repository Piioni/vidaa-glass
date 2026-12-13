#!/usr/bin/env python3
"""App tiles in the "dark" style: one #1C1C1E background, the logo centred in its brand colour (500x300).

Logos come from two places:
  - vendor/simple-icons/<slug>.svg (16.39.0) (vector, rendered with cairosvg: `pip install cairosvg pillow`);
  - the TV's own cached icons, for brands Simple Icons lacks or VIDAA's own apps. The logo is separated
    from the icon's flat background. Copy them from the TV into build/app-sources/ under these names:
        /APPS/hisenseUI_applications/UI/launcher/cache/ECD13B38-36C0-29FD-04EB-05ABFAEF5823 -> tvchannels
        .../976E42FE-36C2-2CFD-253D-8488FF746E4F -> disney    .../3812F06E-3B77-0637-48A8-312E32BD6FBA -> prime
        .../2964A181-36F1-DC85-B583-25094F945138 -> hbomax    .../3180B03C-288F-8BFA-1D6D-FC79FDFF57D9 -> appstore
        .../9A635D3C-F7B6-77DE-3881-3FE3E30CB6D4 -> browser
Output: build/apps/<name>.png, uploaded by `tv.sh assets`; home.js maps app names to these files.
"""
import io
import sys
from pathlib import Path
from PIL import Image

W, H = 500, 300
BG = (28, 28, 30)
ROOT = Path(__file__).resolve().parent.parent

# name: (source, colour); colour None keeps the logo's own colours. Glyph-only logos get a smaller box.
APPS = {
    "tvchannels": (("tv", "dark"), "FFD500"),
    "youtube": (("svg", "youtube"), "FF0033"),
    "netflix": (("svg", "netflix"), "E50914"),
    "disney": (("tv", "light"), "33B5E5"),
    "prime": (("tv", "light"), "1A98FF"),
    "spotify": (("svg", "spotify"), "1ED760"),
    "appletv": (("svg", "appletv"), "FFFFFF"),
    "hbomax": (("tv", "dark"), "7B8CFF"),
    "appstore": (("tv", "dark"), "B794FF"),
    "browser": (("tv", "dark"), "FFFFFF"),
    "stremio": (("svg", "stremio"), "685CEE"),
    "twitch": (("svg", "twitch"), "9146FF"),
    "jellyfin": (("svg", "jellyfin"), "00A4DC"),
    "nuvio": (("mark", "nuvio/app_logo_wordmark.png"), None),   # NuvioMedia/NuvioTVSmart assets/brand
}
GLYPHS = {"youtube", "netflix", "spotify", "tvchannels", "stremio", "twitch", "nuvio", "jellyfin"}
# keep only the yellow "TV" of the TV Channels icon, not the white "CHANNELS ▶" line
ONLY_YELLOW = {"tvchannels"}


def svg_logo(slug, size=900):
    import cairosvg
    svg = (ROOT / "vendor" / "simple-icons" / (slug + ".svg")).read_text().replace("<path ", '<path fill="#ffffff" ')
    im = Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg.encode(), output_width=size, output_height=size)))
    im = im.convert("RGBA")
    return im.crop(im.getbbox())


def mark_logo(rel):
    """The glyph of a transparent wordmark PNG in vendor/: everything left of the first fully empty column."""
    im = Image.open(ROOT / "vendor" / rel).convert("RGBA")
    alpha = im.split()[3].load()
    cols = [any(alpha[x, y] > 60 for y in range(im.height)) for x in range(im.width)]
    start = cols.index(True)
    end = cols.index(False, start) if False in cols[start:] else im.width
    glyph = im.crop((start, 0, end, im.height))
    return glyph.crop(glyph.getbbox())


def tv_logo(path, mode):
    """Logo with alpha, separated from a flat background: brighter than a dark one, or white on a colour."""
    im = Image.open(path).convert("RGB")
    im = im.resize((im.width * 4, im.height * 4), Image.LANCZOS)
    px = im.load()
    corners = [px[2, 2], px[im.width - 3, 2], px[2, im.height - 3], px[im.width - 3, im.height - 3]]
    bg = max(max(c) for c in corners) if mode == "dark" else max(min(c) for c in corners)
    out = Image.new("RGBA", im.size)
    po = out.load()
    for y in range(im.height):
        for x in range(im.width):
            p = px[x, y]
            a = ((max(p) if mode == "dark" else min(p)) - bg) / max(1, 255 - bg)
            a = max(0.0, min(1.0, (a - 0.08) * 1.35))
            po[x, y] = (p[0], p[1], p[2], round(a * 255))
    box = out.split()[3].point(lambda v: 255 if v > 60 else 0).getbbox()   # ignore faint background gradients
    return out.crop(box)


def tint(logo, colour):
    solid = Image.new("RGBA", logo.size, tuple(int(colour[i:i + 2], 16) for i in (0, 2, 4)) + (255,))
    solid.putalpha(logo.split()[3])
    return solid


# Input tiles: a glyph plus the device name, as one centred lockup.
INPUTS = {
    "in-switch2": ("joycon", "Switch 2", "E60012"),
    "in-switch": ("joycon", "Switch", "E60012"),
    "in-pc": ("lucide:monitor", "PC", "FFFFFF"),
    "in-airplay": ("svg:airplayvideo", "AirPlay", "FFFFFF"),
    "in-hdmi3": ("hdmi", "HDMI 3", "FFFFFF"),
}
# Noto Sans SemiBold (OFL): the Linux system copy, or build/fonts/ (from github.com/notofonts/notofonts.github.io,
# fonts/NotoSans/hinted/ttf/NotoSans-SemiBold.ttf) on macOS
FONT = next((str(p) for p in (Path("/usr/share/fonts/google-noto/NotoSans-SemiBold.ttf"),
                              ROOT / "build" / "fonts" / "NotoSans-SemiBold.ttf") if p.exists()),
            "NotoSans-SemiBold.ttf")


def joycon(size=600):
    """Two Joy-Con: an outlined left half with its stick dot, a solid right half with a cut-out dot."""
    from PIL import ImageDraw
    im = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(im)
    u = size / 400
    r = 70 * u
    d.rounded_rectangle((40 * u, 20 * u, 188 * u, 380 * u), radius=r, outline=255, width=round(26 * u))
    d.ellipse((85 * u, 100 * u, 145 * u, 160 * u), fill=255)
    d.rounded_rectangle((212 * u, 20 * u, 360 * u, 380 * u), radius=r, fill=255)
    d.ellipse((255 * u, 220 * u, 315 * u, 280 * u), fill=0)
    logo = Image.new("RGBA", (size, size), (255, 255, 255, 0))
    logo.putalpha(im)
    return logo.crop(logo.getbbox())


def hdmi_port(size=600):
    """Outline of an HDMI connector (wide top, chamfered bottom corners) with its contact strip."""
    from PIL import ImageDraw
    im = Image.new("L", (size, round(size * 0.55)), 0)
    d = ImageDraw.Draw(im)
    u = size / 400
    d.polygon([(20 * u, 20 * u), (380 * u, 20 * u), (380 * u, 120 * u), (320 * u, 200 * u), (80 * u, 200 * u), (20 * u, 120 * u)],
              outline=255, width=round(26 * u))
    d.rounded_rectangle((95 * u, 80 * u, 305 * u, 110 * u), radius=12 * u, fill=255)
    logo = Image.new("RGBA", im.size, (255, 255, 255, 0))
    logo.putalpha(im)
    return logo.crop(logo.getbbox())


def lucide_logo(name, size=900):
    import cairosvg
    svg = (ROOT / "vendor" / "lucide" / (name + ".svg")).read_text().replace('stroke="currentColor"', 'stroke="#ffffff"')
    im = Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg.encode(), output_width=size, output_height=size)))
    im = im.convert("RGBA")
    return im.crop(im.getbbox())


def render_input(name, out_dir):
    from PIL import ImageDraw, ImageFont
    glyph_src, label, colour = INPUTS[name]
    if glyph_src == "joycon":
        glyph = joycon()
    elif glyph_src == "hdmi":
        glyph = hdmi_port()
    elif glyph_src.startswith("lucide:"):
        glyph = lucide_logo(glyph_src[7:])
    else:
        glyph = svg_logo(glyph_src[4:])
    glyph = tint(glyph, colour)
    gh = round(H * (0.20 if glyph_src == "hdmi" else 0.30))   # the port is wide: match the others' visual weight
    glyph = glyph.resize((round(glyph.width * gh / glyph.height), gh), Image.LANCZOS)
    font = ImageFont.truetype(FONT, round(H * 0.20))
    box = ImageDraw.Draw(Image.new("L", (1, 1))).textbbox((0, 0), label, font=font)
    tw, th = box[2] - box[0], box[3] - box[1]
    gap = round(H * 0.08)
    x = (W - (glyph.width + gap + tw)) // 2
    canvas = Image.new("RGBA", (W, H), BG + (255,))
    canvas.alpha_composite(glyph, (x, (H - gh) // 2))
    ImageDraw.Draw(canvas).text((x + glyph.width + gap - box[0], (H - th) // 2 - box[1]), label, font=font, fill=(255, 255, 255, 255))
    canvas.convert("RGB").save(out_dir / (name + ".png"))


def render(name, src_dir, out_dir):
    (kind, arg), colour = APPS[name]
    if kind == "mark":
        logo = mark_logo(arg)
    else:
        logo = svg_logo(arg) if kind == "svg" else tv_logo(src_dir / name, arg)
    if name in ONLY_YELLOW:
        r, g, b, a = logo.split()
        yellow = Image.merge("RGB", (r, g, b)).point(lambda v: v).convert("HSV").split()[1].point(lambda v: 255 if v > 120 else 0)
        logo.putalpha(Image.composite(a, Image.new("L", logo.size, 0), yellow))
        logo = logo.crop(logo.split()[3].point(lambda v: 255 if v > 60 else 0).getbbox())
        alpha = logo.split()[3].load()
        rows = [any(alpha[x, y] > 60 for x in range(logo.width)) for y in range(logo.height)]
        cut = rows.index(False) if False in rows else logo.height   # the yellow ▶ sits below a blank band
        logo = logo.crop((0, 0, logo.width, cut))
        logo = logo.crop(logo.split()[3].point(lambda v: 255 if v > 60 else 0).getbbox())
    if colour:
        logo = tint(logo, colour)
    max_w, max_h = (0.40, 0.50) if name in GLYPHS else (0.60, 0.46)
    s = min(W * max_w / logo.width, H * max_h / logo.height)
    logo = logo.resize((round(logo.width * s), round(logo.height * s)), Image.LANCZOS)
    canvas = Image.new("RGBA", (W, H), BG + (255,))
    canvas.alpha_composite(logo, ((W - logo.width) // 2, (H - logo.height) // 2))
    canvas.convert("RGB").save(out_dir / (name + ".png"))


def main(src_dir, out_dir):
    out_dir.mkdir(parents=True, exist_ok=True)
    missing = [n for n, ((k, _), _) in APPS.items() if k == "tv" and not (src_dir / n).exists()]
    if missing:
        # an app this TV does not have (e.g. regional) needs no tile
        print("skipping, no TV icon source in %s: %s (see the header of this script)" % (src_dir, ", ".join(missing)))
    names = [n for n in APPS if n not in missing]
    for name in names:
        render(name, src_dir, out_dir)
    for name in INPUTS:
        render_input(name, out_dir)
    print("wrote %d tiles to %s" % (len(names) + len(INPUTS), out_dir))


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "build" / "app-sources",
         Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "build" / "apps")
