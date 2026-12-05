/**
 * Power source and skills feed.
 *
 * A chip sits in the empty gap between the hero and the timeline. Traces run into its
 * side pins from both edges of the page, drawn in the same faint style as the background
 * schematic. While you scroll, power streams in along them, the chip's die lights up, and
 * it sends signals out of its bottom pins into the timeline's two colour lines. Those lines
 * fill as you read the timeline, carry on past its end along a bus above the skills grid
 * (and on down the left side to a second bus above the Off the clock cards),
 * and branch into each skill card, which takes on its line's colour once the fill reaches it.
 */
const MID = 0.4;   // same reading line the timeline lanes fill against

type Pt = [number, number];
type Route = { card: HTMLElement; full: Pt[]; fill: SVGPathElement; trunk: number; len: number; color: string };
type Wire = { pts: Pt[]; kind: 'in' | 'out'; route?: Route; color: string };

const polyLen = (p: Pt[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);
const pointAt = (p: Pt[], d: number): Pt => {
  for (let i = 1; i < p.length; i++) {
    const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    if (d <= l || i === p.length - 1) { const t = l ? Math.min(1, Math.max(0, d / l)) : 0; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; }
    d -= l;
  }
  return p[0];
};
// Distance from q to the polyline, and how far along the polyline the nearest point is.
const nearest = (p: Pt[], q: Pt) => {
  let best = Infinity, along = 0, acc = 0;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1], [bx, by] = p[i];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = Math.sqrt(l2);
    const t = l2 ? Math.max(0, Math.min(1, ((q[0] - ax) * dx + (q[1] - ay) * dy) / l2)) : 0;
    const d = Math.hypot(q[0] - ax - dx * t, q[1] - ay - dy * t);
    if (d < best) { best = d; along = acc + l * t; }
    acc += l;
  }
  return { d: best, along };
};

const NS = 'http://www.w3.org/2000/svg';

export function initFeed() {
  const graph = document.getElementById('graph');
  const hero = document.querySelector<HTMLElement>('.hero .wrap');
  const head = document.querySelector<HTMLElement>('#timeline .sec-h');
  const lanes = [graph?.querySelector<HTMLElement>('.lane.a'), graph?.querySelector<HTMLElement>('.lane.b')];
  const grid = document.querySelector<HTMLElement>('.skills-grid');
  const cards = Array.from(document.querySelectorAll<HTMLElement>('.skill-card'));
  const hobbyGrid = document.querySelector<HTMLElement>('.hobbies');
  const hobbies = Array.from(document.querySelectorAll<HTMLElement>('.hobby'));
  if (!graph || !hero || !head || !grid || !cards.length || lanes.some((l) => !l)) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const svg = document.createElementNS(NS, 'svg');
  svg.classList.add('feed');
  svg.setAttribute('aria-hidden', 'true');
  document.body.appendChild(svg);

  let routes: Route[] = [];
  let startY = 0, coreY = 0, k = 1;
  let chipG: SVGGElement | null = null;
  let chipBox = [0, 0, 0, 0];
  let wires: Wire[] = [];
  const dotsG = document.createElementNS(NS, 'g');

  const build = () => {
    svg.replaceChildren();
    routes = [];
    wires = [];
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
        wires.push({ kind: 'in', color: 'var(--accent)', pts: [[edge, y + jog], [x2, y + jog], [x1, y], [tipX, y]] });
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
    chipBox = [cx - half - pinLen, cy - half - pinLen, cx + half + pinLen, cy + half + pinLen];
    L.forEach((l, i) => el('path', { d: `M ${l.x} ${coreY} V ${l.top}`, class: `tap ${i ? 't-project' : 't-work'}` }, svg));
    startY = Math.max(L[0].bottom, L[1].bottom);
    const bus = [gridTop - 11, gridTop - 19];
    const baseG = document.createElementNS(NS, 'g');
    const fillG = document.createElementNS(NS, 'g');
    svg.append(baseG, fillG);

    // Each card gets its own route: down its lane to the skills bus, then into the card.
    // Off the clock cards carry on from the skills bus, down the left side of the skills
    // grid to a second bus above their own grid.
    const feedCard = (card: HTMLElement, lane: number, gTop: number, b: number[], lead: Pt[]) => {
      const r = card.getBoundingClientRect();
      const left = r.left + sx, top = r.top + sy;
      // First-row cards are fed from above; later rows through the gap on their left.
      const tailPts: Pt[] = top - gTop < 6
        ? [[left + r.width / 2, b[lane]], [left + r.width / 2, top]]
        : [[left - 7, b[lane]], [left - 7, top + 24], [left, top + 24]];
      const cont: Pt[] = [...lead, ...tailPts];
      const d = 'M ' + cont.map((q) => q.join(' ')).join(' L ');
      const mk = (cls: string, parent: Element) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', cls); parent.appendChild(p); return p; };
      mk('f-base', baseG);
      const fill = mk(`f-fill ${lane ? 't-project' : 't-work'}`, fillG);
      const len = polyLen(cont);
      fill.style.strokeDasharray = `${len} ${len}`;
      card.classList.toggle('t-work', !lane);
      card.classList.toggle('t-project', !!lane);
      const color = lane ? 'var(--project)' : 'var(--work)';
      const route: Route = { card, full: [[L[lane].x, coreY], ...cont], fill, trunk: startY - coreY, len, color };
      routes.push(route);
      wires.push({ kind: 'out', route, color, pts: route.full });
    };
    cards.forEach((card, i) => {
      const lane = i % 2, x = L[lane].x;
      feedCard(card, lane, gridTop, bus, [[x, startY], [x, bus[lane]]]);
    });
    if (hobbyGrid && hobbies.length) {
      const hTop = hobbyGrid.getBoundingClientRect().top + sy;
      const hBus = [hTop - 11, hTop - 19];
      const gx = [0, 1].map((lane) => Math.max(3 + lane * 5, g.left + sx - 15 - lane * 7));
      hobbies.forEach((card, i) => {
        const lane = i % 2, x = L[lane].x;
        feedCard(card, lane, hTop, hBus, [[x, startY], [x, bus[lane]], [gx[lane], bus[lane]], [gx[lane], hBus[lane]]]);
      });
    }
    svg.appendChild(dotsG);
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

  // Signals: a dot runs along a wire from `from` to `to` (distances along it).
  let lastPulse = 0, alive = 0;
  const run = (pts: Pt[], from: number, to: number, color: string, done?: () => void) => {
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '2.6');
    dot.setAttribute('class', 'f-dot');
    dot.style.fill = color;
    dotsG.appendChild(dot);
    alive++;
    const dist = Math.abs(to - from);
    const t0 = performance.now(), dur = Math.min(1600, 300 + dist / 2.2);
    const step = (t: number) => {
      const u = Math.min(1, (t - t0) / dur);
      const e = 1 - (1 - u) * (1 - u);
      const [x, y] = pointAt(pts, from + (to - from) * e);
      dot.setAttribute('cx', String(x)); dot.setAttribute('cy', String(y));
      dot.style.opacity = String(u > 0.85 ? (1 - u) / 0.15 : 1);
      if (u < 1) requestAnimationFrame(step); else { dot.remove(); alive--; done?.(); }
    };
    requestAnimationFrame(step);
  };
  // Out of the chip and down a route, to where its colour has reached (at least `min`).
  const signal = (r = routes[(Math.random() * routes.length) | 0], min = 0, force = false) => {
    if (!r || (!force && alive > 5)) return;
    const line = scrollY + innerHeight * MID;
    const reach = line < startY ? Math.max(0, line - coreY) : r.trunk + filled(r);
    const end = Math.min(polyLen(r.full), Math.max(reach, min));
    if (end < 20) return;
    run(r.full, 0, end, r.color);
  };
  const burst = () => {
    power();
    for (let i = 0; i < 10; i++) setTimeout(() => signal(routes[i % routes.length], 420, true), i * 70);
  };

  // Clicks: the chip sends a burst; a wire sends one signal along itself.
  const SKIP = 'a, button, input, textarea, select, label, dialog, .e, .card, .overview, .hobby, .filters, .yindex, .facts, [class*="pet"]';
  const hit = (ev: MouseEvent) => {
    if ((ev.target as Element | null)?.closest?.(SKIP)) return null;
    const q: Pt = [ev.pageX, ev.pageY];
    const [x0, y0, x1, y1] = chipBox;
    if (q[0] > x0 - 4 && q[0] < x1 + 4 && q[1] > y0 - 4 && q[1] < y1 + 4) return { chip: true as const };
    let best: { w: Wire; along: number; d: number } | null = null;
    for (const w of wires) { const n = nearest(w.pts, q); if (n.d < 8 && (!best || n.d < best.d)) best = { w, ...n }; }
    // The timeline lanes are wires too: route through whichever card route uses that lane.
    if (!best) for (const r of routes) { const n = nearest(r.full.slice(0, 2), q); if (n.d < 8) { best = { w: { kind: 'out', route: r, color: r.color, pts: r.full }, ...n }; break; } }
    return best ? { chip: false as const, ...best } : null;
  };
  if (!reduce) {
    addEventListener('click', (ev) => {
      const h = hit(ev);
      if (!h) return;
      if (h.chip) { burst(); return; }
      if (h.w.kind === 'in') run(h.w.pts, 0, polyLen(h.w.pts), 'var(--accent)', power);
      else signal(h.w.route, h.along + 60, true);
    });
    let mq = false;
    addEventListener('pointermove', (ev) => {
      if (mq) return;
      mq = true;
      requestAnimationFrame(() => { mq = false; document.documentElement.classList.toggle('wire-hover', !!hit(ev)); });
    }, { passive: true });
  }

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

  // Rebuild in the same frame the layout changes (timeline blocks folding open push the
  // skills section down), so the lines never lag behind the cards.
  let rt = 0;
  const rebuild = () => { clearTimeout(rt); rt = window.setTimeout(build, 120); };
  new ResizeObserver(() => build()).observe(document.querySelector('main') ?? document.body);
  addEventListener('resize', rebuild);
  document.fonts?.ready.then(rebuild);
  build();
}
