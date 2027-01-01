// Build del sito Thimpasto: data/thimpasto.json + src/ -> dist/
// Uso: npm run build
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const DIST = join(ROOT, 'dist');
const data = JSON.parse(readFileSync(join(ROOT, 'data', 'thimpasto.json'), 'utf8'));
const { site, business, menu, story } = data;

// Su Vercel, finché il dominio non è confermato, l'indirizzo del sito è quello che assegna Vercel:
// così l'anteprima del link e i collegamenti funzionano subito.
const SU_VERCEL = Boolean(process.env.VERCEL);
if (!site.confirmed && process.env.VERCEL_PROJECT_PRODUCTION_URL) site.url = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;

const DAYS = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const SCHEMA_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MEAT_FISH = ['cotto', 'pancetta', 'salame', 'wurstel', 'salsiccia fresca', 'speck', 'crudo', 'acciughe', 'tonno callipo'];

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const price = (n) => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '');
const typo = (s) => s.replace(/'/g, '’');
const minutes = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

// Festivi, ferie e orari diversi dal solito (business.special): meglio fermarsi che pubblicare una data sbagliata
const SPECIALI = (business.special || []).map((x) => ({ ...x, to: x.to || x.from }));
SPECIALI.forEach((x) => {
  const data = /^\d{4}-\d{2}-\d{2}$/;
  const ora = /^\d{2}:\d{2}$/;
  if (!data.test(x.from) || !data.test(x.to) || x.to < x.from || (!x.closed && !(ora.test(x.open) && ora.test(x.close)))) {
    throw new Error(`Giorno speciale scritto male in business.special: ${JSON.stringify(x)}`);
  }
});

function pizzaTags(item) {
  const ing = (item.ingredients || []).map((i) => i.toLowerCase());
  const tags = [];
  tags.push(ing.includes('pomodoro') ? 'rossa' : 'bianca');
  if (ing.some((i) => i.includes('nduja'))) tags.push('piccante');
  if (!ing.some((i) => MEAT_FISH.includes(i))) tags.push('vegetale');
  return tags;
}

// Parole che la gente cerca e che nel listino hanno un altro nome
const SINONIMI = {
  cotto: 'prosciutto',
  crudo: 'prosciutto',
  pachino: 'pomodorini ciliegino',
  acciughe: 'alici',
  emmental: 'emmenthal formaggio',
  gorgonzola: 'zola formaggio',
  grana: 'parmigiano formaggio',
  'scamorza affumicata': 'provola formaggio',
  "'nduja": 'piccante',
  rucola: 'rughetta',
};

// Con che cosa si condisce l'impasto quando la roulette si ferma. L'ordine è quello degli strati, dal basso.
// [ingrediente, immagini, quanti pezzi, lato in millesimi dell'impasto]; senza lato è una base che copre tutto.
const CONDIMENTI = [
  ['pomodoro', ['condimenti/salsa']],
  ['base zucca', ['condimenti/salsa-zucca']],
  ['olio', ['condimenti/olio']],
  ['mozzarella', [1, 2, 3, 4].map((n) => `condimenti/mozzarella-${n}`), 18, 166],
  ['emmental', ['condimenti/emmental'], 8, 118],
  ['scamorza affumicata', ['condimenti/scamorza'], 7, 130],
  ['melanzane', ['condimenti/melanzana'], 7, 142],
  ['zucchine', ['condimenti/zucchina'], 10, 108],
  ['patate', ['volano/patata'], 9, 132],
  ['cotto', ['condimenti/cotto'], 9, 146],
  ['salame', ['volano/salame'], 10, 132],
  ['wurstel', ['condimenti/wurstel'], 13, 80],
  ['speck', ['condimenti/speck'], 8, 122],
  ['crudo', ['condimenti/crudo'], 8, 128],
  ['pancetta', ['volano/pancetta'], 8, 116],
  ['zucca', ['volano/zucca'], 7, 112],
  ['carciofi', ['condimenti/carciofo'], 7, 104],
  ['tonno callipo', ['condimenti/tonno'], 11, 104],
  ['salsiccia fresca', ['condimenti/salsiccia'], 11, 84],
  ['funghi', ['condimenti/champignon'], 8, 104],
  ['funghi champignon', ['condimenti/champignon'], 8, 104],
  ['funghi porcini', ['volano/porcino'], 8, 118],
  ['peperoni', ['condimenti/peperone'], 9, 124],
  ['cipolla', ['condimenti/cipolla'], 10, 108],
  ['acciughe', ['condimenti/acciuga'], 10, 150],
  ["'nduja", ['condimenti/nduja'], 9, 78],
  ['gorgonzola', ['condimenti/gorgonzola'], 10, 72],
  ['pachino', ['volano/pomodorino'], 11, 80],
  ['olive', ['condimenti/oliva-nera'], 9, 52],
  ['olive nere', ['condimenti/oliva-nera'], 9, 52],
  ['olive verdi', ['volano/oliva'], 9, 52],
  ['mais', ['condimenti/mais'], 11, 104],
  ['aglio', ['condimenti/aglio'], 8, 100],
  ['rucola', ['volano/rucola'], 12, 124],
  ['grana', ['volano/grana'], 9, 50],
  ['origano', ['condimenti/origano'], 11, 190],
];
menu.sections.find((s) => s.id === 'pizze').items.forEach((p) => {
  const senza = p.ingredients.filter((i) => !CONDIMENTI.some(([n]) => n === i.toLowerCase()));
  if (senza.length) console.warn(`Roulette: ${p.name} non ha l'immagine di ${senza.join(', ')} (tabella CONDIMENTI in build.mjs)`);
});
const strati = (item) => CONDIMENTI.flatMap(([n], i) => (item.ingredients.some((x) => x.toLowerCase() === n) ? [i] : []));

function priceCell(item, size, value, name) {
  if (value == null) {
    return `<span class="price price--na" data-size="${size}"><span class="vh">${size === 'maxi' ? 'Maxi' : 'Normale'} non disponibile</span><span aria-hidden="true">–</span></span>`;
  }
  const label = size === 'unico' ? '' : `<span class="vh">${size === 'maxi' ? 'Maxi' : 'Normale'}: </span>`;
  return `<span class="price" data-size="${size}" data-price="${value}" data-label="${esc(name)}">${label}<span class="price__n">${price(value)}</span><span class="vh"> euro</span></span>`;
}

function renderItem(section, item) {
  const id = `${section.id}-${slug(item.name)}`;
  const ings = (item.ingredients || []).map(typo);
  const two = Array.isArray(section.sizes);
  const tags = section.id === 'pizze' ? pizzaTags(item) : [];
  const text = norm([item.name, ...(item.ingredients || []).flatMap((i) => [i, SINONIMI[i.toLowerCase()] || ''])].join(' ')).replace(/\s+/g, ' ');
  const foto = section.id === 'pizze' && hasFoto(slug(item.name)) && slug(item.name);
  const cls = ['item', two ? 'item--two' : 'item--one', item.house ? 'item--house' : ''].filter(Boolean).join(' ');
  const name = typo(item.name);
  const prices = two
    ? priceCell(item, 'normale', item.price, name) + priceCell(item, 'maxi', item.maxi, name)
    : priceCell(item, 'unico', item.price, name);
  return `
            <li class="${cls}" id="${id}" data-id="${id}" data-name="${esc(name)}"${foto ? ` data-foto="../assets/pizze/${foto}-960.webp"` : ''}${section.id === 'pizze' ? ` data-strati="${strati(item).join(' ')}"` : ''}${tags.length ? ` data-tags="${tags.join(' ')}"` : ''} data-text="${esc(text)}">${foto ? `
              <img class="item__foto" src="../assets/pizze/${foto}-280.webp" width="280" height="280" alt="" loading="lazy" decoding="async">` : ''}
              <div class="item__text">
                <p class="item__name">${esc(name)}${item.house ? ' <span class="item__tag">porta il nostro nome</span>' : ''}</p>
                ${ings.length ? `<p class="item__ing">${esc(ings.join(', '))}</p>` : ''}
              </div>
              <div class="item__prices">${prices}</div>
            </li>`;
}

function renderFinder() {
  const chips = [
    ['', 'Tutte'],
    ['rossa', 'Rosse'],
    ['bianca', 'Bianche'],
    ['piccante', 'Piccanti'],
    ['vegetale', 'Senza carne né pesce'],
  ].map(([v, l], i) => `
              <label class="chip"><input type="radio" name="finder-f" value="${v}"${i === 0 ? ' checked' : ''}><span>${l}</span></label>`).join('');
  return `
          <div class="finder" data-finder hidden>
            <div class="finder__riga">
            <button class="cerca" type="button" aria-expanded="false" aria-controls="finder-cerca" data-cerca>
              <svg class="icon cerca__apri" aria-hidden="true"><use href="#i-search"></use></svg><svg class="icon cerca__chiudi" aria-hidden="true"><use href="#i-x"></use></svg><span class="vh" data-cerca-t>Cerca tra le pizze</span>
            </button>
            <div class="search" id="finder-cerca">
              <label class="vh" for="finder-q">Cerca tra le pizze per nome o ingrediente</label>
              <svg class="icon search__icon" aria-hidden="true"><use href="#i-search"></use></svg>
              <input class="search__input" id="finder-q" type="search" placeholder="Cerca: porcini, ’nduja…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" data-finder-q>
              <button class="search__clear" type="button" data-finder-clear hidden>
                <svg class="icon" aria-hidden="true"><use href="#i-x"></use></svg><span class="vh">Cancella la ricerca</span>
              </button>
            </div>
            <fieldset class="chips">
              <legend class="vh">Mostra</legend>${chips}
            </fieldset>
            </div>
            <button class="gira" type="button" aria-haspopup="dialog" data-gira hidden>
              <img src="../assets/pizze/ruota-144.webp" width="72" height="72" alt="" decoding="async">
              <span class="gira__t"><small>Non sai scegliere?</small> <span class="insegna">Scelgo io.</span></span>
            </button>
          </div>`;
}

function renderSection(section) {
  const two = Array.isArray(section.sizes);
  const head = `
          <div class="msec__head">
            <h2 id="${section.id}-t">${esc(section.title)}</h2>
            ${section.lead ? `<p class="msec__lead">${esc(section.lead)}${section.note ? ` ${esc(section.note)}` : ''}</p>` : (section.note ? `<p class="msec__lead">${esc(section.note)}</p>` : '')}
          </div>`;
  const isPizze = section.id === 'pizze';
  const cols = two
    ? `
          <div class="cols" aria-hidden="true"><span></span><span>${esc(section.sizes[0])}</span><span>${esc(section.sizes[1])}</span></div>`
    : '';
  const empty = `
          <div class="empty" data-finder-empty hidden>
            <p class="empty__title">Nessuna pizza corrisponde alla ricerca.</p>
            <button class="btn" type="button" data-finder-reset>Mostra tutte le pizze</button>
          </div>`;
  const closing = section.closing ? `
          <p class="msec__closing">${esc(section.closing)}</p>` : '';
  return `
        <section class="msec msec--${section.id}${section.plain ? ' msec--plain' : ''}" id="${section.id}" aria-labelledby="${section.id}-t" data-section>
          <div class="msec__aside">${head}${isPizze ? renderFinder() : ''}
          </div>
          <div class="msec__main">${cols}
          <ul class="items" role="list">${section.items.map((it) => renderItem(section, it)).join('')}
          </ul>${isPizze ? empty : ''}${closing}
          </div>
        </section>`;
}

function renderTabs() {
  return menu.sections.map((s, i) => {
    const label = { pizze: 'Pizze', dolci: 'Dolci', fresine: 'Fresine', bibite: 'Bibite' }[s.id] || s.title;
    return `<li><a class="tab" href="#${s.id}" data-tab="${s.id}"${i === 0 ? ' aria-current="true"' : ''}>${esc(label)}${s.id === 'pizze' ? ` <span class="tab__n">${s.items.length}</span>` : ''}</a></li>`;
  }).join('\n            ');
}

function hoursFor(day) { return business.hours.find((h) => h.day === day); }

function renderHoursRows() {
  return WEEK.map((d) => {
    const h = hoursFor(d);
    const value = h ? `${h.open}–${h.close}` : 'Chiuso';
    return `<tr data-day="${d}"><th scope="row">${DAYS[d]}</th><td>${value}</td></tr>`;
  }).join('\n                ');
}

function hoursShort() {
  // Raggruppa i giorni consecutivi con lo stesso orario: "Lunedì 12:00–23:30 / Martedì–domenica 18:00–23:30"
  const groups = [];
  for (const d of WEEK) {
    const h = hoursFor(d);
    const key = h ? `${h.open}–${h.close}` : 'chiuso';
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.days.push(d); else groups.push({ key, days: [d] });
  }
  return groups.map((g) => {
    const first = DAYS[g.days[0]];
    const lastDay = DAYS[g.days[g.days.length - 1]].toLowerCase();
    const label = g.days.length > 1 ? `${first}–${lastDay}` : first;
    return `<span class="today__row"><span>${label}</span> <span class="num">${g.key}</span></span>`;
  }).join('');
}

function jsonLd() {
  const url = site.url.replace(/\/$/, '');
  const offers = (it, two) => {
    if (!two) return { '@type': 'Offer', price: it.price.toFixed(2), priceCurrency: 'EUR' };
    const list = [{ '@type': 'Offer', name: 'Normale', price: it.price.toFixed(2), priceCurrency: 'EUR' }];
    if (it.maxi != null) list.push({ '@type': 'Offer', name: 'Maxi', price: it.maxi.toFixed(2), priceCurrency: 'EUR' });
    return list;
  };
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': `${url}/#pizzeria`,
    name: business.name,
    url: `${url}/`,
    image: `${url}/assets/img/og-thimpasto.jpg`,
    logo: `${url}/assets/img/badge-300.webp`,
    telephone: '+39 351 370 6635',
    servesCuisine: ['Pizza'],
    priceRange: '€',
    address: {
      '@type': 'PostalAddress',
      streetAddress: business.address.street,
      addressLocality: `${business.address.locality}, ${business.address.municipality}`,
      addressRegion: business.address.province,
      addressCountry: business.address.country,
    },
    geo: { '@type': 'GeoCoordinates', latitude: business.address.lat, longitude: business.address.lng },
    hasMap: business.maps,
    sameAs: [business.instagram],
    openingHoursSpecification: business.hours.map((h) => ({
      '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${SCHEMA_DAYS[h.day]}`, opens: h.open, closes: h.close,
    })),
    ...(SPECIALI.length ? { specialOpeningHoursSpecification: SPECIALI.map((x) => ({
      '@type': 'OpeningHoursSpecification', validFrom: x.from, validThrough: x.to, opens: x.closed ? '00:00' : x.open, closes: x.closed ? '00:00' : x.close,
    })) } : {}),
    hasMenu: {
      '@type': 'Menu',
      name: `Menu ${business.name}`,
      hasMenuSection: menu.sections.map((s) => ({
        '@type': 'MenuSection',
        name: s.title,
        hasMenuItem: s.items.map((it) => ({
          '@type': 'MenuItem',
          name: it.name,
          ...(it.ingredients ? { description: it.ingredients.join(', ') } : {}),
          offers: offers(it, Array.isArray(s.sizes)),
        })),
      })),
    },
  };
  return JSON.stringify(ld).replace(/</g, '\\u003c');
}

function siteData() {
  return JSON.stringify({
    tz: business.timezone,
    hours: business.hours.map((h) => ({ day: h.day, open: minutes(h.open), close: minutes(h.close), label: `${h.open}–${h.close}` })),
    special: SPECIALI.map((x) => (x.closed ? { from: x.from, to: x.to, closed: true }
      : { from: x.from, to: x.to, open: minutes(x.open), close: minutes(x.close), label: `${x.open}–${x.close}` })),
    noDelivery: business.delivery.noDeliveryDays,
    phone: business.phone,
  }).replace(/</g, '\\u003c');
}

const ICONS = ['phone', 'arrow-down', 'arrow-right', 'arrow-left', 'utensils', 'shopping-bag', 'bike', 'map-pin', 'navigation', 'search', 'x', 'plus', 'minus', 'chevron-up'];
function sprite() {
  const symbols = ICONS.map((name) => {
    const svg = readFileSync(join(ROOT, 'node_modules', 'lucide-static', 'icons', `${name}.svg`), 'utf8');
    const inner = svg.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
      .replace(/\s+/g, ' ').trim();
    return `<symbol id="i-${name}" viewBox="0 0 24 24">${inner}</symbol>`;
  });
  // Instagram: disegnato con la stessa geometria e lo stesso tratto delle icone Lucide.
  symbols.push('<symbol id="i-instagram" viewBox="0 0 24 24"><rect width="20" height="20" x="2" y="2" rx="5" ry="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></symbol>');
  return `<svg class="sprite" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${symbols.join('')}</svg>`;
}

function updatedLabel() {
  const d = new Date(`${menu.updated}T12:00:00`);
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
}

function get(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function copyDir(from, to, skip = []) {
  if (!existsSync(from)) return;
  mkdirSync(to, { recursive: true });
  for (const f of readdirSync(from)) {
    if (skip.includes(f)) continue;
    const a = join(from, f); const b = join(to, f);
    if (statSync(a).isDirectory()) copyDir(a, b);
    else if (!f.endsWith('.json')) cpSync(a, b); // le schede di provenienza delle immagini restano nel sorgente
  }
}

// ---- Controlli prima della pubblicazione ----
const RELEASE = process.argv.includes('--release');
const missing = [];
if (!site.confirmed) missing.push(`dominio non confermato (site.url = ${site.url}): metti site.confirmed a true quando è quello definitivo`);
if (!business.vat) missing.push('partita IVA mancante (business.vat): è obbligatoria sul sito di un\'attività');
// ---- Pizze viste dall'alto (scripts/foto.py le prende da _source/generate/) ----
const PIZZE_DIR = join(SRC, 'assets', 'pizze');
const hasFoto = (id) => existsSync(join(PIZZE_DIR, `${id}-960.webp`)) && existsSync(join(PIZZE_DIR, `${id}-480.webp`));
const home = data.home;
const daGenerare = home.vetrina.filter((v) => !hasFoto(v.foto));
if (daGenerare.length) missing.push(`foto provvisorie in home: ${daGenerare.map((v) => v.pizza).join(', ')} (vedi FOTO-DA-GENERARE.md)`);
// Finché manca qualcosa il sito si può guardare e condividere, ma i motori di ricerca restano fuori
// (ci pensa il noindex nelle pagine: bloccarle in robots.txt nasconderebbe anche quello, e l'anteprima del link)
const PROVVISORIO = missing.length > 0;
if (PROVVISORIO) {
  const list = missing.map((m) => `  - ${m}`).join('\n');
  if (RELEASE) {
    console.error(`\nPubblicazione bloccata, manca ancora:\n${list}\n`);
    process.exit(1);
  }
  console.warn(`\nBOZZA: va bene per provare, non per pubblicare. Manca ancora:\n${list}\n`);
}


// ---- Foto della pizzeria (generate da scripts/photos.py) ----
const PHOTOS_DIR = join(SRC, 'assets', 'photos');
const photos = existsSync(join(PHOTOS_DIR, 'photos.json')) ? JSON.parse(readFileSync(join(PHOTOS_DIR, 'photos.json'), 'utf8')) : [];
const photoById = (id) => photos.find((x) => x.id === id && x.sizes.length);

function picture(id, root, cls, sizesAttr, eager = false) {
  const ph = photoById(id);
  if (!ph) return '';
  const big = ph.sizes[0];
  const small = ph.sizes[ph.sizes.length - 1];
  const srcset = ph.sizes.map((x) => `${root}assets/photos/${x.file} ${x.w}w`).join(', ');
  return `<figure class="${cls}"><img src="${root}assets/photos/${small.file}" srcset="${srcset}" sizes="${sizesAttr}" width="${big.w}" height="${big.h}" alt="${esc(ph.alt)}" ${eager ? '' : 'loading="lazy" '}decoding="async"></figure>`;
}

function renderGallery(root) {
  const order = [
    ['crudo-rucola', 'ph ph--a', '(min-width: 1024px) 58vw, 100vw'],
    ['rucola', 'ph ph--b', '(min-width: 1024px) 40vw, 50vw'],
    ['pomodori-secchi', 'ph ph--c', '(min-width: 1024px) 32vw, 50vw'],
    ['pomodorini', 'ph ph--d', '(min-width: 1024px) 32vw, 50vw'],
    ['bianca-peperoni', 'ph ph--e', '(min-width: 1024px) 32vw, 50vw'],
  ];
  const figs = order.map(([id, cls, sz]) => picture(id, root, cls, sz)).filter(Boolean);
  if (!figs.length) return '';
  return `<div class="gallery">
          ${figs.join('')}
        </div>`;
}

// ---- Home ----
// Ogni pizza usa la sua foto se c'è, altrimenti una provvisoria. Lo stato (quale pizza,
// quale misura) sta nei radio e lo legge il CSS: la scelta funziona anche senza JavaScript.
const pizzaByName = (n) => {
  const p = menu.sections.find((x) => x.id === 'pizze').items.find((x) => x.name === n);
  if (!p) throw new Error(`Pizza della home non trovata nel menu: ${n}`);
  return p;
};
if (home.vetrina.length !== 4) throw new Error('home.vetrina: servono esattamente 4 pizze');
const vetrina = home.vetrina.map((v, i) => ({ ...pizzaByName(v.pizza), n: i + 1, vera: hasFoto(v.foto), file: hasFoto(v.foto) ? v.foto : `prova-${v.prova}` }));

function renderPiatti(root) {
  // toccare la pizza passa alla successiva
  return vetrina.map((v) => {
    const f = `${root}assets/pizze/${v.file}`;
    return `<label class="pizza pizza--${v.n}" for="pz${(v.n % vetrina.length) + 1}">
          <img src="${f}-480.webp" srcset="${f}-480.webp 480w, ${f}-960.webp 960w" sizes="(min-width: 900px) 52vw, 86vw" width="960" height="960" alt="" decoding="async"${v.n === 1 ? ' fetchpriority="high"' : ' fetchpriority="low"'}>
          <svg class="pizza__nome" viewBox="0 0 128 128"><path id="arco${v.n}" fill="none" d="M64 117A53 53 0 1 1 64.01 117"/><text text-anchor="middle"><textPath href="#arco${v.n}" startOffset="${home.arco}%">${esc(typo(v.name))}</textPath></text></svg>
        </label>`;
  }).join('\n        ') + renderVoli(root);
}

// Gli ingredienti che volano intorno alla pizza scelta: ognuno compare solo se la sua foto c'è
const hasVolo = (id) => existsSync(join(SRC, 'assets', 'volano', `${id}.webp`));
function renderVoli(root) {
  return vetrina.map((v, i) => {
    const pezzi = home.vetrina[i].volano.map((id, k) => (hasVolo(id) ? `<img class="pezzo pezzo--${k + 1}" src="${root}assets/volano/${id}.webp" width="320" height="320" alt="" decoding="async" fetchpriority="low">` : '')).join('');
    return pezzi ? `\n        <div class="volo volo--${v.n}">${pezzi}</div>` : '';
  }).join('');
}

// Le tre schede: il disegno se c'è, altrimenti una foto vera della pizzeria
function renderModi(root) {
  return home.modi.map((m) => {
    const file = existsSync(join(SRC, 'assets', 'scene', `${m.disegno}.webp`)) ? m.disegno : `prova-${m.disegno}`;
    const link = m.dove === 'mappa' ? 'href="#dove"' : `href="tel:${business.phone}"`;
    return `<li><a class="modo modo--${m.disegno}" ${link}>
            <img src="${root}assets/scene/${file}.webp" width="800" height="640" alt="" loading="lazy" decoding="async">
            <h3 class="modo__t insegna">${esc(typo(m.titolo))}</h3>
            <p>${esc(typo(m.testo))}</p>
            <span class="modo__v">${esc(m.azione)}</span>
          </a></li>`;
  }).join('\n          ');
}

const renderRicette = () => vetrina.map((v) => `<p class="ricetta v${v.n}"><b>${esc(typo(v.name))}:</b> ${esc(typo(v.ingredients.join(', ')))}.${v.vera ? '' : ' <em>Foto provvisoria.</em>'}</p>`).join('\n        ');

const renderGusti = (root) => vetrina.map((v) => `<label class="gusto"><input type="radio" name="pizza" id="pz${v.n}" value="${esc(v.name)}" aria-label="${esc(typo(v.name))}"${v.n === 1 ? ' checked' : ''} autocomplete="off"><img src="${root}assets/pizze/${v.file}-480.webp" width="72" height="72" alt="" decoding="async"><span class="gusto__n">${esc(typo(v.name))}</span></label>`).join('\n            ');

const renderMisure = () => [['normale', 'Normale', 'price'], ['maxi', 'Maxi', 'maxi']].map(([id, label, k]) => `<label class="misura"><input type="radio" name="misura" id="${id}" value="${id}"${id === 'normale' ? ' checked' : ''} autocomplete="off"><b>${label}</b>${vetrina.map((v) => `<span class="prezzo v${v.n} num">${price(v[k]).replace(',00', '')} €</span>`).join('')}</label>`).join('\n            ');

// La frase: «[foto]» diventa una foto piccola dentro la riga
function renderFrase(root) {
  return home.frase.map((x) => {
    if (!x.foto) return esc(typo(x.testo));
    const gen = existsSync(join(PIZZE_DIR, `pillola-${x.foto}.webp`));
    const parole = esc(typo(x.testo)).split(' ');
    const ultima = parole.pop();
    return `${parole.join(' ')} <span>${ultima} <img src="${root}assets/pizze/${gen ? 'pillola' : 'prova'}-${x.foto}.webp" width="800" height="320" alt="" loading="lazy" decoding="async"></span>`;
  }).join(' ');
}

const renderVoci = (root) => home.nomi.map(pizzaByName).map((p) => `<li><a class="voce" href="${root}menu/#pizze-${slug(p.name)}"><h3 class="voce__n insegna">${esc(typo(p.name))}</h3><p class="voce__p insegna">${price(p.price)} €</p><p class="voce__i">${esc(typo(p.ingredients.join(', ')))}</p></a></li>`).join('\n          ');

// Se in pagina c'è almeno un'immagine generata lo diciamo in fondo
const conGenerate = vetrina.some((v) => v.vera) || ['impasto', 'ingredienti'].some((x) => existsSync(join(PIZZE_DIR, `pillola-${x}.webp`))) || home.vetrina.some((v) => v.volano.some(hasVolo)) || home.modi.some((m) => existsSync(join(SRC, 'assets', 'scene', `${m.disegno}.webp`)));
const renderLegale = () => `${business.vat ? `<p>P. IVA ${esc(business.vat)}</p>` : ''}${conGenerate ? '<p>Alcune immagini sono illustrative, create con l’intelligenza artificiale sulle ricette del menu.</p>' : ''}<p>Questo sito non usa cookie né strumenti di tracciamento.</p>`;

// ---- Blocchi condivisi e del racconto ----
const allPizze = menu.sections.find((x) => x.id === 'pizze').items;

function renderHead(page, root) {
  const url = `${site.url.replace(/\/$/, '')}/${page.path}`;
  return `<meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(page.title)}</title>
  <meta name="description" content="${esc(page.description)}">
  <link rel="canonical" href="${esc(url)}">
  <meta name="theme-color" content="${page.tema || '#c4241a'}">
  <meta name="color-scheme" content="${page.styles.includes('styles.css') ? 'dark' : 'only light'}">
  <meta name="format-detection" content="telephone=no">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="it_IT">
  <meta property="og:site_name" content="Thimpasto">
  <meta property="og:title" content="${esc(page.title)}">
  <meta property="og:description" content="${esc(page.description)}">
  <meta property="og:url" content="${esc(url)}">
  <meta property="og:image" content="${esc(site.url)}/assets/img/og-thimpasto.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Thimpasto, pizzeria con forno a legna a Casole Bruzio. Ordina al ${esc(business.phoneDisplay)}.">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
  <link rel="icon" href="${root}favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="${root}apple-touch-icon.png">
  <link rel="manifest" href="${root}site.webmanifest">
  <link rel="preload" href="${root}assets/fonts/archivo-var.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${root}assets/fonts/shrikhand.woff2" as="font" type="font/woff2" crossorigin>${(page.styles || ['styles.css']).map((s) => `
  <link rel="stylesheet" href="${root}assets/${s}?v=${hash}">`).join('')}${page.noindex || PROVVISORIO ? `
  <meta name="robots" content="noindex, nofollow">` : ''}
  <script type="application/ld+json">${jsonLd()}</script>`;
}

const statusBlock = `<p class="status" data-status hidden>
        <span class="status__dot" aria-hidden="true"></span>
        <span class="status__main" data-status-main></span>
        <span class="status__sub" data-status-sub></span>
      </p>`;

const ovenBlock = `<div class="oven__glow" aria-hidden="true"></div>
        <div class="oven__mouth" aria-hidden="true"><div class="oven__fire"></div><div class="oven__floor"></div></div>
        <div class="oven__arch" aria-hidden="true"></div>
        <svg class="oven__flag" aria-hidden="true" viewBox="0 0 200 148" preserveAspectRatio="none">
          <defs>
            <linearGradient id="tricolore" gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="190" y2="0">
              <stop offset="0" stop-color="#2f9a55"/><stop offset="0.36" stop-color="#2f9a55"/>
              <stop offset="0.36" stop-color="#f6ecdc"/><stop offset="0.64" stop-color="#f6ecdc"/>
              <stop offset="0.64" stop-color="#e2432f"/><stop offset="1" stop-color="#e2432f"/>
            </linearGradient>
          </defs>
          <path d="M10 118 V100 A90 90 0 0 1 190 100 V118"/>
        </svg>`;

function renderFlavours() {
  return story.flavours.map((f) => {
    const hits = allPizze.filter((p) => (p.ingredients || []).some((i) => i.toLowerCase().includes(f.match))).map((p) => typo(p.name));
    const shown = hits.slice(0, 4);
    const rest = hits.length - shown.length;
    return `<li class="flavour">
            <p class="flavour__count"><span class="num">${hits.length}</span> ${hits.length === 1 ? 'pizza' : 'pizze'}</p>
            <h3 class="flavour__name">${esc(f.label)}</h3>
            <p class="flavour__in">${esc(shown.join(', '))}${rest > 0 ? ` e altre ${rest}` : ''}</p>
          </li>`;
  }).join('\n          ');
}

function renderNames() {
  const row = story.names.map((n) => `<li>${esc(n)}</li>`).join('');
  return `<ul class="marquee__track" role="list">${row}</ul>
        <ul class="marquee__track" role="list" aria-hidden="true">${row}</ul>`;
}

function renderHouse() {
  const p = allPizze.find((x) => x.name === story.house);
  return `<div class="house__head">
          <h2 class="display chapter__title" id="c-house">La pizza<br>della casa.</h2>
          <p class="lead">Porta il nostro nome.</p>
        </div>
        <div class="house__card">
          <p class="house__name"><span class="mark__th">Th</span><span class="mark__impasto">impasto</span></p>
          <ul class="house__ing" role="list">${p.ingredients.map((i) => `<li>${esc(typo(i))}</li>`).join('')}</ul>
          <dl class="house__prices">
            <div><dt>Normale</dt><dd class="num">${price(p.price)} €</dd></div>
            <div><dt>Maxi</dt><dd class="num">${price(p.maxi)} €</dd></div>
          </dl>
          <a class="btn btn--fire" href="menu/#pizze-thimpasto">
            <span>Vedi tutte le pizze</span>
            <svg class="icon" aria-hidden="true"><use href="#i-arrow-right"></use></svg>
          </a>
        </div>`;
}

function renderFooter(root) {
  return `<footer class="foot">
    <div class="wrap foot__inner">
      <p class="foot__mark"><span class="mark__th">Th</span><span class="mark__impasto">impasto</span></p>
      <nav class="foot__nav" aria-label="Piè di pagina">
        <a href="${root || './'}">Home</a>
        <a href="${root}menu/">Menu</a>
        <a href="${root}#dove">Dove siamo</a>
        <a href="${esc(business.instagram)}" target="_blank" rel="noopener">Instagram</a>
      </nav>
      <div class="foot__info">
        <p>${esc(business.address.street)}, ${esc(business.address.locality)}, ${esc(business.address.municipality)} (${esc(business.address.province)}). Telefono <a href="tel:${esc(business.phone)}">${esc(business.phoneDisplay)}</a></p>
        ${business.vat ? `<p>P. IVA ${esc(business.vat)}</p>` : ''}
        <p class="foot__fine">Questo sito non usa cookie né strumenti di tracciamento.</p>
      </div>
    </div>
  </footer>`;
}

// ---- Build ----
const css = readFileSync(join(SRC, 'styles.css'), 'utf8');
const js = readFileSync(join(SRC, 'main.js'), 'utf8');
const FOGLI = ['marchio.css', 'home.css', 'menu.css'];
const fogli = FOGLI.map((f) => readFileSync(join(SRC, f), 'utf8'));

// Pagina di prova, se c'è: solo su questo computer, mai online.
const BOZZA = !RELEASE && !SU_VERCEL && existsSync(join(SRC, 'bozza.html'));
const renderBozza = BOZZA ? (await import('./bozza.mjs')).renderBozza : null;
const BOZZA_FILES = ['bozza.css', 'bozza.js', 'disco.js'];
const bozza = BOZZA ? JSON.parse(readFileSync(join(ROOT, 'data', 'bozza.json'), 'utf8')) : null;
const bozzaSrc = BOZZA ? BOZZA_FILES.map((f) => readFileSync(join(SRC, f), 'utf8')).join('') + JSON.stringify(bozza) : '';
const hash = createHash('sha1').update(css + fogli.join('') + js + JSON.stringify(data) + bozzaSrc).digest('hex').slice(0, 8);

const pages = [
  { src: 'index.html', out: 'index.html', root: '', path: '', title: site.title, description: site.description, styles: ['marchio.css', 'home.css'] },
  { src: '404.html', out: '404.html', root: '/', path: '404.html', styles: ['styles.css', 'marchio.css', 'menu.css'], title: `Pagina non trovata · ${business.name}`, description: site.description },
  { src: 'menu.html', out: join('menu', 'index.html'), root: '../', path: 'menu/', styles: ['styles.css', 'marchio.css', 'menu.css'], tema: '#12452e', title: `Menu · ${business.name}, pizzeria a Casole Bruzio`, description: `Il menu completo di ${business.name}: ${allPizze.length} pizze cotte nel forno a legna, anche in formato Maxi, pizze dolci, fresine e bibite con i prezzi. Ordina al ${business.phoneDisplay}.` },
];
if (BOZZA) pages.push({ src: 'bozza.html', out: join('bozza', 'index.html'), root: '../', path: 'bozza/', title: `Bozza · ${business.name}`, description: site.description, styles: ['styles.css', 'bozza.css'], tema: '#120d0a', noindex: true, bozza: true });

function renderPage(page) {
  const blocks = {
    head: renderHead(page, page.root),
    sprite: sprite(),
    status: statusBlock,
    oven: ovenBlock,
    flavours: renderFlavours(),
    names: renderNames(),
    gallery: renderGallery(page.root),
    menuPhoto: picture('pomodorini', page.root, 'menu__photo', '(min-width: 1024px) 40vw, 0px'),
    house: renderHouse(),
    piatti: renderPiatti(page.root),
    ricette: renderRicette(),
    gusti: renderGusti(page.root),
    misure: renderMisure(),
    frase: renderFrase(page.root),
    modi: renderModi(page.root),
    voci: renderVoci(page.root),
    creala: esc(menu.sections.find((x) => x.id === 'pizze').closing),
    tutte: `Vedi tutte le ${allPizze.length} pizze`,
    legale: renderLegale(),
    footer: renderFooter(page.root),
    tabs: renderTabs(),
    menu: menu.sections.map(renderSection).join('\n'),
    legal: menu.legal.map((l) => `<p>${esc(l)}</p>`).join('\n            '),
    fotoIllustrative: allPizze.some((p) => hasFoto(slug(p.name))) ? '<p>Le foto delle pizze sono illustrative, create con l’intelligenza artificiale sulle ricette del menu.</p>' : '',
    hoursRows: renderHoursRows(),
    hoursShort: hoursShort(),
    menuUpdated: esc(updatedLabel()),
    siteData: siteData(),
    condimenti: JSON.stringify(CONDIMENTI.map(([, foto, quanti, lato]) => ({ foto: foto.map((f) => `${page.root}assets/${f}.webp`), quanti, lato }))),
    ...(page.bozza ? renderBozza({ bozza, menu, business, root: page.root, esc, price, slug, typo }) : {}),
  };
  const scope = { site, business, story, root: page.root, build: { hash } };
  let html = readFileSync(join(SRC, page.src), 'utf8');
  html = html.replace(/\{\{@(\w+)\}\}/g, (_, k) => {
    if (!(k in blocks)) throw new Error(`Blocco sconosciuto: ${k}`);
    return blocks[k];
  });
  html = html.replace(/\{\{([\w.]+)\}\}/g, (_, k) => {
    const v = get(scope, k);
    if (v === undefined) throw new Error(`Valore mancante: ${k}`);
    return esc(v);
  });
  return html
    .replace(/\n\s*<!--(?!\[)[\s\S]*?-->/g, '')
    // Impronta del file nell'indirizzo: se una foto cambia, il browser non mostra quella in memoria
    .replace(/assets\/([\w-]+\/[\w-]+\.webp)(?!\?)/g, (url, file) => `${url}?v=${impronta(file)}`);
}

const impronte = new Map();
function impronta(file) {
  if (!impronte.has(file)) impronte.set(file, createHash('sha1').update(readFileSync(join(SRC, 'assets', file))).digest('hex').slice(0, 8));
  return impronte.get(file);
}

rmSync(DIST, { recursive: true, force: true });
mkdirSync(join(DIST, 'assets'), { recursive: true });
for (const page of pages) {
  mkdirSync(dirname(join(DIST, page.out)), { recursive: true });
  writeFileSync(join(DIST, page.out), renderPage(page));
}
writeFileSync(join(DIST, 'assets', 'styles.css'), css);
FOGLI.forEach((f, i) => writeFileSync(join(DIST, 'assets', f), fogli[i]));
writeFileSync(join(DIST, 'assets', 'main.js'), js);
if (BOZZA) BOZZA_FILES.forEach((f) => cpSync(join(SRC, f), join(DIST, 'assets', f)));
const CARTELLE = ['fonts', 'img', 'photos', 'pizze', 'scene', 'volano', 'condimenti']; // solo queste vanno online
copyDir(join(SRC, 'assets'), join(DIST, 'assets'), BOZZA ? [] : readdirSync(join(SRC, 'assets')).filter((d) => !CARTELLE.includes(d)));
copyDir(join(SRC, 'static'), DIST);

const base = site.url.replace(/\/$/, '');
writeFileSync(join(DIST, 'site.webmanifest'), JSON.stringify({
  name: `${business.name} · Pizzeria`,
  short_name: business.name,
  lang: 'it',
  start_url: './menu/',
  display: 'browser',
  background_color: '#fff8ea',
  theme_color: '#c4241a',
  icons: [
    { src: 'assets/img/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'assets/img/icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
}, null, 2));
writeFileSync(join(DIST, 'robots.txt'), PROVVISORIO ? 'User-agent: *\nAllow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${base}/sitemap.xml\n`);
writeFileSync(join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${base}/</loc><lastmod>${menu.updated}</lastmod></url>\n  <url><loc>${base}/menu/</loc><lastmod>${menu.updated}</lastmod></url>\n</urlset>\n`);

const size = (p) => (statSync(p).size / 1024).toFixed(1);
console.log(`Build ok -> dist/  (index ${size(join(DIST, 'index.html'))} KB, css ${size(join(DIST, 'assets', 'styles.css'))} KB, js ${size(join(DIST, 'assets', 'main.js'))} KB, hash ${hash})`);
