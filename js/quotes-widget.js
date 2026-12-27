// Own quotes widget: shows the lines the person typed, one at a time. None come with Startdeck.
import { el, button, progress } from './card-kit.js';

const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 6h14M5 11h14M5 16h8"/><circle cx="17.5" cy="17" r="1.6" fill="currentColor"/></svg>';
const MAX_QUOTES = 200, MAX_LENGTH = 400;

/** One quote per line; blank lines don't count. */
export const linesToQuotes = (text) => String(text || '').split('\n').map((s) => s.replace(/\s+/g, ' ').trim().slice(0, MAX_LENGTH)).filter(Boolean).slice(0, MAX_QUOTES);

const dayNumber = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;

// Per page, never saved (saving here would redraw every other open tab, over and over):
const pageTurn = new Map(); // widget id -> this new tab's turn, for "Each new tab"
const skipped = new Map();  // widget id -> how often Next was pressed
function turnFor(id) {
  if (!pageTurn.has(id)) {
    let n = 0;
    try { n = (Number(localStorage.getItem('quoteTurn:' + id)) || 0) + 1; localStorage.setItem('quoteTurn:' + id, String(n)); } catch { /* storage unavailable */ }
    pageTurn.set(id, n);
  }
  return pageTurn.get(id);
}

export function quoteIndex(data, id, now = new Date()) {
  const n = data.quotes?.length || 0;
  if (!n) return -1;
  const base = data.every === 'tab' ? turnFor(id) : dayNumber(now);
  return (base + (skipped.get(id) || 0)) % n;
}

// The quote is as large as the room allows, then it is cut with "…" (hover shows all of it).
const LARGEST = { '2x2': 21, '2x4': 26, '4x2': 29, '4x4': 44 }; // at 183px per 2x2
function fit(box, p, size, unit) {
  p.style.webkitLineClamp = '';
  p.classList.remove('qt-cut');
  const fits = () => p.offsetHeight <= box.clientHeight && p.scrollWidth <= p.clientWidth;
  let low = Math.max(11, 12.5 * unit), high = Math.max(low, LARGEST[size] * unit);
  p.style.fontSize = high + 'px';
  if (fits()) return;
  p.style.fontSize = low + 'px';
  if (!fits()) {
    p.classList.add('qt-cut');
    p.style.webkitLineClamp = String(Math.max(1, Math.floor(box.clientHeight / parseFloat(getComputedStyle(p).lineHeight))));
    return;
  }
  for (let i = 0; i < 7; i++) {
    const mid = (low + high) / 2;
    p.style.fontSize = mid + 'px';
    if (fits()) low = mid; else high = mid;
  }
  p.style.fontSize = low + 'px';
}

function mount(body, w, api) {
  let last = '', sizer = null;
  function draw() {
    const d = w.data, size = w.size;
    const i = quoteIndex(d, w.id);
    const key = JSON.stringify([size, i, i < 0 ? '' : d.quotes[i], d.quotes?.length]);
    if (key === last) return;
    last = key;
    sizer?.disconnect();
    const card = el('div', `pt qt qt-${size}`);

    if (i < 0) {
      card.classList.add('pt-empty');
      card.append(el('span', 'pt-title', 'My quotes'), el('span', 'pt-meta', 'Write your own and see one here each day'),
        progress(null), button('pt-choose', 'Add a quote', () => api.connect()));
      body.replaceChildren(card);
      return;
    }
    const n = d.quotes.length;
    const box = el('div', 'qt-box');
    const p = el('p', 'qt-text', d.quotes[i]);
    p.title = d.quotes[i];
    box.append(p);
    const foot = el('div', 'qt-foot');
    const line = progress(n > 1 ? i / (n - 1) : 0);
    foot.append(line);
    if (n > 1) {
      if (size === '4x4' || size === '4x2') foot.append(el('span', 'qt-count', `${i + 1} of ${n}`));
      const next = button('qt-next', '›', () => {
        skipped.set(w.id, (skipped.get(w.id) || 0) + 1);
        draw();
        body.querySelector('.qt-next')?.focus({ preventScroll: true });
      });
      next.setAttribute('aria-label', 'Next quote');
      next.title = 'Next quote';
      foot.append(next);
    }
    card.append(box, foot);
    body.replaceChildren(card);
    sizer = new ResizeObserver(() => { if (box.clientWidth) fit(box, p, size, card.clientWidth / (size[0] === '4' ? 382 : 181)); });
    sizer.observe(box);
    document.fonts?.ready.then(() => { if (box.isConnected) fit(box, p, size, card.clientWidth / (size[0] === '4' ? 382 : 181)); });
  }
  const timer = setInterval(() => { if (!body.isConnected) { clearInterval(timer); sizer?.disconnect(); } else draw(); }, 15000);
  draw();
}

const connect = {
  title: 'Your quotes',
  render(box, w, { done, close }) {
    const d = w.data;
    let every = d.every === 'tab' ? 'tab' : 'day';
    const text = el('textarea', 's-input pt-input qt-input');
    text.value = (d.quotes || []).join('\n');
    text.rows = 8;
    text.placeholder = 'One quote on each line';
    text.setAttribute('aria-label', 'Your quotes, one on each line');
    const seg = el('div', 'pt-seg qt-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', 'Show a different one');
    const show = () => { for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.id === every)); };
    for (const [id, name] of [['day', 'Each day'], ['tab', 'Each new tab']]) {
      const b = button('', name, () => { every = id; show(); });
      b.dataset.id = id;
      seg.append(b);
    }
    const form = el('div', 'pt-form');
    const scroll = el('div', 'pt-scroll');
    scroll.append(el('p', 'pt-label', 'One quote on each line'), text,
      el('p', 'pt-label', 'Show a different one'), seg,
      el('p', 'wcn-hint', 'Kept on this computer and in your backups.'));
    const actions = el('div', 'wcn-actions');
    actions.append(el('span'), button('btn ghost', 'Cancel', close), button('btn primary', 'Save', () => {
      d.quotes = linesToQuotes(text.value);
      d.every = every;
      skipped.delete(w.id);
      done();
    }));
    form.append(scroll, actions);
    box.replaceChildren(form);
    show();
  },
};

export const quoteWidgets = {
  quotes: {
    name: 'My quotes',
    description: 'Lines you write yourself, one at a time.',
    icon: ICON,
    theme: {}, // its own look ("Default"): a white card
    size: '4x2',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    create: () => ({ quotes: [], every: 'day' }),
    mount,
    connect,
  },
};
