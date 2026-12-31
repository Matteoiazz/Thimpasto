"""
Prepara le risorse statiche del sito Thimpasto.

- Riduce i font (Archivo variabile, Permanent Marker) ai soli caratteri usati in italiano.
- Ricava dal logo Instagram (150 px) il badge per il sito.
- Genera favicon e icone (monogramma TH) e l'immagine di anteprima social (1200x630).

Uso:  python scripts/prepare-assets.py
Quando arriva il file originale del logo, sostituisci LOGO_SRC e rilancia lo script.
"""

import io
import math
import os
import site
import sys

sys.path.append(site.getusersitepackages())

from fontTools import subset  # noqa: E402
from fontTools.pens.svgPathPen import SVGPathPen  # noqa: E402
from fontTools.pens.transformPen import TransformPen  # noqa: E402
from fontTools.ttLib import TTFont  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter, ImageFont  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NM = os.path.join(ROOT, "node_modules")
OUT_FONTS = os.path.join(ROOT, "src", "assets", "fonts")
OUT_IMG = os.path.join(ROOT, "src", "assets", "img")
OUT_ROOT = os.path.join(ROOT, "src", "static")
TMP = os.path.join(ROOT, ".cache")

ARCHIVO_SRC = os.path.join(NM, "@fontsource-variable", "archivo", "files", "archivo-latin-standard-normal.woff2")
MARKER_SRC = os.path.join(NM, "@fontsource", "permanent-marker", "files", "permanent-marker-latin-400-normal.woff2")
LOGO_SRC = os.path.join(ROOT, "_source", "instagram", "logo-instagram-150.jpg")

KRAFT = (18, 13, 10)  # sfondo notte (nome storico della costante)
CREAM = (243, 231, 211)
GOLD = (246, 181, 78)
KRAFT_DEEP = (177, 140, 94)
INK = (31, 27, 23)
RED = (226, 67, 47)
GREEN = (30, 94, 54)
WHITE_INK = (251, 247, 240)

# Latino base, Latin-1 (accenti italiani), trattini, virgolette, puntini, euro, frecce, moltiplicazione.
UNICODES = (
    list(range(0x20, 0x7F))
    + list(range(0xA0, 0x100))
    + [0x2013, 0x2014, 0x2018, 0x2019, 0x201A, 0x201C, 0x201D, 0x201E, 0x2022, 0x2026, 0x2032, 0x20AC, 0x2191, 0x2193, 0x2212]
)


def ensure_dirs():
    for d in (OUT_FONTS, OUT_IMG, OUT_ROOT, TMP):
        os.makedirs(d, exist_ok=True)


def subset_font(src, dst, keep_variations=True):
    font = TTFont(src)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    opts.drop_tables = [t for t in opts.drop_tables if t not in ("fvar", "gvar", "avar", "HVAR", "MVAR", "STAT")] if keep_variations else opts.drop_tables
    sub = subset.Subsetter(options=opts)
    sub.populate(unicodes=UNICODES)
    sub.subset(font)
    font.flavor = "woff2"
    font.save(dst)
    return os.path.getsize(src), os.path.getsize(dst)


def static_instance(src, dst, wght, wdth):
    """Istanza statica TTF di Archivo (per PIL e per estrarre i contorni)."""
    font = TTFont(src)
    font.flavor = None
    inst = instancer.instantiateVariableFont(font, {"wght": wght, "wdth": wdth})
    inst.save(dst)
    return dst


def badge_images():
    logo = Image.open(LOGO_SRC).convert("RGB")
    w, h = logo.size
    # Nativo (1x) e una versione 2x ricampionata con cura per schermi ad alta densità.
    logo.save(os.path.join(OUT_IMG, "badge-150.webp"), "WEBP", quality=92, method=6)
    big = logo.resize((w * 2, h * 2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.4, percent=55, threshold=2))
    big.save(os.path.join(OUT_IMG, "badge-300.webp"), "WEBP", quality=90, method=6)
    return logo


def glyph_paths(ttf_path, text, size, letter_spacing=0.0):
    """Restituisce (svg_path_d, width, height) del testo con i contorni del font."""
    font = TTFont(ttf_path)
    gs = font.getGlyphSet()
    cmap = font.getBestCmap()
    upm = font["head"].unitsPerEm
    scale = size / upm
    hhea = font["hhea"]
    ascent = hhea.ascent
    x = 0
    parts = []
    for ch in text:
        gname = cmap[ord(ch)]
        pen = SVGPathPen(gs)
        tpen = TransformPen(pen, (scale, 0, 0, -scale, x * scale, ascent * scale))
        gs[gname].draw(tpen)
        parts.append(pen.getCommands())
        x += gs[gname].width + letter_spacing * upm
    return " ".join(parts), (x - letter_spacing * upm) * scale, (ascent - hhea.descent) * scale


def favicon_svg(ttf_black):
    # Monogramma TH in rosso su kraft, centrato otticamente sulle maiuscole.
    font = TTFont(ttf_black)
    upm = font["head"].unitsPerEm
    cap = font["OS/2"].sCapHeight or 700
    box = 64
    _, width64, _ = glyph_paths(ttf_black, "TH", 64, letter_spacing=-0.01)
    size = 64 * (box * 0.74) / width64
    d, width, _ = glyph_paths(ttf_black, "TH", size, letter_spacing=-0.01)
    cap_px = cap * size / upm
    asc_px = font["hhea"].ascent * size / upm
    tx = (box - width) / 2
    ty = (box - cap_px) / 2 - (asc_px - cap_px)
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {box} {box}">'
        f'<rect width="{box}" height="{box}" rx="12" fill="#120D0A"/>'
        f'<path transform="translate({tx:.2f} {ty:.2f})" fill="#E2432F" d="{d}"/>'
        f"</svg>"
    )
    with open(os.path.join(OUT_ROOT, "favicon.svg"), "w", encoding="utf-8") as fh:
        fh.write(svg)


def monogram_png(ttf_black, px, path, radius_ratio=0.0):
    img = Image.new("RGBA", (px, px), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    if radius_ratio:
        draw.rounded_rectangle([0, 0, px - 1, px - 1], radius=int(px * radius_ratio), fill=KRAFT + (255,))
    else:
        draw.rectangle([0, 0, px, px], fill=KRAFT + (255,))
    font = ImageFont.truetype(ttf_black, size=int(px * 0.8))
    bbox = draw.textbbox((0, 0), "TH", font=font, anchor="ls")
    tw, th = bbox[2] - bbox[0], bbox[1] - bbox[3]
    x = (px - tw) / 2 - bbox[0]
    cap = -bbox[1]
    y = (px + cap) / 2
    draw.text((x, y), "TH", font=font, fill=RED + (255,), anchor="ls")
    img.save(path)


def corrugated_edge(draw, x0, y0, x1, height, wave=18):
    """Profilo del cartone ondulato: due copertine e l'onda in mezzo."""
    draw.rectangle([x0, y0, x1, y0 + height], fill=KRAFT_DEEP)
    liner = max(2, height // 6)
    draw.rectangle([x0, y0, x1, y0 + liner], fill=(196, 160, 112))
    draw.rectangle([x0, y0 + height - liner, x1, y0 + height], fill=(196, 160, 112))
    amp = (height - 2 * liner) / 2 - 1
    mid = y0 + height / 2
    pts = []
    x = x0
    while x <= x1 + 1:
        pts.append((x, mid + amp * math.sin((x - x0) / wave * 2 * math.pi)))
        x += 1
    draw.line(pts, fill=(140, 106, 66), width=max(2, height // 7))


def og_image(ttf_black_cond, ttf_wide, ttf_bold, logo):
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), KRAFT)
    draw = ImageDraw.Draw(img)

    pad = 84
    # Nome: TH rosso, IMPASTO verde, come nel menu ufficiale.
    size = 210
    font = ImageFont.truetype(ttf_black_cond, size=size)
    th_w = draw.textlength("TH", font=font)
    imp_w = draw.textlength("IMPASTO", font=font)
    total = th_w + imp_w
    max_w = 610
    if total > max_w:
        size = int(size * max_w / total)
        font = ImageFont.truetype(ttf_black_cond, size=size)
        th_w = draw.textlength("TH", font=font)
    base_y = 268
    draw.text((pad, base_y), "TH", font=font, fill=RED, anchor="ls")
    draw.text((pad + th_w, base_y), "IMPASTO", font=font, fill=CREAM, anchor="ls")

    wide = ImageFont.truetype(ttf_wide, size=24)
    for i, label in enumerate(("PIZZERIA  ·  FORNO A LEGNA", "CASOLE BRUZIO (CS)")):
        x = pad
        for ch in label:
            draw.text((x, base_y + 56 + i * 38), ch, font=wide, fill=GOLD, anchor="ls")
            x += draw.textlength(ch, font=wide) + 2.0

    # Azione: blocco rosso stampato.
    bold = ImageFont.truetype(ttf_bold, size=38)
    cta = "Ordina al 351 370 6635"
    cw = draw.textlength(cta, font=bold)
    bx0, by0 = pad, base_y + 132
    draw.rounded_rectangle([bx0, by0, bx0 + cw + 64, by0 + 82], radius=41, fill=(196, 48, 26))
    draw.text((bx0 + 32, by0 + 55), cta, font=bold, fill=WHITE_INK, anchor="ls")

    # Badge come adesivo tondo.
    d = 300
    badge = logo.resize((d, d), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=50, threshold=2))
    mask = Image.new("L", (d * 4, d * 4), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, d * 4 - 1, d * 4 - 1], fill=255)
    mask = mask.resize((d, d), Image.LANCZOS)
    ring = 14
    cx, cy = W - pad - d // 2 - ring, 250
    shadow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(shadow).ellipse([cx - d // 2 - ring + 2, cy - d // 2 - ring + 8, cx + d // 2 + ring + 2, cy + d // 2 + ring + 8], fill=90)
    shadow = shadow.filter(ImageFilter.GaussianBlur(10))
    img.paste((255, 110, 40), (0, 0), shadow)
    draw.ellipse([cx - d // 2 - ring, cy - d // 2 - ring, cx + d // 2 + ring, cy + d // 2 + ring], fill=WHITE_INK)
    img.paste(badge, (cx - d // 2, cy - d // 2), mask)

    img.save(os.path.join(OUT_IMG, "og-thimpasto.jpg"), "JPEG", quality=88, optimize=True, progressive=True)


def main():
    ensure_dirs()
    a = subset_font(ARCHIVO_SRC, os.path.join(OUT_FONTS, "archivo-var.woff2"))
    m = subset_font(MARKER_SRC, os.path.join(OUT_FONTS, "permanent-marker.woff2"), keep_variations=False)
    print(f"Archivo  {a[0] // 1024} KB -> {a[1] // 1024} KB")
    print(f"Marker   {m[0] // 1024} KB -> {m[1] // 1024} KB")

    black_cond = static_instance(ARCHIVO_SRC, os.path.join(TMP, "archivo-900-62.ttf"), 900, 62)
    wide = static_instance(ARCHIVO_SRC, os.path.join(TMP, "archivo-600-125.ttf"), 600, 125)
    bold = static_instance(ARCHIVO_SRC, os.path.join(TMP, "archivo-700-100.ttf"), 700, 100)
    black = static_instance(ARCHIVO_SRC, os.path.join(TMP, "archivo-900-75.ttf"), 900, 75)

    logo = badge_images()
    # Icone e anteprima del link hanno la grafica nuova e non si rigenerano da qui:
    # le icone vengono da src/static/favicon.svg, l'anteprima da _source/anteprima.html (vedi README).
    print("Immagini generate in src/assets/img e src/static")


if __name__ == "__main__":
    main()
