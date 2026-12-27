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
export const MADHABS = [['shafi', 'Standard'], ['hanafi', 'Hanafi']];
export const PRAYERS = [['fajr', 'Fajr'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
const ROWS = [PRAYERS[0], ['sunrise', 'Sunrise'], ...PRAYERS.slice(1)];
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21V11c0-4 4-6 8-8 4 2 8 4 8 8v10"/><path d="M2.5 21h19M9.5 21v-4a2.5 2.5 0 0 1 5 0v4"/></svg>';

const BY = 'By the maker of Deen.in';
const hasMethod = (id) => METHODS.some((m) => m[0] === id);
const hasMadhab = (id) => MADHABS.some((m) => m[0] === id);
const methodName = (id) => METHODS.find((m) => m[0] === id)?.[1] || '';

/**
 * The method and Asr school the person has chosen, or null for each one still to choose. Nothing is
 * filled in for them. A widget with no place was never saved: 1.3.0 wrote its own values into new
 * widgets, so those do not count as choices.
 */
export function choices(data) {
  return {
    method: data.place && hasMethod(data.method) ? data.method : null,
    madhab: data.place && hasMadhab(data.madhab) ? data.madhab : null,
  };
}

/** True once a place, a method and an Asr school are all chosen. No times are shown before that. */
export function isReady(data) {
  const c = choices(data);
  return !!(c.method && c.madhab);
}
const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The calendar day at the place, as a date on this computer at midday (the library reads the day only). */
export function dayAt(now, tz, plus = 0) {
  let parts;
  try { parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now); } catch { parts = null; }
  const [y, m, d] = parts ? parts.split('-').map(Number) : [now.getFullYear(), now.getMonth() + 1, now.getDate()];
  return new Date(y, m - 1, d + plus, 12);
}

/**
 * The high latitude rule behind Fajr and Isha, as the bundled library applies it when (as here) it
 * is not told one: by latitude, except for the Moonsighting Committee's own seasonal rule. Methods
 * that set Isha a fixed time after Maghrib apply it to Fajr only.
 */
export function highLatitudeNote(place, method) {
  if (!place || !method) return 'High latitude rule: set by your city and method.';
  const rule = method === 'MoonsightingCommittee'
    ? `High latitude rule: the Moonsighting Committee’s season-adjusted twilight${place.lat >= 55 ? ', with one seventh of the night this far north' : ''}.`
    : Math.abs(place.lat) > 48
      ? 'High latitude rule: one seventh of the night (used above 48°). It limits how far Fajr and an angle-based Isha can be from sunrise and sunset.'
      : 'High latitude rule: middle of the night. It limits how far Fajr and an angle-based Isha can be from sunrise and sunset.';
  return Math.abs(place.lat) > 65 ? rule + ' When the sun does not rise or set, times are taken from latitude 45°.' : rule;
}

export function timesFor(data, now = new Date(), plus = 0) {
  // The library has its own defaults for a missing method or school, so it is never asked without both.
  if (!isReady(data)) throw new Error('Place, method and Asr school are not all chosen');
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
  return h ? `in ${h}h${m ? ` ${m}m` : ''}` : `in ${m} min`;
}

/**
 * What the card draws: the day the next prayer falls on (tomorrow after Isha), where "now" sits on
 * the five-prayer line (0 to 100, prayers at 10, 30, 50, 70, 90) and how far it is to the next one (0 to 1).
 */
export function view(data, now = new Date()) {
  const next = nextPrayer(data, now);
  if (!next) return { next: null, day: timesFor(data, now), plus: 0, at: 0, part: 0 };
  const today = timesFor(data, now);
  const plus = PRAYERS.every(([k]) => !today[k] || today[k] <= now) ? 1 : 0;
  const day = plus ? timesFor(data, now, plus) : today;
  const n = PRAYERS.findIndex(([k]) => k === next.key);
  // The prayer before the next one: earlier today, or else the last one of the day before.
  let i = n - 1, prev = null;
  while (i >= 0 && !day[PRAYERS[i][0]]) i--;
  if (i >= 0) prev = day[PRAYERS[i][0]];
  else {
    const before = timesFor(data, now, plus - 1);
    prev = [...PRAYERS].reverse().map(([k]) => before[k]).find((t) => t && t < next.at) || null;
  }
  const part = prev ? Math.max(0, Math.min(1, (now - prev) / (next.at - prev))) : 0;
  const from = i >= 0 ? 10 + 20 * i : 0, to = 10 + 20 * n;
  return { next, day, plus, at: from + part * (to - from), part };
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/** A time as big digits, with "am"/"pm" and the estimate sign set small beside them. */
function clockInto(node, text, estimated) {
  const [digits, ap] = text.split(' ');
  node.replaceChildren();
  if (estimated) node.append(el('small', '', '≈'));
  node.append(digits);
  if (ap) node.append(el('small', '', ap));
  return node;
}

// The title, with the small "By the maker of Deen.in" note under it: the times come from that library.
function titleRow(text) {
  const row = el('div', 'pt-name');
  row.append(el('span', 'pt-title', text), el('span', 'pt-from', BY));
  return row;
}

// The line with a dot for each prayer and the red "now" dot.
function line(marks, at) {
  const t = el('div', 'pt-track');
  t.setAttribute('aria-hidden', 'true');
  const done = el('u');
  done.style.width = at + '%';
  t.append(done);
  marks.forEach((cls, i) => { const d = el('i', cls); d.style.left = 10 + 20 * i + '%'; t.append(d); });
  if (at != null) { const b = el('b'); b.style.left = at + '%'; t.append(b); }
  return t;
}

function mount(body, w, api) {
  let last = '';
  function draw() {
    const d = w.data;
    if (!isReady(d)) {
      last = '';
      const card = el('div', 'pt pt-empty');
      const b = el('button', 'pt-choose', d.place ? 'Finish setup' : 'Choose your city');
      b.type = 'button';
      b.addEventListener('click', () => api.connect());
      const t = line(['', '', '', '', ''], null);
      t.querySelector('u').remove();
      card.append(titleRow('Prayer times'), el('span', 'pt-meta', 'Choose a city, method and Asr'), t, b);
      body.replaceChildren(card);
      return;
    }
    const now = new Date();
    let v;
    try { v = view(d, now); } catch (e) {
      note('prayer times', e);
      const card = el('div', 'pt pt-empty');
      card.append(titleRow('Prayer times'), el('p', 'pt-meta pt-error', 'Times could not be worked out. Check the place in Settings.'));
      body.replaceChildren(card);
      return;
    }
    const { next, day, plus, at, part } = v;
    const time = (t) => fmtTime(t, { tz: d.place.tz });
    const countdown = next ? until(next.at - now) : '';
    const key = JSON.stringify([d, w.size, plus, +day.dhuhr, next?.key, countdown, Math.round(at * 2), time(now).length]);
    if (key === last) return;
    last = key;

    const size = w.size, tall = size === '2x4' || size === '4x4';
    const card = el('div', 'pt pt-' + size);
    const head = el('div', 'pt-head');
    const meta = el('span', 'pt-meta');
    if (next) meta.append(el('em', '', countdown), ', ');
    meta.append(d.place.name);
    meta.title = d.place.name;
    head.append(titleRow(next ? next.name : 'Next time not worked out'), meta);

    const big = el('strong', 'pt-big');
    if (next) clockInto(big, time(next.at), next.estimated);
    if (next?.estimated) big.title = `${next.name} is an estimate for this latitude.`;

    if (size === '4x2' || size === '4x4') { const top = el('div', 'pt-top'); top.append(head, big); card.append(top); }
    else card.append(head, big);

    const past = (k) => !!day[k] && day[k] <= now;
    const isNext = (k) => !!next && k === next.key;
    const describe = (cell, k, name) => {
      if (!day[k]) cell.title = `${name} could not be worked out${plus ? ' for tomorrow' : ' today'}. Ask your local mosque.`;
      else if (day.estimated[k]) cell.title = `${name} is an estimate for this latitude.`;
    };
    const value = (k) => (day[k] ? clockInto(el('b'), time(day[k]), !!day.estimated[k]) : el('b', 'pt-none', '–'));
    const marks = (ring) => PRAYERS.map(([k]) => (ring && isNext(k) ? 'on' : ''));

    if (size === '2x2') {
      const ticks = el('div', 'pt-ticks');
      ticks.setAttribute('aria-label', PRAYERS.map(([k, n]) => `${n} ${day[k] ? time(day[k]) : 'not worked out'}`).join(', '));
      ticks.setAttribute('role', 'img');
      for (const [k, name] of PRAYERS) ticks.append(el('span', isNext(k) ? 'on' : '', name[0]));
      if (next?.estimated) card.append(el('span', 'pt-est', '≈ estimated here'));
      card.append(line(marks(false), at), ticks);
    } else if (size === '4x2') {
      const cols = el('div', 'pt-cols');
      cols.setAttribute('role', 'list');
      for (const [k, name] of PRAYERS) {
        const cell = el('div', isNext(k) ? 'on' : past(k) ? 'past' : '');
        cell.setAttribute('role', 'listitem');
        cell.append(el('span', '', name), value(k));
        describe(cell, k, name);
        cols.append(cell);
      }
      card.append(line(marks(true), at), cols);
      if (PRAYERS.some(([k]) => day.estimated[k])) card.append(el('span', 'pt-est', '≈ estimated here'));
    } else if (tall) {
      const rows = el('div', 'pt-rows');
      rows.setAttribute('role', 'list');
      for (const [k, name] of ROWS) {
        const row = el('div', 'pt-row' + (k === 'sunrise' ? ' pt-sun' : '') + (isNext(k) ? ' on' : past(k) ? ' past' : ''));
        row.setAttribute('role', 'listitem');
        const text = el('div', 'pt-line');
        text.append(el('span', '', name), value(k));
        row.append(text);
        if (isNext(k)) {
          const bar = el('div', 'pt-track');
          bar.setAttribute('aria-hidden', 'true');
          const done = el('u'), dot = el('b');
          done.style.width = dot.style.left = part * 100 + '%';
          bar.append(done, dot);
          row.append(bar);
        }
        describe(row, k, name);
        rows.append(row);
      }
      const foot = el('div', 'pt-foot');
      const method = methodName(d.method) + (d.madhab === 'hanafi' ? ', Hanafi Asr' : '');
      const estimated = ROWS.some(([k]) => day.estimated[k]);
      const missing = ROWS.some(([k]) => !day[k]);
      const warn = missing ? 'Some times not worked out' : estimated ? '≈ estimated here' : '';
      const left = el('span', 'pt-method', method);
      left.title = method;
      foot.append(left);
      const right = warn || (plus ? 'Tomorrow' : size === '4x4' ? 'Follow your local mosque' : '');
      if (right) foot.append(el('span', warn ? 'pt-warn' : '', right));
      card.append(rows, foot);
    }
    body.replaceChildren(card);
  }
  const timer = setInterval(() => { if (!body.isConnected) clearInterval(timer); else draw(); }, 15000);
  draw();
}

const connect = {
  title: 'Place and method',
  render(box, w, { done, close }) {
    const d = w.data;
    const draft = { place: d.place || null, ...choices(d), adj: { ...d.adj } };
    const button = (cls, text, onClick) => {
      const b = el('button', cls, text);
      b.type = 'button';
      if (onClick) b.addEventListener('click', onClick);
      return b;
    };
    const label = (text) => el('p', 'pt-label', text);

    const status = el('p', 'wcn-hint pt-status', '');
    status.setAttribute('role', 'status');
    const chosen = el('div', 'pt-chosen');
    const missing = el('p', 'wcn-hint pt-missing', '');
    missing.setAttribute('role', 'status');
    const save = button('btn primary', 'Save', () => { if (!isReady(draft)) return; Object.assign(w.data, draft); done(); });
    const latNote = el('p', 'wcn-hint pt-lat');
    const check = () => {
      latNote.textContent = highLatitudeNote(draft.place, draft.method);
      const left = [!draft.place && 'a city', !draft.method && 'a calculation method', !draft.madhab && 'an Asr school'].filter(Boolean);
      save.disabled = left.length > 0;
      missing.hidden = !left.length;
      missing.textContent = left.length ? `To save, choose ${left.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : '';
    };
    const search = el('input', 's-input pt-input');
    const showPlace = () => {
      const p = draft.place;
      check();
      chosen.hidden = !p;
      if (p) chosen.replaceChildren(el('b', '', p.name), el('span', '', p.detail || ''), button('pt-change', 'Change', () => search.focus()));
    };

    search.type = 'search';
    search.placeholder = 'Search for a city, then press Enter';
    search.setAttribute('aria-label', 'Search for a city');
    const results = el('div', 'pt-results');
    search.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (search.value.trim().length < 2) return;
      status.textContent = 'Searching…';
      try {
        const found = await searchCities(search.value);
        status.textContent = found.length ? '' : 'No city found. Try another spelling.';
        results.replaceChildren(...found.map((c) => button('pt-result', c.detail ? `${c.name}, ${c.detail}` : c.name, () => {
          draft.place = { name: c.name, detail: c.detail || '', lat: c.lat, lon: c.lon, tz: c.tz || deviceZone() };
          results.replaceChildren();
          search.value = '';
          showPlace();
        })));
      } catch (err) { note('city search', err); status.textContent = 'Search failed. Check your connection.'; }
    });
    const here = button('btn ghost pt-here', 'Use my location', async () => {
      status.textContent = 'Finding you…';
      try {
        const p = await currentPosition();
        draft.place = { name: 'My location', lat: +p.lat.toFixed(3), lon: +p.lon.toFixed(3), tz: deviceZone() };
        status.textContent = '';
        results.replaceChildren();
        showPlace();
      } catch (err) { note('location', err); status.textContent = 'Location is not available. Search for your city instead.'; }
    });

    // Calculation method: one row that opens the list in place.
    const methodNote = el('p', 'wcn-hint', '');
    const methodRow = button('pt-input pt-select', '', () => open(methods.hidden));
    const methods = el('div', 'pt-methods');
    methods.setAttribute('role', 'group');
    methods.setAttribute('aria-label', 'Calculation method');
    const open = (yes) => {
      methods.hidden = !yes;
      methodRow.setAttribute('aria-expanded', String(yes));
      if (yes) methods.querySelector('[aria-pressed="true"]')?.focus();
    };
    const showMethod = () => {
      const m = METHODS.find((x) => x[0] === draft.method);
      const name = m ? m[1] : 'Choose a method';
      methodRow.replaceChildren(el('span', '', name), el('i', '', '›'));
      methodRow.setAttribute('aria-label', `Calculation method: ${m ? name : 'not chosen'}`);
      methodNote.textContent = m?.[2] || '';
      methodNote.hidden = !m?.[2];
      for (const b of methods.children) b.setAttribute('aria-pressed', String(b.dataset.id === draft.method));
    };
    for (const [id, name] of METHODS) {
      const b = button('pt-method-item', name, () => { draft.method = id; showMethod(); check(); open(false); methodRow.focus(); });
      b.dataset.id = id;
      methods.append(b);
    }
    open(false);

    const seg = el('div', 'pt-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Asr (madhab)');
    const showAsr = () => { for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.id === draft.madhab)); };
    for (const [id, name] of MADHABS) {
      const b = button('', name, () => { draft.madhab = id; showAsr(); check(); });
      b.dataset.id = id;
      seg.append(b);
    }
    const asrNote = el('p', 'wcn-hint', 'Standard is the Shafi’i, Maliki and Hanbali time.');

    const steps = el('div', 'pt-adj');
    for (const [k, name] of PRAYERS) {
      const row = el('div', 'pt-step');
      const out = el('output');
      const show = () => { const n = draft.adj[k] || 0; out.textContent = n > 0 ? `+${n}` : String(n).replace('-', '−'); };
      const step = (by) => () => { draft.adj[k] = Math.max(-60, Math.min(60, (draft.adj[k] || 0) + by)); show(); };
      const less = button('', '−', step(-1)), more = button('', '+', step(1));
      less.setAttribute('aria-label', `${name}: one minute earlier`);
      more.setAttribute('aria-label', `${name}: one minute later`);
      out.setAttribute('aria-label', `${name}: minutes changed`);
      show();
      row.append(el('span', '', name), less, out, more);
      steps.append(row);
    }

    const actions = el('div', 'wcn-actions');
    actions.append(el('span'), button('btn ghost', 'Cancel', close), save);
    const form = el('div', 'pt-form');
    const scroll = el('div', 'pt-scroll');
    scroll.append(search, results, here, status, chosen,
      label('Calculation method'), methodRow, methods, methodNote,
      label('Asr'), seg, asrNote, latNote,
      label('Match your mosque, in minutes'), steps,
      el('p', 'wcn-hint', 'Calculated times. Far from the equator some are estimates. Follow your local mosque.'));
    form.append(scroll, missing, el('p', 'pt-from pt-by', BY), actions);
    box.replaceChildren(form);
    showPlace();
    showMethod();
    showAsr();
  },
};

export const prayerWidgets = {
  prayer: {
    name: 'Prayer times',
    description: 'Today’s prayer times for your city, worked out on this computer. By the maker of Deen.in.',
    icon: ICON,
    theme: {}, // its own look ("Default"): a white card, like the world clock
    size: '4x2',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    create: () => ({ adj: {} }),
    mount,
    connect,
  },
};
