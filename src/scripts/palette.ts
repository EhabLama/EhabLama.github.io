export function initPalette() {
  const dlg = document.getElementById('palette') as HTMLDialogElement | null;
  if (!dlg) return;
  const q = dlg.querySelector<HTMLInputElement>('#pal-q')!;
  const items = [...dlg.querySelectorAll<HTMLLIElement>('li[role=option]')];
  const empty = dlg.querySelector<HTMLElement>('.empty')!;
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  document.querySelectorAll('[data-mod]').forEach((k) => (k.textContent = isMac ? '⌘K' : 'Ctrl K'));
  let sel = 0;

  const visible = () => items.filter((li) => !li.hidden);
  const mark = () => {
    const v = visible();
    sel = Math.max(0, Math.min(sel, v.length - 1));
    items.forEach((li) => li.classList.remove('on'));
    v[sel]?.classList.add('on');
    v[sel]?.scrollIntoView({ block: 'nearest' });
    empty.hidden = v.length > 0;
  };
  const filter = () => {
    const terms = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    for (const li of items) li.hidden = !terms.every((t) => li.dataset.search!.includes(t));
    sel = 0;
    mark();
  };
  const open = () => { if (dlg.open) return; q.value = ''; filter(); dlg.showModal(); q.focus(); };
  const choose = (li?: HTMLLIElement) => {
    if (!li) return;
    dlg.close();
    const { href, action } = li.dataset;
    if (action === 'theme') {
      const r = document.documentElement;
      const now = r.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      r.dataset.theme = now === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', r.dataset.theme); } catch {}
      return;
    }
    if (action) { document.dispatchEvent(new CustomEvent('palette:action', { detail: action })); return; }
    if (!href) return;
    if (!href.startsWith('#')) { location.href = href; return; }
    const id = href.slice(1);
    document.dispatchEvent(new CustomEvent('timeline:show', { detail: id }));
    document.dispatchEvent(new CustomEvent('timeline:jump', { detail: id }));
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (el.classList.contains('e')) {
      document.querySelectorAll('.e.sel').forEach((e) => e.classList.remove('sel'));
      el.classList.add('sel');
      el.focus({ preventScroll: true });
    }
    history.replaceState(null, '', href);
  };

  q.addEventListener('input', filter);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel++; mark(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel--; mark(); e.preventDefault(); }
    else if (e.key === 'Enter') { choose(visible()[sel]); e.preventDefault(); }
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) return dlg.close(); // backdrop
    choose((e.target as HTMLElement).closest<HTMLLIElement>('li[role=option]') ?? undefined);
  });
  dlg.addEventListener('mousemove', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLLIElement>('li[role=option]');
    if (li) { sel = visible().indexOf(li); mark(); }
  });
  document.querySelectorAll('[data-open-palette]').forEach((b) => b.addEventListener('click', open));
  addEventListener('keydown', (e) => {
    const typing = (e.target as HTMLElement).closest('input, textarea');
    if ((e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) { e.preventDefault(); open(); }
  });
}
