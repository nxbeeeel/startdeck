// Prayer times widget. Times are worked out on this computer with prayer-times-kit (MIT, bundled in
// vendor/prayer-times-kit). Only a city search goes online (Open-Meteo), and only when you search.
import { calculatePrayerTimes } from '../vendor/prayer-times-kit/prayer-times-kit.js';
import { searchCities, currentPosition } from './weather.js';
import { fmtTime } from './timefmt.js';
import { note } from './quiet-errors.js';

// Only presets with a source listed in the library's README. France15, France18, Oman and UAE are
// marked "Unverified" there, so they are not offered. The second value is shown under the choice.
export const METHODS = [
  ['MuslimWorldLeague', 'Muslim World League', ''],
  ['Egyptian', 'Egyptian', ''],
  ['Karachi', 'Karachi (South Asia)', ''],
  ['UmmAlQura', 'Umm al-Qura (Saudi Arabia)', 'Choose the Ramadan version during Ramadan.'],
  ['UmmAlQuraRamadan', 'Umm al-Qura, Ramadan', ''],
  ['NorthAmerica', 'North America (ISNA)', ''],
  ['Dubai', 'Dubai', ''],
  ['Kuwait', 'Kuwait', ''],
  ['Qatar', 'Qatar', ''],
  ['Turkey', 'Turkey', 'An approximation of the Diyanet times.'],
  ['MoonsightingCommittee', 'Moonsighting Committee', ''],
  ['Singapore', 'Singapore', ''],
  ['JAKIM', 'Malaysia (JAKIM angles)', 'Its one-minute Dhuhr offset is not verified.'],
  ['Kementerian', 'Indonesia (Kementerian angles)', 'Its one-minute Dhuhr offset is not verified.'],
  ['Algeria', 'Algeria (angles)', 'Its one-minute Dhuhr offset is not verified.'],
  ['Tunisia', 'Tunisia (angles)', 'Its one-minute Dhuhr offset is not verified.'],
  ['Morocco', 'Morocco (angles)', 'Its minute offsets are not verified.'],
  ['Jordan', 'Jordan (angles)', 'Its offsets are not verified. Add your mosque’s Maghrib offset below.'],
  ['Russia', 'Russia', ''],
  ['Gulf', 'Gulf region', ''],
  ['UOIF', 'France (UOIF, 12°)', ''],
  ['Tehran', 'Tehran', ''],
  ['ShiaIthnaAshari', 'Shia Ithna-Ashari (Qum)', ''],
];
export const MADHABS = [['shafi', 'Shafi, Maliki, Hanbali'], ['hanafi', 'Hanafi']];
export const PRAYERS = [['fajr', 'Fajr'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
const ROWS = [PRAYERS[0], ['sunrise', 'Sunrise'], ...PRAYERS.slice(1)];
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V11c0-4 4-6 8-8 4 2 8 4 8 8v10"/><path d="M2.5 21h19M9.5 21v-4a2.5 2.5 0 0 1 5 0v4"/></svg>';

const methodName = (id) => (METHODS.find((m) => m[0] === id) || METHODS[0])[1];
const madhabName = (id) => (id === 'hanafi' ? 'Hanafi Asr' : 'Standard Asr');
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The calendar day at the place, as a date on this computer at midday (the library reads the day only). */
export function dayAt(now, tz, plus = 0) {
  let parts;
  try { parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); } catch { parts = null; }
  const [y, m, d] = parts ? parts.split('-').map(Number) : [now.getFullYear(), now.getMonth() + 1, now.getDate()];
  return new Date(y, m - 1, d + plus, 12);
}

export function timesFor(data, now = new Date(), plus = 0) {
  const { place } = data;
  return calculatePrayerTimes({ latitude: place.lat, longitude: place.lon }, dayAt(now, place.tz, plus), {
    method: data.method, madhab: data.madhab, adjustments: { ...data.adj },
  });
}

/** The next prayer (never sunrise), looking into tomorrow after Isha. */
export function nextPrayer(data, now = new Date()) {
  for (const plus of [0, 1]) {
    const day = timesFor(data, now, plus);
    const hit = PRAYERS.find(([k]) => day[k] && day[k] > now);
    if (hit) return { key: hit[0], name: hit[1], at: day[hit[0]], estimated: !!day.estimated[hit[0]] };
  }
  return null;
}

export function until(ms) {
  const min = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(min / 60), m = min % 60;
  return 'in ' + [h ? `${h}h` : '', m ? `${m}m` : ''].filter(Boolean).join(' ');
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

function mount(body, w, api) {
  const title = body.closest('.widget')?.querySelector('.w-name');
  let last = '';
  function draw() {
    const d = w.data;
    if (!d.place) {
      const box = el('div', 'pt-empty');
      const art = el('span', 'pt-art');
      art.innerHTML = ICON;
      const b = el('button', '', 'Choose your city');
      b.type = 'button';
      b.addEventListener('click', () => api.connect());
      box.append(art, el('p', '', 'Prayer times for where you are.'), b);
      body.replaceChildren(box);
      return;
    }
    if (title) title.textContent = d.place.name;
    let day, next;
    const now = new Date();
    try { day = timesFor(d, now); next = nextPrayer(d, now); } catch (e) { note('prayer times', e); body.replaceChildren(el('p', 'pt-foot', 'Times could not be worked out. Check the place in Settings.')); return; }
    const time = (t) => (t ? fmtTime(t, { tz: d.place.tz }) : 'Not worked out');
    const key = JSON.stringify([d, time(day.dhuhr), next?.key, next && until(next.at - now)]);
    if (key === last) return;
    last = key;

    const hero = el('div', 'pt-next');
    if (next) hero.append(el('span', 'pt-next-name', next.name), el('strong', 'pt-next-time', (next.estimated ? '≈ ' : '') + time(next.at)), el('span', 'pt-next-in', until(next.at - now)));
    else hero.append(el('span', 'pt-next-name', 'Next time not worked out'));
    const list = el('div', 'pt-list');
    let estimated = !!next?.estimated, missing = false;
    for (const [k, name] of ROWS) {
      const row = el('div', 'pt-row' + (k === 'sunrise' ? ' pt-sun' : '') + (next && k === next.key && day[k] && +day[k] === +next.at ? ' on' : ''));
      const est = !!day.estimated[k];
      estimated ||= est;
      missing ||= !day[k];
      row.append(el('span', 'pt-name', name), el('span', 'pt-time', day[k] ? (est ? '≈ ' : '') + time(day[k]) : '·'));
      if (!day[k]) row.title = `${name} could not be worked out today. Ask your local mosque.`;
      else if (est) row.title = `${name} is an estimate for this latitude.`;
      list.append(row);
    }
    const foot = el('div', 'pt-foot');
    foot.append(el('span', 'pt-method', `${methodName(d.method)} · ${madhabName(d.madhab)}`));
    if (estimated) foot.append(el('span', 'pt-warn', '≈ estimated for this latitude.'));
    if (missing) foot.append(el('span', 'pt-warn', '· not worked out today.'));
    foot.append(el('span', 'pt-mosque', 'Follow your local mosque.'));
    const wrap = el('div', 'pt');
    wrap.append(hero, list, foot);
    body.replaceChildren(wrap);
  }
  const timer = setInterval(() => { if (!body.isConnected) clearInterval(timer); else draw(); }, 15000);
  draw();
}

const connect = {
  title: 'Place and method',
  render(box, w, { done, close }) {
    const d = w.data;
    const draft = { place: d.place || null, method: d.method || 'MuslimWorldLeague', madhab: d.madhab || 'shafi', adj: { ...d.adj } };
    const form = el('div', 'pt-form');
    const status = el('p', 'wcn-hint', '');
    const chosenLine = el('p', 'pt-chosen', '');
    const save = el('button', 'btn primary', 'Save');
    const showPlace = () => {
      chosenLine.textContent = draft.place ? `Place: ${draft.place.name}` : 'No place chosen yet.';
      save.disabled = !draft.place;
    };

    const search = el('input', 's-input pt-input');
    search.type = 'search';
    search.placeholder = 'Search a city, then press Enter';
    search.setAttribute('aria-label', 'City');
    const results = el('div', 'pt-results');
    search.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (search.value.trim().length < 2) return;
      status.textContent = 'Searching…';
      try {
        const found = await searchCities(search.value);
        status.textContent = found.length ? '' : 'No city found.';
        results.replaceChildren(...found.map((c) => {
          const b = el('button', 'pt-result', c.detail ? `${c.name}, ${c.detail}` : c.name);
          b.type = 'button';
          b.addEventListener('click', () => { draft.place = { name: c.name, lat: c.lat, lon: c.lon, tz: c.tz || deviceZone() }; results.replaceChildren(); search.value = ''; showPlace(); });
          return b;
        }));
      } catch (err) { note('city search', err); status.textContent = 'Search failed. Check your connection.'; }
    });
    const here = el('button', 'btn ghost', 'Use my location');
    here.type = 'button';
    here.addEventListener('click', async () => {
      status.textContent = 'Finding you…';
      try {
        const p = await currentPosition();
        draft.place = { name: 'My location', lat: +p.lat.toFixed(3), lon: +p.lon.toFixed(3), tz: deviceZone() };
        status.textContent = '';
        showPlace();
      } catch (err) { note('location', err); status.textContent = 'Location is not available. Search for your city instead.'; }
    });

    const field = (label, control) => { const f = el('label', 'pt-field'); f.append(el('span', '', label), control); return f; };
    const select = (options, value, onChange) => {
      const s = el('select', 'pt-input');
      for (const [v, name] of options) { const o = el('option', '', name); o.value = v; s.append(o); }
      s.value = value;
      s.addEventListener('change', () => onChange(s.value));
      return s;
    };
    const methodNote = el('p', 'wcn-hint', '');
    const showNote = () => { methodNote.textContent = (METHODS.find((m) => m[0] === draft.method) || [])[2] || ''; methodNote.hidden = !methodNote.textContent; };
    const method = select(METHODS, draft.method, (v) => { draft.method = v; showNote(); });
    const madhab = select(MADHABS, draft.madhab, (v) => { draft.madhab = v; });

    const adj = el('div', 'pt-adj');
    for (const [k, name] of PRAYERS) {
      const input = el('input', 'pt-input');
      input.type = 'number';
      input.min = -60; input.max = 60; input.step = 1;
      input.value = draft.adj[k] || 0;
      input.addEventListener('input', () => { draft.adj[k] = Math.max(-60, Math.min(60, Math.round(+input.value) || 0)); });
      adj.append(field(name, input));
    }

    save.type = 'button';
    save.addEventListener('click', () => { Object.assign(w.data, draft); done(); });
    const cancel = el('button', 'btn ghost', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', close);
    const actions = el('div', 'wcn-actions');
    actions.append(el('span'), cancel, save);
    form.append(search, results, here, status, chosenLine, field('Method', method), methodNote, field('Asr (madhab)', madhab),
      el('p', 'pt-label', 'Minutes to add or take away, to match your mosque'), adj,
      el('p', 'wcn-hint', 'These are calculated times. Far from the equator some are estimates. Follow your local mosque.'), actions);
    box.replaceChildren(form);
    showPlace();
    showNote();
  },
};

export const prayerWidgets = {
  prayer: {
    name: 'Prayer times',
    description: 'Today’s prayer times for your city, worked out on this computer.',
    icon: ICON,
    showName: true, // the chosen place
    theme: {}, // its own look ("Default"): black and silver
    size: '4x2',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    create: () => ({ method: 'MuslimWorldLeague', madhab: 'shafi', adj: {} }),
    mount,
    connect,
  },
};
