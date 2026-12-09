(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Spring (damping ratio + response, Apple-style) ----------
     Retargetable: calling to() mid-flight keeps current value and velocity. */
  function spring({ value = 0, damping = 1, response = 0.4, onUpdate, onRest }) {
    let x = value, v = 0, target = value, raf = 0, last = 0;
    const k = (2 * Math.PI / response) ** 2;
    const c = 4 * Math.PI * damping / response;
    const step = (t) => {
      const dt = Math.min(0.064, (t - last) / 1000 || 0.016); last = t;
      // semi-implicit Euler in small substeps for stability
      const n = Math.ceil(dt / 0.004), h = dt / n;
      for (let i = 0; i < n; i++) { v += (-k * (x - target) - c * v) * h; x += v * h; }
      onUpdate(x);
      if (Math.abs(v) < 0.5 && Math.abs(x - target) < 0.5) {
        x = target; v = 0; onUpdate(x); raf = 0; onRest && onRest(x); return;
      }
      raf = requestAnimationFrame(step);
    };
    return {
      to(t, { velocity } = {}) {
        target = t; if (velocity !== undefined) v = velocity;
        if (reduced.matches) { x = t; v = 0; onUpdate(x); cancelAnimationFrame(raf); raf = 0; onRest && onRest(x); return; }
        if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
      },
      set(val) { cancelAnimationFrame(raf); raf = 0; x = target = val; v = 0; onUpdate(x); },
      get value() { return x; },
    };
  }
  const project = (v, d = 0.998) => (v / 1000) * d / (1 - d);

  /* ---------- Nav ---------- */
  const nav = $('#nav'), toggle = $('#navToggle');
  const onScroll = () => nav.classList.toggle('is-scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', open); nav.classList.toggle('is-open', open);
  });
  $$('#navLinks a').forEach(a => a.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', 'false'); nav.classList.remove('is-open');
  }));

  /* ---------- Reveal on scroll, staggered by group ---------- */
  const io = new IntersectionObserver((entries) => {
    const batch = entries.filter(e => e.isIntersecting);
    batch.forEach((e, i) => { e.target.style.setProperty('--d', `${Math.min(i, 5) * 70}ms`); e.target.classList.add('is-in'); io.unobserve(e.target); });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  $$('.reveal').forEach(el => io.observe(el));

  /* ---------- Scroll-linked fade: script fallback ----------
     Browsers with view timelines run this in CSS. Elsewhere, compute the
     same curve from each element's position, only for elements on screen. */
  if (!CSS.supports('animation-timeline: view()') && !reduced.matches) {
    document.documentElement.classList.add('sf-js');
    const els = $$('.reveal').filter(el => !el.matches('.values__head, .faq__head'));
    const ease = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
    let queued = false;
    const paint = () => {
      queued = false;
      const vh = innerHeight;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -50 || r.top > vh + 50) continue;
        const enter = ease((vh - r.top) / Math.min(r.height * 0.7 + 1, vh * 0.35));   // 0 → 1 as it comes up
        const leave = ease((70 - r.top) / Math.max(r.height * 0.7, 120));             // 0 → 1 as it passes under the nav
        const inY = (1 - enter) * 48, outY = leave * -32;
        const s = 1 - (1 - enter) * 0.03 - leave * 0.02;
        el.style.opacity = (enter * (1 - leave)).toFixed(3);
        el.style.transform = `translateY(${(inY + outY).toFixed(1)}px) scale(${s.toFixed(4)})`;
      }
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    paint();
  }

  /* ---------- Hero image grows to full width as you scroll ---------- */
  const hero = $('.hero__photo');
  let ticking = false;
  const heroScale = () => {
    ticking = false;
    if (reduced.matches) return;
    const r = hero.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, -r.top / r.height));
    hero.style.setProperty('--hs', (1 - 0.08 * p).toFixed(4));
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(heroScale); } }, { passive: true });
  heroScale();

  /* ---------- Count-up ---------- */
  const cio = new IntersectionObserver((entries) => entries.forEach(e => {
    if (!e.isIntersecting) return; cio.unobserve(e.target);
    const el = e.target, end = +el.dataset.count, suf = el.dataset.suffix || '';
    if (reduced.matches) return;
    const t0 = performance.now(), dur = 1200;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur), eased = 1 - Math.pow(1 - p, 4);
      el.textContent = Math.round(end * eased) + suf;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  $$('[data-count]').forEach(el => cio.observe(el));

  /* ---------- Rail: buttons + mouse drag with momentum ---------- */
  const rail = $('#rail');
  const step = () => rail.querySelector('.doc').getBoundingClientRect().width + 20;
  const [prev, next] = $$('[data-rail]');
  const syncBtns = () => {
    prev.disabled = rail.scrollLeft < 4;
    next.disabled = rail.scrollLeft > rail.scrollWidth - rail.clientWidth - 4;
  };
  rail.addEventListener('scroll', syncBtns, { passive: true }); syncBtns();
  $$('[data-rail]').forEach(b => b.addEventListener('click', () =>
    rail.scrollBy({ left: +b.dataset.rail * step(), behavior: reduced.matches ? 'auto' : 'smooth' })));
  rail.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); rail.scrollBy({ left: (e.key === 'ArrowRight' ? 1 : -1) * step(), behavior: 'smooth' }); }
  });
  // Mouse only: touch already scrolls natively with momentum.
  let drag = null;
  rail.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, left: rail.scrollLeft, hist: [[e.clientX, e.timeStamp]], moved: false };
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 6) return;          // hysteresis
    if (!drag.moved) { drag.moved = true; rail.classList.add('is-dragging'); }
    rail.scrollLeft = drag.left - dx;                       // 1:1 tracking
    drag.hist.push([e.clientX, e.timeStamp]); if (drag.hist.length > 5) drag.hist.shift();
  });
  addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved) return;
    const [a, b] = [d.hist[0], d.hist[d.hist.length - 1]];
    const vx = b[1] > a[1] ? -(b[0] - a[0]) / ((b[1] - a[1]) / 1000) : 0;   // px/s in scroll direction
    const w = step();
    const target = Math.round((rail.scrollLeft + project(vx, 0.995)) / w) * w; // project momentum, snap
    const s = spring({ value: rail.scrollLeft, damping: 1, response: 0.45,
      onUpdate: x => rail.scrollLeft = x,
      onRest: () => rail.classList.remove('is-dragging') });
    s.to(Math.max(0, Math.min(target, rail.scrollWidth - rail.clientWidth)), { velocity: vx });
    rail.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); }, { capture: true, once: true });
  });

  /* ---------- "Get care today for ___" rotating word ---------- */
  const word = $('#word'), chips = $$('#specList button');
  let wi = 0, paused = false, wordTimer = 0;
  const showWord = (i) => {
    wi = i; chips.forEach((c, j) => c.classList.toggle('is-on', j === i));
    const text = chips[i].textContent.toLowerCase();
    if (reduced.matches) { word.textContent = text; return; }
    word.classList.add('is-out');
    setTimeout(() => {
      word.textContent = text; word.classList.remove('is-out'); word.classList.add('is-pre');
      void word.offsetWidth;                             // commit the start position
      word.classList.remove('is-pre');
    }, 280);
  };
  const cycle = () => { if (!paused && !document.hidden) showWord((wi + 1) % chips.length); };
  const wio = new IntersectionObserver(([e]) => {
    clearInterval(wordTimer);
    if (e.isIntersecting && !reduced.matches) wordTimer = setInterval(cycle, 2200);
  });
  wio.observe(word);
  chips.forEach((c, i) => {
    c.addEventListener('pointerenter', () => { paused = true; if (wi !== i) showWord(i); });
    c.addEventListener('focus', () => { paused = true; if (wi !== i) showWord(i); });
    c.addEventListener('pointerleave', () => { paused = false; });
    c.addEventListener('blur', () => { paused = false; });
  });
  showWord(0);

  /* ---------- Locations: segmented control ---------- */
  const LOCS = [
    { name: 'Kolkata', full: 'Roy Hospital & Medical Research Centre', addr: '142 E.M. Bypass, Panchasayar, Kolkata 700 094', appt: '033 2450 8800', enq: '033 2450 7700', email: 'care.enquiry@royhospital.org', note: '666‑bed multi‑specialty hospital' },
    { name: 'Guwahati', full: 'Roy Hospital & Research Centre', addr: 'GS Road, Christian Basti, Guwahati 781 005', appt: '0361 280 8800', enq: '0361 280 7700', email: 'guwahati@royhospital.org', note: 'Multi‑specialty care & referral centre' },
    { name: 'Barasat', full: 'Roy Medical Centre', addr: 'Jessore Road, Dakbungalow More, Barasat 700 124', appt: '033 2560 8800', enq: '033 2560 7700', email: 'barasat@royhospital.org', note: 'Outpatient clinic & diagnostic centre' },
  ];
  const tel = n => 'tel:' + n.replace(/[^\d+]/g, '');
  const locEl = $('#loc'), segBtns = $$('#seg [role="tab"]'), thumb = $('#segThumb');
  const render = (i) => {
    const L = LOCS[i];
    locEl.innerHTML = `
      <div class="loc__card"><small>${L.note}</small><h3>${L.full}, ${L.name}</h3><p>${L.addr}</p>
        <a href="https://maps.google.com/?q=${encodeURIComponent(L.full + ' ' + L.addr)}" target="_blank" rel="noopener">Get directions ›</a></div>
      <div class="loc__card"><small>Appointments</small><a href="${tel(L.appt)}">${L.appt}</a><small>Enquiries</small><a href="${tel(L.enq)}">${L.enq}</a></div>
      <div class="loc__card loc__card--sos"><small>Emergency, 24/7</small><a href="tel:+919830054108">+91 98300 54108</a><small>Email</small><a href="mailto:${L.email}" style="font-size:1rem">${L.email}</a></div>`;
  };
  const thumbSpring = spring({ damping: 0.85, response: 0.35, onUpdate: x => thumb.style.transform = `translateX(${x}px)` });
  let cur = 0;
  const select = (i, focus) => {
    segBtns.forEach((b, j) => { b.setAttribute('aria-selected', j === i); b.tabIndex = j === i ? 0 : -1; });
    if (focus) segBtns[i].focus();
    thumbSpring.to(segBtns[i].offsetLeft - 4);
    if (i === cur) return; cur = i;
    locEl.classList.add('is-swapping');
    setTimeout(() => { render(i); requestAnimationFrame(() => locEl.classList.remove('is-swapping')); }, reduced.matches ? 0 : 160);
  };
  const sizeThumb = () => { thumb.style.width = segBtns[0].offsetWidth + 'px'; thumbSpring.set(segBtns[cur].offsetLeft - 4); };
  segBtns.forEach((b, i) => {
    b.addEventListener('pointerdown', () => select(i));   // respond on press, not release
    b.addEventListener('click', () => select(i));
    b.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') select((cur + 1) % 3, true);
      if (e.key === 'ArrowLeft') select((cur + 2) % 3, true);
    });
  });
  render(0); sizeThumb(); addEventListener('resize', sizeThumb);

  /* ---------- Booking sheet: spring + drag to dismiss ---------- */
  const sheet = $('#sheet'), scrim = $('#scrim'), grab = $('#grab');
  const form = $('#bookForm'), done = $('#done'), err = $('#err');
  let lastFocus = null, isOpen = false;
  const H = () => sheet.offsetHeight + 40;
  const sheetY = spring({ value: 0, damping: 1, response: 0.4, onUpdate: (y) => {
    sheet.style.transform = `translate(-50%, ${y}px)`;
    scrim.style.opacity = Math.max(0, 1 - y / H());
  }, onRest: (y) => { if (!isOpen && y > 0) { sheet.hidden = scrim.hidden = true; } } });

  const open = (spec) => {
    if (spec) $('#spec').value = spec;
    form.hidden = false; done.hidden = true; done.classList.remove('is-in'); err.textContent = '';
    lastFocus = document.activeElement; isOpen = true;
    sheet.hidden = scrim.hidden = false;
    if (sheetY.value === 0 || sheet.style.transform === '') sheetY.set(H());   // start off-screen
    document.body.classList.add('is-locked');
    sheetY.to(0);
    setTimeout(() => form.querySelector('input').focus({ preventScroll: true }), reduced.matches ? 0 : 250);
  };
  const close = (velocity) => {
    isOpen = false; document.body.classList.remove('is-locked');
    sheetY.to(H(), { velocity });
    lastFocus && lastFocus.focus({ preventScroll: true });
  };
  $$('[data-book]').forEach(b => b.addEventListener('click', () => open(b.dataset.book || '')));
  $('#sheetClose').addEventListener('click', () => close());
  $('#doneClose').addEventListener('click', () => close());
  scrim.addEventListener('click', () => close());
  addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') {   // keep focus in the dialog
      const f = $$('button, input, select', sheet).filter(el => !el.closest('[hidden]'));
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  // Drag: from the grabber or the sheet itself; interruptible mid-flight.
  let g = null;
  const startDrag = (e) => {
    if (!isOpen || e.target.closest('input, select, button')) return;
    sheet.setPointerCapture(e.pointerId);
    g = { y0: e.clientY, base: sheetY.value, hist: [[e.clientY, e.timeStamp]], moved: false };
    sheetY.set(sheetY.value);   // grab from the live position
  };
  sheet.addEventListener('pointerdown', startDrag);
  sheet.addEventListener('pointermove', (e) => {
    if (!g) return;
    let y = g.base + (e.clientY - g.y0);
    if (!g.moved && Math.abs(e.clientY - g.y0) < 4) return;
    g.moved = true;
    if (y < 0) y = -(Math.abs(y) * 120 * 0.55) / (120 + 0.55 * Math.abs(y));   // rubber-band upward
    sheetY.set(y);
    g.hist.push([e.clientY, e.timeStamp]); if (g.hist.length > 5) g.hist.shift();
  });
  const endDrag = () => {
    if (!g) return; const d = g; g = null;
    const [a, b] = [d.hist[0], d.hist[d.hist.length - 1]];
    const v = b[1] > a[1] ? (b[0] - a[0]) / ((b[1] - a[1]) / 1000) : 0;
    const landing = sheetY.value + project(v, 0.99);
    if (landing > H() * 0.45) close(v); else sheetY.to(0, { velocity: v });
  };
  sheet.addEventListener('pointerup', endDrag);
  sheet.addEventListener('pointercancel', endDrag);

  // Form: inline validation, success state.
  form.addEventListener('input', (e) => { if (e.target.checkValidity()) e.target.removeAttribute('aria-invalid'); err.textContent = ''; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const bad = $$('input', form).filter(i => !i.checkValidity());
    bad.forEach(i => i.setAttribute('aria-invalid', 'true'));
    if (bad.length) {
      err.textContent = bad[0].name === 'name' ? 'Please enter your name.' : 'Please enter a valid phone number.';
      bad[0].focus();
      if (!reduced.matches) sheet.animate([{ marginLeft: '0' }, { marginLeft: '-8px' }, { marginLeft: '6px' }, { marginLeft: '-3px' }, { marginLeft: '0' }], { duration: 380, easing: 'ease-out' });
      return;
    }
    form.hidden = true; done.hidden = false; form.reset(); $$('[aria-invalid]', form).forEach(i => i.removeAttribute('aria-invalid'));
    requestAnimationFrame(() => done.classList.add('is-in'));
    $('#doneClose').focus();
  });
})();
