import { build, COLORS, splay, type Spec } from './pet-sprite';

// Small pixel scenes for the "Off the clock" section: the site's octopus
// playing guitar, surfing and gaming. Each scene is a list of frames drawn on
// a tiny canvas that CSS scales up with crisp pixels.

const PALETTE: Record<string, string> = {
  ...COLORS,
  w: '#b5652b', // guitar body
  k: '#1a1420', // sound hole, screen
  n: '#6e3d1f', // guitar neck
  p: '#f1e4bd', // surfboard
  f: '#d9f1ff', // foam
  s: '#3a86c8', // water
  v: '#25609a', // deep water
  m: '#4a4f5c', // monitor
  c: '#7d8290', // controller
  r: '#e0566b', // controller button
};

type Px = [x: number, y: number, c: string];
type Frame = Px[];

export interface Scene { w: number; h: number; fps: number; frames: Frame[] }

/** The octopus from the pet sprite, placed at (ox, oy). */
function octo(spec: Spec, ox: number, oy: number): Frame {
  const out: Frame = [];
  build(spec).forEach((row, y) => row.forEach((c, x) => c !== '.' && out.push([ox + x, oy + y, c])));
  return out;
}
const row = (y: number, x0: number, x1: number, c: string): Frame =>
  Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y, c] as Px);
// an eighth note: stem with a flag, 2x2 head at the bottom left
const note = (x: number, y: number): Frame =>
  [[x + 1, y, 'g'], [x + 2, y, 'g'], [x + 2, y + 1, 'g'], [x + 1, y + 1, 'g'], [x + 1, y + 2, 'g'], [x, y + 2, 'g'], [x, y + 3, 'g'], [x + 1, y + 3, 'g']];

function guitar(): Scene {
  const W = 24, H = 12, N = 8;
  const frames = Array.from({ length: N }, (_, f): Frame => {
    const px: Frame = octo({ top: 2, closed: f === 5, legs: splay(2, 1, 0) }, 0, 0);
    // body, sound hole, neck and headstock, held across the octopus
    px.push(...row(6, 8, 11, 'w'), ...row(7, 7, 12, 'w'), ...row(8, 7, 12, 'w'), ...row(9, 8, 11, 'w'));
    px.push([9, 7, 'k'], [9, 8, 'k']);
    px.push([12, 6, 'n'], [13, 5, 'n'], [14, 4, 'n'], [15, 3, 'n'], [16, 2, 'n'], [17, 1, 'n'], [18, 1, 'n'], [17, 0, 'n'], [18, 0, 'o']);
    // fretting tentacle reaches up the neck, strumming tentacle moves over the hole
    px.push([10, 4, 'b'], [11, 4, 'b'], [12, 4, 'b'], [13, 4, 'o']);
    const up = f % 2 === 0;
    px.push([11, up ? 7 : 8, 'b'], [11, up ? 8 : 9, 'o']);
    // notes drift up and away
    for (const [x, start] of [[18, 0], [22, 4]] as const) {
      const y = 8 - ((f + start) % N);
      if (y >= 0 && y <= 8) px.push(...note(x, y));
    }
    return px;
  });
  return { w: W, h: H, fps: 6, frames };
}

function surf(): Scene {
  const W = 28, H = 14, N = 8;
  const frames = Array.from({ length: N }, (_, f): Frame => {
    const dy = [0, 0, 1, 1, 1, 0, 0, -1][f];
    const px: Frame = [];
    // the breaking wave behind, its lip curling forward with a little foam
    const lift = f % 4 < 2 ? 0 : 1;
    for (let x = 0; x < 9; x++) {
      const top = Math.round(3 + lift + 7 * Math.pow(x / 9, 1.4));
      for (let y = top; y < H; y++) px.push([x, y, y === top ? 'f' : y > 11 ? 'v' : 's']);
    }
    px.push([1, 2 + lift, 'f'], [2, 2 + lift, 'f'], [3, 3 + lift, 'f']);
    if (f % 2) px.push([5, 5 + lift, 'f']); else px.push([4, 6, 'f']);
    // flat water ahead, ripples sliding past
    for (let x = 9; x < W; x++) for (let y = 10; y < H; y++)
      px.push([x, y, y === 10 ? ((x + f) % 7 === 0 ? 'f' : 's') : y > 11 ? 'v' : 's']);
    px.push(...octo({ top: 1, head: f > 5 ? 'sq' : 'n', legs: splay(2, 1, 0) }, 10, dy));
    px.push(...row(9 + dy, 8, 22, 'p'), [23, 8 + dy, 'p'], [24, 8 + dy, 'p'], [14, 9 + dy, 'o'], [15, 9 + dy, 'o']);
    return px;
  });
  return { w: W, h: H, fps: 5, frames };
}

function games(): Scene {
  const W = 26, H = 12, N = 12;
  // ball bounces around the screen interior (x 16..23, y 2..7)
  const path: [number, number][] = [];
  let bx = 18, by = 3, vx = 1, vy = 1;
  for (let i = 0; i < N; i++) {
    path.push([bx, by]);
    if (bx + vx < 17 || bx + vx > 22) vx = -vx;
    if (by + vy < 2 || by + vy > 7) vy = -vy;
    bx += vx; by += vy;
  }
  const frames = Array.from({ length: N }, (_, f): Frame => {
    const px: Frame = [];
    // monitor on a stand
    for (let y = 1; y <= 8; y++) px.push(...row(y, 15, 24, y === 1 || y === 8 ? 'm' : 'k'), [15, y, 'm'], [24, y, 'm']);
    px.push([19, 9, 'm'], [20, 9, 'm'], ...row(10, 17, 22, 'm'));
    const [x, y] = path[f];
    const pad = (py: number) => Math.min(6, Math.max(2, py));
    px.push([x, y, 'o'], [16, pad(y), 'g'], [16, pad(y) + 1, 'g'], [23, pad(path[(f + 2) % N][1]), 'g'], [23, pad(path[(f + 2) % N][1]) + 1, 'g']);
    // octopus on the couch, mashing buttons
    // controller first, so the tentacle tips land on its buttons
    px.push(...row(10, 2, 9, 'c'), [2, 11, 'c'], [9, 11, 'c'], [3, 10, 'k'], [7, 10, 'r'], [8, 10, 'g']);
    const mash = f % 2 === 0;
    px.push(...octo({ top: 2, legs: mash ? [[2, 0], [1, 0], [2, 0], [1, 0]] : [[1, 0], [2, 0], [1, 0], [2, 0]] }, 1, 0));
    return px;
  });
  return { w: W, h: H, fps: 6, frames };
}

export const SCENES: Record<string, () => Scene> = { guitar, surf, games };

export function draw(ctx: CanvasRenderingContext2D, scene: Scene, f: number) {
  ctx.clearRect(0, 0, scene.w, scene.h);
  for (const [x, y, c] of scene.frames[f % scene.frames.length]) {
    if (x < 0 || y < 0 || x >= scene.w || y >= scene.h) continue;
    ctx.fillStyle = PALETTE[c];
    ctx.fillRect(x, y, 1, 1);
  }
}

/** Animates every `canvas[data-scene]` on the page while it is on screen. */
export function initHobbies() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>('canvas[data-scene]')) {
    const make = SCENES[canvas.dataset.scene!];
    if (!make) continue;
    const scene = make();
    canvas.width = scene.w; canvas.height = scene.h;
    canvas.style.setProperty('--w', String(scene.w));
    canvas.style.setProperty('--h', String(scene.h));
    const ctx = canvas.getContext('2d')!;
    let f = 0, timer = 0;
    draw(ctx, scene, 0);
    if (reduce) continue;
    const tick = () => { f++; draw(ctx, scene, f); };
    new IntersectionObserver(([e]) => {
      clearInterval(timer);
      if (e.isIntersecting) timer = window.setInterval(tick, 1000 / scene.fps);
    }).observe(canvas);
  }
}
