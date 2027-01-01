# Thimpasto

Sito della pizzeria Thimpasto di Casole Bruzio (CS): home e menu.

HTML, CSS e un po' di JavaScript, senza framework. Nessun cookie, nessun servizio esterno: font e immagini sono nel sito. La scelta delle pizze e il menu funzionano anche senza JavaScript.

## Provarlo

Serve Node.js 20 o più recente.

```powershell
npm install
```

```powershell
npm run dev
```

Il sito è su http://localhost:4173.

## Cambiare prezzi, pizze e orari

Tutti i contenuti stanno in `data/thimpasto.json`.

- **Prezzi:** si scrivono con il punto (`5.5` diventa 5,50 €). `"maxi": null` se manca il formato grande.
- **Data del listino:** `menu.updated`.
- **Orari:** `business.hours`, da 0 (domenica) a 6 (sabato). I giorni senza domicilio sono in `business.delivery.noDeliveryDays`.
- **Festivi e ferie:** `business.special`. Per chiudere: `{ "from": "2027-08-10", "to": "2027-08-20", "closed": true }`. Per un orario diverso: `{ "from": "2027-12-24", "open": "18:00", "close": "21:00" }`. Valgono per "Aperto" e "Chiuso", per la riga di oggi e per Google.
- **Home:** alla voce `home` ci sono le quattro pizze dell'apertura, gli ingredienti che volano, la frase, le tre schede e l'elenco dei nomi.

Salvi, fai commit e push: Vercel ricostruisce il sito da solo.

## Com'è fatto

```
data/thimpasto.json   contenuti
src/index.html        home          src/home.css
src/menu.html         menu          src/styles.css + src/menu.css
src/marchio.css       colori e caratteri comuni
src/main.js           orari, ricerca nel menu, promemoria dell'ordine
scripts/build.mjs     genera dist/
scripts/foto.py       ritaglia le foto e i disegni
scripts/condimenti.py prepara gli ingredienti che cadono sull'impasto nella roulette del menu
scripts/qr.mjs        QR e segnaposto per i tavoli
```

## Pubblicazione

Vercel legge `vercel.json`: comando `npm run build`, cartella `dist`.

Finché in `data/thimpasto.json` mancano il dominio confermato (`site.confirmed`) o la partita IVA (`business.vat`), il sito si può vedere e condividere ma chiede ai motori di ricerca di non indicizzarlo. Quando ci sono entrambi, si apre da solo a Google. `npm run release` controlla che non manchi niente.

I QR dei tavoli si generano solo con il dominio definitivo. Aprono `/menu/?tavolo`: al posto di "Chiama" c'è la comanda grande da mostrare a chi serve.

```powershell
npm run qr
```

## Anteprima del link

È l'immagine che appare quando si condivide il sito. Si disegna in `_source/anteprima.html`: dopo `npm run build`, fotografala con Chrome a 1200 × 630 e salvala in `src/assets/img/og-thimpasto.jpg`.

## Crediti

Font Shrikhand e Archivo, licenza SIL OFL. Icone Lucide, licenza ISC. Nome, logo e immagini appartengono alla pizzeria e non sono riutilizzabili.
