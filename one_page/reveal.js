/* Scroll-triggered chart drawing: lines trace left to right, markers appear as the
   line reaches them, bars grow from their baseline, labels fade in last.
   Plays the first time a chart enters the viewport and again when a reader switches
   to it (figure pills or the Chart tab). Resizes redraw without replaying.
   Skipped entirely for prefers-reduced-motion. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const LINE_MS = 1400, BAR_MS = 900, EASE = 'cubic-bezier(.33,0,.2,1)';
  const pending = new Map(); // host -> svg waiting to play
  const seen = new WeakSet(), replay = new WeakSet();

  const isData = el => {
    const st = el.getAttribute('style') || '';
    return !/fill:\s*transparent/.test(st) && !el.closest('.ax');
  };
  function marks(svg) {
    const lines = [...svg.querySelectorAll('path')].filter(p => /fill:\s*none/.test(p.getAttribute('style') || '') && isData(p));
    const dots = [...svg.querySelectorAll('circle')].filter(isData);
    const rects = [...svg.querySelectorAll('rect')].filter(r => isData(r) && +r.getAttribute('width') > 0 && +r.getAttribute('height') > 0);
    // Annotation lines (gap brackets, event markers, dot-plot stems) fade with the labels;
    // gridlines live in .ax and the hover guide starts at opacity 0, so both are left alone.
    const notes = [...svg.querySelectorAll('line')].filter(l => isData(l) && !/opacity:\s*0(?![.\d])/.test(l.getAttribute('style') || ''));
    // Category names (left of the plot in bar and dot charts) stay visible; value labels fade in.
    // In line charts every label belongs to the data, so all of them wait for the line.
    const xs = [...rects.map(r => +r.getAttribute('x')), ...dots.map(d => +d.getAttribute('cx'))];
    const left = xs.length ? Math.min(...xs) : -Infinity;
    const category = tx => !lines.length && +tx.getAttribute('x') <= left + 2;
    const labels = [...svg.querySelectorAll('text')].filter(tx => isData(tx) && !category(tx));
    const fades = [...svg.querySelectorAll('polygon'), ...notes, ...labels].filter(isData);
    return { lines, dots, rects, fades };
  }
  // Horizontal bars share a left edge across rows; vertical bars share a baseline across columns.
  function horizontal(rects) {
    const byX = new Map(), byBottom = new Map();
    for (const r of rects) {
      const x = Math.round(+r.getAttribute('x')), y = Math.round(+r.getAttribute('y')), b = Math.round(y + +r.getAttribute('height'));
      (byX.get(x) || byX.set(x, new Set()).get(x)).add(y);
      (byBottom.get(b) || byBottom.set(b, new Set()).get(b)).add(x);
    }
    const most = m => Math.max(0, ...[...m.values()].map(s => s.size));
    return most(byX) >= most(byBottom);
  }
  function hide(svg) {
    const m = marks(svg);
    for (const p of m.lines) {
      const len = p.getTotalLength();
      p.dataset.len = len;
      p.style.strokeDasharray = len + ' ' + len;
      p.style.strokeDashoffset = len;
    }
    for (const d of [...m.dots, ...m.fades]) d.style.opacity = 0;
    const flat = horizontal(m.rects);
    for (const r of m.rects) {
      r.style.transformBox = 'fill-box';
      r.style.transformOrigin = flat ? 'left center' : 'center bottom';
      r.style.transform = flat ? 'scaleX(0)' : 'scaleY(0)';
    }
    svg._reveal = { ...m, flat };
  }
  function play(svg) {
    const m = svg._reveal; if (!m) return;
    const box = svg.viewBox.baseVal, W = box && box.width || svg.clientWidth || 600;
    for (const p of m.lines) {
      p.style.transition = `stroke-dashoffset ${LINE_MS}ms ${EASE}`;
      p.style.strokeDashoffset = 0;
      p.addEventListener('transitionend', () => { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; p.style.transition = ''; }, { once: true });
    }
    // Markers appear as the line reaches them (approximated by horizontal position).
    for (const d of m.dots) {
      const frac = Math.min(1, Math.max(0, +d.getAttribute('cx') / W));
      d.style.transition = `opacity 250ms ease ${Math.round(frac * LINE_MS * 0.9)}ms`;
      d.style.opacity = 1;
    }
    m.rects.forEach((r, i) => {
      const pos = m.flat ? +r.getAttribute('x') : +r.getAttribute('x') + +r.getAttribute('width') / 2;
      const delay = Math.round(Math.min(1, pos / W) * 500 + (m.flat ? i * 12 : 0));
      r.style.transition = `transform ${BAR_MS}ms ${EASE} ${delay}ms`;
      r.style.transform = 'none';
    });
    const end = m.lines.length ? LINE_MS * 0.85 : BAR_MS * 0.8;
    for (const t of m.fades) {
      const isBand = t.tagName === 'polygon';
      t.style.transition = `opacity ${isBand ? 700 : 400}ms ease ${isBand ? 0 : Math.round(end)}ms`;
      t.style.opacity = 1;
    }
    delete svg._reveal;
  }

  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const svg = pending.get(e.target);
      if (svg) { pending.delete(e.target); seen.add(e.target); requestAnimationFrame(() => play(svg)); }
      io.unobserve(e.target);
    }
  }, { threshold: 0.35 });

  function consider(host) {
    const svg = host.querySelector('.plot svg');
    if (!svg || host.hidden || svg._handled) return;
    svg._handled = true;
    if (seen.has(host) && !replay.has(host)) return; // plain redraw (resize): no replay
    replay.delete(host);
    hide(svg);
    const r = host.getBoundingClientRect();
    if (seen.has(host) && r.top < innerHeight && r.bottom > 0) { requestAnimationFrame(() => play(svg)); return; }
    pending.set(host, svg); io.observe(host);
  }

  function attach(host) {
    new MutationObserver(() => consider(host)).observe(host, { childList: true, subtree: true });
    host.addEventListener('figure:show', () => replay.add(host));
    host.addEventListener('click', ev => {
      const b = ev.target.closest('.tabs button');
      if (b && b.textContent.trim() === 'Chart') replay.add(host);
    });
    consider(host);
  }
  // Chart hosts: .chart-host on the one-page site, div#c-… on the Story page.
  const attached = new WeakSet();
  const start = () => document.querySelectorAll('.chart-host, div[id^="c-"]').forEach(h => { if (!attached.has(h)) { attached.add(h); attach(h); } });
  start(); // attach now, so charts drawn by a later script are caught before first paint
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
})();
