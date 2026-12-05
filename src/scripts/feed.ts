/**
 * Signal source and skills feed.
 *
 * The source is a clock: a square-wave line across the gap between the hero and the
 * timeline. Scrolling advances its phase (it ticks with you) and lights it up; two taps
 * drop from it into the timeline's colour lines. Those lines already fill as you read the
 * timeline; here they carry on past its end, run along a bus above the skills grid and
 * branch into each skill card, which takes on its line's colour once the fill reaches it.
 * While you scroll, signals leave the clock and run down to wherever the colour has reached.
 */
const MID = 0.4;   // same reading line the timeline lanes fill against
const PERIOD = 28; // clock wave period, px
const AMP = 6;     // clock wave half-height, px

type Route = { card: HTMLElement; full: SVGPathElement; base: SVGPathElement; fill: SVGPathElement; trunk: number; len: number; color: string };

const NS = 'http://www.w3.org/2000/svg';

export function initFeed() {
  const graph = document.getElementById('graph');
  const hero = document.querySelector<HTMLElement>('.hero .wrap');
  const head = document.querySelector<HTMLElement>('#timeline .sec-h');
  const lanes = [graph?.querySelector<HTMLElement>('.lane.a'), graph?.querySelector<HTMLElement>('.lane.b')];
  const grid = document.querySelector<HTMLElement>('.skills-grid');
  const cards = Array.from(document.querySelectorAll<HTMLElement>('.skill-card'));
  if (!graph || !hero || !head || !grid || !cards.length || lanes.some((l) => !l)) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const svg = document.createElementNS(NS, 'svg');
  svg.classList.add('feed');
  svg.setAttribute('aria-hidden', 'true');
  document.body.appendChild(svg);

  let routes: Route[] = [];
  let startY = 0, coreY = 0, k = 1;
  let wave: SVGPathElement | null = null, glow: SVGPathElement | null = null;

  const build = () => {
    svg.replaceChildren();
    routes = [];
    const sy = scrollY, sx = scrollX;
    const docH = document.documentElement.scrollHeight;
    svg.setAttribute('width', String(document.documentElement.scrollWidth));
    svg.setAttribute('height', String(docH));
    const g = grid.getBoundingClientRect();
    const gridTop = g.top + sy;
    const L = lanes.map((l) => { const r = l!.getBoundingClientRect(); return { x: r.left + r.width / 2 + sx, top: r.top + sy, bottom: r.bottom + sy }; });
    // The clock runs across the empty gap between the hero and the timeline heading.
    const hr = hero.getBoundingClientRect(), tr = head.getBoundingClientRect();
    coreY = (hr.bottom + tr.top) / 2 + sy;
    const x0 = hr.left + sx, x1 = hr.right + sx;
    let d = `M ${x0 - PERIOD} ${coreY + AMP}`;
    for (let x = x0 - PERIOD; x < x1; x += PERIOD) d += ` h ${PERIOD / 2} v ${-2 * AMP} h ${PERIOD / 2} v ${2 * AMP}`;
    const clip = document.createElementNS(NS, 'clipPath');
    clip.id = 'clock-clip';
    const cr = document.createElementNS(NS, 'rect');
    Object.entries({ x: x0, y: coreY - AMP - 8, width: x1 - x0, height: 2 * AMP + 16 }).forEach(([a, v]) => cr.setAttribute(a, String(v)));
    clip.appendChild(cr);
    const clockG = document.createElementNS(NS, 'g');
    clockG.setAttribute('clip-path', 'url(#clock-clip)');
    glow = document.createElementNS(NS, 'path'); glow.setAttribute('d', d); glow.setAttribute('class', 'clock-glow');
    wave = document.createElementNS(NS, 'path'); wave.setAttribute('d', d); wave.setAttribute('class', 'clock');
    clockG.append(glow, wave);
    // Taps from the clock down into the two colour lines.
    const taps = document.createElementNS(NS, 'g');
    L.forEach((l, i) => {
      const t = document.createElementNS(NS, 'path');
      t.setAttribute('d', `M ${l.x} ${coreY + AMP} V ${l.top}`);
      t.setAttribute('class', `tap ${i ? 't-project' : 't-work'}`);
      const n = document.createElementNS(NS, 'circle');
      n.setAttribute('cx', String(l.x)); n.setAttribute('cy', String(coreY + AMP)); n.setAttribute('r', '3.5'); n.setAttribute('class', 'node');
      taps.append(t, n);
    });
    svg.append(clip, taps, clockG);
    phase();
    startY = Math.max(L[0].bottom, L[1].bottom);
    const bus = [gridTop - 11, gridTop - 19];
    const baseG = document.createElementNS(NS, 'g');
    const fillG = document.createElementNS(NS, 'g');
    svg.append(baseG, fillG);

    cards.forEach((card, i) => {
      const lane = i % 2;
      const { x } = L[lane];
      const r = card.getBoundingClientRect();
      const left = r.left + sx, top = r.top + sy;
      // First-row cards are fed from above; later rows through the gap on their left.
      const tail = top - gridTop < 6
        ? `H ${left + r.width / 2} V ${top}`
        : `H ${left - 7} V ${top + 24} H ${left}`;
      const cont = `M ${x} ${startY} V ${bus[lane]} ${tail}`;
      const mk = (d: string, cls: string, parent: Element) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); parent.appendChild(p); return p; };
      const base = mk(cont, 'f-base', baseG);
      const fill = mk(cont, `f-fill ${lane ? 't-project' : 't-work'}`, fillG);
      const full = document.createElementNS(NS, 'path');
      full.setAttribute('d', `M ${x} ${coreY} V ${startY} ${cont.slice(cont.indexOf('V'))}`);
      const len = fill.getTotalLength();
      fill.style.strokeDasharray = `${len} ${len}`;
      card.classList.toggle('t-work', !lane);
      card.classList.toggle('t-project', !!lane);
      routes.push({ card, full, base, fill, trunk: startY - coreY, len, color: lane ? 'var(--project)' : 'var(--work)' });
    });
    // Fill fast enough that every card is fed before the bottom of the page.
    const maxLine = docH - innerHeight + innerHeight * MID;
    const room = Math.max(1, maxLine - startY);
    k = Math.max(1, Math.max(...routes.map((r) => r.len)) / (room * 0.85));
    update();
  };

  // Scrolling advances the clock's phase.
  const phase = () => {
    const off = -((scrollY * 0.35) % PERIOD);
    wave?.setAttribute('transform', `translate(${off} 0)`);
    glow?.setAttribute('transform', `translate(${off} 0)`);
  };
  let offT = 0;
  const lightClock = () => {
    wave?.classList.add('on'); glow?.classList.add('on');
    clearTimeout(offT);
    offT = window.setTimeout(() => { wave?.classList.remove('on'); glow?.classList.remove('on'); }, 160);
  };

  const filled = (r: Route) => Math.min(r.len, Math.max(0, (scrollY + innerHeight * MID - startY) * k));

  const update = () => {
    for (const r of routes) {
      const f = filled(r);
      r.fill.style.strokeDashoffset = String(r.len - f);
      r.card.classList.toggle('fed', f >= r.len - 0.5);
    }
  };

  // Signals: a dot leaves the clock and runs down a line to where the colour has reached.
  let lastPulse = 0, alive = 0;
  const signal = () => {
    if (alive > 5) return;
    const r = routes[(Math.random() * routes.length) | 0];
    const line = scrollY + innerHeight * MID;
    const end = line < startY ? Math.max(0, line - coreY) : r.trunk + filled(r);
    if (end < 20) return;
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '2.6');
    dot.setAttribute('class', 'f-dot');
    dot.style.fill = r.color;
    svg.appendChild(dot);
    alive++;
    const t0 = performance.now(), dur = Math.min(1600, 350 + end / 2.2);
    const step = (t: number) => {
      const u = Math.min(1, (t - t0) / dur);
      const p = r.full.getPointAtLength(end * (1 - (1 - u) * (1 - u)));
      dot.setAttribute('cx', String(p.x)); dot.setAttribute('cy', String(p.y));
      dot.style.opacity = String(u > 0.85 ? (1 - u) / 0.15 : 1);
      if (u < 1) requestAnimationFrame(step); else { dot.remove(); alive--; }
    };
    requestAnimationFrame(step);
  };

  let queued = false;
  addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame((t) => {
      queued = false;
      update();
      if (reduce) return;
      phase();
      lightClock();
      if (t - lastPulse > 260) { lastPulse = t; signal(); }
    });
  }, { passive: true });

  let rt = 0;
  const rebuild = () => { clearTimeout(rt); rt = window.setTimeout(build, 120); };
  new ResizeObserver(rebuild).observe(document.querySelector('main') ?? document.body);
  addEventListener('resize', rebuild);
  document.fonts?.ready.then(rebuild);
  build();
}
