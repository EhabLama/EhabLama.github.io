import { buildSheet, ANIMS, W, H } from './pet-sprite';

// A small pixel octopus that walks along the bottom edge of the window, hops up
// to sit on the section heading you're reading, and naps when you go idle.

const SCALE = 2;
const KEY = 'pet';
const IDLE_SLEEP_MS = 20000;
const SETTLE_MS = 300;
const HEADINGS = '.sec-h h2, .yr > h3';
const FPS: Record<string, number> = { idle: 3, walk: 8, sleep: 1.5, sit: 1.5, jump: 0, blink: 0 };

type Mode = 'idle' | 'walk' | 'sleep' | 'sit' | 'jump' | 'fall';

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

  // Position is the pet's feet: x = left edge, y = feet line, in viewport px.
  let x = innerWidth - PW - 24, y = groundY();
  let vy = 0;
  let mode: Mode = 'idle';
  let facing = -1;
  let perch: HTMLElement | null = null;
  let walkTo = x;
  let modeUntil = performance.now() + 2500;
  let lastInput = performance.now();
  let blinkAt = performance.now() + 3000;
  let jump: { t0: number; dur: number; sx: number; sy: number; target: () => [number, number]; peak: number; then: Mode; el: HTMLElement | null } | null = null;
  let settleTimer = 0;
  let raf = 0;
  let timer = 0;
  let last = 0;
  let running = false;

  function groundY() { return innerHeight - 4; }
  function minY() {
    // Keep clear of sticky bars (site header, mobile year index).
    let m = 0;
    for (const el of document.querySelectorAll<HTMLElement>('.top, .yindex')) {
      if (getComputedStyle(el).position !== 'sticky') continue;
      const r = el.getBoundingClientRect();
      if (r.top < 200) m = Math.max(m, r.bottom);
    }
    return m;
  }

  /** Where to sit on a heading: on top of its text, near the right end. */
  function seat(el: HTMLElement): [number, number] {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    return [r.right - PW * 0.55, r.top + r.height * 0.14 + 2 * SCALE];
  }
  function seatVisible(el: HTMLElement) {
    const [, sy] = seat(el);
    return sy - PH * 0.8 > minY() && sy < innerHeight - 8;
  }

  function pickHeading(): HTMLElement | null {
    const focus = innerHeight * 0.32;
    let best: HTMLElement | null = null, bestD = Infinity;
    for (const el of document.querySelectorAll<HTMLElement>(HEADINGS)) {
      if (!el.offsetParent) continue;
      const r = el.getBoundingClientRect();
      if (r.top > innerHeight * 0.75 || !seatVisible(el)) continue;
      const d = Math.abs(r.top - focus);
      if (d < bestD) { bestD = d; best = el; }
    }
    return best;
  }

  function hop(target: () => [number, number], then: Mode, el: HTMLElement | null) {
    const [tx, ty] = target();
    const dist = Math.hypot(tx - x, ty - y);
    if (reduce.matches) { x = tx; y = ty; perch = el; setMode(then); return; }
    facing = tx >= x ? 1 : -1;
    jump = { t0: performance.now(), dur: Math.min(1100, 380 + dist * 0.7), sx: x, sy: y, target, peak: 28 + dist * 0.18, then, el };
    perch = null;
    setMode('jump');
  }

  function setMode(m: Mode, ms = 0) {
    mode = m;
    modeUntil = performance.now() + ms;
    zz.hidden = m !== 'sleep';
    root!.dataset.mode = m;
    wake();
  }

  function goToHeading() {
    if (mode === 'sleep' || mode === 'jump') return;
    const h = pickHeading();
    if (h && h !== perch) hop(() => seat(h), 'sit', h);
    else if (!h && perch) { perch = null; vy = 0; setMode('fall'); }
  }

  function onInput() {
    lastInput = performance.now();
    if (mode === 'sleep') hop(() => (perch ? seat(perch) : [x, groundY()]), perch ? 'sit' : 'idle', perch);
  }

  function frame(name: string, i: number) {
    const n = ANIMS[name].length;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(sheet, (i % n) * W, rows[name] * H, W, H, 0, 0, W, H);
  }

  function drawZ(now: number) {
    zctx.clearRect(0, 0, zz.width, zz.height);
    zctx.fillStyle = "#9257d8";
    [4, 3].forEach((s, k) => {
      const p = (now / 2400 + k * 0.5) % 1;
      const zx = 1 + Math.round(p * 4) + k * 4, zy = 11 - Math.round(p * 10);
      zctx.globalAlpha = Math.sin(p * Math.PI);
      zctx.fillRect(zx, zy, s, 1);
      for (let i = 1; i < s - 1; i++) zctx.fillRect(zx + s - 1 - i, zy + i, 1, 1);
      zctx.fillRect(zx, zy + s - 1, s, 1);
    });
    zctx.globalAlpha = 1;
  }

  function tick(now: number) {
    raf = 0;
    if (!running) return;
    const still = reduce.matches;
    const dt = Math.min(50, last ? now - last : 16) / 1000;
    last = now;

    if (mode !== 'sleep' && mode !== 'jump' && now - lastInput > IDLE_SLEEP_MS) setMode('sleep');

    switch (mode) {
      case 'jump': {
        const j = jump!;
        const t = Math.min(1, (now - j.t0) / j.dur);
        const [tx, ty] = j.target();
        const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        x = j.sx + (tx - j.sx) * e;
        y = j.sy + (ty - j.sy) * e - j.peak * 4 * t * (1 - t);
        const phase = now - j.t0 < 90 ? 0 : t < 0.45 ? 1 : t < 0.95 ? 2 : 0;
        frame('jump', t > 0.55 && j.sy < ty ? 3 : phase);
        if (t >= 1) { perch = j.el; jump = null; setMode(j.then, 1500 + Math.random() * 2500); }
        break;
      }
      case 'fall': {
        vy += 1800 * dt;
        y += vy * dt;
        frame('jump', 3);
        if (y >= groundY()) { y = groundY(); vy = 0; setMode('idle', 1200); }
        break;
      }
      case 'sit': {
        if (perch) {
          if (!perch.offsetParent || !seatVisible(perch)) { perch = null; vy = 0; setMode('fall'); break; }
          [x, y] = seat(perch);
        }
        frame(now > blinkAt - 140 && now < blinkAt ? 'blink' : 'sit', still ? 0 : Math.floor(now / 1000 * FPS.sit));
        break;
      }
      case 'sleep': {
        if (perch) {
          if (!perch.offsetParent || !seatVisible(perch)) { perch = null; y = groundY(); }
          else [x, y] = seat(perch);
        } else y = groundY();
        frame('sleep', still ? 0 : Math.floor(now / 1000 * FPS.sleep));
        drawZ(still ? 0 : now);
        break;
      }
      case 'walk': {
        y = groundY();
        const step = 26 * dt * facing;
        if (Math.abs(walkTo - x) <= Math.abs(step)) { x = walkTo; setMode('idle', 2000 + Math.random() * 4000); }
        else x += step;
        frame('walk', Math.floor(now / 1000 * FPS.walk));
        break;
      }
      case 'idle': {
        y = groundY();
        if (!still && now > modeUntil) {
          walkTo = 12 + Math.random() * Math.max(0, innerWidth - PW - 24);
          facing = walkTo > x ? 1 : -1;
          setMode('walk');
        }
        frame(now > blinkAt - 140 && now < blinkAt ? 'blink' : 'idle', still ? 0 : Math.floor(now / 1000 * FPS.idle));
        break;
      }
    }
    if (now > blinkAt) blinkAt = now + 2500 + Math.random() * 4000;

    x = Math.max(4, Math.min(innerWidth - PW - 4, x));
    root!.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y - PH)}px, 0)`;
    sprite.style.transform = facing > 0 ? 'scaleX(-1)' : '';

    // Static poses need far fewer frames; moving ones run every frame.
    const busy = mode === 'jump' || mode === 'fall' || mode === 'walk';
    if (!busy) last = 0;
    if (busy) raf = requestAnimationFrame(tick);
    else timer = window.setTimeout(() => { timer = 0; raf = requestAnimationFrame(tick); }, still && mode !== 'sit' ? 1000 : 120);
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
    y = groundY();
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
    if (mode === 'jump' || mode === 'fall') return;
    const el = perch;
    hop(() => (el ? seat(el) : [x, groundY()]), el ? 'sit' : 'idle', el);
  });
  document.addEventListener('palette:action', (e) => {
    if ((e as CustomEvent).detail === 'pet') setEnabled(root.hidden !== false);
  });

  addEventListener('scroll', () => {
    onInput();
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(goToHeading, SETTLE_MS);
    if (perch) wake();
  }, { passive: true });
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'touchstart']) addEventListener(ev, onInput, { passive: true });
  addEventListener('resize', () => { if (!perch && mode !== 'jump') y = groundY(); wake(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; clearTimeout(timer); timer = 0; }
    else wake();
  });

  if (enabled()) start(); else stop();
}
