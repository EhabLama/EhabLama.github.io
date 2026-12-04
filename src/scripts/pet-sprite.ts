// Pixel octopus sprite. Frames are generated from a small head template plus
// procedural tentacles; the outline is computed automatically around the fill.

export const COLORS: Record<string, string> = {
  o: '#26103d', // outline
  b: '#9257d8', // body
  h: '#c9a2f7', // highlight
  d: '#6b37ad', // shade
  c: '#ee8fd0', // cheek
  w: '#ffffff', // eye glint
  e: '#1b0b2b', // eye
};

const HEAD = [
  '.....bbbbbb.....',
  '...bbhhbbbbbb...',
  '..bhhbbbbbbbbb..',
  '..bhbbbbbbbbbb..',
  '.bbbbbbbbbbbbbb.',
  '.bbbwebbbbwebbb.',
  '.bbbeebbbbeebbb.',
  '.bcbbbbbbbbbbcb.',
  '.dbbbbbbbbbbbbd.',
  '..dbbbbbbbbbbd..',
];
const SKIRT = '..bbbbbbbbbbbb..';
const LEG_X = [2, 5, 9, 12];
const CURL = [-1, -1, 1, 1];

type Leg = [len: number, sway: number];
interface Spec { top: number; head?: 'n' | 'sq' | 'st'; closed?: boolean; legs: Leg[] }

const INNER_W = 20, INNER_H = 18, XOFF = 2;
export const W = INNER_W + 2, H = INNER_H + 2;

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
  const set = (x: number, y: number, c = 'b') => {
    x += XOFF;
    if (x >= 0 && x < INNER_W && y >= 0 && y < INNER_H) g[y + 1][x + 1] = c;
  };
  const head = HEAD.slice();
  if (spec.head === 'sq') head.splice(3, 1);
  if (spec.head === 'st') head.splice(4, 0, HEAD[4]);
  if (spec.closed) {
    // Closed eyes: drop the glint row, keep a single dark line.
    const glint = HEAD.findIndex((r) => r.includes('w'));
    const idx = spec.head === 'sq' ? glint - 1 : spec.head === 'st' ? glint + 1 : glint;
    head[idx] = head[idx].replace(/[we]/g, 'b');
  }
  head.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && set(x, spec.top + y, c)));
  const skirtY = spec.top + head.length;
  [...SKIRT].forEach((c, x) => c !== '.' && set(x, skirtY, 'd'));
  spec.legs.forEach(([len, sway], i) => {
    for (let r = 0; r < len; r++) {
      const v = (sway * (r + 1)) / len;
      const x = LEG_X[i] + Math.sign(v) * Math.round(Math.abs(v));
      const y = skirtY + 1 + r;
      if (r < len - 1) { set(x, y, 'd'); set(x + 1, y, 'b'); }
      else { set(CURL[i] < 0 ? x : x + 1, y, 'd'); set(CURL[i] < 0 ? x - 1 : x + 2, y, 'd'); }
    }
  });
  // Auto outline: any empty cell touching fill (4-neighbourhood).
  const out = g.map((r) => r.slice());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x] !== '.') continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy]?.[x + dx] && g[y + dy][x + dx] !== '.')) out[y][x] = 'o';
  }
  return out;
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
