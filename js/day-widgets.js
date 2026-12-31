// Eleven widgets for the day, from BetterTab (MIT): water, sleep, reading, goals and so on. This file only says
// what they are; each one's code and look are in widgets/<type>/ and are fetched only for people who add it.
const ico = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

const loaded = new Map(); // type -> its code, once it is here
const styles = new Map(); // address -> a promise for its styles
function style(href) {
  if (!styles.has(href)) {
    styles.set(href, new Promise((done) => {
      const l = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
      l.onload = l.onerror = done;
      document.head.append(l);
    }));
  }
  return styles.get(href);
}
async function load(type) {
  if (!loaded.has(type)) {
    const [code] = await Promise.all([import(`../widgets/${type}/widget.js`), style('widgets/shared.css'), style(`widgets/${type}/widget.css`)]);
    loaded.set(type, code.default);
  }
  return loaded.get(type);
}

const all = ['2x2', '2x4', '4x2', '4x4'];
const LIST = {
  goals: ['Goals', 'What you want to get done. Add as many as you like.', '2x2', all, () => ({ list: [], morning: 'clear', day: '' }),
    '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".6"/>'],
  dayring: ['Day ring', 'Your day as one ring. Drag along it to block out time.', '2x2', ['2x2', '4x2', '4x4'], () => ({ list: [] }),
    '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v4"/>'],
  candle: ['Focus candle', 'A focus timer you can watch: a candle, hourglass, plant, moon or rocket.', '2x2', ['2x2', '4x2', '4x4'], () => ({ mins: 25, end: 0, left: 0, sound: true, shape: 'candle' }),
    '<rect x="8.5" y="11" width="7" height="9.5" rx="1.5"/><path d="M12 3c2 2.3 2.3 3.6 0 5-2.3-1.4-2-2.7 0-5z"/>'],
  breathe: ['Breathe', 'A circle that grows and shrinks. Breathe with it for a minute.', '2x2', ['2x2', '4x2', '4x4'], () => ({ way: 'calm' }),
    '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/>'],
  eyes: ['Eye break', 'It watches your mouse and gets sleepy when your eyes need a rest.', '2x2', ['2x2', '4x2'], () => ({ every: 20, last: Date.now() }),
    '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'],
  water: ['Water', 'Fill the glass as you drink.', '4x2', all, () => ({ goal: 8, ml: 250, bottle: 500, days: {} }),
    '<path d="M6 3.5h12l-1.4 15.3a2 2 0 0 1-2 1.7H9.4a2 2 0 0 1-2-1.7z"/><path d="M6.8 11c2-1.2 3.5 1 5.2 0s3.2 1 5.2 0"/>'],
  coffee: ['Coffee', 'Tap the mug for each one you drink. Works for tea too.', '2x2', ['2x2', '4x2', '4x4'], () => ({ drink: 'coffee', days: {} }),
    '<path d="M5 9h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5V6M12 3.5V6"/>'],
  sleep: ['Sleep', 'A moon that sleeps as well as you did. Drag the star to log your night.', '4x2', all, () => ({ wake: '07:00', goal: 8, days: {} }),
    '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'],
  reading: ['Reading', 'Your book, the pages you read today, and how far you are.', '4x2', all, () => ({ book: '', pages: 0, at: 0, goal: 20, color: '#2d6a9f', days: {} }),
    '<path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5v13"/>'],
  spending: ['Spendings', 'Type “coffee 3” and it’s added to today.', '2x2', ['2x2', '4x2', '4x4'], () => ({ limit: 0, list: [] }),
    '<path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 8h6M9 11.5h6"/>'],
  year: ['Year', 'A light for every day of the year. They go out as the days pass.', '4x2', all, () => ({}),
    '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>'],
};

export const dayWidgets = Object.fromEntries(Object.entries(LIST).map(([type, [name, description, size, sizes, create, icon]]) => [type, {
  name, description, icon: ico(icon), size, sizes, create,
  theme: {}, // its own look ("Default"), and it starts in it: the drawings are made for it
  ownFirst: true,
  mount(body, w, api) {
    const now = loaded.get(type);
    if (now) return now.mount(body, w, api);
    load(type).then((t) => { if (body.isConnected) t.mount(body, w, api); });
  },
  ...(type === 'year' ? {} : { settings: (w) => loaded.get(type)?.settings(w) || [] }),
}]));

/** Whether a widget holds something the person put in, so removing it asks first. */
export const hasEntries = (w) => type(w) && !!(w.data.book || w.data.list?.length || Object.values(w.data.days || {}).some((x) => x && Object.keys(x).length));
const type = (w) => Object.hasOwn(LIST, w.type);
