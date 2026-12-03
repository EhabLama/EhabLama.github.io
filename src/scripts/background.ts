/** Moves the background glow toward the pointer; on touch screens it drifts with scroll. */
export function initBackground() {
  const glow = document.querySelector<HTMLElement>('.bg-glow');
  if (!glow) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tx = innerWidth * 0.75, ty = innerHeight * 0.25, x = tx, y = ty, raf = 0;
  const step = () => {
    x += (tx - x) * 0.12; y += (ty - y) * 0.12;
    glow.style.setProperty('--mx', `${x.toFixed(1)}px`);
    glow.style.setProperty('--my', `${y.toFixed(1)}px`);
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(step) : 0;
  };
  const go = () => { if (reduce) { x = tx; y = ty; } if (!raf) raf = requestAnimationFrame(step); };
  if (matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; go(); }, { passive: true });
  } else {
    addEventListener('scroll', () => {
      const p = scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight);
      tx = innerWidth * (0.8 - 0.6 * p); ty = innerHeight * (0.2 + 0.5 * p); go();
    }, { passive: true });
  }
  go();

  // Type the name once on first load.
  const t = document.querySelector<HTMLElement>('.typed');
  if (t && !reduce) {
    const full = t.dataset.text ?? t.textContent ?? '';
    t.textContent = '';
    let i = 0;
    const tick = () => { t.textContent = full.slice(0, ++i); if (i < full.length) setTimeout(tick, 55 + Math.random() * 45); };
    setTimeout(tick, 250);
  }
}
