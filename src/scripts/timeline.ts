const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initTimeline() {
  const graph = document.getElementById('graph');
  const index = document.querySelector<HTMLElement>('.yindex');
  if (!graph || !index) return;
  const years = [...graph.querySelectorAll<HTMLElement>('.yr')];
  const entries = [...graph.querySelectorAll<HTMLElement>('.e')];
  const links = new Map([...index.querySelectorAll<HTMLAnchorElement>('a[data-year]')].map((a) => [a.dataset.year!, a]));
  const indexList = index.querySelector('ol')!;
  let current = '';

  const update = () => {
    const mid = innerHeight * 0.4;
    const r = graph.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (mid - r.top) / r.height)).toFixed(4);
    graph.style.setProperty('--p', p);
    index.style.setProperty('--p', p);
    let cur: HTMLElement | undefined;
    for (const y of years) {
      if (y.hidden) continue;
      const past = y.getBoundingClientRect().top < mid;
      y.classList.toggle('past', past);
      if (past || !cur) cur = past ? y : cur ?? y;
    }
    const reveal = innerHeight * 0.72;
    for (const e of entries) {
      const top = e.getBoundingClientRect().top;
      e.classList.toggle('past', top < mid);
      if (e.classList.contains('pinned')) continue;
      // Entries open once they reach the lower part of the screen and stay open above it,
      // so nothing above the reader ever collapses and shifts the page.
      const manual = e.dataset.manual;
      const open = manual ? manual === 'open' : top < reveal || e.matches(':hover');
      e.classList.toggle('open', open);
    }
    const yr = cur?.dataset.year ?? '';
    let seen = false;
    for (const [y, a] of links) {
      a.classList.toggle('past', !seen);
      if (y === yr) seen = true;
    }
    if (yr !== current) {
      current = yr;
      for (const [y, a] of links) y === yr ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
      const a = links.get(yr);
      // Keep the active year visible in the horizontal index on small screens.
      if (a && indexList.scrollWidth > indexList.clientWidth) {
        indexList.scrollTo({ left: a.offsetLeft - indexList.clientWidth / 2 + a.offsetWidth / 2, behavior: reduce() ? 'auto' : 'smooth' });
      }
    }
  };
  let queued = false;
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; update(); }); } }, { passive: true });
  addEventListener('resize', update);

  // Hover (on devices with a mouse) and click/tap open an entry by hand.
  const canHover = matchMedia('(hover: hover)').matches;
  for (const e of entries) {
    if (!e.classList.contains('more') || e.classList.contains('pinned')) continue;
    if (canHover) {
      e.addEventListener('mouseenter', () => { if (!e.dataset.manual) e.classList.add('open'); });
      e.addEventListener('mouseleave', () => update());
    }
    e.addEventListener('click', (ev) => {
      if ((ev.target as HTMLElement).closest('a')) return;
      // Open "on its own" means scroll opened it; a hover-only open counts as closed, so the click pins it.
      const openNow = e.dataset.manual ? e.dataset.manual === 'open' : e.getBoundingClientRect().top < innerHeight * 0.72;
      e.dataset.manual = openNow ? 'closed' : 'open';
      update();
    });
  }

  // Before jumping somewhere, open everything above the target so the page doesn't shift mid-scroll.
  const openBefore = (target: Element) => {
    document.documentElement.classList.add('instant');
    for (const e of entries) {
      if (e.classList.contains('more') && !e.dataset.manual && (e.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING)) e.classList.add('open');
    }
    requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('instant')));
  };
  document.addEventListener('click', (ev) => {
    const a = (ev.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    const t = a && document.getElementById(a.getAttribute('href')!.slice(1));
    if (t) openBefore(t);
  }, true);
  document.addEventListener('timeline:jump', (ev) => { const t = document.getElementById((ev as CustomEvent<string>).detail); if (t) openBefore(t); });

  // Filters
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-filter]')];
  const setFilter = (f: string) => {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.filter === f));
    for (const e of entries) e.hidden = f !== 'all' && e.dataset.type !== f;
    for (const y of years) {
      y.hidden = !y.querySelector('.e:not([hidden])');
      const a = links.get(y.dataset.year!);
      if (a) a.parentElement!.hidden = y.hidden;
    }
    update();
  };
  for (const b of buttons) b.addEventListener('click', () => setFilter(b.dataset.filter!));
  document.addEventListener('timeline:show', (ev) => {
    const el = document.getElementById((ev as CustomEvent<string>).detail);
    if (el?.hidden || el?.closest('[hidden]')) setFilter('all');
  });

  // J / K steps through visible entries.
  addEventListener('keydown', (ev) => {
    const t = ev.target as HTMLElement;
    if (ev.metaKey || ev.ctrlKey || ev.altKey || t.closest('input, textarea, dialog')) return;
    const k = ev.key.toLowerCase();
    if (k !== 'j' && k !== 'k') return;
    const vis = entries.filter((e) => !e.hidden);
    const mid = innerHeight * 0.4;
    let i = vis.findIndex((e) => e.getBoundingClientRect().top > mid + 4);
    if (i === -1) i = vis.length;
    const target = k === 'j' ? vis[i] : vis[Math.max(0, i - 2)];
    if (!target) return;
    ev.preventDefault();
    for (const e of entries) e.classList.remove('sel');
    target.classList.add('sel');
    openBefore(target);
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
  });

  update();
}
