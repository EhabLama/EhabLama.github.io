// Chord symbols for display, and a progression that cycles one chord at a time.

const ROOT = /^([A-G])([b#]?)(.*)$/;

/** "Bbmaj7#11" -> B♭maj7 with ♯11 raised. Returns HTML. */
export function chordHTML(sym: string) {
  const m = ROOT.exec(sym);
  if (!m) return sym;
  const [, letter, acc, rest] = m;
  const alt = /([#b]\d+)+$/.exec(rest);
  const quality = alt ? rest.slice(0, alt.index) : rest;
  const fmt = (s: string) => s.replace(/#/g, '♯').replace(/b(?=\d)/g, '♭');
  return `${letter}${acc === 'b' ? '♭' : acc === '#' ? '♯' : ''}<span class="q">${quality}</span>${alt ? `<sup>${fmt(alt[0])}</sup>` : ''}`;
}

/** Cycles each `.prog` through its chords in time (4 beats a bar, split evenly between the chords in a bar), on repeat while on screen. */
export function initProgressions() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const el of document.querySelectorAll<HTMLElement>('.prog[data-bars]')) {
    const bars: string[][] = JSON.parse(el.dataset.bars!);
    const beat = 60 / Number(el.dataset.bpm || 60);
    const events = bars.flatMap((chords) => chords.map((c) => ({ c, beats: 4 / chords.length })));
    let cur = el.querySelector<HTMLElement>('.chord-now')!;
    let i = 0, timer = 0;

    function change() {
      if (reduce) { cur.innerHTML = chordHTML(events[i].c); return; }
      // the old chord drifts up and fades while the new one rises into place
      const next = document.createElement('span');
      next.className = 'chord-now enter';
      next.innerHTML = chordHTML(events[i].c);
      const old = cur;
      old.classList.add('leave');
      old.addEventListener('animationend', () => old.remove(), { once: true });
      el.append(next);
      cur = next;
    }
    function step() {
      timer = window.setTimeout(() => { i = (i + 1) % events.length; change(); step(); }, events[i].beats * beat * 1000);
    }
    new IntersectionObserver(([e]) => { clearTimeout(timer); if (e.isIntersecting) step(); }).observe(el);
  }
}
