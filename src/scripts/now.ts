// The "now" card in the hero: live local time where I am, whether it's working
// hours there, and how that lines up with the visitor's own clock.

const WORK = [9, 18];   // working hours, local time
const SLEEP = [23, 7];  // probably asleep between these hours

function partsIn(tz: string, date: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', day: 'numeric', month: 'short', hourCycle: 'h23',
  }).formatToParts(date).map((x) => [x.type, x.value]));
  return { h: +p.hour, m: +p.minute, s: +p.second, weekday: p.weekday, day: p.day, month: p.month };
}

/** Minutes ahead of UTC for a time zone at a given moment. */
function offsetMin(tz: string, date: Date) {
  const p = partsIn(tz, date);
  const utc = date.getUTCHours() * 60 + date.getUTCMinutes();
  let d = p.h * 60 + p.m - utc;
  if (d > 720) d -= 1440;
  if (d < -720) d += 1440;
  return d;
}
const fmtOffset = (min: number) => `UTC${min < 0 ? '−' : '+'}${Math.floor(Math.abs(min) / 60)}${Math.abs(min) % 60 ? ':' + String(Math.abs(min) % 60).padStart(2, '0') : ''}`;

export function initNow() {
  const card = document.querySelector<HTMLElement>('.now[data-tz]');
  if (!card) return;
  const tz = card.dataset.tz!;
  const $ = <T extends HTMLElement>(k: string) => card.querySelector<T>(`[data-now="${k}"]`)!;
  const time = $('time'), date = $('date'), status = $<HTMLAnchorElement>('status'), label = $('label');
  const mark = $('mark'), you = $('you'), offset = $('offset');
  const place = card.querySelector('.winbar .meta')?.textContent?.split('·')[0].trim() ?? '';

  function render() {
    const now = new Date();
    const p = partsIn(tz, now);
    const hh = String(p.h).padStart(2, '0'), mm = String(p.m).padStart(2, '0');
    time.innerHTML = `${hh}<span class="colon">:</span>${mm}`;
    time.dateTime = `${hh}:${mm}`;
    card.classList.toggle('tick', p.s % 2 === 0);
    date.textContent = `${p.weekday} ${p.day} ${p.month}`;

    const weekend = p.weekday === 'Sat' || p.weekday === 'Sun';
    const hour = p.h + p.m / 60;
    let state: 'work' | 'off' | 'sleep';
    if (hour >= SLEEP[0] || hour < SLEEP[1]) state = 'sleep';
    else if (!weekend && hour >= WORK[0] && hour < WORK[1]) state = 'work';
    else state = 'off';
    status.dataset.state = state;
    label.textContent = state === 'work' ? 'Working now' : state === 'sleep' ? 'Probably asleep' : weekend ? 'Weekend, off the clock' : 'Off the clock';
    if (state === 'off') status.href = '#off-the-clock'; else status.removeAttribute('href');
    card.classList.toggle('weekend', weekend);
    mark.style.setProperty('--at', String(hour / 24));

    const mine = offsetMin(tz, now);
    offset.textContent = fmtOffset(mine);
    const theirs = -now.getTimezoneOffset();
    const diff = mine - theirs;
    if (diff === 0) { you.hidden = true; return; }
    const local = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const h = Math.abs(diff) / 60;
    const hs = Number.isInteger(h) ? String(h) : h.toFixed(1);
    you.textContent = `It's ${local} where you are, so ${place} is ${hs}h ${diff > 0 ? 'ahead' : 'behind'}.`;
    you.hidden = false;
  }
  render();
  // Update on the second boundary so the clock never lags.
  setTimeout(() => { render(); setInterval(render, 1000); }, 1000 - (Date.now() % 1000));
}
