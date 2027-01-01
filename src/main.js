/* Thimpasto: stato del forno, cerca e filtra, linguette, comanda.
   Tutto è un miglioramento progressivo: senza JavaScript il menu resta completo. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const data = JSON.parse($('#site-data').textContent);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const euro = (n) => n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '').trim();
  const announcer = $('[data-announce]');
  let announceTimer;
  const announce = (msg) => {
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => { announcer.textContent = msg; }, 350);
  };

  document.documentElement.classList.add('js');

  /* ---------- Ora di Casole Bruzio ---------- */
  function romeNow() {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: data.tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date());
    const pick = (t) => parts.find((p) => p.type === t).value;
    const day = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[pick('weekday')];
    return { day, date: [pick('year'), pick('month'), pick('day')].map(Number), min: Number(pick('hour')) * 60 + Number(pick('minute')) };
  }

  // L'orario di oggi o di uno dei prossimi giorni: festivi e ferie valgono più della settimana tipo
  function hoursIn(now, days) {
    const d = new Date(Date.UTC(now.date[0], now.date[1] - 1, now.date[2] + days));
    const iso = d.toISOString().slice(0, 10);
    const special = (data.special || []).find((x) => iso >= x.from && iso <= x.to);
    if (special) return special.closed ? undefined : special;
    return data.hours.find((h) => h.day === d.getUTCDay());
  }
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  function ovenStatus() {
    const now = romeNow();
    const today = hoursIn(now, 0);
    if (today && now.min >= today.open && now.min < today.close) {
      return { open: true, main: 'Aperto', sub: `fino alle ${hhmm(today.close)}`, now };
    }
    if (today && now.min < today.open) {
      return { open: false, main: 'Chiuso', sub: `apre alle ${hhmm(today.open)}`, now };
    }
    for (let i = 1; i <= 90; i += 1) {
      const h = hoursIn(now, i);
      if (h) {
        const date = new Date(Date.UTC(now.date[0], now.date[1] - 1, now.date[2] + i));
        let when = `il ${date.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`;
        if (i < 7) when = DAYS[(now.day + i) % 7];
        if (i === 1) when = 'domani';
        return { open: false, main: 'Chiuso', sub: `riapre ${when} alle ${hhmm(h.open)}`, now };
      }
    }
    return null;
  }

  function write(el) {
    if (reduceMotion || !el) return;
    el.classList.remove('is-writing');
    void el.offsetWidth; // riavvia l'animazione
    el.classList.add('is-writing');
  }

  function paintStatus() {
    const st = ovenStatus();
    const boxes = $$('[data-status]');
    if (!st || !boxes.length) return;
    boxes.forEach((box) => {
      const main = $('[data-status-main]', box);
      const sub = $('[data-status-sub]', box);
      if (main.textContent !== st.main || sub.textContent !== st.sub) {
        main.textContent = st.main;
        sub.textContent = st.sub;
      }
      box.classList.toggle('is-open', st.open);
      box.hidden = false;
    });

    // La giornata su una riga, da mezzogiorno a mezzanotte: quando siamo aperti e che ora è adesso
    const riga = $('[data-giornata]');
    const oggi = hoursIn(st.now, 0);
    if (riga) {
      riga.hidden = !oggi;
      if (oggi) {
        const pos = (m) => `${Math.min(100, Math.max(0, ((m - 720) / 720) * 100)).toFixed(2)}%`;
        riga.style.setProperty('--da', pos(oggi.open));
        riga.style.setProperty('--a', pos(oggi.close));
        riga.style.setProperty('--ora', pos(st.now.min));
        riga.classList.toggle('is-prima', st.now.min < 720);
        $('[data-da]', riga).textContent = hhmm(oggi.open);
        $('[data-a]', riga).textContent = hhmm(oggi.close);
      }
    }

    // Orari: evidenzia oggi
    $$('.hours tr').forEach((tr) => {
      const isToday = Number(tr.dataset.day) === st.now.day;
      tr.classList.toggle('is-today', isToday);
      const th = tr.querySelector('th');
      const tag = th.querySelector('.oggi');
      if (isToday && !tag) th.insertAdjacentHTML('beforeend', ' <span class="oggi">oggi</span>');
      if (!isToday && tag) tag.remove();
      // Nella riga di oggi vale l'orario di oggi, anche se è festa
      const td = tr.querySelector('td');
      td.dataset.usual = td.dataset.usual || td.textContent;
      td.textContent = isToday ? (oggi ? oggi.label : 'Chiuso') : td.dataset.usual;
    });

    // Fianco del cartone: orario di oggi
    const today = $('[data-today]');
    if (today) {
      const h = hoursIn(st.now, 0);
      const noDelivery = data.noDelivery.includes(st.now.day);
      today.innerHTML = `<strong>Oggi, ${DAYS[st.now.day]}</strong> <span class="num">${h ? h.label : 'chiuso'}</span>`
        + (noDelivery ? '<span class="today__row">Oggi niente domicilio</span>' : '');
    }
  }

  paintStatus();
  setInterval(paintStatus, 60 * 1000);

  /* ---------- Il forno: braci che salgono e luce che segue lo scorrimento ---------- */
  const hero = $('[data-hero]');
  const canvas = $('[data-embers]');
  if (hero) {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const p = Math.min(1, Math.max(0, window.scrollY / (hero.offsetHeight * 0.9)));
        hero.style.setProperty('--p', p.toFixed(3));
        ticking = false;
      });
    };
    if (!reduceMotion) window.addEventListener('scroll', onScroll, { passive: true });
  }

  if (canvas && hero && !reduceMotion && canvas.getContext) {
    const ctx = canvas.getContext('2d');
    const mouth = $('.oven__mouth');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0; let h = 0; let src = { x: 0, y: 0, w: 0 };
    let parts = [];
    let running = false;
    let last = 0;
    const started = performance.now();

    const size = () => {
      const r = hero.getBoundingClientRect();
      w = r.width; h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const m = mouth.getBoundingClientRect();
      src = { x: m.left - r.left + m.width / 2, y: m.bottom - r.top - m.height * 0.12, w: m.width * 0.5 };
    };
    const max = () => (w < 640 ? 70 : 140);
    const spawn = () => ({
      x: src.x + (Math.random() - 0.5) * src.w * 1.4,
      y: src.y - Math.random() * 20,
      vx: (Math.random() - 0.5) * 30,
      vy: -(45 + Math.random() * 110),
      r: 0.9 + Math.random() * 2.3,
      life: 0,
      ttl: 2.5 + Math.random() * 3.5,
      wob: Math.random() * Math.PI * 2,
      hue: 18 + Math.random() * 26,
    });

    const frame = (t) => {
      if (!running) return;
      const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
      last = t;
      const age = (t - started) / 1000;
      // le braci partono quando il fuoco ha preso (dopo l'accensione)
      const target = age < 1.2 ? 0 : Math.min(max(), Math.floor(max() * Math.min(1, (age - 1.2) / 1.5)));
      while (parts.length < target) parts.push(spawn());
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      parts.forEach((p, i) => {
        p.life += dt;
        p.wob += dt * 2.2;
        p.vy -= 6 * dt;
        p.x += (p.vx + Math.sin(p.wob) * 14) * dt;
        p.y += p.vy * dt;
        const k = p.life / p.ttl;
        if (k >= 1 || p.y < -10) { parts[i] = spawn(); return; }
        const a = (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85) * 0.95;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `hsla(${p.hue + 20}, 100%, 75%, ${a})`);
        g.addColorStop(0.35, `hsla(${p.hue}, 100%, 55%, ${a * 0.6})`);
        g.addColorStop(1, `hsla(${p.hue}, 100%, 45%, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2);
        ctx.fill();
      });
      requestAnimationFrame(frame);
    };
    const start = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
    const stop = () => { running = false; };

    size();
    window.addEventListener('resize', size);
    // misura di nuovo quando font e ingresso hanno assestato il layout
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
    window.addEventListener('load', size);
    setTimeout(size, 2200);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? start() : stop())).observe(hero);
    } else {
      start();
    }
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  }

  /* ---------- Le sezioni salgono nella luce mentre scorri ---------- */
  if ('IntersectionObserver' in window && !reduceMotion) {
    const els = $$('.chapter__title, .chapter__text, .namesplit, .quote, .flavour, .ph, .way, .callout, .house__card, .where__block, .finale__inner, .msec');
    els.forEach((el) => el.classList.add('reveal'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
    els.forEach((el) => io.observe(el));
  }

  /* ---------- Linguette: la sezione che stai leggendo ----------
     Calcolata dalla posizione reale: è attiva l'ultima sezione il cui inizio
     ha già superato la barra delle linguette. In cima vale sempre la prima. */
  const tabs = $$('[data-tab]');
  const sections = $$('[data-section]');
  if (tabs.length && sections.length) {
    const bar = $('[data-tabs]');
    let currentId = '';
    const setCurrent = (id) => {
      if (id === currentId) return;
      currentId = id;
      tabs.forEach((t) => {
        if (t.dataset.tab === id) t.setAttribute('aria-current', 'true');
        else t.removeAttribute('aria-current');
      });
      const active = tabs.find((t) => t.dataset.tab === id);
      const list = active && active.closest('.tabs__list');
      if (list && list.scrollWidth > list.clientWidth) {
        list.scrollTo({ left: active.offsetLeft - 16, behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    };
    let queued = false;
    const spy = () => {
      queued = false;
      const line = (bar ? bar.getBoundingClientRect().bottom : 0) + 24;
      let id = sections[0].id;
      sections.forEach((sec) => { if (sec.getBoundingClientRect().top <= line) id = sec.id; });
      // in fondo alla pagina vale l'ultima sezione
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) id = sections[sections.length - 1].id;
      setCurrent(id);
    };
    const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(spy); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    spy();
  }

  /* ---------- Barra fissa della home: compare quando la prima schermata esce ---------- */
  const sticky = $('[data-sticky]');
  const heroEl = $('[data-hero]');
  if (sticky && heroEl && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      const show = !e.isIntersecting;
      sticky.classList.toggle('is-visible', show);
      sticky.toggleAttribute('inert', !show);
    }, { rootMargin: '-64px 0px 0px 0px', threshold: 0 }).observe(heroEl);
  }

  /* ---------- Cerca e filtra le pizze ---------- */
  const finder = $('[data-finder]');
  if (finder) {
    const q = $('[data-finder-q]', finder);
    const clear = $('[data-finder-clear]', finder);
    const radios = $$('input[name="finder-f"]', finder);
    const pizze = $$('#pizze .item');
    const empty = $('[data-finder-empty]');
    const cols = $('#pizze .cols');
    const label = {
      '': ['pizza', 'pizze'],
      rossa: ['pizza rossa', 'pizze rosse'],
      bianca: ['pizza bianca', 'pizze bianche'],
      piccante: ['pizza piccante', 'pizze piccanti'],
      vegetale: ['pizza senza carne né pesce', 'pizze senza carne né pesce'],
    };
    finder.hidden = false;

    // Col telefono ricerca e filtri stanno in una riga sola, che resta sotto le linguette
    const riga = $('.finder__riga', finder);
    const cerca = $('[data-cerca]', finder);
    const stretto = window.matchMedia('(max-width: 1023px)');
    // se la riga è già incollata in alto, il risultato si vede dall'inizio
    const daCapo = () => {
      if (!stretto.matches || riga.getBoundingClientRect().top > $('.tabs').getBoundingClientRect().bottom + 1) return;
      const su = $('#pizze .items').getBoundingClientRect().top - riga.getBoundingClientRect().bottom;
      if (su < 80) window.scrollBy({ top: su, behavior: 'instant' });
    };

    // «patata» trova «patate», «oliva» trova «olive»
    const matches = (text, term) => text.includes(term) || (/^.{4,}[aeio]$/.test(term) && text.includes(term.slice(0, -1)));

    const apply = () => {
      const terms = norm(q.value).split(/\s+/).filter(Boolean);
      const tag = (radios.find((r) => r.checked) || {}).value || '';
      let shown = 0;
      pizze.forEach((li) => {
        const okTag = !tag || (li.dataset.tags || '').split(' ').includes(tag);
        const okText = terms.every((t) => matches(li.dataset.text, t));
        li.hidden = !(okTag && okText);
        if (!li.hidden) shown += 1;
      });
      clear.hidden = !q.value;
      empty.hidden = shown > 0;
      if (cols) cols.hidden = shown === 0;
      const [one, many] = label[tag] || label[''];
      announce(shown ? `${shown} ${shown === 1 ? one : many}` : 'Nessuna pizza corrisponde alla ricerca');
      daCapo();
    };
    const apriCerca = (si) => {
      riga.classList.toggle('is-cerca', si);
      cerca.setAttribute('aria-expanded', String(si));
      $('[data-cerca-t]', cerca).textContent = si ? 'Chiudi la ricerca' : 'Cerca tra le pizze';
      // un filtro nascosto non deve togliere pizze alla ricerca, e viceversa
      if (q.value || !radios[0].checked) { q.value = ''; radios[0].checked = true; apply(); }
      if (si) q.focus();
    };
    cerca.addEventListener('click', () => apriCerca(!riga.classList.contains('is-cerca')));

    q.addEventListener('input', apply);
    const file = $('.chips', finder);
    radios.forEach((r) => r.addEventListener('change', () => {
      apply();
      // il filtro scelto non resta tagliato dal bordo
      const c = r.parentNode;
      file.scrollTo({ left: c.offsetLeft - file.offsetLeft - (file.clientWidth - c.offsetWidth) / 2, behavior: reduceMotion ? 'auto' : 'smooth' });
    }));
    clear.addEventListener('click', () => { q.value = ''; apply(); q.focus(); });
    $('[data-finder-reset]').addEventListener('click', () => {
      q.value = '';
      radios[0].checked = true;
      apply();
      (q.offsetParent ? q : cerca).focus();
    });
    q.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (q.value) { q.value = ''; apply(); } else if (riga.classList.contains('is-cerca')) { apriCerca(false); cerca.focus(); }
    });
  }

  /* ---------- Scorrimento morbido (solo mouse e trackpad) ----------
     La rotella non salta: la pagina scivola verso la destinazione e rallenta.
     Lo scroll resta quello nativo del browser, quindi elementi fissi, ancore,
     tastiera e lettori di schermo funzionano come sempre. */
  if (!reduceMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const EASE = 0.085;
    const root = document.documentElement;
    let target = window.scrollY;
    let current = window.scrollY;
    let raf = 0;
    let driving = false;
    let last = 0;
    const max = () => root.scrollHeight - window.innerHeight;

    // stessa velocità a 60, 120 Hz o su macchine lente
    const step = (t) => {
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 1 / 60;
      last = t;
      current += (target - current) * (1 - Math.pow(1 - EASE, dt * 60));
      if (Math.abs(target - current) < 0.5) current = target;
      driving = true;
      window.scrollTo({ top: current, behavior: 'instant' });
      raf = current !== target ? requestAnimationFrame(step) : 0;
      if (!raf) last = 0;
    };

    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      // i pannelli con scorrimento proprio scorrono da soli
      const inner = e.target.closest('.comanda__panel, .tabs__list, .chips, dialog');
      if (inner && (inner.open || inner.scrollHeight > inner.clientHeight)) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1;
      if (!raf) { current = window.scrollY; target = current; }
      target = Math.max(0, Math.min(max(), target + e.deltaY * unit));
      if (!raf) raf = requestAnimationFrame(step);
    }, { passive: false });

    // Se lo scroll arriva da altro (tastiera, ancore, barra), ci si riallinea
    window.addEventListener('scroll', () => {
      if (driving) { driving = false; return; }
      if (!raf) { current = window.scrollY; target = current; }
    }, { passive: true });

    ['keydown', 'mousedown', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      current = window.scrollY; target = current;
    }, { passive: true }));
  }

  /* ---------- La comanda ---------- */
  const comanda = $('[data-comanda]');
  if (!comanda) return;
  const STORE = 'thimpasto-comanda-v1';
  const RING = '<svg class="price__ring" viewBox="0 0 64 30" preserveAspectRatio="none" aria-hidden="true"><path pathLength="100" d="M52 4.8C42 1.2 15.5 1.7 6.8 7.6-1.6 13.3 6.3 26.4 30.2 27c17.2.4 31.6-4.6 31.8-12.5.2-5.1-6.8-9-16.8-10.6"/></svg>';
  const toggle = $('[data-comanda-toggle]', comanda);
  const panel = $('[data-comanda-panel]', comanda);
  const list = $('[data-comanda-list]', comanda);
  const countEl = $('[data-comanda-count]', comanda);
  const totalEl = $('[data-comanda-total]', comanda);
  const titleEl = $('[data-comanda-title]', comanda);
  const subEl = $('[data-comanda-sub]', comanda);
  const SIZE = { normale: '', maxi: 'maxi', unico: '' };
  const FORMATO = { normale: 'Normale', maxi: 'Maxi', unico: 'Prezzo' };

  const TTL = 8 * 60 * 60 * 1000; // la comanda vale per una serata
  let order = [];
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && Array.isArray(saved.items) && Date.now() - saved.t < TTL) {
      order = saved.items.filter((l) => l && l.key && l.qty > 0);
    } else {
      localStorage.removeItem(STORE);
    }
  } catch (e) { order = []; }

  const save = () => {
    try {
      if (order.length) localStorage.setItem(STORE, JSON.stringify({ t: Date.now(), items: order }));
      else localStorage.removeItem(STORE);
    } catch (e) { /* navigazione privata: pazienza */ }
  };

  // Trasforma i prezzi in pulsanti
  const buttons = new Map();
  $$('.item .price[data-price]').forEach((span) => {
    const li = span.closest('.item');
    const size = span.dataset.size;
    const key = `${li.dataset.id}|${size}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = span.className;
    btn.dataset.key = key;
    btn.dataset.name = li.dataset.name;
    btn.dataset.size = size;
    btn.dataset.price = span.dataset.price;
    btn.innerHTML = `${size === 'unico' ? '' : `<span class="price__f">${FORMATO[size]}</span>`}<span class="price__n">${$('.price__n', span).textContent}${RING}</span><span class="price__qty" aria-hidden="true"></span>`;
    span.replaceWith(btn);
    buttons.set(key, btn);
  });

  // Una comanda salvata usa sempre nomi e prezzi del listino attuale; le voci tolte dal menu spariscono.
  order = order.filter((l) => buttons.has(l.key)).map((l) => {
    const b = buttons.get(l.key);
    return { ...l, name: b.dataset.name, size: b.dataset.size, price: Number(b.dataset.price) };
  });

  const describe = (line) => `${line.name}${SIZE[line.size] ? ` ${SIZE[line.size]}` : ''}`;

  function syncButtons() {
    buttons.forEach((btn, key) => {
      const line = order.find((l) => l.key === key);
      const qty = line ? line.qty : 0;
      const sizeWord = btn.dataset.size === 'unico' ? '' : ` ${btn.dataset.size}`;
      btn.classList.toggle('is-on', qty > 0);
      $('.price__qty', btn).textContent = qty > 1 ? `×${qty}` : '';
      btn.setAttribute('aria-label', `${btn.dataset.name}${sizeWord}, ${euro(Number(btn.dataset.price))} euro. `
        + (qty ? `Nella comanda: ${qty}. Aggiungine un'altra.` : 'Aggiungi alla comanda.'));
    });
  }

  function render(writeKey) {
    const qty = order.reduce((s, l) => s + l.qty, 0);
    const total = order.reduce((s, l) => s + l.qty * l.price, 0);
    // Vuota, la barra spiega come si usa; dal primo tocco diventa il conto
    const empty = qty === 0;
    if (comanda.classList.contains('is-empty') && !empty) comanda.classList.add('is-nata');
    comanda.classList.toggle('is-empty', empty);
    titleEl.textContent = empty ? 'Fai la tua comanda' : 'La tua comanda';
    subEl.textContent = empty ? 'Tocca un prezzo per iniziare.' : 'Promemoria, non inviata';
    setOpen(!empty && !panel.hidden);
    countEl.innerHTML = `<span class="comanda__n">${qty}</span><span class="vh">${qty === 1 ? ' voce' : ' voci'}</span>`;
    totalEl.textContent = `${euro(total)} €`;
    const isOpen = !panel.hidden;
    list.innerHTML = '';
    order.forEach((line) => {
      const li = document.createElement('li');
      li.className = 'c-line';
      const size = SIZE[line.size];
      li.innerHTML = `
        <span class="c-line__what">${line.name}${size ? ` <small>${size}</small>` : ''}</span>
        <span class="c-step">
          <button type="button" data-dec="${line.key}" aria-label="Togli una ${describe(line)}"><svg class="icon" aria-hidden="true"><use href="#i-minus"></use></svg></button>
          <output aria-label="Quantità ${describe(line)}">${line.qty}</output>
          <button type="button" data-inc="${line.key}" aria-label="Aggiungi una ${describe(line)}"><svg class="icon" aria-hidden="true"><use href="#i-plus"></use></svg></button>
        </span>
        <span class="c-line__price">${euro(line.qty * line.price)}</span>`;
      list.appendChild(li);
      if (isOpen && line.key === writeKey) write(li.querySelector('.c-line__what'));
    });
    syncButtons();
    makeRoom();
  }

  function setOpen(open) {
    // Da vuota non c'è niente da aprire: il pulsante mostra solo come si fa
    if (order.length) toggle.setAttribute('aria-expanded', String(open));
    else toggle.removeAttribute('aria-expanded');
    panel.hidden = !open;
  }

  function add(key, name, size, price) {
    const line = order.find((l) => l.key === key);
    if (line) line.qty += 1;
    else order.push({ key, name, size, price, qty: 1 });
    $$('.price.is-demo').forEach((x) => x.classList.remove('is-demo'));
    save();
    render(key);
    const l = order.find((x) => x.key === key);
    announce(`${describe(l)} nella comanda: ${l.qty}. Totale ${euro(order.reduce((s, x) => s + x.qty * x.price, 0))} euro.`);
  }

  function change(key, delta) {
    const line = order.find((l) => l.key === key);
    if (!line) return;
    line.qty += delta;
    if (line.qty <= 0) order = order.filter((l) => l !== line);
    save();
    render();
    announce(line.qty > 0 ? `${describe(line)}: ${line.qty}` : `${describe(line)} tolta dalla comanda`);
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button.price');
    if (btn) {
      add(btn.dataset.key, btn.dataset.name, btn.dataset.size, Number(btn.dataset.price));
      return;
    }
    const inc = e.target.closest('[data-inc]');
    if (inc) { change(inc.dataset.inc, 1); return; }
    const dec = e.target.closest('[data-dec]');
    if (dec) {
      const key = dec.dataset.dec;
      change(key, -1);
      // Se la riga sparisce, il focus va sul pulsante della comanda
      if (!order.find((l) => l.key === key)) toggle.focus();
    }
  });

  // Comanda vuota: cerchia per un attimo il primo prezzo che si vede, così si capisce il gesto
  let demoTimer;
  function demo() {
    const tabsBottom = $('.tabs').getBoundingClientRect().bottom;
    const visible = () => [...buttons.values()].find((b) => {
      const r = b.getBoundingClientRect();
      return r.height && r.top > tabsBottom + 56 && r.bottom < comanda.getBoundingClientRect().top;
    });
    const run = (b) => {
      if (!b || order.length) return;
      clearTimeout(demoTimer);
      $$('.price.is-demo').forEach((x) => x.classList.remove('is-demo'));
      b.classList.add('is-demo');
      demoTimer = setTimeout(() => b.classList.remove('is-demo'), 1800);
    };
    announce('Tocca il prezzo di una voce del menu per aggiungerla alla comanda.');
    const now = visible();
    if (now) { run(now); return; }
    const first = [...buttons.values()].find((b) => b.getClientRects().length);
    if (!first) return;
    first.closest('.item').scrollIntoView({ block: 'start' });
    setTimeout(() => run(first), 700);
  }

  toggle.addEventListener('click', () => {
    if (order.length) setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    else demo();
  });
  $('[data-comanda-clear]', comanda).addEventListener('click', () => {
    order = [];
    save();
    render();
    announce('Comanda svuotata');
    toggle.focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });

  // Sul computer la barra vuota non deve coprire ricerca e filtri appena si apre la pagina
  const chips = $('.gira') || $('.chips');
  const wide = window.matchMedia('(min-width: 1024px)');
  const makeRoom = () => {
    const covers = wide.matches && !order.length && chips && chips.getBoundingClientRect().bottom > window.innerHeight - 112;
    comanda.classList.toggle('is-attesa', Boolean(covers));
  };
  window.addEventListener('scroll', makeRoom, { passive: true });
  window.addEventListener('resize', makeRoom, { passive: true });

  comanda.hidden = false;
  document.body.classList.add('has-comanda');
  document.documentElement.classList.add('has-comanda');
  render();

  // I prezzi di una pizza come bottoni grandi: gli stessi nella scheda e nella roulette
  function mettiPrezzi(li, dove, nota, classe) {
    dove.innerHTML = '';
    $$('button.price', li).forEach((b) => {
      const p = document.createElement('button');
      p.type = 'button';
      p.className = classe;
      p.innerHTML = `<span>${FORMATO[b.dataset.size]}</span> <b>${euro(Number(b.dataset.price))} €</b>`;
      const quante = () => (order.find((l) => l.key === b.dataset.key) || { qty: 0 }).qty;
      if (quante()) p.dataset.n = `×${quante()}`;
      p.addEventListener('click', () => {
        add(b.dataset.key, b.dataset.name, b.dataset.size, Number(b.dataset.price));
        const qty = quante();
        p.classList.add('is-on');
        p.dataset.n = `×${qty}`;
        nota.textContent = `In comanda: ${qty} × ${b.dataset.name}${b.dataset.size === 'maxi' ? ' maxi' : ''}.`;
      });
      dove.appendChild(p);
    });
  }

  /* ---------- La pizza da vicino ----------
     Tocchi una riga e la pizza si apre grande, con i prezzi da mettere in comanda.
     Si chiude con la X, toccando fuori, con Esc o trascinandola giù. */
  const scheda = $('[data-scheda]');
  if (scheda && scheda.showModal) {
    const foglio = $('[data-scheda-foglio]', scheda);
    const grande = Object.assign(new Image(960, 960), { className: 'scheda__foto', decoding: 'async' });
    foglio.prepend(grande);

    const apri = (li) => {
      const nome = li.dataset.name;
      const mini = $('.item__foto', li);
      // intanto che arriva la foto grande si vede la miniatura, che c'è già
      grande.style.backgroundImage = mini ? `url("${mini.currentSrc || mini.src}")` : '';
      grande.src = li.dataset.foto;
      grande.alt = `Pizza ${nome}, foto illustrativa`;
      $('.scheda__nome', scheda).textContent = nome;
      $('[data-scheda-ing]', scheda).textContent = ($('.item__ing', li) || {}).textContent || '';
      const nota = $('[data-scheda-nota]', scheda);
      nota.textContent = 'Tocca il prezzo e va in comanda.';
      mettiPrezzi(li, $('[data-scheda-prezzi]', scheda), nota, 'scheda__prezzo');
      foglio.style.translate = '';
      scheda.showModal();
      scheda.scrollTop = 0;
    };

    $$('#pizze .item[data-foto]').forEach((li) => {
      const nome = $('.item__name', li);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'item__apri';
      b.setAttribute('aria-haspopup', 'dialog');
      b.textContent = li.dataset.name;
      b.insertAdjacentHTML('beforeend', '<span class="vh">, guardala da vicino</span>');
      nome.firstChild.replaceWith(b);
      b.addEventListener('click', () => apri(li));
    });

    $('[data-scheda-chiudi]', scheda).addEventListener('click', () => scheda.close());
    scheda.addEventListener('click', (e) => { if (e.target === scheda) scheda.close(); });

    let da = null;
    let giu = 0;
    foglio.addEventListener('touchstart', (e) => {
      da = e.touches.length === 1 && scheda.scrollTop <= 0 ? e.touches[0].clientY : null;
      giu = 0;
    }, { passive: true });
    foglio.addEventListener('touchmove', (e) => {
      if (da === null) return;
      giu = Math.max(0, e.touches[0].clientY - da);
      foglio.style.transition = 'none';
      foglio.style.translate = giu > 6 ? `0 ${giu}px` : '';
    }, { passive: true });
    const lascia = () => {
      foglio.style.transition = '';
      if (da !== null && giu > 96) scheda.close();
      else foglio.style.translate = '';
      da = null;
    };
    foglio.addEventListener('touchend', lascia);
    foglio.addEventListener('touchcancel', () => { giu = 0; lascia(); });
  }

  /* ---------- Al tavolo ----------
     Il QR dei tavoli apre /menu/?tavolo: lì non serve chiamare, serve far leggere la comanda
     a chi prende l'ordine. Vale finché la scheda del browser resta aperta. */
  let alTavolo = new URLSearchParams(window.location.search).has('tavolo');
  try {
    if (alTavolo) sessionStorage.setItem('thimpasto-tavolo', '1');
    alTavolo = alTavolo || sessionStorage.getItem('thimpasto-tavolo') === '1';
  } catch (e) { /* navigazione privata: vale solo per questa pagina */ }
  document.documentElement.classList.toggle('al-tavolo', alTavolo);

  const mostra = $('[data-mostra]');
  if (mostra && mostra.showModal) {
    const posto = [...buttons.keys()]; // nell'ordine del menu: prima le pizze, in fondo le bibite
    const COSA = { dolci: 'Pizza dolce', fresine: 'Fresina calda' };
    let sveglio = null;
    const altre = () => { $('[data-mostra-altre]', mostra).hidden = mostra.scrollHeight - mostra.scrollTop - mostra.clientHeight < 8; };
    mostra.addEventListener('scroll', altre, { passive: true });
    const apriMostra = () => {
      if (!order.length) { demo(); return; }
      const righe = [...order].sort((a, b) => posto.indexOf(a.key) - posto.indexOf(b.key));
      const daMangiare = righe.filter((l) => !l.key.startsWith('bibite')).reduce((s, l) => s + l.qty, 0);
      $('#mostra-t').textContent = daMangiare > 1 ? 'Ecco cosa prendiamo.' : 'Ecco cosa prendo.';
      const lista = $('[data-mostra-lista]', mostra);
      lista.innerHTML = '';
      righe.forEach((l) => {
        const li = document.createElement('li');
        const sotto = [COSA[l.key.split('-')[0]], l.size === 'maxi' ? 'Maxi' : ''].filter(Boolean).join(', ');
        li.innerHTML = `<span class="mostra__n insegna">${l.qty}</span><span class="mostra__v insegna"></span>${sotto ? `<span class="mostra__s">${sotto}</span>` : ''}`;
        $('.mostra__v', li).textContent = l.name;
        lista.appendChild(li);
      });
      $('[data-mostra-totale]', mostra).textContent = `${euro(righe.reduce((s, l) => s + l.qty * l.price, 0))} €`;
      mostra.classList.remove('is-lunga');
      mostra.showModal();
      mostra.scrollTop = 0;
      // se è lunga si stringe; se ancora non ci sta, lo dice: chi serve non deve saltare niente
      mostra.classList.toggle('is-lunga', mostra.scrollHeight > mostra.clientHeight + 1);
      altre();
      // lo schermo non si spegne mentre chi serve sta leggendo
      if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => { if (mostra.open) sveglio = w; else w.release(); }).catch(() => {});
    };
    $$('[data-mostra-apri]').forEach((b) => b.addEventListener('click', apriMostra));
    $('[data-mostra-chiudi]', mostra).addEventListener('click', () => mostra.close());
    mostra.addEventListener('close', () => { if (sveglio) { sveglio.release(); sveglio = null; } });
  }

  /* ---------- La roulette ----------
     La ruota è l'impasto steso, con sei nomi intorno. Ogni nome cambia quando passa in basso,
     nascosto dal pannello: così girano tutte le pizze e non solo sei. Gira solo tra quelle
     che ricerca e filtri stanno mostrando, tutte con la stessa probabilità. */
  const ruota = $('[data-ruota]');
  const gira = $('[data-gira]');
  if (!ruota || !gira || !ruota.showModal) return;
  gira.hidden = false;
  makeRoom(); // adesso che il bottone si vede, la barra sa se lo copre

  const NOMI = 6;
  const PASSO = 360 / NOMI;
  const DURATA = 3600;
  const TAG = { rossa: 'rosse', bianca: 'bianche', piccante: 'piccanti', vegetale: 'senza carne né pesce' };
  const disco = $('[data-ruota-disco]', ruota);
  const tacca = $('[data-ruota-tacca]', ruota);
  const foto = Object.assign(new Image(960, 960), { className: 'ruota__foto', alt: '', hidden: true });
  disco.after(foto);
  const ricetta = $('[data-ruota-ricetta]', ruota);
  const prezzi = $('[data-ruota-prezzi]', ruota);
  const nota = $('[data-ruota-nota]', ruota);
  const ancora = $('[data-ruota-ancora]', ruota);
  const nomi = Array.from({ length: NOMI }, (_, i) => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('transform', `rotate(${i * PASSO} 100 100)`);
    g.innerHTML = '<text text-anchor="middle"><textPath href="#ruota-arco" startOffset="50%"></textPath></text>';
    $('[data-ruota-nomi]', ruota).appendChild(g);
    return $('textPath', g);
  });
  let angolo = 0;
  let giro = 0;
  let ultima = null;

  const mescola = (a) => a.map((x) => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

  function scelte() {
    const tutte = $$('#pizze .item');
    const viste = tutte.filter((li) => !li.hidden);
    // con una pizza sola, o nessuna, non c'è niente da girare: si torna a tutte
    if (viste.length < 2) return { pizze: tutte, quali: 'del menu' };
    const tag = ($('input[name="finder-f"]:checked') || {}).value;
    if ($('[data-finder-q]').value.trim()) return { pizze: viste, quali: 'che hai cercato' };
    return { pizze: viste, quali: TAG[tag] || 'del menu' };
  }

  /* La ruota si ferma e l'impasto si condisce: la salsa si allarga, poi cadono la mozzarella e
     un pezzo alla volta gli ingredienti di quella pizza. La disposizione nasce dal nome, quindi
     la stessa pizza è sempre condita allo stesso modo. Le immagini partono mentre la ruota gira. */
  const CONDIMENTI = JSON.parse($('#condimenti').textContent);
  const CADE = 340;
  const tela = Object.assign(document.createElement('canvas'), { className: 'ruota__condita' });
  $('.ruota__impasto', disco).after(tela);
  const pronte = new Map();
  let mano = 0;
  let condisce = 0;

  const carica = (src) => {
    if (!pronte.has(src)) {
      pronte.set(src, new Promise((si) => {
        const im = new Image();
        im.onload = () => si(im);
        im.onerror = () => { pronte.delete(src); si(null); };
        im.src = src;
      }));
    }
    return pronte.get(src);
  };
  const strati = (li) => li.dataset.strati.split(' ').filter(Boolean).map((i) => CONDIMENTI[i]);
  const prepara = (li) => Promise.all(strati(li).map(async (s) => ({ ...s, im: (await Promise.all(s.foto.map(carica))).filter(Boolean) })));

  function dado(nome) {
    let s = 2166136261;
    for (const c of nome) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ogni pezzo va dove c'è più spazio, come farebbe una mano
  function posti(quanti, r, caso, presi) {
    const qui = [];
    for (let i = 0; i < quanti; i += 1) {
      let meglio = [-1, 0, 0];
      for (let j = 0; j < 40; j += 1) {
        const a = caso() * Math.PI * 2;
        const d = Math.sqrt(caso()) * r;
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d;
        let v = 9;
        presi.forEach((p) => { v = Math.min(v, Math.hypot(x - p[0], y - p[1])); });
        qui.forEach((p) => { v = Math.min(v, Math.hypot(x - p[0], y - p[1]) * 0.62); });
        if (v > meglio[0]) meglio = [v, x, y];
      }
      qui.push([meglio[1], meglio[2]]);
    }
    presi.push(...qui);
    return qui;
  }

  // l'ombra si prepara una volta sola: sfocarla a ogni fotogramma peserebbe sui telefoni
  function conOmbra(im, lato) {
    const o = document.createElement('canvas');
    const b = lato * 0.12;
    o.width = o.height = Math.ceil(lato + b * 4);
    const c = o.getContext('2d');
    c.shadowColor = 'rgb(40 14 6 / 0.5)';
    c.shadowBlur = b;
    c.shadowOffsetX = o.width * 2;
    c.drawImage(im, b * 2 - o.width * 2, b * 2, lato, lato);
    return o;
  }

  async function condisci(li) {
    const io = mano;
    const fatti = await prepara(li);
    if (io !== mano) return;
    const L = Math.round(tela.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    if (!L) return;
    tela.width = tela.height = L;
    const c = tela.getContext('2d');
    const fermi = Object.assign(document.createElement('canvas'), { width: L, height: L });
    const f = fermi.getContext('2d');
    [c, f].forEach((x) => x.translate(L / 2, L / 2));
    const caso = dado(li.dataset.name);
    // la luce viene sempre dall'alto, anche se l'impasto si è fermato girato
    const g = (angolo * Math.PI) / 180;
    const giu = [Math.sin(g), Math.cos(g)];
    const basi = fatti.filter((s) => !s.lato && s.im[0]);
    const sopra = fatti.filter((s) => s.lato && s.im[0]);
    const tanti = sopra.reduce((n, s) => n + s.quanti, 0);
    const meno = Math.min(1, 44 / tanti);
    const presi = [];
    const pezzi = [];
    let t = basi.length ? 420 : 60;
    sopra.forEach((s) => {
      const lato = (s.lato / 1000) * L;
      const im = s.im.map((x) => [x, conOmbra(x, lato)]);
      const mozzarella = s.im.length > 1;
      posti(Math.round(s.quanti * meno * (mozzarella && !basi.length ? 1.35 : 1)), 0.335, caso, mozzarella ? [] : presi).forEach(([x, y], i) => {
        pezzi.push({ im: im[i % im.length], lato, x: x * L, y: y * L, giro: caso() * Math.PI * 2, k: 0.86 + caso() * 0.28, t });
        t += 1000 / (tanti * meno + 6);
      });
      t += 60;
    });

    const posa = (x, p, pezzo) => {
      const q = 1 - p;
      const k = pezzo.k * (1 + 1.5 * q * q);
      const lato = pezzo.lato * k;
      const [im, ombra] = pezzo.im;
      const lo = ombra.width * k * (1 + q * 0.3);
      const su = L * (0.006 + 0.09 * q);
      x.save();
      x.globalAlpha = p * p;
      x.translate(pezzo.x + giu[0] * su, pezzo.y + giu[1] * su);
      x.rotate(pezzo.giro);
      x.drawImage(ombra, -lo / 2, -lo / 2, lo, lo);
      x.restore();
      x.save();
      x.globalAlpha = Math.min(1, p * 3);
      x.translate(pezzo.x, pezzo.y);
      x.rotate(pezzo.giro + q * 0.9);
      x.drawImage(im, -lato / 2, -lato / 2, lato, lato);
      x.restore();
    };
    const spalma = (x, p) => basi.forEach((s) => {
      const k = L * (1 - Math.pow(1 - p, 3));
      x.save();
      x.rotate((1 - p) * -1.6);
      x.globalAlpha = Math.min(1, p * 4);
      x.drawImage(s.im[0], -k / 2, -k / 2, k, k);
      x.restore();
    });

    if (reduceMotion) {
      spalma(c, 1);
      pezzi.forEach((p) => posa(c, 1, p));
      return;
    }
    let t0 = 0;
    let primo = 0;
    let steso = false;
    const passo = (ora) => {
      if (io !== mano) return;
      t0 = t0 || ora;
      const dt = ora - t0;
      c.clearRect(-L / 2, -L / 2, L, L);
      if (!steso && dt >= 480) { spalma(f, 1); steso = true; }
      if (steso) c.drawImage(fermi, -L / 2, -L / 2); else spalma(c, Math.min(1, dt / 480));
      for (let i = primo; i < pezzi.length && pezzi[i].t <= dt; i += 1) {
        const p = Math.min(1, (dt - pezzi[i].t) / CADE);
        posa(c, 1 - Math.pow(1 - p, 2.2), pezzi[i]);
        if (p === 1 && i === primo && steso) { posa(f, 1, pezzi[i]); primo += 1; }
      }
      if (primo < pezzi.length || !steso) condisce = requestAnimationFrame(passo);
    };
    condisce = requestAnimationFrame(passo);
  }

  function ferma(li) {
    ultima = li;
    ruota.classList.remove('is-gira');
    ruota.classList.add('is-ferma');
    ancora.removeAttribute('aria-disabled');
    tacca.style.rotate = '';
    const ing = $('.item__ing', li);
    ricetta.innerHTML = '<b></b> <span></span>';
    ricetta.firstChild.textContent = ing ? `${li.dataset.name}:` : li.dataset.name;
    ricetta.lastChild.textContent = ing ? `${ing.textContent}.` : '';
    nota.textContent = 'Tocca il prezzo e la metto in comanda.';
    mettiPrezzi(li, prezzi, nota, 'ruota__prezzo');
    tela.width = 0;
    foto.hidden = !li.dataset.foto;
    if (foto.hidden) condisci(li);
    ruota.classList.toggle('con-foto', !foto.hidden);
  }

  function via() {
    cancelAnimationFrame(giro);
    const { pizze: tra, quali } = scelte();
    const altre = tra.filter((li) => li !== ultima);
    const li = altre[Math.floor(Math.random() * altre.length)];
    ruota.classList.remove('is-ferma');
    ruota.classList.add('is-gira');
    ancora.setAttribute('aria-disabled', 'true');
    ricetta.textContent = `Ne scelgo una tra le ${tra.length} ${quali}.`;
    nota.textContent = '';
    foto.hidden = true;
    ruota.classList.remove('con-foto');
    mano += 1;
    cancelAnimationFrame(condisce);
    if (li.dataset.foto) foto.src = li.dataset.foto; else prepara(li);

    // il giro: tre volte e un pezzo, poi rallenta fino a portare in cima il posto k
    const k = Math.floor(Math.random() * NOMI);
    const da = angolo;
    const a = da + 1080 + ((((-k * PASSO - da) % 360) + 360) % 360);
    let mazzo = [];
    const pesca = () => {
      if (!mazzo.length) mazzo = mescola(tra.filter((x) => x !== li || tra.length < NOMI));
      return mazzo.pop().dataset.name;
    };
    nomi.forEach((t, i) => {
      t.parentNode.classList.toggle('vince', i === k);
      if (!t.textContent) t.textContent = pesca();
    });
    if (reduceMotion) {
      angolo = a % 360;
      disco.style.rotate = `${angolo}deg`;
      nomi[k].textContent = li.dataset.name;
      ferma(li);
      return;
    }
    const sotto = (i, g) => Math.floor((i * PASSO + g - 180) / 360);
    let prima = da;
    let t0 = 0;
    const passo = (t) => {
      t0 = t0 || t;
      const p = Math.min(1, (t - t0) / DURATA);
      const g = a - (a - da) * Math.pow(1 - p, 3.4);
      nomi.forEach((n, i) => {
        if (sotto(i, g) !== sotto(i, prima)) n.textContent = i === k && a - g < 360 ? li.dataset.name : pesca();
      });
      // la tacca si piega quando passa un nome, come sulla ruota vera
      const resto = (((g + PASSO / 2) % PASSO) + PASSO) % PASSO;
      tacca.style.rotate = `${p < 1 ? (Math.max(0, 1 - resto / 22) * Math.min(1, (g - prima) / 0.6) * 26).toFixed(1) : 0}deg`;
      disco.style.rotate = `${g.toFixed(2)}deg`;
      prima = g;
      if (p < 1) { giro = requestAnimationFrame(passo); return; }
      angolo = a % 360;
      disco.style.rotate = `${angolo}deg`;
      ferma(li);
    };
    giro = requestAnimationFrame(passo);
  }

  gira.addEventListener('click', () => {
    ruota.showModal();
    via();
  });
  ancora.addEventListener('click', () => { if (!ruota.classList.contains('is-gira')) via(); });
  $('[data-ruota-chiudi]', ruota).addEventListener('click', () => ruota.close());
  ruota.addEventListener('close', () => {
    cancelAnimationFrame(giro);
    angolo = ((parseFloat(disco.style.rotate) || 0) % 360);
  });
})();
