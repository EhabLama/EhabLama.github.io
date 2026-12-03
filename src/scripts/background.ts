/**
 * Background: branching "signal" lines.
 *
 * Several walkers wander across the page, steered by a slowly changing flow field
 * (layered trig noise) plus a little random jitter. Each walker occasionally splits
 * into two at a slight angle. A coarse occupancy grid stops lines from crossing
 * existing ones, so they bend around and terminate like roots or circuit traces.
 * Old trails fade out and their cells free up, so the pattern never settles or repeats.
 */
type Walker = { x: number; y: number; a: number; age: number; life: number; px: number; py: number };

const CELL = 7;            // occupancy grid size, px
const SPEED = 1.15;        // px per step
const STEPS = 2;           // simulation steps per frame
const MAX_WALKERS = 16;
const SPLIT = 0.011;       // chance per step to branch
const LAYERS = 4;          // trail buffers; each holds LAYER_SECS of drawing
const LAYER_SECS = 6;      // so a line fully fades after LAYERS * LAYER_SECS seconds
const TRAIL_LIFE = LAYERS * LAYER_SECS * 60 * STEPS; // steps before a cell can be reused

export function initBackground() {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.growth');
  if (canvas) runGrowth(canvas);
  typeName();
}

function runGrowth(canvas: HTMLCanvasElement) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d')!;
  const probe = document.createElement('i');
  probe.className = 'growth-head';
  probe.hidden = true;
  document.body.appendChild(probe);

  let W = 0, H = 0, gw = 0, gh = 0, grid = new Int32Array(0), step = 1;
  let line = '', head = '';
  let walkers: Walker[] = [];
  const rand = (a: number, b: number) => a + Math.random() * (b - a);

  const colors = () => {
    line = getComputedStyle(canvas).color;
    probe.hidden = false; head = getComputedStyle(probe).color; probe.hidden = true;
  };
  const reset = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gw = Math.ceil(W / CELL); gh = Math.ceil(H / CELL);
    grid = new Int32Array(gw * gh).fill(-1e9);
    walkers = [];
    colors();
  };

  // Smooth, slowly drifting direction field.
  const field = (x: number, y: number, t: number) =>
    Math.sin(x * 0.0031 + t * 0.00013) * 1.7 +
    Math.cos(y * 0.0043 - t * 0.0001) * 1.3 +
    Math.sin((x + y) * 0.0017 + t * 0.00007) * 1.1;

  const cellAt = (x: number, y: number) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    return cx < 0 || cy < 0 || cx >= gw || cy >= gh ? -1 : cy * gw + cx;
  };

  // True if no recent line passes within r cells of (x, y): new lines start in open space.
  const clear = (x: number, y: number, r: number) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const gx = cx + i, gy = cy + j;
      if (gx >= 0 && gy >= 0 && gx < gw && gy < gh && step - grid[gy * gw + gx] < TRAIL_LIFE) return false;
    }
    return true;
  };
  const spawn = () => {
    // Start at a free spot, heading roughly with the field so the first stretch is smooth.
    for (let k = 0; k < 12; k++) {
      const x = rand(0, W), y = rand(0, H), c = cellAt(x, y);
      if (c < 0 || !clear(x, y, 4)) continue;
      walkers.push({ x, y, a: field(x, y, step) + rand(-0.5, 0.5), age: 0, life: rand(900, 2200), px: x, py: y });
      return;
    }
  };

  const advance = () => {
    step++;
    const next: Walker[] = [];
    for (const w of walkers) {
      const target = field(w.x, w.y, step);
      const da = Math.atan2(Math.sin(target - w.a), Math.cos(target - w.a));
      w.a += da * 0.03 + rand(-0.035, 0.035);
      w.age++;
      if (w.age > w.life) continue;
      const cur = cellAt(w.x, w.y);
      // If the way ahead is taken, try veering left or right before giving up.
      let moved = false;
      for (const turn of [0, 0.4, -0.4]) {
        const a = w.a + turn;
        const nx = w.x + Math.cos(a) * SPEED, ny = w.y + Math.sin(a) * SPEED;
        const c = cellAt(nx, ny);
        if (c < 0) break; // left the screen
        if (c !== cur && step - grid[c] < TRAIL_LIFE) continue;
        if (c !== cur) grid[c] = step;
        w.a = a; w.px = w.x; w.py = w.y; w.x = nx; w.y = ny; moved = true;
        break;
      }
      if (!moved) continue;
      next.push(w);
      if (w.age > 30 && Math.random() < SPLIT && walkers.length + next.length < MAX_WALKERS * 1.5) {
        const s = Math.random() < 0.5 ? 1 : -1;
        next.push({ x: w.x, y: w.y, a: w.a + s * rand(0.45, 0.9), age: 0, life: w.life * 0.7, px: w.x, py: w.y });
      }
    }
    walkers = next.slice(0, MAX_WALKERS);
    if (walkers.length < 9 && Math.random() < 0.15) spawn();
  };

  const heads = () => {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = head;
    for (const w of walkers) { ctx.beginPath(); ctx.arc(w.x, w.y, 1.3, 0, Math.PI * 2); ctx.fill(); }
  };

  // Trails are drawn into a ring of layers. The newest layer is fully opaque; older ones are
  // composited with decreasing alpha and the oldest is cleared and reused, so lines fade out cleanly.
  const layers = Array.from({ length: LAYERS }, () => document.createElement('canvas'));
  const lctx = layers.map((c) => c.getContext('2d')!);
  let head0 = 0, layerStart = 0;
  const syncTrail = () => {
    layers.forEach((c, i) => { c.width = canvas.width; c.height = canvas.height; lctx[i].setTransform(ctx.getTransform()); });
    layerStart = performance.now();
  };

  const tick = (now = performance.now()) => {
    const strength = W < 700 ? 0.26 : 0.36;
    if (now - layerStart > LAYER_SECS * 1000) {
      head0 = (head0 + 1) % LAYERS;
      lctx[head0].clearRect(0, 0, W, H);
      layerStart = now;
    }
    const t = lctx[head0];
    t.lineCap = 'round'; t.strokeStyle = line; t.lineWidth = 1;
    t.beginPath();
    for (let i = 0; i < STEPS; i++) {
      advance();
      for (const w of walkers) { t.moveTo(w.px, w.py); t.lineTo(w.x, w.y); }
    }
    t.stroke();
    const p = (now - layerStart) / (LAYER_SECS * 1000);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, W, H);
    for (let k = LAYERS - 1; k >= 0; k--) {
      const age = k + p; // in layers
      ctx.globalAlpha = strength * Math.max(0, 1 - age / LAYERS);
      ctx.drawImage(layers[(head0 - k + LAYERS) % LAYERS], 0, 0, W, H);
    }
    heads();
  };

  const start = () => { reset(); syncTrail(); for (let i = 0; i < 10; i++) spawn(); };
  start();

  if (reduce) {
    // Grow a still image instead of animating.
    for (let i = 0; i < 700; i++) tick(layerStart + 1);
  } else {
    let running = true;
    const loop = (now: number) => { if (running) tick(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => { running = !document.hidden; });
  }

  let rt = 0;
  addEventListener('resize', () => {
    clearTimeout(rt);
    // Ignore height-only changes from mobile browser bars.
    rt = window.setTimeout(() => { if (Math.abs(innerWidth - W) > 40 || Math.abs(innerHeight - H) > 160) { start(); } }, 200);
  });
  const recolor = () => { colors(); };
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolor);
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
