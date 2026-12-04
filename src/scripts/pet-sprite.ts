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
  '..bbbbbbbb..',
  '.bbbbbbbbbb.',
  'bbbbbbbbbbbb',
  'bbeebbbbeebb',
  'bbeebbbbeebb',
  'bbbbbbbbbbbb',
  'dddddddddddd',
];
const EYE_ROW = 3;
const LEG_X = [0, 3, 7, 10];
const CURL = [-1, -1, 1, 1];

type Leg = [len: number, sway: number];
interface Spec { top: number; head?: 'n' | 'sq' | 'st'; closed?: boolean; legs: Leg[] }

const INNER_W = 16, INNER_H = 14, XOFF = 2;
export const W = INNER_W, H = INNER_H;

const all = (len: number, sway = 0): Leg[] => [[len, sway], [len, sway], [len, sway], [len, sway]];
const splay = (len: number, a: number, b: number): Leg[] => [[len, -a], [len, -b], [len, b], [len, a]];

export const ANIMS: Record<string, Spec[]> = {
  idle: [
    { top: 4, legs: all(3) },
    { top: 4, legs: all(3) },
    { top: 5, legs: splay(2, 1, 0) },
    { top: 5, legs: splay(2, 1, 0) },
  ],
  walk: [
    { top: 4, legs: [[3, -1], [2, 1], [3, -1], [2, 1]] },
    { top: 5, legs: all(2) },
    { top: 4, legs: [[2, 1], [3, -1], [2, 1], [3, -1]] },
    { top: 5, legs: all(2) },
  ],
  sleep: [
    { top: 6, head: 'sq', closed: true, legs: splay(2, 2, 1) },
    { top: 7, head: 'sq', closed: true, legs: splay(1, 2, 1) },
  ],
  jump: [
    { top: 6, head: 'sq', legs: splay(2, 2, 1) },
    { top: 2, head: 'st', legs: splay(4, -1, 0) },
    { top: 3, legs: splay(3, 1, 0) },
    { top: 3, legs: splay(4, 2, 1) },
  ],
  sit: [
    { top: 5, legs: splay(2, 2, 1) },
    { top: 5, legs: splay(2, 2, 0) },
  ],
  blink: [{ top: 4, closed: true, legs: all(3) }],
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
  if (spec.head === 'st') { head.splice(2, 0, HEAD[2]); eye++; }
  if (spec.closed) head[eye] = head[eye].replace(/e/g, 'b');
  head.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && set(x, spec.top + y, c)));
  const legY = spec.top + head.length;
  spec.legs.forEach(([len, sway], i) => {
    for (let r = 0; r < len; r++) {
      const v = (sway * (r + 1)) / len;
      const x = LEG_X[i] + Math.sign(v) * Math.round(Math.abs(v));
      const c = r % 2 ? 'd' : 'b';
      if (r < len - 1) { set(x, legY + r, c); set(x + 1, legY + r, c); }
      else { set(CURL[i] < 0 ? x : x + 1, legY + r, c); set(CURL[i] < 0 ? x - 1 : x + 2, legY + r, c); }
    }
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
