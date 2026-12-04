/**
 * Background: a harmonograph.
 *
 * A harmonograph is two damped pendulums drawing on one sheet:
 *   x(t) = Σ Aᵢ·sin(fᵢ·t + φᵢ)·e^(−dᵢ·t), and the same for y.
 * Frequencies sit near small whole-number ratios (2:3, 3:4 …) with a slight detune,
 * so the curve spirals inward instead of closing on itself.
 *
 * Scroll position drives the phases and the detune, so the figure slowly turns and
 * re-knots itself as you read down the page. Nothing animates on its own: the curve
 * eases to the new scroll position and then stops. Reduced-motion users get one still drawing.
 */
type Pend = { a: number; f: number; p: number; d: number };

const STEPS = 9000;   // samples along the curve
const SPAN = 300;     // parameter length: how many swings are drawn
const CHUNKS = 60;    // alpha bands from the outer (fresh) to inner (damped) end

export function initBackground() {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.growth');
  if (canvas) runHarmonograph(canvas);
  typeName();
}

function runHarmonograph(canvas: HTMLCanvasElement) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d')!;
  let W = 0, H = 0, color = '';
  let cur = progress(), target = cur, raf = 0;
  const pts = new Float32Array((STEPS + 1) * 2);

  function progress() {
    const max = document.documentElement.scrollHeight - innerHeight;
    return max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
  }

  const resize = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    color = getComputedStyle(canvas).color;
  };

  // Two pendulums per axis. s ∈ [0, 1] is scroll progress.
  const pendulums = (s: number): [Pend[], Pend[]] => {
    const turn = s * Math.PI * 2;
    const detune = 0.004 + s * 0.018;
    return [
      [{ a: 1, f: 2, p: turn, d: 0.0055 }, { a: 0.55, f: 3 + detune, p: Math.PI / 2 - turn * 0.5, d: 0.008 }],
      [{ a: 1, f: 3, p: Math.PI / 2, d: 0.006 }, { a: 0.55, f: 2 - detune, p: turn * 0.75, d: 0.0075 }],
    ];
  };

  const sample = (ps: Pend[], t: number) => ps.reduce((v, q) => v + q.a * Math.sin(q.f * t + q.p) * Math.exp(-q.d * t), 0);

  const draw = (s: number) => {
    const [px, py] = pendulums(s);
    const wide = W > 900;
    const cx = W * (wide ? 0.66 : 0.5), cy = H * 0.52;
    const r = Math.min(W * (wide ? 0.3 : 0.46), H * 0.44) / 1.55;
    for (let i = 0; i <= STEPS; i++) {
      const t = (i / STEPS) * SPAN;
      pts[i * 2] = cx + sample(px, t) * r;
      pts[i * 2 + 1] = cy + sample(py, t) * r;
    }
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    const strength = W < 700 ? 0.3 : 0.42;
    const per = STEPS / CHUNKS;
    for (let c = 0; c < CHUNKS; c++) {
      const a = c * per, b = Math.min(STEPS, (c + 1) * per + 1);
      ctx.globalAlpha = strength * (0.25 + 0.75 * (1 - c / CHUNKS));
      ctx.beginPath();
      ctx.moveTo(pts[a * 2], pts[a * 2 + 1]);
      for (let i = a + 1; i <= b; i++) ctx.lineTo(pts[i * 2], pts[i * 2 + 1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  // Ease toward the scroll position, then stop the loop until the next scroll.
  const tick = () => {
    cur += (target - cur) * 0.12;
    if (Math.abs(target - cur) < 0.0004) cur = target;
    draw(cur);
    raf = cur === target ? 0 : requestAnimationFrame(tick);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  resize();
  draw(cur);

  if (!reduce) addEventListener('scroll', () => { target = progress(); kick(); }, { passive: true });

  let rt = 0;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = window.setTimeout(() => { resize(); target = reduce ? cur : progress(); cur = target; draw(cur); }, 150);
  });
  const recolor = () => { color = getComputedStyle(canvas).color; draw(cur); };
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
