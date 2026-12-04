import { buildSheet, ANIMS, W, H } from './pet-sprite';

// A tiny pixel octopus that stays on the bottom edge of the window, out of the
// way of reading: it wanders, hops when clicked, and naps when you go idle.

const SCALE = 2;
const KEY = 'pet';
const IDLE_SLEEP_MS = 20000;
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

  // Position is the pet's feet: x = left edge, y = feet line, in viewport px.
  let x = innerWidth - PW - 24, y = groundY();
  let mode: Mode = 'idle';
  let facing = -1;
  let walkTo = x;
  let modeUntil = performance.now() + 2500;
  let lastInput = performance.now();
  let blinkAt = performance.now() + 3000;
  let jump: { t0: number; dur: number; sx: number; sy: number; target: () => [number, number]; peak: number; then: Mode } | null = null;
  let raf = 0;
  let timer = 0;
  let last = 0;
  let running = false;

  function groundY() { return innerHeight - 4; }
  function hop(target: () => [number, number], then: Mode) {
    const [tx, ty] = target();
    const dist = Math.hypot(tx - x, ty - y);
    if (reduce.matches) { x = tx; y = ty; setMode(then); return; }
    facing = tx >= x ? 1 : -1;
    jump = { t0: performance.now(), dur: Math.min(1100, 380 + dist * 0.7), sx: x, sy: y, target, peak: 14 + dist * 0.18, then };
    setMode('jump');
  }

  function setMode(m: Mode, ms = 0) {
    mode = m;
    modeUntil = performance.now() + ms;
    zz.hidden = m !== 'sleep';
    root!.dataset.mode = m;
    wake();
  }

  function onInput() {
    lastInput = performance.now();
    if (mode === 'sleep') hop(() => [x, groundY()], 'idle');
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
        if (t >= 1) { jump = null; setMode(j.then, 1500 + Math.random() * 2500); }
        break;
      }
      case 'sleep': {
        y = groundY();
        frame('sleep', still ? 0 : Math.floor(now / 1000 * FPS.sleep));
        drawZ(still ? 0 : now);
        break;
      }
      case 'walk': {
        y = groundY();
        const step = 14 * dt * facing;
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
    if (mode === 'jump') return;
    hop(() => [x, groundY()], 'idle');
  });
  document.addEventListener('palette:action', (e) => {
    if ((e as CustomEvent).detail === 'pet') setEnabled(root.hidden !== false);
  });

  addEventListener('scroll', () => {
    onInput();
  }, { passive: true });
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'touchstart']) addEventListener(ev, onInput, { passive: true });
  addEventListener('resize', () => { if (mode !== 'jump') y = groundY(); wake(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; clearTimeout(timer); timer = 0; }
    else wake();
  });

  if (enabled()) start(); else stop();
}
