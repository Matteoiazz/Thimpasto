// QR per i tavoli: genera il codice e i segnaposto da stampare (A4 con 4 cartoncini A6).
// Il QR apre /menu/?tavolo: il menu, con la comanda da mostrare a chi serve al posto di "Chiama".
// Uso:  npm run qr                                 -> usa site.url di data/thimpasto.json + "/menu/?tavolo"
//       npm run qr -- --url https://.../menu/?tavolo  -> indirizzo esplicito (usa il dominio definitivo!)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import QRCode from 'qrcode';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'print');
const data = JSON.parse(readFileSync(join(ROOT, 'data', 'thimpasto.json'), 'utf8'));
const { site, business } = data;

const argUrl = (() => {
  const i = process.argv.indexOf('--url');
  return i > -1 ? process.argv[i + 1] : null;
})();
const url = argUrl || `${site.url.replace(/\/$/, '')}/menu/?tavolo`;
const shown = url.replace(/^https?:\/\//, '').replace(/\?.*$/, '').replace(/\/$/, '');
const draft = !argUrl && !site.confirmed;

// Matrice del QR -> un solo path SVG, moduli quadrati e nitidi, 4 moduli di margine.
const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
const n = qr.modules.size;
const quiet = 4;
const total = n + quiet * 2;
let d = '';
for (let y = 0; y < n; y += 1) {
  for (let x = 0; x < n; x += 1) {
    if (qr.modules.get(y, x)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  }
}
const qrSvg = (cls = '') => `<svg ${cls ? `class="${cls}" ` : ''}xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="Codice QR del menu: ${url}"><rect width="${total}" height="${total}" fill="#fff"/><path fill="#1f1b17" d="${d}"/></svg>`;

const card = () => `
    <article class="card">${draft ? `
      <p class="draft">BOZZA · dominio da confermare (${shown.split('/')[0]}) · non stampare</p>` : ''}
      <p class="mark"><span class="th">Th</span><span class="imp">impasto</span></p>
      <p class="line">Pizzeria · forno a legna</p>
      <h1>Il menu è qui.</h1>
      ${qrSvg('qr')}
      <p class="how">Inquadra il codice con la fotocamera del telefono.</p>
      <p class="url">${shown}</p>
      <p class="foot">Asporto · domicilio gratuito, escluso il sabato<br><strong>${business.phoneDisplay}</strong></p>
    </article>`;

const html = `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<title>Thimpasto · segnaposto QR per i tavoli</title>
<style>
  @font-face { font-family: "Archivo"; src: url("../src/assets/fonts/archivo-var.woff2") format("woff2"); font-weight: 100 900; font-stretch: 62% 125%; }
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; margin: 0; }
  html { background: #fff; color: #1f1b17; font-family: "Archivo", Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sheet { display: grid; grid-template-columns: 105mm 105mm; grid-template-rows: 148.5mm 148.5mm; width: 210mm; height: 297mm; }
  .card { position: relative; display: flex; flex-direction: column; align-items: center; padding: 11mm 10mm 9mm; text-align: center; outline: 0.2mm dashed #c9c2b8; outline-offset: -0.1mm; }
  .mark { font-size: 17mm; font-weight: 900; font-stretch: 62%; line-height: 0.86; text-transform: uppercase; letter-spacing: -0.005em; }
  .th { color: #b3221c; } .imp { color: #1e5e36; }
  .line { margin-top: 2.4mm; font-size: 2.9mm; font-weight: 620; font-stretch: 125%; letter-spacing: 0.12em; text-transform: uppercase; }
  h1 { margin-top: 7mm; font-size: 8mm; font-weight: 860; font-stretch: 70%; line-height: 1; text-transform: uppercase; }
  .qr { width: 47mm; height: 47mm; margin-top: 4mm; }
  .how { margin-top: 2mm; max-width: 62mm; font-size: 3.5mm; line-height: 1.3; text-wrap: balance; }
  .url { margin-top: 1.5mm; font-size: 3mm; font-weight: 600; color: #5a5047; }
  .foot { margin-top: auto; padding-top: 3mm; width: 100%; border-top: 0.3mm solid #1f1b17; font-size: 3mm; line-height: 1.4; }
  .foot strong { font-size: 4.4mm; font-weight: 800; letter-spacing: 0.01em; }
  .draft { position: absolute; top: 3.2mm; left: 0; right: 0; font-size: 2.6mm; font-weight: 700; letter-spacing: 0.06em; color: #b3221c; }
</style>
</head>
<body>
  <main class="sheet">${card()}${card()}${card()}${card()}
  </main>
</body>
</html>
`;

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'qr-menu.svg'), qrSvg());
writeFileSync(join(OUT, 'segnaposto-tavoli.html'), html);
console.log(`QR -> ${url}  (versione ${qr.version}, ${n}x${n} moduli)`);
console.log('Scritti: print/qr-menu.svg, print/segnaposto-tavoli.html');

// PDF pronto da stampare, se sul computer c'è Chrome o Edge.
const browsers = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const browser = browsers.find((b) => existsSync(b));
if (browser) {
  const pdf = join(OUT, 'segnaposto-tavoli.pdf');
  try {
    execFileSync(browser, [
      '--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--hide-scrollbars',
      `--print-to-pdf=${pdf}`, pathToFileURL(join(OUT, 'segnaposto-tavoli.html')).href,
    ], { stdio: 'ignore', timeout: 60000 });
    console.log('Scritto:  print/segnaposto-tavoli.pdf (A4, 4 segnaposto da ritagliare)');
  } catch (e) {
    console.log('PDF non generato: apri print/segnaposto-tavoli.html e stampa (A4, margini nessuno).');
  }
}
if (draft) {
  console.log(`\nATTENZIONE: il QR usa ${url}, dominio NON confermato: i segnaposto riportano "BOZZA".\nPrima di stampare, rigenera con il dominio definitivo:\n  npm run qr -- --url https://dominio-definitivo.it/menu/?tavolo`);
}
