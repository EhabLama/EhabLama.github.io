/**
 * Power source and skills feed.
 *
 * A chip sits in the empty gap between the hero and the timeline. Traces run into its
 * side pins from both edges of the page, drawn in the same faint style as the background
 * schematic. While you scroll, power streams in along them, the chip's die lights up, and
 * it sends signals out of its bottom pins into the timeline's two colour lines. Those lines
 * fill as you read the timeline, carry on past its end along a bus above the skills grid,
 * and branch into each skill card, which takes on its line's colour once the fill reaches it.
 */
const MID = 0.4;   // same reading line the timeline lanes fill against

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
  let chipG: SVGGElement | null = null;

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
    // The chip sits in the gap between the hero and the timeline heading, centred over
    // the two lanes so its middle bottom pins drop straight into them.
    const hr = hero.getBoundingClientRect(), tr = head.getBoundingClientRect();
    const cx = (L[0].x + L[1].x) / 2, cy = (hr.bottom + tr.top) / 2 + sy;
    const pitch = (L[1].x - L[0].x) / 2;            // pins at cx ± pitch hit the lanes
    const half = pitch * 2.9, pinLen = 6;
    const el = (tag: string, attrs: Record<string, string | number>, parent?: Element) => {
      const e = document.createElementNS(NS, tag);
      for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, String(v));
      parent?.appendChild(e);
      return e;
    };
    const powerG = el('g', { class: 'power' }, svg);
    chipG = el('g', { class: 'chip' }, svg) as SVGGElement;
    const pins = [-2, -1, 0, 1, 2];
    const docW = document.documentElement.scrollWidth;

    // Power traces from the page edges into the left and right pins.
    for (const side of [-1, 1]) {
      const tipX = cx + side * (half + pinLen);
      for (const i of pins) {
        if (Math.abs(i) === 1) continue;
        const y = cy + i * pitch;
        const edge = side < 0 ? 0 : docW;
        const run = 16 + (2 - Math.abs(i)) * 10;
        const jog = i * 9;
        const x1 = tipX + side * run, x2 = x1 + side * Math.abs(jog || 0);
        if ((edge - x2) * side < 30) continue;
        const d = `M ${edge} ${y + jog} H ${x2} L ${x1} ${y} H ${tipX}`;
        el('path', { d, class: 'p-base' }, powerG);
        el('path', { d, class: 'p-flow' }, powerG);
        el('circle', { cx: x2, cy: y + jog, r: 1.6, class: 'p-via' }, powerG);
      }
    }
    // Top pins: short stubs to vias, like decoupling on a real board.
    for (const i of pins) {
      const x = cx + i * pitch, y = cy - half - pinLen;
      el('path', { d: `M ${x} ${y} V ${y - 8 - Math.abs(i) * 4}`, class: 'p-base' }, powerG);
      el('circle', { cx: x, cy: y - 9 - Math.abs(i) * 4, r: 1.6, class: 'p-via' }, powerG);
    }

    // Package, pins, die, bond wires.
    for (const i of pins) {
      const o = i * pitch;
      el('rect', { x: cx + o - 1.5, y: cy - half - pinLen, width: 3, height: pinLen, class: 'pin' }, chipG);
      el('rect', { x: cx + o - 1.5, y: cy + half, width: 3, height: pinLen, class: `pin${Math.abs(i) === 1 ? ` out ${i < 0 ? 't-work' : 't-project'}` : ''}` }, chipG);
      el('rect', { x: cx - half - pinLen, y: cy + o - 1.5, width: pinLen, height: 3, class: 'pin' }, chipG);
      el('rect', { x: cx + half, y: cy + o - 1.5, width: pinLen, height: 3, class: 'pin' }, chipG);
    }
    el('rect', { x: cx - half, y: cy - half, width: 2 * half, height: 2 * half, rx: 4, class: 'pkg' }, chipG);
    el('circle', { cx: cx - half + 6, cy: cy - half + 6, r: 1.8, class: 'mark' }, chipG);
    const die = half * 0.56;
    for (const i of pins) {
      const o = i * pitch, e = die * 0.8 * (i / 2);
      const w = (x1: number, y1: number, x2: number, y2: number) => el('path', { d: `M ${x1} ${y1} L ${x2} ${y2}`, class: 'bond' }, chipG);
      w(cx + o, cy - half + 1, cx + e, cy - die);
      w(cx + o, cy + half - 1, cx + e, cy + die);
      w(cx - half + 1, cy + o, cx - die, cy + e);
      w(cx + half - 1, cy + o, cx + die, cy + e);
    }
    el('rect', { x: cx - die, y: cy - die, width: 2 * die, height: 2 * die, rx: 1.5, class: 'die' }, chipG);
    const n = 4, cell = (2 * die - 6) / n;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const sq = el('rect', { x: cx - die + 3 + c * cell + 0.75, y: cy - die + 3 + r * cell + 0.75, width: cell - 1.5, height: cell - 1.5, class: 'cell' }, chipG) as SVGElement;
      sq.style.animationDelay = `${((r * 7 + c * 13) % 16) * 45}ms`;
    }
    // Outputs: from the two middle bottom pins down into the lanes.
    coreY = cy + half + pinLen;
    L.forEach((l, i) => el('path', { d: `M ${l.x} ${coreY} V ${l.top}`, class: `tap ${i ? 't-project' : 't-work'}` }, svg));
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

  // Power the chip while scrolling; it settles back shortly after you stop.
  let offT = 0;
  const power = () => {
    svg.classList.add('on');
    clearTimeout(offT);
    offT = window.setTimeout(() => svg.classList.remove('on'), 450);
  };

  const filled = (r: Route) => Math.min(r.len, Math.max(0, (scrollY + innerHeight * MID - startY) * k));

  const update = () => {
    for (const r of routes) {
      const f = filled(r);
      r.fill.style.strokeDashoffset = String(r.len - f);
      r.card.classList.toggle('fed', f >= r.len - 0.5);
    }
  };

  // Signals: a dot leaves the chip and runs down a line to where the colour has reached.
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
      power();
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
