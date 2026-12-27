// Countdown widget: the days left to a date you choose (or the days since it). Nothing goes online.
import { el, button, progress } from './card-kit.js';
import { fmtTime } from './timefmt.js';

const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor"/></svg>';

const dayNumber = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The chosen moment (midnight when no time is set), or null. */
export function targetOf(data) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(data.date || '');
  if (!m) return null;
  const [h, min] = (/^(\d\d):(\d\d)$/.exec(data.time || '') || [0, 0, 0]).slice(1).map(Number);
  const t = new Date(0);
  t.setFullYear(+m[1], m[2] - 1, +m[3]);
  t.setHours(h, min, 0, 0);
  return t;
}

/** What the card says: a big figure, its unit, a short line, and how much of the wait has passed. */
export function countdownView(data, now = new Date()) {
  const at = targetOf(data);
  if (!at) return null;
  const days = dayNumber(at) - dayNumber(now);
  const left = at - now;
  const from = Number(data.from) || +now;
  const part = left <= 0 ? 1 : at > from ? Math.max(0, Math.min(1, (now - from) / (at - from))) : 0;
  const base = { at, days, part, from: new Date(from) };
  if (data.time && left > 0 && left < 86400000) {
    const min = Math.ceil(left / 60000), h = Math.floor(min / 60);
    return { ...base, big: h ? `${h}h ${min % 60}m` : String(min), unit: h ? 'to go' : `${min === 1 ? 'minute' : 'minutes'} to go` };
  }
  if (days === 0) return { ...base, big: 'Today', unit: '' };
  const n = Math.abs(days), weeks = Math.floor(n / 7), rest = n % 7;
  const inWeeks = weeks ? plural(weeks, 'week') + (rest ? ` and ${plural(rest, 'day')}` : '') : '';
  return { ...base, big: String(n), unit: `${n === 1 ? 'day' : 'days'} ${days > 0 ? 'to go' : 'ago'}`, inWeeks };
}

const dateText = (d, long) => d.toLocaleDateString(undefined, {
  weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short',
  ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
});
// Under the line there is little room: day and month, plus the year when it isn't this one.
const endText = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });

function mount(body, w, api) {
  let last = '';
  function draw() {
    const d = w.data;
    const v = countdownView(d);
    const name = (d.title || '').trim() || 'Countdown';
    const size = w.size, tall = size === '2x4' || size === '4x4';
    const card = el('div', `pt cd cd-${size}`);
    const head = el('div', 'pt-head');
    const title = el('span', 'pt-title', name);
    title.title = name;

    if (!v) {
      card.classList.add('pt-empty');
      head.append(title, el('span', 'pt-meta', 'Count the days to anything'));
      card.append(head, progress(null), button('pt-choose', 'Set a date', () => api.connect()));
      if (last !== 'empty' + size) body.replaceChildren(card);
      last = 'empty' + size;
      return;
    }
    const when = dateText(v.at, !d.time && size !== '2x2' && size !== '2x4') + (d.time ? `, ${fmtTime(v.at)}` : '');
    const key = JSON.stringify([name, size, v.big, v.unit, when, Math.round(v.part * 200)]);
    if (key === last) return;
    last = key;

    const meta = el('span', 'pt-meta', when);
    meta.title = when;
    head.append(title, meta);
    const big = el('div', 'cd-figure');
    const figure = el('strong', 'pt-big', v.big);
    if (v.big.length > 3) big.classList.add(v.big.length > 4 ? 'cd-longer' : 'cd-long');
    big.append(figure);
    if (v.unit) big.append(el('span', 'cd-unit', v.unit));

    const track = progress(v.part);
    const ends = el('div', 'cd-ends');
    // The two ends of the line: when the countdown was set, and the day itself.
    if (v.from < v.at) ends.append(el('span', '', endText(v.from)), el('span', '', endText(v.at)));

    if (size === '4x2') {
      const top = el('div', 'pt-top');
      top.append(head, big);
      card.append(top, track, ends);
    } else if (tall) {
      card.append(head, big);
      if (v.inWeeks) card.append(el('p', 'cd-weeks', v.inWeeks));
      card.append(track, ends);
    } else card.append(head, big, track);
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', `${name}: ${v.big} ${v.unit}, ${when}`);
    body.replaceChildren(card);
  }
  const timer = setInterval(() => { if (!body.isConnected) clearInterval(timer); else draw(); }, 5000);
  draw();
}

const connect = {
  title: 'Countdown',
  render(box, w, { done, close }) {
    const d = w.data;
    const field = (type, label, value) => {
      const i = el('input', 's-input pt-input');
      i.type = type;
      i.value = value || '';
      i.setAttribute('aria-label', label);
      return i;
    };
    const name = field('text', 'What are you counting down to?', d.title);
    name.maxLength = 60;
    name.placeholder = 'Holiday, exam, birthday';
    const date = field('date', 'Date', d.date);
    const time = field('time', 'Time (you can leave this empty)', d.time);
    const save = button('btn primary', 'Save', () => {
      // The line starts again only when the day or time changes, not on a rename.
      if (date.value !== d.date || time.value !== (d.time || '')) d.from = Date.now();
      Object.assign(d, { title: name.value.trim(), date: date.value, time: time.value });
      done();
    });
    const ready = () => { save.disabled = !targetOf({ date: date.value }); };
    date.addEventListener('input', ready);
    const form = el('form', 'pt-form');
    form.addEventListener('submit', (e) => { e.preventDefault(); if (!save.disabled) save.click(); });
    const scroll = el('div', 'pt-scroll');
    scroll.append(el('p', 'pt-label', 'What are you counting down to?'), name,
      el('p', 'pt-label', 'Date'), date,
      el('p', 'pt-label', 'Time, if you want one'), time,
      el('p', 'wcn-hint', 'A date in the past counts the days since.'));
    const actions = el('div', 'wcn-actions');
    actions.append(el('span'), button('btn ghost', 'Cancel', close), save);
    form.append(scroll, actions);
    box.replaceChildren(form);
    ready();
  },
};

export const countdownWidgets = {
  countdown: {
    name: 'Countdown',
    description: 'The days left to a date you choose. Add it again for another one.',
    icon: ICON,
    theme: {}, // its own look ("Default"): a white card
    size: '2x2',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    create: () => ({ title: '', date: '', time: '' }),
    mount,
    connect,
  },
};
