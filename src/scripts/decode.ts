/**
 * Machine-code zone.
 *
 * Text in the bottom part of the screen is shown as what the machine actually stores:
 * each word becomes its own UTF-8 bytes, in hexadecimal (or binary for labels and tags),
 * cut to the word's width so the layout never moves. As a word scrolls up past the line,
 * its characters roll through random glyphs and land on the real letters. Timeline blocks
 * stay grey while encoded and take on their colour as they decode.
 *
 * The English text stays in the DOM the whole time (the code is a CSS overlay), so
 * selection, copy, search and screen readers always get the real words.
 */
const TARGETS = '.e .kind, .e h4, .e .org, .e .desc p, .e .tags li, .skill-card h3, .skill-card li';
const BINARY = '.kind, .tags li, .skill-card li';
const LINE = 0.8;        // fraction of the viewport height where text decodes
const ROLL = 80;         // ms each character spins before landing
const STAGGER = 10;      // ms between neighbouring characters
const MAX_ROLL = 200;    // a whole word lands within this, so text reads right as it crosses the line
const HEX = '0123456789ABCDEF';
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#$%&*+<>/';

type Word = { el: HTMLElement; text: string; full: string; step: number; code: string; y: number; enc: boolean; anim: number; block: Block | null };
type Block = { el: HTMLElement; words: Word[] };

const encode = (word: string, binary: boolean) => {
  const bytes = new TextEncoder().encode(word);
  const s = Array.from(bytes, (b) => (binary ? b.toString(2).padStart(8, '0') : b.toString(16).padStart(2, '0').toUpperCase())).join('');
  return s;
};

export function initDecode() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const words: Word[] = [];
  const rolling = new Set<Word>();
  const blocks = new Map<HTMLElement, Block>();

  // Wrap every word of the target elements in a span that can carry an overlay.
  for (const root of document.querySelectorAll<HTMLElement>(TARGETS)) {
    const binary = root.matches(BINARY);
    const host = root.closest<HTMLElement>('.e, .skill-card');
    let block = host ? blocks.get(host) : undefined;
    if (host && !block) { block = { el: host, words: [] }; blocks.set(host, block); }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      const parts = node.data.split(/(\s+)/);
      if (parts.every((p) => !p.trim())) continue;
      const frag = document.createDocumentFragment();
      for (const part of parts) {
        if (!part.trim()) { frag.append(part); continue; }
        const el = document.createElement('span');
        el.className = 'w';
        el.textContent = part;
        const code = encode(part, binary);
        const w: Word = { el, text: part, full: code, step: binary ? 8 : 2, code, y: 0, enc: false, anim: 0, block: block ?? null };
        words.push(w);
        block?.words.push(w);
        frag.append(el);
      }
      node.replaceWith(frag);
    }
  }
  if (!words.length) return;
  document.documentElement.classList.add('decode');

  // Show as many of the word's bytes as fit in the word's own width (mono advance ≈ 0.58em at 0.86em).
  let fontPx = new WeakMap<HTMLElement, number>();
  const measure = () => {
    for (const w of words) {
      const r = w.el.getBoundingClientRect();
      w.y = r.top + r.height / 2 + scrollY;
      const em = (fontPx.get(w.el) ?? fontPx.set(w.el, parseFloat(getComputedStyle(w.el).fontSize)).get(w.el)!) * 0.86 * 0.58;
      const fit = Math.max(1, Math.floor((r.width + 1) / em));
      w.code = w.full.slice(0, fit >= w.step ? fit - (fit % w.step) : fit); // whole bytes where they fit
      if (w.enc && !rolling.has(w)) w.el.dataset.x = w.code;
    }
  };

  // Roll a word toward its target: each character spins, then lands in order.
  let raf = 0;
  const roll = (t: number) => {
    for (const w of rolling) {
      const target = w.enc ? w.code : w.text;
      const n = Math.max(w.text.length, w.code.length);
      const elapsed = t - w.anim;
      let out = '', done = true;
      for (let i = 0; i < n; i++) {
        if (elapsed > Math.min(MAX_ROLL, ROLL + i * STAGGER)) out += target[i] ?? '';
        else { done = false; out += w.enc ? HEX[(Math.random() * 16) | 0] : GLYPHS[(Math.random() * GLYPHS.length) | 0]; }
      }
      if (done) {
        rolling.delete(w);
        if (w.enc) w.el.dataset.x = w.code;
        else { w.el.classList.remove('x'); delete w.el.dataset.x; }
      } else w.el.dataset.x = out;
    }
    raf = rolling.size ? requestAnimationFrame(roll) : 0;
  };

  const update = (animate: boolean) => {
    const line = scrollY + innerHeight * LINE;
    const now = performance.now();
    for (const w of words) {
      const enc = w.y > line;
      if (enc === w.enc) continue;
      w.enc = enc;
      w.el.classList.add('x');
      if (!animate) {
        if (enc) w.el.dataset.x = w.code; else { w.el.classList.remove('x'); delete w.el.dataset.x; }
        continue;
      }
      w.anim = now;
      rolling.add(w);
    }
    // A block keeps its colour only once its first line has decoded.
    for (const b of blocks.values()) b.el.classList.toggle('enc', b.words[0]?.enc ?? false);
    if (rolling.size && !raf) raf = requestAnimationFrame(roll);
  };

  let queued = false;
  addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; update(true); });
  }, { passive: true });

  // Timeline blocks fold open and shut, so re-measure whenever the layout changes.
  let rt = 0;
  const relayout = () => { clearTimeout(rt); rt = window.setTimeout(() => { measure(); update(true); }, 80); };
  // Re-measure in the same frame the layout changes, so words never decode at stale positions.
  new ResizeObserver(() => { measure(); update(true); }).observe(document.querySelector('main') ?? document.body);
  addEventListener('resize', () => { fontPx = new WeakMap(); relayout(); });
  document.fonts?.ready.then(relayout);

  measure();
  update(false);
}
