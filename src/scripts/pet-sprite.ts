// Pixel octopus sprite. Frames are generated from a small head template plus
// procedural tentacles; the outline is computed automatically around the fill.

export const COLORS: Record<string, string> = {
  b: '#9b5de5', // body
  d: '#5e2f9e', // band and arm segments
  e: '#1b0b2b', // eyes
};

// Blocky, flat-colour body in the style of classic sprite sheets: square
// eyes, a darker band where the mantle meets the arms, segmented arms.
const HEAD = [
  '.bbbbbb.',
  'bbbbbbbb',
  'bebbbbeb',
  'bbbbbbbb',
  'dddddddd',
];
const EYE_ROW = 2;
const LEG_X = [0, 2, 5, 7];

type Leg = [len: number, sway: number];
interface Spec { top: number; head?: 'n' | 'sq' | 'st'; closed?: boolean; legs: Leg[] }

const INNER_W = 10, INNER_H = 10, XOFF = 1;
export const W = INNER_W, H = INNER_H;

const all = (len: number, sway = 0): Leg[] => [[len, sway], [len, sway], [len, sway], [len, sway]];
const splay = (len: number, a: number, b: number): Leg[] => [[len, -a], [len, -b], [len, b], [len, a]];
const step = (a: number, b: number): Leg[] => [[a, -1], [b, 0], [a, -1], [b, 0]];

export const ANIMS: Record<string, Spec[]> = {
  idle: [
    { top: 3, legs: all(2) },
    { top: 3, legs: all(2) },
    { top: 4, legs: all(1) },
    { top: 4, legs: all(1) },
  ],
  walk: [
    { top: 3, legs: step(2, 1) },
    { top: 4, legs: all(1) },
    { top: 3, legs: step(1, 2) },
    { top: 4, legs: all(1) },
  ],
  sleep: [
    { top: 5, head: 'sq', closed: true, legs: splay(1, 1, 0) },
    { top: 6, head: 'sq', closed: true, legs: all(0) },
  ],
  jump: [
    { top: 5, head: 'sq', legs: splay(1, 1, 0) },
    { top: 1, head: 'st', legs: all(2) },
    { top: 2, legs: all(2) },
    { top: 1, legs: splay(2, 1, 0) },
  ],
  sit: [
    { top: 3, legs: splay(2, 1, 0) },
    { top: 3, legs: all(2) },
  ],
  blink: [{ top: 3, closed: true, legs: all(2) }],
};

function build(spec: Spec): string[][] {
  const g: string[][] = Array.from({ length: H }, () => Array(W).fill('.'));
  const set = (x: number, y: number, c: string) => {
    x += XOFF;
    if (x >= 0 && x < INNER_W && y >= 0 && y < INNER_H) g[y][x] = c;
  };
  const head = HEAD.slice();
  let eye = EYE_ROW;
  if (spec.head === 'sq') { head.splice(1, 1); eye--; }
  if (spec.head === 'st') { head.splice(1, 0, HEAD[1]); eye++; }
  if (spec.closed) head[eye] = 'ddbbbbdd';
  head.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && set(x, spec.top + y, c)));
  const legY = spec.top + head.length;
  spec.legs.forEach(([len, sway], i) => {
    for (let r = 0; r < len; r++) set(LEG_X[i] + (r === len - 1 ? sway : 0), legY + r, r % 2 ? 'd' : 'b');
  });
  return g;
}

/** Draws every animation into one sheet: one row per animation. */
export function buildSheet(): { canvas: HTMLCanvasElement; rows: Record<string, number> } {
  const names = Object.keys(ANIMS);
  const cols = Math.max(...names.map((n) => ANIMS[n].length));
  const canvas = document.createElement('canvas');
  canvas.width = cols * W;
  canvas.height = names.length * H;
  const ctx = canvas.getContext('2d')!;
  const rows: Record<string, number> = {};
  names.forEach((name, row) => {
    rows[name] = row;
    ANIMS[name].forEach((spec, col) => {
      build(spec).forEach((line, y) => line.forEach((c, x) => {
        if (c === '.') return;
        ctx.fillStyle = COLORS[c];
        ctx.fillRect(col * W + x, row * H + y, 1, 1);
      }));
    });
  });
  return { canvas, rows };
}
