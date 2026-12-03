/**
 * Hero background: a field of monospace characters shaded by a slow-moving wave,
 * like an ASCII render. Drawn on a canvas, ~10 fps, paused off-screen.
 */
const RAMP = ' .·:-=+*';

export function initBackground() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.ascii');
  if (canvas) {
    const ctx = canvas.getContext('2d')!;
    let W = 0, H = 0, cw = 0, ch = 0, cols = 0, rows = 0, color = '';
    const dpr = Math.min(2, devicePixelRatio || 1);
    const size = () => {
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const fs = W < 600 ? 11 : 13;
      ctx.font = `${fs}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textBaseline = 'top';
      cw = ctx.measureText('M').width; ch = fs * 1.35;
      cols = Math.ceil(W / cw); rows = Math.ceil(H / ch);
      color = getComputedStyle(canvas).color;
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = color;
      for (let r = 0; r < rows; r++) {
        const y = r / rows;
        let line = '';
        for (let c = 0; c < cols; c++) {
          const x = c / cols;
          // Two layered swells crossing the field, brightest toward the top right.
          const v = Math.sin(x * 5.2 + t * 0.35 + Math.sin(y * 3.1 - t * 0.2) * 1.4)
                  + Math.sin(y * 7.5 - x * 2.3 - t * 0.27) * 0.7;
          const f = (v + 1.7) / 3.4 * (0.35 + 0.65 * x) * (1.15 - y * 0.6);
          line += RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.floor(f * RAMP.length)))];
        }
        ctx.fillText(line, 0, r * ch);
      }
    };
    let visible = true, last = 0, start = performance.now();
    const loop = (now: number) => {
      if (visible && now - last > 100) { last = now; draw((now - start) / 1000); }
      requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(canvas);
    const ro = new ResizeObserver(() => { size(); draw((performance.now() - start) / 1000); });
    ro.observe(canvas);
    // Redraw in the right colour when the theme changes.
    new MutationObserver(() => { color = getComputedStyle(canvas).color; }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { color = getComputedStyle(canvas).color; });
    document.fonts?.ready.then(() => { size(); draw(0); });
    size();
    if (reduce) draw(0); else requestAnimationFrame(loop);
  }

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
