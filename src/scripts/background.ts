/**
 * Background: the page's own schematic.
 *
 * The site is drawn as the machine it runs on. Every block on the page is a component
 * (corner marks around it), and each component is wired to the one that contains it,
 * so the background is the real element tree, routed like a circuit.
 *
 * At rest it is a faint blueprint with the odd signal ticking along a wire.
 * Scrolling energises what's on screen: components entering view get "painted"
 * (a brief fill, their outline and a devtools-style label), and a signal runs from
 * the root down to them. Clicking sends the event up the tree to the root, the way
 * a DOM event bubbles. Reduced-motion users get the still blueprint only.
 */
type Node = {
  el: Element; parent: number; x: number; y: number; w: number; h: number;
  e: number; flash: number; label: string; wire: number[] | null;
  big: boolean; small: boolean; labelled: boolean; leaf: boolean;
};
type Packet = { pts: number[]; len: number; d: number; speed: number; alpha: number; done?: () => void };

const SELECTORS = [
  'main > section > .wrap', '.site-foot .wrap',
  '.hero .wrap > div', '.hero h1', '.hero .role', '.hero .summary', '.facts', '.facts > div', '.actions', '.btn', '.overview',
  '.sec-h', '.sec-h h2', '.filters', '.tl', '.yindex', '.graph', '.yr', '.yr > h3', '.e',
  '.skills-grid', '.card', '.now-role', '.hobbies', '.hobby',
].join(',');
const GAP = 12;        // bus sits this far left of its component
const DECAY = 700;     // ms for energy to fall by e
const TRAIL = 46;      // px of packet trail

export function initBackground() {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.growth');
  if (canvas) runSchematic(canvas);
  typeName();
}

function runSchematic(canvas: HTMLCanvasElement) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d')!;
  const probe = document.createElement('i');
  probe.className = 'growth-hot';
  probe.hidden = true;
  document.body.appendChild(probe);

  let W = 0, H = 0, line = '', hot = '', strength = 1;
  let nodes: Node[] = [];
  let packets: Packet[] = [];
  let raf = 0, last = 0, lastY = scrollY, idleTimer = 0;
  const seen = new Set<number>();

  const colors = () => {
    line = getComputedStyle(canvas).color;
    probe.hidden = false; hot = getComputedStyle(probe).color; probe.hidden = true;
  };

  const labelOf = (el: Element) => {
    if (el.classList.contains('wrap') && el.parentElement?.id) return `section#${el.parentElement.id}`;
    if (el.classList.contains('wrap')) return 'footer';
    return el.tagName.toLowerCase() + (el.classList[0] ? `.${el.classList[0]}` : '');
  };

  // Read the layout into document coordinates and route a wire from each parent's bus.
  const measure = () => {
    const els = Array.from(document.querySelectorAll(SELECTORS));
    const index = new Map(els.map((el, i) => [el, i]));
    const old = new Map(nodes.map((n) => [n.el, n]));
    nodes = els.map((el) => {
      const r = el.getBoundingClientRect();
      let p = el.parentElement, parent = -1;
      while (p && parent < 0) { parent = index.get(p) ?? -1; p = p.parentElement; }
      const prev = old.get(el);
      const big = r.height > innerHeight * 0.7;
      const small = r.width * r.height < 12000;
      return { el, parent, x: r.left, y: r.top + scrollY, w: r.width, h: r.height, e: prev?.e ?? 0, flash: prev?.flash ?? 0, label: labelOf(el), wire: null, big, small, labelled: false, leaf: true };
    });
    for (const n of nodes) if (n.parent >= 0) nodes[n.parent].leaf = false;
    // Only label a component when the strip above it is clear of other components and labels.
    const strips: number[][] = [];
    for (const n of nodes) {
      if (!n.w || n.small || n.el.matches('.yr, .yr > h3')) continue;
      const lx0 = n.x - 4, lx1 = n.x + 200, ly0 = n.y - 20, ly1 = n.y - 5;
      n.labelled = !nodes.some((o) => o !== n && o.w && !o.el.contains(n.el) && o.x < lx1 && o.x + o.w > lx0 && o.y < ly1 && o.y + o.h > ly0)
        && !strips.some(([a, b, c, d]) => a < lx1 && b > lx0 && c < ly1 && d > ly0);
      if (n.labelled) strips.push([lx0, lx1, ly0, ly1]);
    }
    for (const n of nodes) {
      if (n.parent < 0 || !n.w) continue;
      const p = nodes[n.parent];
      if (!p.w) continue;
      const bx = p.x - GAP, ty = n.y - 5, cx = n.x + 7;
      n.wire = [bx, p.y + 6, bx, ty, cx, ty, cx, n.y];
    }
    const vis = visible();
    seen.clear(); vis.forEach((i) => seen.add(i));
  };

  const visible = () => {
    const out: number[] = [];
    nodes.forEach((n, i) => { if (n.w && n.y - scrollY < H && n.y + n.h - scrollY > 0) out.push(i); });
    return out;
  };

  const polyLen = (pts: number[]) => { let l = 0; for (let i = 2; i < pts.length; i += 2) l += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]); return l; };
  const send = (pts: number[], speed: number, alpha: number, done?: () => void) => {
    if (pts.length < 4) { done?.(); return; }
    packets.push({ pts, len: polyLen(pts), d: 0, speed, alpha, done });
    kick();
  };
  // Wire from the root down to node i, as one polyline.
  const pathDown = (i: number) => {
    const chain: number[] = [];
    for (let k = i; k >= 0 && nodes[k].wire; k = nodes[k].parent) chain.unshift(k);
    return chain.flatMap((k) => nodes[k].wire!);
  };
  const reversed = (pts: number[]) => { const out: number[] = []; for (let i = pts.length - 2; i >= 0; i -= 2) out.push(pts[i], pts[i + 1]); return out; };

  const resize = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    strength = W < 700 ? 0.7 : 1;
    colors();
    measure();
  };

  const corners = (x: number, y: number, w: number, h: number, k: number) => {
    k = Math.min(k, w / 2, h / 2);
    ctx.moveTo(x, y + k); ctx.lineTo(x, y); ctx.lineTo(x + k, y);
    ctx.moveTo(x + w - k, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + k);
    ctx.moveTo(x + w, y + h - k); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - k, y + h);
    ctx.moveTo(x + k, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - k);
  };

  const draw = () => {
    const oy = -scrollY;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(0.5, oy + 0.5);
    ctx.lineWidth = 1;
    const vis = visible();

    // Resting blueprint: wires and corner marks.
    ctx.strokeStyle = line;
    ctx.globalAlpha = 0.16 * strength;
    ctx.beginPath();
    for (const i of vis) {
      const wr = nodes[i].wire;
      if (!wr) continue;
      ctx.moveTo(wr[0], wr[1]);
      for (let k = 2; k < wr.length; k += 2) ctx.lineTo(wr[k], wr[k + 1]);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.3 * strength;
    ctx.beginPath();
    for (const i of vis) { const n = nodes[i]; if (!n.small) corners(n.x - 4, n.y - 4, n.w + 8, n.h + 8, 7); }
    ctx.stroke();
    ctx.fillStyle = line;
    for (const i of vis) { const wr = nodes[i].wire; if (wr) ctx.fillRect(wr[6] - 1.5, wr[7] - 1.5, 3, 3); }

    // Energised components: paint flash, full outline, label, lit wire.
    ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
    for (const i of vis) {
      const n = nodes[i];
      if (n.e < 0.02 && n.flash < 0.02) continue;
      if (n.flash > 0.02 && n.leaf && !n.big) {
        ctx.globalAlpha = 0.06 * n.flash * strength;
        ctx.fillStyle = hot;
        ctx.fillRect(n.x - 4, n.y - 4, n.w + 8, n.h + 8);
      }
      const a = Math.min(n.big ? 0.45 : 1, n.e) * strength;
      ctx.strokeStyle = hot;
      ctx.globalAlpha = 0.45 * a;
      ctx.strokeRect(n.x - 4, n.y - 4, n.w + 8, n.h + 8);
      if (n.wire) {
        ctx.globalAlpha = 0.5 * a;
        ctx.beginPath();
        ctx.moveTo(n.wire[0], n.wire[1]);
        for (let k = 2; k < n.wire.length; k += 2) ctx.lineTo(n.wire[k], n.wire[k + 1]);
        ctx.stroke();
      }
      if (a > 0.2 && n.labelled) {
        ctx.globalAlpha = 0.85 * a;
        ctx.fillStyle = hot;
        const txt = `${n.label}  ${Math.round(n.w)}×${Math.round(n.h)}`;
        const ly = n.y - 10;
        if (ly - scrollY > 62) ctx.fillText(txt, n.x - 3, ly);
      }
    }

    // Signals.
    ctx.strokeStyle = hot;
    ctx.lineCap = 'round';
    for (const pk of packets) {
      const segs = 8;
      for (let s = 0; s < segs; s++) {
        const d0 = pk.d - (TRAIL * (s + 1)) / segs, d1 = pk.d - (TRAIL * s) / segs;
        const p0 = at(pk, d0), p1 = at(pk, d1);
        ctx.globalAlpha = pk.alpha * (1 - s / segs) * strength;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
      }
      const h = at(pk, pk.d);
      ctx.globalAlpha = pk.alpha * strength;
      ctx.fillStyle = hot;
      ctx.fillRect(h[0] - 2, h[1] - 2, 4, 4);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };

  // Point at distance d along a packet's polyline (clamped to its ends).
  const at = (pk: Packet, d: number): [number, number] => {
    d = Math.max(0, Math.min(pk.len, d));
    const p = pk.pts;
    for (let i = 2; i < p.length; i += 2) {
      const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      if (d <= l || i === p.length - 2) { const t = l ? Math.min(1, d / l) : 0; return [p[i - 2] + (p[i] - p[i - 2]) * t, p[i - 1] + (p[i + 1] - p[i - 1]) * t]; }
      d -= l;
    }
    return [p[0], p[1]];
  };

  const frame = (t: number) => {
    const dt = Math.min(64, last ? t - last : 16);
    last = t;
    const dy = scrollY - lastY;
    lastY = scrollY;
    const k = Math.exp(-dt / DECAY);

    if (dy) {
      // Scrolling energises what's on screen, in proportion to speed.
      const boost = Math.min(0.7, (Math.abs(dy) / dt) * 0.3);
      const vis = visible();
      for (const i of vis) {
        nodes[i].e = Math.max(nodes[i].e, boost);
        if (!seen.has(i)) {
          seen.add(i);
          nodes[i].flash = nodes[i].small ? 0.6 : 1;
          nodes[i].e = 1;
          if (packets.length < 14) send(pathDown(i), 1.1, 0.9);
        }
      }
      for (const i of Array.from(seen)) if (!vis.includes(i)) seen.delete(i);
    }

    let busy = !!dy;
    for (const n of nodes) {
      n.e *= k; n.flash *= k;
      if (n.e > 0.02 || n.flash > 0.02) busy = true;
    }
    packets = packets.filter((pk) => {
      pk.d += pk.speed * dt;
      if (pk.d - TRAIL < pk.len) return true;
      return false;
    });
    for (const pk of packets) if (pk.d >= pk.len && pk.done) { const f = pk.done; pk.done = undefined; f(); }
    if (packets.length) busy = true;

    draw();
    raf = busy ? requestAnimationFrame(frame) : 0;
    if (!raf) last = 0;
  };
  const kick = () => { if (!raf && !reduce) raf = requestAnimationFrame(frame); };

  // A click travels up the tree to the root, lighting each component it passes.
  const bubble = (i: number) => {
    nodes[i].e = 1; nodes[i].flash = Math.max(nodes[i].flash, 0.6);
    const p = nodes[i].parent;
    if (p < 0 || !nodes[i].wire) return;
    send(reversed(nodes[i].wire!), 0.9, 1, () => bubble(p));
  };
  const nodeAt = (target: Element | null) => {
    for (let el = target; el; el = el.parentElement) { const i = nodes.findIndex((n) => n.el === el); if (i >= 0) return i; }
    return -1;
  };

  // Ambient: now and then, a faint signal ticks along one visible wire.
  const ambient = () => {
    idleTimer = window.setTimeout(ambient, 2200 + Math.random() * 2600);
    if (document.hidden || packets.length > 2) return;
    const vis = visible().filter((i) => nodes[i].wire);
    if (!vis.length) return;
    const i = vis[Math.floor(Math.random() * vis.length)];
    send(nodes[i].wire!, 0.35, 0.45, () => { nodes[i].e = Math.max(nodes[i].e, 0.35); kick(); });
  };

  resize();
  draw();

  if (!reduce) {
    addEventListener('scroll', kick, { passive: true });
    addEventListener('pointerdown', (ev) => { const i = nodeAt(ev.target as Element); if (i >= 0) { bubble(i); kick(); } });
    idleTimer = window.setTimeout(ambient, 1500);
  } else {
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }, { passive: true });
  }

  let rt = 0;
  const relayout = () => { clearTimeout(rt); rt = window.setTimeout(() => { measure(); draw(); kick(); }, 120); };
  addEventListener('resize', () => { clearTimeout(rt); rt = window.setTimeout(() => { resize(); draw(); }, 150); });
  new ResizeObserver(() => { measure(); draw(); kick(); }).observe(document.querySelector('main') ?? document.body);
  document.fonts?.ready.then(relayout);
  const recolor = () => { colors(); draw(); };
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);
  void idleTimer;
}

function typeName() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t = document.querySelector<HTMLElement>('.typed');
  if (!t || reduce) return;
  const full = t.dataset.text ?? t.textContent ?? '';
  t.textContent = '';
  let i = 0;
  const tick = () => { t.textContent = full.slice(0, ++i); if (i < full.length) setTimeout(tick, 55 + Math.random() * 45); };
  setTimeout(tick, 250);
}
