/**
 * Background: chip-style traces.
 *
 * Traces grow on a grid like the routing on a processor die: long straight runs,
 * short 45-degree jogs, occasional branches, and pads where a trace starts or ends.
 * Traces often start as a parallel "bus" that shares one random sequence, so its
 * lines turn together until something blocks one of them. An occupancy grid keeps
 * traces from crossing. Old traces fade and free their cells, so it never repeats.
 */
type Trace = { cx: number; cy: number; d: number; run: number; t: number; rng: () => number; age: number; life: number };

const PITCH = 9;           // grid spacing, px
const SPEED = 1.7;         // px per frame
const MAX_TRACES = 24;
const LAYERS = 4;          // trail buffers; each holds LAYER_SECS of drawing
const LAYER_SECS = 7;      // a trace fully fades after LAYERS * LAYER_SECS seconds
const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

const mulberry = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function initBackground() {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.growth');
  if (canvas) runTraces(canvas);
  typeName();
}

function runTraces(canvas: HTMLCanvasElement) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d')!;
  const probe = document.createElement('i');
  probe.className = 'growth-head';
  probe.hidden = true;
  document.body.appendChild(probe);

  let W = 0, H = 0, gw = 0, gh = 0, grid = new Float64Array(0);
  let line = '', head = '';
  let traces: Trace[] = [];
  const life = LAYERS * LAYER_SECS * 1000;
  const now = () => performance.now();

  const colors = () => {
    line = getComputedStyle(canvas).color;
    probe.hidden = false; head = getComputedStyle(probe).color; probe.hidden = true;
  };
  const layers = Array.from({ length: LAYERS }, () => document.createElement('canvas'));
  const lctx = layers.map((c) => c.getContext('2d')!);
  let top = 0, layerStart = 0;

  const reset = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layers.forEach((c, i) => { c.width = canvas.width; c.height = canvas.height; lctx[i].setTransform(dpr, 0, 0, dpr, 0, 0); });
    gw = Math.floor(W / PITCH); gh = Math.floor(H / PITCH);
    grid = new Float64Array(gw * gh).fill(-1e12);
    traces = [];
    layerStart = now();
    colors();
  };

  const idx = (cx: number, cy: number) => (cx < 1 || cy < 1 || cx >= gw - 1 || cy >= gh - 1 ? -1 : cy * gw + cx);
  const free = (cx: number, cy: number, t: number) => { const i = idx(cx, cy); return i >= 0 && t - grid[i] > life; };
  const px = (c: number) => c * PITCH + 0.5;
  const pen = () => lctx[top];

  const pad = (cx: number, cy: number, filled: boolean) => {
    const g = pen();
    g.beginPath();
    g.arc(px(cx), px(cy), filled ? 1.8 : 2.4, 0, Math.PI * 2);
    if (filled) { g.fillStyle = line; g.fill(); } else { g.strokeStyle = line; g.lineWidth = 1; g.stroke(); }
  };

  const nextRun = (d: number, r: () => number) => (d % 2 ? 1 + Math.floor(r() * 3) : 5 + Math.floor(r() * 22));

  const spawn = (t: number) => {
    for (let k = 0; k < 15; k++) {
      const d = Math.floor(Math.random() * 4) * 2; // start orthogonal
      const n = Math.random() < 0.55 ? 2 + Math.floor(Math.random() * 4) : 1; // bus width
      const cx = 2 + Math.floor(Math.random() * (gw - 4)), cy = 2 + Math.floor(Math.random() * (gh - 4));
      const [pdx, pdy] = DIRS[(d + 2) % 8]; // perpendicular, for bus spacing
      const cells = Array.from({ length: n }, (_, i) => [cx + pdx * i * 2, cy + pdy * i * 2]);
      // Need open space around the whole bus.
      if (!cells.every(([x, y]) => [-2, -1, 0, 1, 2].every((o) => free(x + o, y, t) && free(x, y + o, t)))) continue;
      const seed = (Math.random() * 2 ** 31) | 0;
      const span = 400 + Math.random() * 700;
      for (const [x, y] of cells) {
        const rng = mulberry(seed);
        grid[idx(x, y)] = t;
        pad(x, y, true);
        traces.push({ cx: x, cy: y, d, run: nextRun(d, rng), t: 0, rng, age: 0, life: span });
      }
      return;
    }
  };

  // Called when a trace reaches the centre of a cell: pick where to go next.
  const route = (tr: Trace, t: number): boolean => {
    tr.run--;
    if (tr.run <= 0) {
      if (tr.d % 2) tr.d = (tr.d + (tr.rng() < 0.5 ? 1 : 7)) % 8; // finish a jog: back to orthogonal
      else if (tr.rng() < 0.7) tr.d = (tr.d + (tr.rng() < 0.5 ? 1 : 7)) % 8; // start a 45-degree jog
      tr.run = nextRun(tr.d, tr.rng);
    }
    // Try straight on, then a 45-degree turn; otherwise the trace ends in a pad.
    for (const turn of [0, 1, 7]) {
      const d = (tr.d + turn) % 8;
      const [dx, dy] = DIRS[d];
      if (!free(tr.cx + dx, tr.cy + dy, t)) continue;
      // Don't cut diagonally between two occupied cells.
      if (d % 2 && !free(tr.cx + dx, tr.cy, t) && !free(tr.cx, tr.cy + dy, t)) continue;
      if (turn) tr.run = nextRun(d, tr.rng);
      tr.d = d;
      return true;
    }
    return false;
  };

  const step = (t: number) => {
    const g = pen();
    g.strokeStyle = line; g.lineWidth = 1; g.lineCap = 'square';
    g.beginPath();
    const out: Trace[] = [];
    for (const tr of traces) {
      const [dx, dy] = DIRS[tr.d];
      const len = (dx && dy ? Math.SQRT2 : 1) * PITCH;
      const x0 = px(tr.cx) + dx * PITCH * tr.t, y0 = px(tr.cy) + dy * PITCH * tr.t;
      tr.t += SPEED / len;
      const tt = Math.min(1, tr.t);
      g.moveTo(x0, y0);
      g.lineTo(px(tr.cx) + dx * PITCH * tt, px(tr.cy) + dy * PITCH * tt);
      tr.age++;
      if (tr.t < 1) { out.push(tr); continue; }
      tr.cx += dx; tr.cy += dy; tr.t = 0;
      grid[idx(tr.cx, tr.cy)] = t;
      if (tr.age > tr.life || !route(tr, t)) { g.stroke(); pad(tr.cx, tr.cy, false); g.beginPath(); continue; }
      out.push(tr);
      // Branch off at 90 or 45 degrees.
      if (tr.age > 60 && Math.random() < 0.025 && traces.length < MAX_TRACES) {
        const bd = (tr.d + [2, 6, 1, 7][Math.floor(Math.random() * 4)]) % 8;
        out.push({ cx: tr.cx, cy: tr.cy, d: bd, run: nextRun(bd, tr.rng), t: 0, rng: mulberry((Math.random() * 2 ** 31) | 0), age: 0, life: tr.life * 0.6 });
      }
    }
    g.stroke();
    traces = out.slice(0, MAX_TRACES + 8);
    if (traces.length < MAX_TRACES * 0.5 && Math.random() < 0.06) spawn(t);
  };

  const frame = (t: number) => {
    if (t - layerStart > LAYER_SECS * 1000) {
      top = (top + 1) % LAYERS;
      lctx[top].clearRect(0, 0, W, H);
      layerStart = t;
    }
    step(t);
    const p = (t - layerStart) / (LAYER_SECS * 1000);
    const strength = W < 700 ? 0.24 : 0.4;
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    for (let k = LAYERS - 1; k >= 0; k--) {
      ctx.globalAlpha = strength * Math.max(0, 1 - (k + p) / LAYERS);
      ctx.drawImage(layers[(top - k + LAYERS) % LAYERS], 0, 0, W, H);
    }
    // Signal heads.
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = head;
    for (const tr of traces) {
      const [dx, dy] = DIRS[tr.d];
      ctx.fillRect(px(tr.cx) + dx * PITCH * tr.t - 1.5, px(tr.cy) + dy * PITCH * tr.t - 1.5, 3, 3);
    }
  };

  const start = () => { reset(); const t = now(); for (let i = 0; i < 6; i++) spawn(t); };
  start();

  if (reduce) {
    // Grow a still image instead of animating.
    const t = now();
    for (let i = 0; i < 1500; i++) step(t);
    frame(t);
  } else {
    const loop = (t: number) => { if (!document.hidden) frame(t); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  let rt = 0;
  addEventListener('resize', () => {
    clearTimeout(rt);
    // Ignore height-only changes from mobile browser bars.
    rt = window.setTimeout(() => { if (Math.abs(innerWidth - W) > 40 || Math.abs(innerHeight - H) > 160) start(); }, 200);
  });
  new MutationObserver(colors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', colors);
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
