"""
I condimenti che cadono sull'impasto quando la roulette del menu si ferma.

    python scripts/condimenti.py              tutto
    python scripts/condimenti.py cotto olio   solo questi

Scrive in src/assets/condimenti/ la salsa, la mozzarella e un pezzo per ogni ingrediente.
I nove di src/assets/volano/ sono foto e si usano così come sono. Degli altri, qualcuno esce
dalla foto degli ingredienti e qualcuno è ricostruito qui. Quando in _source/generate/ arrivano
condimenti1.png e condimenti2.png, quei pezzi li ritaglia foto.py e qui non si toccano più.
"""
import os
import site
import sys
from concurrent.futures import ThreadPoolExecutor

sys.path.append(site.getusersitepackages())
import numpy as np  # noqa: E402
from PIL import Image, ImageDraw, ImageFilter  # noqa: E402

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from foto import CONDIMENTI, trova  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "src", "assets")
GENERATE = os.path.join(ROOT, "_source", "generate")
OUT = os.path.join(ASSETS, "condimenti")
LATO = 240
L = 960


def sfoca(a, r):
    """Sfoca una matrice qualsiasi e la riporta a media 0 e scarto 1."""
    a = (a - a.min()) / (a.max() - a.min() + 1e-9) * 255
    b = np.asarray(Image.fromarray(a.astype("uint8")).filter(ImageFilter.GaussianBlur(r))).astype(float)
    return (b - b.mean()) / (b.std() + 1e-6)


def rumore(n, r, g):
    return sfoca(g.random((n, n)), r)


def immagine(col, alfa):
    return Image.fromarray(np.dstack([np.clip(col, 0, 255), np.clip(alfa, 0, 1) * 255]).astype("uint8"), "RGBA")


def griglia(n, ax=1.0, ay=1.0):
    y, x = np.mgrid[0:n, 0:n].astype(float)
    x, y = (x - n / 2) * ax, (y - n / 2) * ay
    return x, y, np.hypot(x, y), np.arctan2(y, x)


def contorno(t, r, g, amp, primo=2, ultimo=9):
    return r * (1 + sum(g.uniform(0.3, 1) * amp / (k ** 0.7) * np.cos(k * t + g.random() * 6.28) for k in range(primo, ultimo)))


def luce_di(h):
    gy, gx = np.gradient(h)
    return -(gx * 0.5 + gy * 0.86)


# ---------- basi ----------

def base(nome, colore, scuro, seme, raggio=0.79, velo=1.0):
    impasto = Image.open(os.path.join(ASSETS, "pizze", "ruota-960.webp")).convert("L")
    lum = np.asarray(impasto).astype(float)
    morb = np.asarray(impasto.filter(ImageFilter.GaussianBlur(30))).astype(float)
    rilievo = np.clip(lum / (morb + 1e-6), 0.75, 1.2)
    g = np.random.default_rng(seme)
    _, _, d, t = griglia(L)
    r = d / (L / 2)
    polpa = rumore(L, 3, g) * 0.6 + rumore(L, 1.6, g) * 0.4
    onda = rumore(L, 28, g)
    giri = np.sin(r * 34 + onda * 1.3 + t) * 0.5  # la spatola lascia giri larghi
    k = np.clip(0.52 + 0.17 * onda + 0.13 * polpa + 0.10 * giri, 0, 1)[..., None]
    c = np.array(colore) * k + np.array(scuro) * (1 - k)
    alt = np.asarray(Image.fromarray(np.clip((0.6 * polpa + 1.4 * onda + 1.1 * giri) * 30 + 128, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.6))).astype(float)
    luce = luce_di(alt)
    c = c * (rilievo[..., None] ** 0.9) * np.clip(1 + luce[..., None] * 0.035, 0.8, 1.18) + np.clip(luce - 3.6, 0, 3)[..., None] * np.array([26, 20, 16])
    b = contorno(t, raggio, g, 0.012, 2, 16) - r + 0.004 * polpa
    immagine(c, velo * np.clip(b * L / 2 / (5 if velo == 1 else 60), 0, 1) * (0.8 + 0.19 * np.clip(b * L / 2 / 34, 0, 1))).resize((720, 720), Image.LANCZOS).save(os.path.join(OUT, f"{nome}.webp"), quality=72, method=6)


# ---------- pezzi ricostruiti ----------

def grumo(seme, chiaro, ombra, amp=0.07, schiaccia=1.0, ruvido=0.4, spessore=26, bordo=0.16, fibre=0.0, macchie=None, ultimo=9):
    """Un pezzo morbido strappato a mano: mozzarella, cotto, tonno, salsiccia."""
    n = 300
    g = np.random.default_rng(seme)
    x, y, d, t = griglia(n, 1.0, schiaccia)
    r = n * 0.4 / max(1.0, 1 / schiaccia)
    m = contorno(t, r, g, amp, 2, ultimo) - d + rumore(n, 5, g) * 1.6
    alfa = np.clip(m / 2.6, 0, 1)
    h = 1 - np.exp(-np.clip(m, 0, None) / (r * bordo))
    largo, fine = rumore(n, 9, g), rumore(n, 1.8, g)
    h = h * spessore + (largo * 3.2 + fine * 1.4) * ruvido * h
    if fibre:
        q = g.random((n, n))
        q = np.asarray(Image.fromarray((q * 255).astype("uint8")).resize((n * 6, n), Image.BICUBIC).crop((0, 0, n, n)).filter(ImageFilter.GaussianBlur(1.4))).astype(float)
        h = h + (q - q.mean()) / q.std() * fibre
    s = np.clip(0.965 + luce_di(h) * 0.075, 0.6, 1.08)[..., None]
    k = np.clip(0.5 + 0.28 * largo + 0.12 * fine, 0, 1)[..., None]
    col = (np.array(chiaro) * k + np.array(ombra) * (1 - k)) * s
    if macchie:
        tinta, soglia, raggio = macchie
        v = np.clip((rumore(n, raggio, g) - soglia) * 2.2, 0, 1)[..., None]
        col = col * (1 - v) + np.array(tinta) * v * s
    col = col + np.clip(luce_di(h) - 1.3, 0, 1)[..., None] * 16
    return immagine(col, alfa)


def fetta(seme, polpa, centro, buccia, spessore, semi=None):
    """Una rondella: zucchina, melanzana, wurstel."""
    n = 300
    g = np.random.default_rng(seme)
    x, y, d, t = griglia(n)
    r = contorno(t, n * 0.44, g, 0.018, 2, 7)
    m = r - d
    largo, fine = rumore(n, 8, g), rumore(n, 1.6, g)
    raggi = np.cos(t * 9 + largo * 0.5) * np.clip(1 - np.abs(d / n - 0.2) * 9, 0, 1)
    k = np.clip(d / r, 0, 1)[..., None] ** 1.6
    col = np.array(centro) * (1 - k) + np.array(polpa) * k + (largo * 3 + fine * 2.6 + raggi * 3)[..., None]
    if semi:
        for i in range(semi[1]):
            a = i / semi[1] * 6.283 + g.uniform(-0.12, 0.12)
            dd = n * g.uniform(0.17, 0.25)
            u, v = x - np.cos(a) * dd, y - np.sin(a) * dd
            p, q = u * np.cos(a) + v * np.sin(a), -u * np.sin(a) + v * np.cos(a)
            z = np.clip(1.4 - np.hypot(p / 8.5, q / 3.6), 0, 1)[..., None]
            col = col * (1 - z * 0.8) + np.array(semi[0]) * z * 0.8
    b = np.clip((spessore - m) / 2.2, 0, 1)[..., None]
    col = col * (1 - b) + np.array(buccia) * b * (1 + 0.05 * fine[..., None])
    h = 14 * (1 - np.exp(-np.clip(m, 0, None) / 7)) + largo * 0.8 + fine * 0.25
    s = np.clip(0.97 + luce_di(h) * 0.09, 0.62, 1.2)[..., None]
    return immagine(col * s, np.clip(m / 2, 0, 1))


def arco(seme, chiaro, scuro, raggio, mezzo, da, a, punta=0.0, dentro=None, sposta=0.0):
    """Una striscia curva: anelli di cipolla, falde di peperone, filetti d'acciuga."""
    n = 300
    g = np.random.default_rng(seme)
    x, y, _, _ = griglia(n)
    x = x + sposta * n
    d, t = np.hypot(x, y), np.arctan2(y, x)
    r = contorno(t, n * raggio, g, 0.035, 2, 5)
    meta = (da + a) / 2
    dt = np.abs((t - meta + np.pi) % (2 * np.pi) - np.pi)
    lung = (a - da) / 2
    resto = np.clip((lung - dt) * n * raggio, None, 200) if lung < 3.1 else np.full((n, n), 200.0)
    w = n * mezzo * (1 - punta * np.clip(dt / max(lung, 0.01), 0, 1) ** 2)
    m = np.minimum(w - np.abs(d - r), resto)
    u = np.clip((d - r) / (w + 1e-6), -1, 1)
    h = np.sqrt(np.clip(1 - u ** 2, 0, 1)) * n * mezzo * 1.1 * np.clip(m / 5, 0, 1) ** 0.5
    fine, largo = rumore(n, 1.6, g), rumore(n, 10, g)
    strie = np.sin((d - r) * 0.9 + largo * 1.2)
    k = np.clip(0.55 + 0.2 * largo - 0.32 * u + 0.08 * strie, 0, 1)[..., None]
    col = np.array(chiaro) * k + np.array(scuro) * (1 - k) + fine[..., None] * 2.5
    if dentro is not None:
        q = np.clip((-u - 0.35) * 3, 0, 1)[..., None]
        col = col * (1 - q) + np.array(dentro) * q
    luce = luce_di(h)
    s = np.clip(0.94 + luce * 0.22, 0.6, 1.2)[..., None]
    col = col * s + np.clip(luce - 0.62, 0, 1)[..., None] * 90
    return immagine(col, np.clip(m / 1.8, 0, 1))


def sparsi(seme, quanti, fai, area=0.36):
    """Un pizzico di pezzi piccoli insieme: mais, origano, aglio."""
    n = 300
    g = np.random.default_rng(seme)
    tela = Image.new("RGBA", (n, n))
    messi = []
    for _ in range(quanti):
        for _ in range(80):
            a, d = g.random() * 6.283, np.sqrt(g.random()) * n * area
            x, y = n / 2 + np.cos(a) * d, n / 2 + np.sin(a) * d
            p, spazio = fai(g)
            if all(np.hypot(x - u, y - v) > spazio for u, v in messi):
                messi.append((x, y))
                p = p.rotate(g.random() * 360, Image.BICUBIC, expand=True)
                tela.alpha_composite(p, (max(0, int(x - p.width / 2)), max(0, int(y - p.height / 2))))
                break
    return tela


def chicco(g):
    n = 54
    x, y, d, t = griglia(n, 1.0, g.uniform(1.15, 1.35))
    r = n * 0.42 * (1 - 0.16 * np.clip(-x / (n * 0.42), 0, 1))
    m = r - d
    h = np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1)) * 16
    luce = luce_di(h)
    col = np.array([250, 200, 40]) * np.clip(0.95 + luce * 0.2, 0.62, 1.12)[..., None] + np.clip(luce - 0.5, 0, 1)[..., None] * 110
    return immagine(col, np.clip(m / 1.6, 0, 1)), 40


def foglia(g):
    w, h = int(g.integers(9, 17)), int(g.integers(5, 9))
    c = [(74, 92, 40), (96, 110, 52), (58, 74, 34), (120, 118, 66)][int(g.integers(4))]
    p = Image.new("RGBA", (w * 4, h * 4))
    ImageDraw.Draw(p).ellipse((0, 0, w * 4 - 1, h * 4 - 1), fill=(*c, 255))
    return p.resize((w, h), Image.LANCZOS), 13


def spicchio(g):
    n = 78
    x, y, d, t = griglia(n, 1.0, 1.6)
    r = n * 0.44 * (1 + 0.12 * np.cos(t))
    m = r - d
    h = 9 * (1 - np.exp(-np.clip(m, 0, None) / 4)) + rumore(n, 4, g) * 0.6
    s = np.clip(0.97 + luce_di(h) * 0.08, 0.7, 1.08)[..., None]
    col = (np.array([248, 240, 214]) - np.clip(1 - np.hypot(x / 9, y / 5), 0, 1)[..., None] * np.array([14, 22, 60])) * s
    return immagine(col, np.clip(m / 1.8, 0, 1)), 64


def bucato(seme):
    """Emmental: un pezzo giallo chiaro con i buchi."""
    im = grumo(seme, (250, 226, 142), (238, 206, 112), amp=0.05, ruvido=0.14, spessore=24, bordo=0.1, ultimo=5)
    a = np.asarray(im).astype(float)
    n = a.shape[0]
    y, x = np.mgrid[0:n, 0:n].astype(float)
    for cx, cy, r in ((112, 118, 27), (186, 150, 34), (128, 196, 20), (182, 86, 15), (88, 166, 12)):
        d = np.hypot(x - cx, (y - cy) * 1.12)
        q = np.clip((r - d) / 2, 0, 1)
        lato = np.clip(((x - cx) * 0.5 + (y - cy) * 0.86) / r, -1, 1)
        fondo = np.array([214, 172, 84]) * (0.93 + 0.17 * lato)[..., None]
        a[..., :3] = a[..., :3] * (1 - q[..., None]) + fondo * q[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8"), "RGBA")


# ---------- pezzi che nascono da una foto ----------

def foto(nome):
    return Image.open(os.path.join(ASSETS, "volano", f"{nome}.webp")).convert("RGBA")


def tinta(im, f):
    a = np.asarray(im).astype(float)
    a[..., :3] = np.clip(f(a[..., :3]), 0, 255)
    return Image.fromarray(a.astype("uint8"), "RGBA")


def oliva_nera(c):
    l = c.mean(2, keepdims=True) / 255
    return np.array([44, 30, 38]) * (0.35 + 1.1 * l) + np.clip(l - 0.62, 0, 1) * 330


def champignon(c):
    l = c.mean(2, keepdims=True)
    return l * np.array([1.05, 1.0, 0.93]) * 0.78 + c * 0.22 + 10


def speck(c):
    grasso = np.clip((c[..., 1:2] - 135) / 60, 0, 1)
    return (np.array([150, 40, 42]) * (0.4 + 0.85 * c.mean(2, keepdims=True) / 170)) * (1 - grasso) + (c * np.array([1.0, 0.88, 0.8])) * grasso


def crudo(c):
    grasso = np.clip((c[..., 1:2] - 150) / 60, 0, 1)
    return (c * np.array([1.0, 0.72, 0.72])) * (1 - grasso) + (c * np.array([1.02, 0.95, 0.9])) * grasso


def zola(im):
    """Gorgonzola: il pezzo di grana schiarito, con le venature."""
    a = np.asarray(im).astype(float)
    n = a.shape[0]
    g = np.random.default_rng(12)
    l = a[..., :3].mean(2, keepdims=True)
    c = l * 0.42 + np.array([146, 142, 126])
    v = np.clip(1 - np.abs(rumore(n, 13, g)) * 4.2, 0, 1) * np.clip(rumore(n, 24, g) + 0.55, 0, 1)
    v = np.clip(v * 1.3 + np.clip(rumore(n, 4, g) - 1.9, 0, 1), 0, 1)[..., None] * 0.8
    a[..., :3] = c * (1 - v) + np.array([74, 104, 104]) * v
    return Image.fromarray(np.clip(a, 0, 255).astype("uint8"), "RGBA")


def dalla_foto(riquadro, seme, regola):
    """Ritaglia un pezzo dalla foto degli ingredienti: resta solo ciò che ha il suo colore, attorno al seme."""
    im = Image.open(os.path.join(GENERATE, "ingredienti.png")).convert("RGB").crop(riquadro)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(2))).astype(float)
    m = Image.fromarray((regola(a) * 255).astype("uint8"))
    m = m.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MinFilter(11)).filter(ImageFilter.MaxFilter(11))
    m = m.point(lambda v: 255 if v > 128 else 0)
    ImageDraw.floodfill(m, seme, 77)
    q = Image.fromarray(((np.asarray(m) == 77) * 255).astype("uint8"))
    f = Image.new("L", (q.width + 2, q.height + 2))
    f.paste(q, (1, 1))
    ImageDraw.floodfill(f, (0, 0), 128)
    q = Image.fromarray(((np.asarray(f) != 128) * 255).astype("uint8")).crop((1, 1, q.width + 1, q.height + 1))
    q = q.filter(ImageFilter.GaussianBlur(5)).point(lambda v: 255 if v > 140 else 0).filter(ImageFilter.GaussianBlur(1.5))
    im = im.convert("RGBA")
    im.putalpha(q)
    return im.crop(q.getbbox())


def salva(nome, im):
    im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox())
    lato = max(im.size)
    q = Image.new("RGBA", (lato, lato))
    q.paste(im, ((lato - im.width) // 2, (lato - im.height) // 2))
    q.resize((LATO, LATO), Image.LANCZOS).save(os.path.join(OUT, f"{nome}.webp"), quality=82, method=6)


def rosso(a):
    return (a[..., 0] > a[..., 1] * 1.75) & (a[..., 0] > 70) & (a[..., 2] < 92)


def crema(a):
    return ((a[..., 0] - a[..., 2]) / (a.sum(2) + 1) > 0.045) & (a.mean(2) > 118) & (a[..., 1] < a[..., 0] * 1.0)


def main():
    os.makedirs(OUT, exist_ok=True)
    lavori = {
        "salsa": lambda: base("salsa", (206, 48, 20), (142, 18, 8), 3),
        "salsa-zucca": lambda: base("salsa-zucca", (240, 150, 36), (204, 104, 14), 5),
        "olio": lambda: base("olio", (240, 196, 84), (206, 146, 30), 7, 0.84, 0.4),
        **{f"mozzarella-{i + 1}": lambda i=i: salva(f"mozzarella-{i + 1}", grumo(40 + i, (254, 249, 236), (249, 240, 218), amp=0.13, schiaccia=(1.15, 1.6, 1.3, 1.45)[i], ruvido=0.42, ultimo=8, spessore=34, bordo=0.24)) for i in range(4)},
        "cotto": lambda: salva("cotto", grumo(61, (246, 178, 172), (232, 148, 146), amp=0.09, schiaccia=1.15, ruvido=1.0, spessore=20, macchie=((250, 214, 204), 1.0, 5))),
        "tonno": lambda: salva("tonno", grumo(72, (226, 178, 150), (186, 128, 104), amp=0.11, schiaccia=1.3, ruvido=0.9, fibre=2.6, spessore=30)),
        "salsiccia": lambda: salva("salsiccia", grumo(83, (208, 116, 96), (156, 70, 58), amp=0.10, schiaccia=1.1, ruvido=1.9, spessore=44, bordo=0.26, macchie=((238, 200, 178), 1.0, 4))),
        "wurstel": lambda: salva("wurstel", fetta(4, (232, 142, 116), (240, 164, 138), (188, 84, 58), 7)),
        "zucchina": lambda: salva("zucchina", fetta(6, (214, 224, 150), (232, 234, 184), (52, 92, 34), 11, ((248, 246, 214), 14))),
        "melanzana": lambda: salva("melanzana", fetta(9, (226, 214, 176), (238, 228, 196), (52, 24, 52), 9, ((186, 158, 104), 20))),
        "cipolla": lambda: salva("cipolla", arco(14, (250, 240, 246), (206, 160, 190), 0.36, 0.042, -np.pi, np.pi)),
        "peperone": lambda: salva("peperone", arco(15, (226, 44, 24), (164, 16, 12), 0.40, 0.085, -1.15, 1.15, 0.35, (244, 128, 74))),
        "acciuga": lambda: salva("acciuga", arco(16, (182, 118, 92), (112, 62, 50), 0.62, 0.066, -0.62, 0.62, 0.5, None, 0.6)),
        "carciofo": lambda: salva("carciofo", grumo(19, (206, 200, 128), (150, 152, 78), amp=0.12, schiaccia=1.4, ruvido=1.1, fibre=3.4, spessore=30, macchie=((112, 92, 92), 1.2, 7))),
        "mais": lambda: salva("mais", sparsi(21, 9, chicco, 0.33)),
        "origano": lambda: salva("origano", sparsi(22, 26, foglia, 0.42)),
        "aglio": lambda: salva("aglio", sparsi(23, 4, spicchio, 0.32)),
        "emmental": lambda: salva("emmental", bucato(25)),
        "gorgonzola": lambda: salva("gorgonzola", zola(foto("grana"))),
        "oliva-nera": lambda: salva("oliva-nera", tinta(foto("oliva"), oliva_nera)),
        "champignon": lambda: salva("champignon", tinta(foto("porcino"), champignon)),
        "speck": lambda: salva("speck", tinta(foto("pancetta"), speck)),
        "crudo": lambda: salva("crudo", tinta(foto("pancetta"), crudo)),
        "nduja": lambda: salva("nduja", dalla_foto((1095, 166, 1511, 582), (213, 203), rosso)),
        "scamorza": lambda: salva("scamorza", dalla_foto((270, 1040, 690, 1440), (120, 230), crema)),
    }
    veri = {n for foglio, nomi in CONDIMENTI.items() if trova(foglio) for n in nomi}
    scelti = sys.argv[1:] or [n for n in lavori if n not in veri]
    # quattro alla volta: le sfocature di Pillow girano davvero in parallelo
    with ThreadPoolExecutor(4) as gruppo:
        list(gruppo.map(lambda n: lavori[n](), scelti))
    print("ok:", len(scelti), "immagini")


if __name__ == "__main__":
    main()
