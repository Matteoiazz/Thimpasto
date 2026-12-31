"""
Foto della pizzeria: taglio, colore e formati per il web.

Prende gli originali da _source/foto-carletto/ (o da dove indica SRC) e li salva
pronti in src/assets/photos/ in due larghezze WebP.

Trattamento: taglio stretto sulla pizza (lo sfondo sparisce), contrasto
automatico, colore caldo da forno, saturazione e nitidezza misurate,
vignettatura scura che fonde la foto con la pagina.

Uso:  python scripts/photos.py
Per foto nuove: aggiungi una riga in PHOTOS con file, taglio (frazioni 0-1) e testo alternativo.
"""

import json
import os
import site
import sys

sys.path.append(site.getusersitepackages())
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "_source", "foto-carletto")
OUT = os.path.join(ROOT, "src", "assets", "photos")

# id, file originale, taglio (x0, y0, x1, y1 in frazioni), testo alternativo
PHOTOS = [
    ("crudo-rucola", "carletto-07.jpg", (0.0, 0.47, 1.0, 1.0), "Pizza bianca con prosciutto crudo, rucola, pomodorini e scaglie di grana, nel cartone da asporto"),
    ("rucola", "carletto-03.jpg", (0.2, 0.0, 0.8, 1.0), "Pizza con rucola fresca e pomodorini"),
    ("pomodori-secchi", "carletto-09.jpg", (0.1, 0.05, 0.79, 0.97), "Pizza con pomodori secchi, basilico e formaggio grattugiato"),
    ("pomodorini", "carletto-06.jpg", (0.08, 0.30, 0.80, 0.88), "Pizza con pomodorini rossi e gialli, mozzarella e basilico"),
    ("bianca-peperoni", "carletto-04.jpg", (0.05, 0.05, 0.95, 0.85), "Pizza bianca con peperoni, peperoncini verdi e cipolla rossa"),
    ("rossa-olive", "carletto-08.jpg", (0.03, 0.47, 0.97, 0.94), "Pizza rossa con mozzarella e olive verdi, appena uscita dal forno"),
]
WIDTHS = (1600, 800)


def warm(img):
    r, g, b = img.split()
    r = r.point(lambda v: min(255, int(v * 1.05 + 2)))
    b = b.point(lambda v: int(v * 0.9))
    return Image.merge("RGB", (r, g, b))


def vignette(img, strength=0.42):
    w, h = img.size
    mask = Image.new("L", (w // 4, h // 4), 0)
    d = ImageDraw.Draw(mask)
    mw, mh = mask.size
    d.ellipse([-mw * 0.18, -mh * 0.2, mw * 1.18, mh * 1.2], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(max(mw, mh) * 0.12)).resize((w, h), Image.LANCZOS)
    dark = ImageEnhance.Brightness(img).enhance(1 - strength)
    return Image.composite(img, dark, mask)


def grade(img):
    img = ImageOps.autocontrast(img, cutoff=0.6)
    img = warm(img)
    img = ImageEnhance.Contrast(img).enhance(1.08)
    img = ImageEnhance.Color(img).enhance(1.12)
    img = ImageEnhance.Brightness(img).enhance(0.97)
    img = img.filter(ImageFilter.UnsharpMask(radius=1.6, percent=70, threshold=3))
    return vignette(img)


def main():
    os.makedirs(OUT, exist_ok=True)
    manifest = []
    for pid, fname, box, alt in PHOTOS:
        src = os.path.join(SRC, fname)
        if not os.path.exists(src):
            print(f"manca {fname}, salto")
            continue
        im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
        w, h = im.size
        x0, y0, x1, y1 = box
        im = im.crop((int(x0 * w), int(y0 * h), int(x1 * w), int(y1 * h)))
        im = grade(im)
        sizes = []
        for tw in WIDTHS:
            if im.width < tw * 0.75 and tw != WIDTHS[-1]:
                continue
            out = im if im.width <= tw else im.resize((tw, round(im.height * tw / im.width)), Image.LANCZOS)
            name = f"{pid}-{out.width}.webp"
            out.save(os.path.join(OUT, name), "WEBP", quality=80, method=6)
            sizes.append({"file": name, "w": out.width, "h": out.height})
        manifest.append({"id": pid, "alt": alt, "source": fname, "sizes": sizes})
        print(f"{pid}: {[s['file'] for s in sizes]}")
    with open(os.path.join(OUT, "photos.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
