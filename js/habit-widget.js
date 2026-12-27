// Habit tracker widget: a few daily habits, one tap for today, the last seven days and a streak.
// Nothing is said about days that were not ticked.
import { uiConfirm } from './ui-dialog.js';

export const MAX_HABITS = 6;
const KEEP_DAYS = 400; // enough for a year-long streak, without the saved setup growing for ever

export const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const back = (now, n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 12);

/** The seven days ending today, oldest first. */
export const week = (now = new Date()) => [6, 5, 4, 3, 2, 1, 0].map((n) => back(now, n));

/** Days in a row up to today. Today not ticked yet does not end the run. */
export function streak(days, now = new Date()) {
  const has = new Set(days);
  let n = has.has(dayKey(now)) ? 0 : 1, count = 0;
  while (has.has(dayKey(back(now, n)))) { count++; n++; }
  return count;
}

export function toggleDay(habit, day) {
  const days = new Set(habit.days);
  if (!days.delete(day)) days.add(day);
  habit.days = [...days].sort().slice(-KEEP_DAYS);
}

const uid = () => Math.random().toString(36).slice(2, 10);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const button = (cls, text, label, onClick) => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
};

function mount(body, w, api) {
  const d = w.data;
  d.habits = (Array.isArray(d.habits) ? d.habits : []).filter((h) => h && typeof h.name === 'string');
  for (const h of d.habits) if (!Array.isArray(h.days)) h.days = [];
  const widget = body.closest('.widget');
  let drawnDay = '';
  let adding = false;

  const list = el('ul', 'hb-list');
  const form = el('form', 'hb-add');
  const input = el('input');
  input.type = 'text';
  input.maxLength = 40;
  input.placeholder = 'e.g. Drink water';
  input.setAttribute('aria-label', 'New habit');
  form.append(input);
  const empty = el('p', 'hb-empty', 'Add a small daily habit.');
  const plus = button('hb-fab', '+', 'Add a habit', () => setAdding(!adding));
  plus.title = 'Add a habit';
  const scroll = el('div', 'hb-scroll');
  scroll.append(list, form, empty);
  body.replaceChildren(scroll);
  widget.append(plus);

  function setAdding(on) {
    adding = on && d.habits.length < MAX_HABITS;
    form.hidden = !adding;
    empty.hidden = !!d.habits.length || adding;
    if (adding) input.focus(); else input.value = '';
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    d.habits.push({ id: uid(), name, days: [] });
    api.save();
    input.value = '';
    draw();
    setAdding(d.habits.length < MAX_HABITS);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); setAdding(false); } });

  function tick(h, day, focus) {
    toggleDay(h, day);
    api.save();
    draw();
    list.querySelector(focus)?.focus();
  }

  function draw() {
    const now = new Date();
    drawnDay = dayKey(now);
    list.replaceChildren(...d.habits.map((h) => {
      const li = el('li', 'hb-item');
      const done = h.days.includes(drawnDay);
      const main = button('hb-today', null, `${h.name}: ${done ? 'done today' : 'tick today'}`, () => tick(h, drawnDay, `[data-id="${h.id}"] .hb-today`));
      main.setAttribute('aria-pressed', String(done));
      main.append(el('i', 'hb-check'), el('span', 'hb-name', h.name));
      li.dataset.id = h.id;
      const n = streak(h.days, now);
      const run = el('span', 'hb-streak', n > 1 ? (w.size === '2x2' || w.size === '2x4' ? `${n}d` : `${n} days`) : '');
      const days = el('div', 'hb-week');
      for (const date of week(now)) {
        const key = dayKey(date);
        const on = h.days.includes(key);
        const name = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
        const dot = button('hb-day' + (key === drawnDay ? ' is-today' : ''), date.toLocaleDateString('en-GB', { weekday: 'narrow' }), `${h.name}, ${name}`, () => tick(h, key, `[data-id="${h.id}"] [data-day="${key}"]`));
        dot.dataset.day = key;
        dot.title = name;
        dot.setAttribute('aria-pressed', String(on));
        days.append(dot);
      }
      const del = button('hb-del', '×', `Remove ${h.name}`, async () => {
        if (h.days.length && !(await uiConfirm({ title: 'Remove this habit?', message: 'Its ticks are removed too.', confirmLabel: 'Remove', danger: true }))) return;
        d.habits = d.habits.filter((x) => x !== h);
        api.save();
        draw();
        setAdding(false);
      });
      li.append(main, run, days, del);
      return li;
    }));
    empty.hidden = !!d.habits.length || adding;
    plus.hidden = d.habits.length >= MAX_HABITS;
  }

  form.hidden = true;
  draw();
  const timer = setInterval(() => { if (!body.isConnected) clearInterval(timer); else if (dayKey(new Date()) !== drawnDay) draw(); }, 30000);
}

export const habitWidgets = {
  habits: {
    name: 'Habits',
    description: 'A few daily habits. One tap to tick today.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.5 2.5 5-5.2"/></svg>',
    size: '4x2',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    create: () => ({ habits: [] }),
    mount,
  },
};
