// Language + theme switches, chart tooltips (hover, tap and arrow keys), print button.
(() => {
  const root = document.documentElement;
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage may be unavailable */ } };
  const tip = document.querySelector('.tip');

  // ---------- language ----------
  const setLang = (l) => {
    root.dataset.lang = l;
    root.lang = l;
    store('lang', l);
    document.querySelectorAll('[data-set-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setLang === l)));
    hideTip();
  };
  document.querySelectorAll('[data-set-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.setLang)));

  // ---------- theme ----------
  const paintThemeColor = () => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = root.dataset.theme === 'light' ? '#f2f3f8' : '#05060a';
  };
  document.querySelectorAll('[data-toggle-theme]').forEach((b) => b.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    store('theme', root.dataset.theme);
    paintThemeColor();
  }));
  paintThemeColor();

  document.querySelectorAll('[data-print]').forEach((b) => b.addEventListener('click', () => window.print()));
  document.querySelectorAll('[data-scroll-end]').forEach((el) => { el.scrollLeft = el.scrollWidth; });

  // ---------- tooltips ----------
  const LBL = {
    en: { c: ['contribution', 'contributions'], none: 'No contributions', w: ['workout', 'workouts'], rest: 'Rest day', h: 'h', min: 'min', km: 'km', week: 'Week of',
      sports: { run: 'Run', bike: 'Bike', swim: 'Swim', other: 'Strength & other' } },
    uk: { c: ['внесок', 'внески', 'внесків'], none: 'Без внесків', w: ['тренування', 'тренування', 'тренувань'], rest: 'День відпочинку', h: 'год', min: 'хв', km: 'км', week: 'Тиждень з',
      sports: { run: 'Біг', bike: 'Вело', swim: 'Плавання', other: 'Сила та інше' } },
  };
  const lang = () => (root.dataset.lang === 'uk' ? 'uk' : 'en');
  const locale = () => (lang() === 'uk' ? 'uk-UA' : 'en-GB');
  const plural = (n, f) => {
    if (f.length === 2) return n === 1 ? f[0] : f[1];
    const a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? f[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? f[1] : f[2];
  };
  const day = (k) => new Date(`${k}T00:00:00Z`).toLocaleDateString(locale(), { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const num = (v, d) => Number(v).toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const row = (sport, value) => {
    const r = el('div', 'row');
    r.append(el('i', `key ${sport}`), el('span', null, LBL[lang()].sports[sport] || sport), el('span', null, value));
    return r;
  };

  function fill(t) {
    const L = LBL[lang()];
    tip.replaceChildren();
    if (t.dataset.n != null) { // GitHub day
      const n = Number(t.dataset.n);
      tip.append(el('strong', null, n ? `${num(n, 0)} ${plural(n, L.c)}` : L.none), el('div', 'd', day(t.dataset.d)));
    } else if (t.dataset.w != null) { // training day
      const items = t.dataset.w ? t.dataset.w.split(';').map((s) => s.split(',')) : [];
      tip.append(el('strong', null, items.length ? `${items.length} ${plural(items.length, L.w)}` : L.rest), el('div', 'd', day(t.dataset.d)));
      items.forEach(([s, min, km]) => tip.append(row(s, `${min} ${L.min}${km ? ` · ${num(km, 1)} ${L.km}` : ''}`)));
    } else if (t.dataset.s != null) { // training week
      const parts = t.dataset.s.split(';').map((s) => s.split(':'));
      const total = parts.reduce((a, [, h]) => a + Number(h), 0);
      const wk = new Date(`${t.dataset.wk}T00:00:00Z`).toLocaleDateString(locale(), { timeZone: 'UTC', day: 'numeric', month: 'short' });
      tip.append(el('strong', null, `${num(total, 1)} ${L.h}`), el('div', 'd', `${L.week} ${wk}`));
      parts.filter(([, h]) => Number(h) > 0).forEach(([s, h]) => tip.append(row(s, `${num(h, 1)} ${L.h}`)));
    }
  }
  function place(t) {
    const r = t.getBoundingClientRect();
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const x = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
    let y = r.top - h - 10;
    if (y < 8) y = r.bottom + 10;
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }
  let active = null;
  function show(t) {
    if (!tip || !t) return;
    if (active) active.classList.remove('on');
    active = t;
    t.classList.add('on');
    fill(t);
    place(t);
  }
  function hideTip() {
    if (active) active.classList.remove('on');
    active = null;
    if (tip) tip.hidden = true;
  }
  const MARKS = '.hm-grid i, .wcol';
  document.addEventListener('pointerover', (e) => { const t = e.target.closest(MARKS); if (t) show(t); });
  document.addEventListener('pointerout', (e) => { const t = e.target.closest(MARKS); if (t && !t.contains(e.relatedTarget)) hideTip(); });
  window.addEventListener('scroll', hideTip, { passive: true });

  // Arrow keys walk through days (grid: ←/→ = week, ↑/↓ = day) or weeks (bar chart).
  document.querySelectorAll('[data-heat]').forEach((g) => {
    const weeks = g.dataset.heat === 'weeks';
    const items = () => [...g.querySelectorAll(weeks ? '.wcol' : 'i')];
    let idx = -1;
    g.addEventListener('focus', () => { const it = items(); if (idx < 0) idx = it.length - 1; show(it[idx]); });
    g.addEventListener('blur', hideTip);
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { hideTip(); return; }
      const step = { ArrowLeft: weeks ? -1 : -7, ArrowRight: weeks ? 1 : 7, ArrowUp: weeks ? 0 : -1, ArrowDown: weeks ? 0 : 1 }[e.key];
      if (step == null) return;
      e.preventDefault();
      const it = items();
      idx = Math.max(0, Math.min(it.length - 1, idx + step));
      it[idx].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      show(it[idx]);
    });
  });


  // ---------- motion: parallax, reveal on scroll, charts that fill in ----------
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!still && 'IntersectionObserver' in window) {
    let ticking = false;
    const paint = () => { root.style.setProperty('--sy', String(window.scrollY)); ticking = false; };
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(paint); } }, { passive: true });
    paint();

    const reveal = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); }
    }), { threshold: 0.01 });
    document.querySelectorAll('.sec > *, .hero > *, .paper > *, .proj, .fcard').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.9) return; // already on screen: no flash
      el.classList.add('rv');
      reveal.observe(el);
    });

    // GitHub and training grids start grey; the coloured days fly in from the right, week by week.
    const play = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      play.unobserve(e.target);
      requestAnimationFrame(() => e.target.classList.add('play'));
    }), { threshold: 0.35 });
    document.querySelectorAll('.hm-grid').forEach((g) => {
      const cells = [...g.children];
      const weeks = Math.ceil(cells.length / 7);
      cells.forEach((c, i) => {
        const wk = Math.floor(i / 7), dy = i % 7;
        c.style.setProperty('--d', `${wk * 22 + dy * 9}ms`);
        c.style.setProperty('--fx', `${(weeks - wk) * 6 + 40}px`);
        c.style.setProperty('--fy', `${(dy - 3) * 6}px`);
        c.querySelectorAll('b').forEach((b) => { b.style.setProperty('--d', `${wk * 22 + dy * 9}ms`); b.style.setProperty('--fx', `${(weeks - wk) * 6 + 40}px`); });
      });
      g.classList.add('anim');
      play.observe(g);
    });

    // Numbers roll like an odometer when they come into view.
    const roll = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      roll.unobserve(e.target);
      const strips = [...e.target.querySelectorAll('.odo-s')];
      strips.forEach((s) => { s.style.transform = `translate3d(0, ${-1.12 * Number(s.dataset.to)}em, 0)`; });
      // once the last digit lands, swap the drums for plain text so spacing and copy/paste are natural
      const ms = Math.max(0, ...strips.map((s) => parseFloat(s.style.getPropertyValue('--t')) * 1000 + parseFloat(s.style.getPropertyValue('--dl'))));
      const settle = () => {
        e.target.querySelectorAll('.odo').forEach((o) => o.replaceWith(document.createTextNode(String(Number(o.firstChild.dataset.to) % 10))));
        e.target.querySelectorAll('.odo-sr').forEach((sr) => sr.remove());
        e.target.querySelectorAll('span[aria-hidden="true"]').forEach((t) => t.replaceWith(document.createTextNode(t.textContent)));
        e.target.normalize();
      };
      setTimeout(settle, ms + 120);
    }), { threshold: 0.4 });
    document.querySelectorAll('.rec-v, .stat dd, .pstats dd').forEach((el) => {
      let n = 0;
      const walk = (node) => {
        [...node.childNodes].forEach((c) => {
          if (c.nodeType === 1) { if (c.tagName !== 'SMALL') walk(c); return; }
          if (c.nodeType !== 3 || !/\d/.test(c.nodeValue)) return;
          const frag = document.createDocumentFragment();
          const sr = document.createElement('span'); sr.className = 'odo-sr'; sr.textContent = c.nodeValue; frag.append(sr);
          [...c.nodeValue].forEach((ch) => {
            if (!/\d/.test(ch)) { const t = document.createElement('span'); t.setAttribute('aria-hidden', 'true'); t.textContent = ch; frag.append(t); return; }
            const d = Number(ch), laps = 1 + (n % 2);
            const box = document.createElement('span'); box.className = 'odo'; box.setAttribute('aria-hidden', 'true');
            const strip = document.createElement('span'); strip.className = 'odo-s';
            for (let k = 0; k <= laps * 10 + d; k++) { const b = document.createElement('b'); b.textContent = String(k % 10); strip.append(b); }
            strip.dataset.to = String(laps * 10 + d);
            strip.style.setProperty('--dl', `${n * 90}ms`);
            strip.style.setProperty('--t', `${1.3 + laps * 0.35}s`);
            box.append(strip); frag.append(box); n++;
          });
          c.replaceWith(frag);
        });
      };
      walk(el);
      if (n) roll.observe(el);
    });

    document.querySelectorAll('.wcols').forEach((w) => {
      w.querySelectorAll('.stack').forEach((s, i) => s.style.setProperty('--d', `${i * 45}ms`));
      w.classList.add('anim');
      play.observe(w);
    });
  }

  setLang(lang());
})();
