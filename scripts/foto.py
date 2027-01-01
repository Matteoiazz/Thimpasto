"""
Foto generate -> foto pronte per il sito.

Metti i file in _source/generate/ con il nome indicato in FOTO-DA-GENERARE.md
(per esempio thimpasto.png), poi:

    python scripts/foto.py
    npm run build

Con uno o più nomi lavora solo quelli: python scripts/foto.py volano tavolo

Le pizze vengono scontornate dallo sfondo grigio, centrate e salvate in
src/assets/pizze/. Impasto, ingredienti e forno sono le fotine dentro la frase della
home: vengono tagliate a striscia, prendendo il centro. "volano" è un foglio solo con
nove ingredienti, tre per riga: lo script li separa. I disegni vanno nelle tre schede.
"""
import os
import site
import sys
from concurrent.futures import ProcessPoolExecutor

sys.path.append(site.getusersitepackages())
import numpy as np  # noqa: E402
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "_source", "generate")
ASSETS = os.path.join(ROOT, "src", "assets")
OUT = os.path.join(ASSETS, "pizze")
# le quattro della home più tutte le altre del menu, che servono alla roulette
PIZZE = ("thimpasto", "primavera", "valentina", "zuccosa",
         "margherita", "marinara", "acciughe", "cardinale", "nonna-elvira", "salame", "mattia", "2-0",
         "carletto", "capricciosa", "callipo", "siciliana", "thimoty", "reginella", "focaccia", "girasole",
         "patate", "bro", "cece", "4-formaggi", "marano", "renee", "vegetariana", "botte-donato", "spensierata")
# molte sono nate dalla stessa crosta, con la bruciatura nello stesso punto: ognuna è girata
# di un tanto diverso, così nella roulette non si nota
GIRA = {"thimpasto": 150, "marinara": 200, "acciughe": 75, "cardinale": 290, "nonna-elvira": 130, "salame": 235,
        "mattia": 40, "2-0": 165, "carletto": 260, "capricciosa": 110, "callipo": 325, "siciliana": 215, "thimoty": 95,
        "girasole": 180, "patate": 55, "bro": 250, "cece": 140, "4-formaggi": 300, "renee": 20, "vegetariana": 205,
        "botte-donato": 120, "spensierata": 275, "focaccia": 60, "marano": 230}
# sotto queste è rimasto un filo di piatto, grigio perché sta in ombra
PIATTO = ("bro", "girasole", "reginella", "spensierata")
SCENE = ("impasto", "ingredienti", "forno")
# la fotina è larga quanto un pollice: qui si stringe su pochi pezzi riconoscibili (sinistra, alto, destra, basso)
STRINGI = {"ingredienti": (0.25, 0.23, 0.73, 0.52)}
DISEGNI = ("tavolo", "asporto", "domicilio")
# nell'ordine del foglio: da sinistra a destra, dall'alto in basso
VOLANO = ("zucca", "porcino", "grana", "pomodorino", "rucola", "salame", "oliva", "patata", "pancetta")
# i due fogli per la roulette del menu, sempre tre per riga: finché mancano, i pezzi li disegna condimenti.py
CONDIMENTI = {
    "condimenti1": ("cotto", "salsiccia", "speck", "crudo", "tonno", "acciuga", "wurstel", "zucchina", "melanzana"),
    "condimenti2": ("peperone", "carciofo", "champignon", "oliva-nera", "cipolla", "gorgonzola", "emmental", "mais", "aglio"),
}
EXT = (".png", ".jpg", ".jpeg", ".webp")


def trova(nome):
    for e in EXT:
        p = os.path.join(SRC, nome + e)
        if os.path.exists(p):
            return p
    return None


def sagoma(im, piatto=False):
    """Maschera della pizza. La crosta ha grana, mentre sfondo e ombra sono lisci:
    il colore da solo non basta, perché sotto la crosta l'ombra prende una tinta calda."""
    s = 1024 / max(im.size)
    k = im.convert("RGB").resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    a = np.asarray(k.filter(ImageFilter.GaussianBlur(1.5))).astype(float)
    bordo = np.concatenate([a[:8].reshape(-1, 3), a[-8:].reshape(-1, 3), a[:, :8].reshape(-1, 3), a[:, -8:].reshape(-1, 3)])
    fondo = np.median(bordo, 0)
    croma = np.abs(a / (a.sum(2, keepdims=True) + 1e-6) - fondo / fondo.sum()).sum(2)
    g = k.convert("L")
    scarto = np.abs(np.asarray(g).astype(float) - np.asarray(g.filter(ImageFilter.GaussianBlur(2))).astype(float))
    grana = np.asarray(Image.fromarray(np.clip(scarto * 20, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(3))).astype(float) / 20
    m = Image.fromarray((((grana > 2.4) | (croma > 0.45)) * 255).astype("uint8"))
    m = m.filter(ImageFilter.MaxFilter(11)).filter(ImageFilter.MinFilter(11))
    m = m.filter(ImageFilter.MinFilter(11)).filter(ImageFilter.MaxFilter(11))
    # riempi i buchi (mozzarella) e tieni solo il pezzo centrale: in piccolo, perché riempire è lento
    p = ImageOps.expand(m.resize((m.width // 4, m.height // 4), Image.BOX).point(lambda v: 255 if v > 128 else 0), 2, 0)
    ImageDraw.floodfill(p, (0, 0), 128)
    pieno = np.asarray(p) != 128
    ys, xs = np.nonzero(pieno)
    if not len(xs):
        return None
    c = (int(np.median(xs)), int(np.median(ys)))
    q = Image.fromarray((pieno * 255).astype("uint8")).copy()
    if q.getpixel(c) != 255:
        return None
    ImageDraw.floodfill(q, c, 77)
    q = Image.fromarray(((np.asarray(q) == 77) * 255).astype("uint8")).crop((2, 2, q.width - 2, q.height - 2))
    dentro = np.asarray(q.filter(ImageFilter.MinFilter(5)).resize(m.size, Image.NEAREST)) > 0
    vicino = np.asarray(q.filter(ImageFilter.MaxFilter(5)).resize(m.size, Image.NEAREST)) > 0
    # il bordo preciso lo dà la maschera grande, l'interno quella piccola
    q = Image.fromarray((((np.asarray(m) > 0) & vicino | dentro) * 255).astype("uint8"))
    # la grana sborda di qualche punto oltre la crosta: rientriamo di altrettanto e ammorbidiamo
    q = q.filter(ImageFilter.GaussianBlur(4)).point(lambda v: 255 if v > 128 else 0)
    q = np.asarray(q.filter(ImageFilter.MinFilter(9))) > 0
    # attorno a bruciature e foglie resta un filo di sfondo: si sbuccia il bordo finché ha quel colore
    n = np.asarray(k.filter(ImageFilter.GaussianBlur(0.7))).astype(float)
    tinta, luce = np.abs(n / (n.sum(2, keepdims=True) + 1e-6) - fondo / fondo.sum()).sum(2), n.mean(2)
    grigio = (tinta < 0.04) & (luce > 90)
    if piatto:
        grigio |= ((tinta < 0.15) & (luce > 62) & (luce < 100)) | ((tinta < 0.125) & (luce > 55) & (luce < 130))
    for _ in range(24):
        fuori = np.pad(~q, 1, constant_values=True)
        orlo = q & (fuori[:-2, 1:-1] | fuori[2:, 1:-1] | fuori[1:-1, :-2] | fuori[1:-1, 2:])
        via = orlo & grigio
        if not via.any():
            break
        q = q & ~via
    q = Image.fromarray((q * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(2)).point(lambda v: 255 if v > 150 else 0)
    q = q.filter(ImageFilter.GaussianBlur(1.2)).resize(im.size, Image.BICUBIC)
    return q.point(lambda v: max(0, min(255, int((v - 96) * 4))))


def pizza(nome, path):
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGBA")
    alfa = im.getchannel("A")
    if alfa.getextrema()[0] > 250:
        alfa = sagoma(im, nome in PIATTO)
        if alfa is None:
            return "non riesco a separarla dallo sfondo: serve uno sfondo grigio uniforme"
    box = alfa.point(lambda v: 255 if v > 40 else 0).getbbox()
    w, h = box[2] - box[0], box[3] - box[1]
    if min(box[0], box[1], im.width - box[2], im.height - box[3]) <= 2:
        return "è tagliata dal bordo: rigenerala tutta dentro l'inquadratura"
    if w * h < im.width * im.height * 0.15:
        return "il ritaglio è troppo piccolo: controlla lo sfondo"
    im.putalpha(alfa)
    im = im.crop(box)
    if nome in GIRA:
        im = im.rotate(GIRA[nome], Image.BICUBIC, expand=True)
        im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox())
        w, h = im.size
    lato = round(max(w, h) * 1.02)
    q = Image.new("RGBA", (lato, lato))
    q.paste(im, ((lato - w) // 2, (lato - h) // 2))
    for s in (960, 480):
        q.resize((s, s), Image.LANCZOS).save(os.path.join(OUT, f"{nome}-{s}.webp"), quality=84, method=6)
    # la miniatura accanto al nome, nel menu da telefono
    q.resize((280, 280), Image.LANCZOS).save(os.path.join(OUT, f"{nome}-280.webp"), quality=74, method=6)
    note = []
    if not 0.93 < w / h < 1.07:
        note.append("non è proprio dall'alto (ovale)")
    if lato < 960:
        note.append(f"piccola, {lato}px: meglio almeno 1200")
    return "ok" + (": attenzione, " + "; ".join(note) if note else "")


def ruota(path):
    """L'impasto steso, scontornato: è il disco che gira nella roulette del menu.
    Il banco è acciaio grigio e l'impasto tende al giallo, l'ombra sotto è scura. Il bordo si
    cerca a raggiera, dal centro verso fuori: una sagoma tonda non può avere morsi."""
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    s = 1024 / max(im.size)
    k = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS).filter(ImageFilter.GaussianBlur(2))
    a = np.asarray(k).astype(float)
    tinta = (a[..., 0] - a[..., 2]) / (a.sum(2) + 1e-6)
    luce = a.mean(2)
    dentro = (tinta > 0.028) & (luce > 104)
    ys, xs = np.nonzero((tinta > 0.05) & (luce > 104))
    cx, cy = (np.percentile(xs, 1) + np.percentile(xs, 99)) / 2, (np.percentile(ys, 1) + np.percentile(ys, 99)) / 2
    n = 720
    ang = np.arange(n) * 2 * np.pi / n
    passi = np.arange(int(min(k.size) * 0.3), int(min(k.size) * 0.5))
    raggio = np.zeros(n)
    for i, t in enumerate(ang):
        x = np.clip(np.round(cx + passi * np.cos(t)).astype(int), 0, k.width - 1)
        y = np.clip(np.round(cy + passi * np.sin(t)).astype(int), 0, k.height - 1)
        fila = np.convolve(dentro[y, x], np.ones(9) / 9, "same") > 0.55
        fuori = np.nonzero(~fila)[0]
        raggio[i] = passi[fuori[0]] if len(fuori) else passi[-1]
    giro = lambda r, h, f: f(np.stack([np.roll(r, d) for d in range(-h, h + 1)]), axis=0)  # noqa: E731
    raggio = giro(giro(raggio, 26, np.max), 26, np.min)  # chiude i morsi
    raggio = giro(giro(raggio, 6, np.median), 5, np.mean) - 2.5
    pti = [((cx + r * np.cos(t)) / s, (cy + r * np.sin(t)) / s) for r, t in zip(raggio, ang)]
    alfa = Image.new("L", im.size)
    ImageDraw.Draw(alfa).polygon(pti, fill=255)
    alfa = alfa.filter(ImageFilter.GaussianBlur(2))
    x0, y0, x1, y1 = alfa.point(lambda v: 255 if v > 40 else 0).getbbox()
    im.putalpha(alfa)
    im = im.crop((x0, y0, x1, y1))
    lato = round(max(im.size) * 1.02)
    t = Image.new("RGBA", (lato, lato))
    t.paste(im, ((lato - im.width) // 2, (lato - im.height) // 2))
    for m in (960, 480, 144):
        t.resize((m, m), Image.LANCZOS).save(os.path.join(OUT, f"ruota-{m}.webp"), quality=80, method=6)
    return f"ok, {im.width}x{im.height}"


def banco(path):
    """Le tre pizze nel cartone accanto a «Chiamale per nome»: un filo di calore e due misure."""
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    im = ImageOps.fit(im, (1440, 1920), Image.LANCZOS)
    r, g, b = im.split()
    im = Image.merge("RGB", (r.point(lambda v: min(255, round(v * 1.035))), g, b.point(lambda v: round(v * 0.94))))
    for s in (1440, 960, 480):
        im.resize((s, s * 4 // 3), Image.LANCZOS).save(os.path.join(OUT, f"banco-{s}.webp"), quality=80, method=6)
    return "ok"


def scena(nome, path):
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    if nome in STRINGI:
        x0, y0, x1, y1 = STRINGI[nome]
        im = im.crop((round(im.width * x0), round(im.height * y0), round(im.width * x1), round(im.height * y1)))
    ImageOps.fit(im, (800, 320), Image.LANCZOS).save(os.path.join(OUT, f"pillola-{nome}.webp"), quality=82, method=6)
    return "ok"


def disegno(nome, path):
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    ImageOps.fit(im, (800, 640), Image.LANCZOS).save(os.path.join(ASSETS, "scene", f"{nome}.webp"), quality=86, method=6)
    return "ok"


def volano(path, nomi=VOLANO, cartella="volano", misura=320):
    """Un foglio, nove ingredienti: ogni pezzo va alla casella in cui cade il suo centro."""
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    s = 1024 / max(im.size)
    k = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    a = np.asarray(k.filter(ImageFilter.GaussianBlur(1))).astype(float)
    # lo sfondo sfuma da un angolo all'altro: lo stimiamo punto per punto dalle strisce vuote fra le caselle
    alto, largo = a.shape[:2]
    yy, xx = np.mgrid[0:alto, 0:largo]
    yy, xx = yy / alto, xx / largo
    vuoto = np.zeros((alto, largo), bool)
    for t in (0, 1):
        vuoto |= (np.abs(yy - t) < 0.02) | (np.abs(xx - t) < 0.02)
    base = np.stack([np.ones_like(xx), xx, yy, xx * yy, xx**2, yy**2], 2)
    coeff = np.linalg.lstsq(base[vuoto], a[vuoto], rcond=None)[0]
    fondo = base @ coeff
    croma = np.abs(a / (a.sum(2, keepdims=True) + 1e-6) - fondo / fondo.sum(2, keepdims=True)).sum(2)
    luce = a.mean(2) - fondo.mean(2)
    g = k.convert("L")
    scarto = np.abs(np.asarray(g).astype(float) - np.asarray(g.filter(ImageFilter.GaussianBlur(2))).astype(float))
    grana = np.asarray(Image.fromarray(np.clip(scarto * 20, 0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(2))).astype(float) / 20
    # il pezzo è colorato, oppure ha grana, oppure è più chiaro dello sfondo; l'ombra non è niente di tutto questo
    m = Image.fromarray((((croma > 0.17) | (grana > 2.4) | (luce > 16)) * 255).astype("uint8"))
    m = m.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    # riempire e contare i pezzi in piccolo: a grandezza piena è lento
    p = ImageOps.expand(m.resize((m.width // 4, m.height // 4), Image.BOX).point(lambda v: 255 if v > 110 else 0), 2, 0)
    ImageDraw.floodfill(p, (0, 0), 128)
    resto = Image.fromarray(((np.asarray(p) != 128) * 255).astype("uint8")).crop((2, 2, p.width - 2, p.height - 2)).copy()
    caselle = {}
    while True:
        arr = np.asarray(resto)
        ys, xs = np.nonzero(arr == 255)
        if not len(xs):
            break
        ImageDraw.floodfill(resto, (int(xs[0]), int(ys[0])), 77)
        arr = np.asarray(resto)
        pezzo = arr == 77
        resto = Image.fromarray(np.where(pezzo, 0, arr).astype("uint8")).copy()
        if pezzo.sum() < 40:
            continue
        y, x = np.argwhere(pezzo).mean(0)
        n = min(2, int(y / resto.height * 3)) * 3 + min(2, int(x / resto.width * 3))
        caselle.setdefault(n, []).append(pezzo)
    dest = os.path.join(ASSETS, cartella)
    os.makedirs(dest, exist_ok=True)
    sfondo = (croma < 0.075) & (luce < 8) & (luce > -110)
    vuote = []
    for n, nome in enumerate(nomi):
        if n not in caselle:
            vuote.append(nome)
            continue
        # le briciole e i segni piccoli accanto al pezzo non contano
        grande = max(z.sum() for z in caselle[n])
        tutto = np.any([z for z in caselle[n] if z.sum() > grande * 0.15], axis=0)
        t = Image.fromarray((tutto * 255).astype("uint8"))
        vicino = np.asarray(t.filter(ImageFilter.MaxFilter(5)).resize(m.size, Image.NEAREST)) > 0
        cuore = np.asarray(t.filter(ImageFilter.MinFilter(9)).resize(m.size, Image.NEAREST)) > 0
        if np.median(croma[cuore]) > 0.3:
            q = croma > 0.2  # oliva, pomodoro, zucca: basta il colore
        else:
            q = (croma > 0.1) | (luce > 7) | (grana > 3)  # grana, porcino, pancetta: chiari e ruvidi
        q = Image.fromarray(((q & vicino) * 255).astype("uint8"))
        q = q.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
        # chiudi i riflessi rimasti bucati all'interno
        p = ImageOps.expand(q.resize((q.width // 4, q.height // 4), Image.BOX).point(lambda v: 255 if v > 128 else 0), 2, 0)
        ImageDraw.floodfill(p, (0, 0), 128)
        p = Image.fromarray(((np.asarray(p) != 128) * 255).astype("uint8")).crop((2, 2, p.width - 2, p.height - 2))
        q = (np.asarray(q) > 0) | (np.asarray(p.filter(ImageFilter.MinFilter(3)).resize(m.size, Image.NEAREST)) > 0)
        # ultimo filo di sfondo attorno al pezzo: pochi giri, così non si mangia niente
        for _ in range(8):
            fuori = np.pad(~q, 1, constant_values=True)
            q = q & ~(sfondo & (fuori[:-2, 1:-1] | fuori[2:, 1:-1] | fuori[1:-1, :-2] | fuori[1:-1, 2:]))
        al = Image.fromarray((q * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(2)).point(lambda v: 255 if v > 150 else 0)
        al = al.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
        x0, y0, x1, y1 = al.point(lambda v: 255 if v > 20 else 0).getbbox()
        box = tuple(round(v / s) for v in (x0, y0, x1, y1))
        t = im.crop(box).convert("RGBA")
        t.putalpha(al.crop((x0, y0, x1, y1)).resize(t.size, Image.BICUBIC).point(lambda v: max(0, min(255, int((v - 96) * 4)))))
        lato = max(t.size)
        q = Image.new("RGBA", (lato, lato))
        q.paste(t, ((lato - t.width) // 2, (lato - t.height) // 2))
        q.resize((misura, misura), Image.LANCZOS).save(os.path.join(dest, f"{nome}.webp"), quality=84, method=4)
    return "non trovo: " + ", ".join(vuote) if vuote else "ok, nove ingredienti"


# il cartone aperto in basso nella foto del banco: gli angoli, in millesimi della larghezza della foto
CARTONE = ((159, 535), (194, 533), (230, 560), (232, 576), (725, 572), (727, 554), (761, 539), (789, 542),
           (983, 1120), (982, 1153), (946, 1199), (61, 1222), (32, 1178), (35, 1135), (55, 1000), (86, 860), (118, 715))


def frase():
    """Le quattro figure dentro la frase della home. Sono piccole, quindi ognuna è un oggetto
    intero e scontornato: il disco d'impasto, tre ingredienti, la pizza cotta, il cartone."""
    apri = lambda *p: Image.open(os.path.join(ASSETS, *p)).convert("RGBA")  # noqa: E731
    salva = lambda im, n: im.save(os.path.join(OUT, f"frase-{n}.webp"), quality=82, method=6)  # noqa: E731
    lato = 300
    # sullo sfondo farina l'impasto sparirebbe: un filo più scuro e più inciso
    t = apri("pizze", "ruota-960.webp").resize((lato, lato), Image.LANCZOS)
    alfa = t.getchannel("A")
    t = ImageEnhance.Brightness(ImageEnhance.Contrast(t.convert("RGB")).enhance(1.3)).enhance(0.92)
    t.putalpha(alfa)
    salva(t, "impasto")
    salva(apri("pizze", "margherita-960.webp").resize((lato, lato), Image.LANCZOS), "forno")

    t = Image.new("RGBA", (540, lato))
    # (ingrediente, lato, giro, centro): il porcino sta davanti
    for nome, m, giro, x, y in (("rucola", 218, 20, 404, 146), ("pomodorino", 218, -12, 116, 172), ("porcino", 250, 8, 258, 150)):
        p = apri("volano", f"{nome}.webp").rotate(giro, Image.BICUBIC, expand=True)
        k = m / 320
        p = p.resize((round(p.width * k), round(p.height * k)), Image.LANCZOS)
        ombra = Image.new("RGBA", t.size)
        ombra.paste((36, 17, 10, 90), (round(x - p.width / 2), round(y - p.height / 2 + 7)), p.getchannel("A"))
        t = Image.alpha_composite(t, ombra.filter(ImageFilter.GaussianBlur(6)))
        sopra = Image.new("RGBA", t.size)
        sopra.paste(p, (round(x - p.width / 2), round(y - p.height / 2)), p)
        t = Image.alpha_composite(t, sopra)
    salva(t.crop(t.getbbox()), "ingredienti")

    path = trova("banco")
    if not path:
        return "manca la foto del banco per il cartone"
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    k = im.width / 1000
    alfa = Image.new("L", im.size)
    ImageDraw.Draw(alfa).polygon([(x * k, y * k) for x, y in CARTONE], fill=255)
    im.putalpha(alfa.filter(ImageFilter.GaussianBlur(1.5)))
    im = im.crop(alfa.getbbox())
    salva(im.resize((round(im.width * lato / im.height), lato), Image.LANCZOS), "cartone")
    return "ok"


def main():
    solo = set(sys.argv[1:])
    scelto = lambda n: not solo or n in solo  # noqa: E731
    errori = 0
    trovate = {n: trova(n) for n in (*PIZZE, *SCENE) if scelto(n)}
    with ProcessPoolExecutor(4) as squadra:
        lavori = {n: squadra.submit(scena if n in SCENE else pizza, n, p) for n, p in trovate.items() if p}
        for nome in trovate:
            esito = lavori[nome].result() if nome in lavori else "manca ancora"
            errori += nome in lavori and not esito.startswith("ok")
            print(f"{nome:12} {esito}")
    for nome in filter(scelto, DISEGNI):
        p = trova(nome)
        print(f"{nome:12} {disegno(nome, p) if p else 'manca ancora'}")
    if scelto("banco"):
        p = trova("banco")
        print(f"{'banco':12} {banco(p) if p else 'manca ancora'}")
    if scelto("ruota"):
        p = trova("impasto")
        esito = ruota(p) if p else "manca ancora"
        errori += bool(p) and not esito.startswith("ok")
        print(f"{'ruota':12} {esito}")
    if scelto("frase"):
        esito = frase()
        errori += not esito.startswith("ok")
        print(f"{'frase':12} {esito}")
    if scelto("volano"):
        p = trova("volano")
        esito = volano(p) if p else "manca ancora"
        errori += bool(p) and not esito.startswith("ok")
        print(f"{'volano':12} {esito}")
    for foglio, nomi in CONDIMENTI.items():
        if scelto(foglio):
            p = trova(foglio)
            esito = volano(p, nomi, "condimenti", 240) if p else "manca ancora"
            errori += bool(p) and not esito.startswith("ok")
            print(f"{foglio:12} {esito}")
    sys.exit(1 if errori else 0)


if __name__ == "__main__":
    main()
