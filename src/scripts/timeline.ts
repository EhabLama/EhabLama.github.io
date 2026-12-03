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
    for (const e of entries) e.classList.toggle('past', e.getBoundingClientRect().top < mid);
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
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
  });

  update();
}
