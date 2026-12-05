// Chord symbols for display, and a soft strummed playback of a progression.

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

// Rootless-ish guitar voicings (MIDI notes) for the symbols the site uses.
const VOICINGS: Record<string, number[]> = {
  'Bbmaj7#11': [46, 53, 57, 62, 64],
  'A7#9': [45, 55, 61, 72],
  'Dm9': [50, 53, 60, 64],
  'Db7': [49, 53, 59, 63],
  'Cm9': [48, 51, 58, 62],
  'F7': [41, 51, 57, 60],
  'E7#9': [40, 50, 56, 67],
  'Am9': [45, 48, 55, 59],
};
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

let audio: AudioContext | null = null;

/** Strums a chord: each string a quickly decaying triangle tone, low to high. */
export function strum(sym: string, at?: number) {
  const notes = VOICINGS[sym];
  if (!notes) return;
  audio ??= new AudioContext();
  const t0 = at ?? audio.currentTime;
  const out = audio.createGain();
  out.gain.value = 0.18;
  const tone = audio.createBiquadFilter();
  tone.type = 'lowpass'; tone.frequency.value = 1800;
  tone.connect(out).connect(audio.destination);
  notes.forEach((n, i) => {
    const t = t0 + i * 0.035;
    const osc = audio!.createOscillator();
    const g = audio!.createGain();
    osc.type = 'triangle';
    osc.frequency.value = hz(n);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    osc.connect(g).connect(tone);
    osc.start(t); osc.stop(t + 2.7);
  });
}

export function resumeAudio() {
  audio ??= new AudioContext();
  return audio.resume();
}

/**
 * Cycles each `.prog` through its bars in time (4 beats a bar, split evenly
 * between the chords in a bar), on repeat while it is on screen. "Listen"
 * strums along.
 */
export function initProgressions() {
  for (const el of document.querySelectorAll<HTMLElement>('.prog[data-bars]')) {
    const bars: string[][] = JSON.parse(el.dataset.bars!);
    const beat = 60 / Number(el.dataset.bpm || 60);
    const events = bars.flatMap((chords, bar) => chords.map((c) => ({ c, bar, beats: 4 / chords.length })));
    const now = el.querySelector<HTMLElement>('.chord-now')!;
    const next = el.querySelector<HTMLElement>('.chord-next > span')!;
    const cells = Array.from(el.querySelectorAll<HTMLElement>('.bars li'));
    const btn = el.querySelector<HTMLButtonElement>('.listen')!;
    let i = 0, timer = 0, visible = false, playing = false, shown = '';

    function show() {
      const e = events[i];
      now.innerHTML = chordHTML(e.c);
      next.innerHTML = chordHTML(events[(i + 1) % events.length].c);
      if (shown && shown !== e.c) { now.classList.remove('in'); void now.offsetWidth; now.classList.add('in'); }
      shown = e.c;
      cells.forEach((li, b) => { li.classList.toggle('on', b === e.bar); li.classList.toggle('past', b < e.bar); });
      if (playing) strum(e.c);
    }
    function step() {
      show();
      timer = window.setTimeout(() => { i = (i + 1) % events.length; step(); }, events[i].beats * beat * 1000);
    }
    const run = () => { clearTimeout(timer); if (visible || playing) step(); };
    new IntersectionObserver(([e]) => {
      const was = visible; visible = e.isIntersecting;
      if (visible && !was && !playing) run();
      if (!visible && !playing) clearTimeout(timer);
    }).observe(el);
    btn.addEventListener('click', async () => {
      playing = !playing;
      btn.setAttribute('aria-pressed', String(playing));
      btn.textContent = playing ? 'Stop' : 'Listen';
      if (playing) { await resumeAudio(); i = 0; run(); }
      else if (!visible) clearTimeout(timer);
    });
  }
}
