import { buildSheet, ANIMS, W, H } from './pet-sprite';

// A tiny pixel octopus that climbs around the edges of the window, out of the
// way of reading: it crawls along all four borders (feet towards the edge),
// hops when clicked, and naps when you go idle.

const SCALE = 2;
const KEY = 'pet';
const IDLE_SLEEP_MS = 20000;
const SPEED = 22; // px per second along the border
const FPS: Record<string, number> = { idle: 3, walk: 8, sleep: 1.5, jump: 0, blink: 0 };

type Mode = 'idle' | 'walk' | 'sleep' | 'jump';

export function initPet() {
  const root = document.getElementById('pet');
  if (!root) return;
  const sprite = root.querySelector<HTMLCanvasElement>('canvas.sprite')!;
  const zz = root.querySelector<HTMLCanvasElement>('canvas.zz')!;
  const hideBtn = root.querySelector<HTMLButtonElement>('.pet-hide')!;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  const { canvas: sheet, rows } = buildSheet();
  const ctx = sprite.getContext('2d')!;
  const zctx = zz.getContext('2d')!;
  sprite.width = W; sprite.height = H;
  const PW = W * SCALE, PH = H * SCALE;

  // The pet lives on the border of the window. `s` is its distance along that
  // border, counter-clockwise from the bottom-left corner: bottom edge
  // (left to right), right edge (up), top edge (right to left), left edge (down).
  // Moving towards larger `s` is always the sprite's local "right".
  let box = frameBox();
  let s = box.w - PW; // start near the bottom-right corner
  let dir = 1;
  let walkLeft = 0;
  let mode: Mode = 'idle';
  let modeUntil = performance.now() + 2500;
  let lastInput = performance.now();
  let blinkAt = performance.now() + 3000;
  let jump: { t0: number; dur: number; peak: number } | null = null;
  let raf = 0;
  let timer = 0;
  let last = 0;
  let running = false;

  /** The usable window border: below sticky bars, inset a little from the edges. */
  function frameBox() {
    let top = 0;
    for (const el of document.querySelectorAll<HTMLElement>('.top, .yindex')) {
      if (getComputedStyle(el).position !== 'sticky') continue;
      const r = el.getBoundingClientRect();
      if (r.top < 200) top = Math.max(top, r.bottom);
    }
    top += 2;
    const left = 2;
    return { left, top, w: innerWidth - 2 - left, h: innerHeight - 2 - top };
  }
  const perimeter = () => 2 * (box.w + box.h);
  const wrap = (d: number) => ((d % perimeter()) + perimeter()) % perimeter();

  /** Feet position (viewport px) and rotation for a distance along the border. */
  function place(d: number): [number, number, number] {
    const { left, top, w, h } = box;
    d = wrap(d);
    if (d < w) return [left + d, top + h, 0];
    d -= w;
    if (d < h) return [left + w, top + h - d, -90];
    d -= h;
    if (d < w) return [left + w - d, top, 180];
    d -= w;
    return [left, top + d, 90];
  }

  function setMode(m: Mode, ms = 0) {
    mode = m;
    modeUntil = performance.now() + ms;
    zz.hidden = m !== 'sleep';
    root!.dataset.mode = m;
    wake();
  }

  function hop() {
    if (reduce.matches) { setMode('idle', 2000); return; }
    jump = { t0: performance.now(), dur: 420, peak: 10 };
    setMode('jump');
  }

  function onInput() {
    lastInput = performance.now();
    if (mode === 'sleep') hop();
  }

  function frame(name: string, i: number) {
    const n = ANIMS[name].length;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(sheet, (i % n) * W, rows[name] * H, W, H, 0, 0, W, H);
  }

  function drawZ(now: number) {
    zctx.clearRect(0, 0, zz.width, zz.height);
    zctx.fillStyle = '#9257d8';
    [4, 3].forEach((size, k) => {
      const p = (now / 2400 + k * 0.5) % 1;
      const zx = 1 + Math.round(p * 4) + k * 4, zy = 11 - Math.round(p * 10);
      zctx.globalAlpha = Math.sin(p * Math.PI);
      zctx.fillRect(zx, zy, size, 1);
      for (let i = 1; i < size - 1; i++) zctx.fillRect(zx + size - 1 - i, zy + i, 1, 1);
      zctx.fillRect(zx, zy + size - 1, size, 1);
    });
    zctx.globalAlpha = 1;
  }

  function tick(now: number) {
    raf = 0;
    if (!running) return;
    const still = reduce.matches;
    const dt = Math.min(50, last ? now - last : 16) / 1000;
    last = now;
    let lift = 0;
    box = frameBox();

    if (mode !== 'sleep' && mode !== 'jump' && now - lastInput > IDLE_SLEEP_MS) setMode('sleep');

    switch (mode) {
      case 'jump': {
        const j = jump!;
        const t = Math.min(1, (now - j.t0) / j.dur);
        lift = j.peak * 4 * t * (1 - t);
        frame('jump', now - j.t0 < 80 ? 0 : t < 0.45 ? 1 : t < 0.95 ? 2 : 0);
        if (t >= 1) { jump = null; setMode('idle', 1500 + Math.random() * 2500); }
        break;
      }
      case 'sleep': {
        frame('sleep', still ? 0 : Math.floor(now / 1000 * FPS.sleep));
        drawZ(still ? 0 : now);
        break;
      }
      case 'walk': {
        const step = Math.min(walkLeft, SPEED * dt);
        s += step * dir;
        walkLeft -= step;
        if (walkLeft <= 0) setMode('idle', 2000 + Math.random() * 4000);
        frame('walk', Math.floor(now / 1000 * FPS.walk));
        break;
      }
      case 'idle': {
        if (!still && now > modeUntil) {
          // Wander a stretch of border; often far enough to turn a corner.
          walkLeft = 60 + Math.random() * 360;
          if (Math.random() < 0.3) dir = -dir;
          setMode('walk');
        }
        frame(now > blinkAt - 140 && now < blinkAt ? 'blink' : 'idle', still ? 0 : Math.floor(now / 1000 * FPS.idle));
        break;
      }
    }
    if (now > blinkAt) blinkAt = now + 2500 + Math.random() * 4000;

    s = wrap(s);
    const [fx, fy, rot] = place(s);
    root!.style.transform =
      `translate3d(${Math.round(fx - PW / 2)}px, ${Math.round(fy - PH)}px, 0) rotate(${rot}deg) translateY(${-Math.round(lift)}px)`;
    sprite.style.transform = dir > 0 ? 'scaleX(-1)' : '';

    // Static poses need far fewer frames; moving ones run every frame.
    const busy = mode === 'jump' || mode === 'walk';
    if (!busy) last = 0;
    if (busy) raf = requestAnimationFrame(tick);
    else timer = window.setTimeout(() => { timer = 0; raf = requestAnimationFrame(tick); }, still ? 1000 : 120);
  }

  function wake() {
    if (!running) return;
    if (timer) { clearTimeout(timer); timer = 0; }
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function start() {
    if (running) return;
    running = true;
    root!.hidden = false;
    box = frameBox();
    wake();
  }
  function stop() {
    running = false;
    root!.hidden = true;
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(timer); timer = 0;
  }

  const enabled = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
  const setEnabled = (on: boolean) => {
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
    on ? start() : stop();
  };

  hideBtn.addEventListener('click', (e) => { e.stopPropagation(); setEnabled(false); });
  sprite.addEventListener('click', () => {
    lastInput = performance.now();
    if (mode !== 'jump') hop();
  });
  document.addEventListener('palette:action', (e) => {
    if ((e as CustomEvent).detail === 'pet') setEnabled(root.hidden !== false);
  });

  for (const ev of ['scroll', 'pointermove', 'pointerdown', 'keydown', 'touchstart']) addEventListener(ev, onInput, { passive: true });
  addEventListener('resize', () => {
    // Keep the same share of the way round the border.
    const f = s / perimeter();
    box = frameBox();
    s = f * perimeter();
    wake();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; clearTimeout(timer); timer = 0; }
    else wake();
  });

  if (enabled()) start(); else stop();
}
