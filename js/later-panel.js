// The "Saved for later" panel, from its top-right button. Fetched only when first opened, styles and all.
// It lists saved pages only: listing open or closed tabs needs Chrome's "tabs" permission,
// which Startdeck does not ask for.
import * as store from './store.js';
import { LATER_KEY, laterList, removeLater } from './later.js';

const CSS = `
.topbar:has(#laterPanel:not([hidden])) { z-index: 6; }
.later-panel {
  position: absolute; top: 76px; right: 26px; box-sizing: border-box;
  width: min(380px, calc(100vw - 52px)); max-height: min(560px, calc(100vh - 100px));
  overflow-y: auto; overscroll-behavior: contain; padding: 10px; border-radius: 20px; color: #fff;
  background: rgba(24, 24, 24, .82); border: 1px solid var(--stroke);
  backdrop-filter: blur(28px); -webkit-backdrop-filter: blur(28px); box-shadow: 0 18px 50px rgba(0,0,0,.35);
}
.later-panel[hidden], .later-panel [hidden] { display: none; }
.later-panel h3 { margin: 4px 10px 8px; font-size: 12px; font-weight: 600; color: rgba(255,255,255,.6); }
.lp-find { display: block; width: 100%; box-sizing: border-box; margin-bottom: 6px; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--stroke); background: rgba(255,255,255,.07); color: #fff; font: inherit; font-size: 13px; }
.later-panel ul { list-style: none; margin: 0; padding: 0; }
.later-panel li { display: flex; align-items: center; border-radius: 10px; }
.later-panel li:hover { background: rgba(255,255,255,.08); }
.lp-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 7px 10px; border-radius: 10px; color: inherit; text-decoration: none; }
.lp-main img { width: 16px; height: 16px; flex: none; border-radius: 3px; }
.lp-text { min-width: 0; display: flex; flex-direction: column; }
.lp-text > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lp-title { font-size: 13px; font-weight: 500; }
.lp-sub { font-size: 11.5px; color: rgba(255,255,255,.55); }
.lp-x { flex: none; width: 30px; height: 30px; margin-right: 4px; border: 0; border-radius: 8px; background: none; color: rgba(255,255,255,.7); font-size: 17px; line-height: 1; cursor: pointer; }
.lp-x:hover { background: rgba(255,255,255,.14); color: #fff; }
.lp-note { margin: 2px 10px 8px; font-size: 12.5px; line-height: 1.45; color: rgba(255,255,255,.65); }
.lp-allow { margin: 0 10px 8px; }
.later-panel :is(.lp-main, .lp-x, .lp-find, .lp-allow):focus-visible { outline: 2px solid #fff; outline-offset: -2px; }
`;

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const favicon = (url) => (globalThis.chrome?.runtime?.id ? chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url)}&size=32`) : 'assets/favicon.png');

let panel, find, body, btn, ctx;

function build() {
  document.head.append(el('style', { textContent: CSS }));
  btn = document.getElementById('laterBtn');
  find = el('input', { type: 'search', className: 'lp-find', placeholder: 'Filter saved pages' });
  find.setAttribute('aria-label', find.placeholder);
  body = el('div');
  panel = el('div', { className: 'later-panel', id: 'laterPanel', hidden: true }, el('h3', { textContent: 'Saved for later' }), find, body);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Saved for later');
  document.querySelector('.topbar').append(panel);
  find.addEventListener('input', filter);
  find.addEventListener('keydown', (e) => { if (e.key === 'Enter' && find.value.trim()) body.querySelector('li:not([hidden]) .lp-main')?.click(); });
  document.addEventListener('pointerdown', (e) => { if (!panel.contains(e.target) && !btn.contains(e.target)) setOpen(false); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { setOpen(false); btn.focus(); } });
  store.onChange((c) => { if (c[LATER_KEY] && !panel.hidden) render(); }); // saves from a right-click show up
}

function filter() {
  const q = find.value.trim().toLowerCase();
  for (const li of body.querySelectorAll('li')) li.hidden = !li.dataset.find.includes(q);
}

async function render() {
  const list = await laterList();
  const menuOn = !globalThis.chrome?.permissions || await chrome.permissions.contains({ permissions: ['contextMenus'] });
  const rows = list.map((x) => {
    const name = x.title || hostOf(x.url);
    const link = el('a', { className: 'lp-main', href: x.url, title: `${name}\n${x.url}`, rel: 'noopener' },
      el('img', { alt: '', src: favicon(x.url) }),
      el('span', { className: 'lp-text' }, el('span', { className: 'lp-title', textContent: name }), el('span', { className: 'lp-sub', textContent: hostOf(x.url) })));
    if (ctx.newTab()) link.target = '_blank';
    const del = el('button', { type: 'button', className: 'lp-x', textContent: '×', title: 'Remove' });
    del.setAttribute('aria-label', `Remove: ${name}`);
    del.addEventListener('click', async () => { await removeLater(x.url); await render(); find.focus(); });
    const li = el('li', {}, link, del);
    li.dataset.find = `${name} ${x.url}`.toLowerCase();
    return li;
  });
  const parts = [];
  // After restoring a backup on a new computer the switch is on but Chrome hasn't been asked yet.
  if (!menuOn) {
    const allow = el('button', { type: 'button', className: 'btn sm ghost lp-allow', textContent: 'Turn on the right-click menu' });
    allow.addEventListener('click', async () => { if (await chrome.permissions.request({ permissions: ['contextMenus'] })) render(); });
    parts.push(allow);
  }
  parts.push(rows.length ? el('ul', {}, ...rows)
    : el('p', { className: 'lp-note', textContent: 'Nothing saved yet. Right-click a page or a link on any website and choose “Save page for later” or “Save link for later”.' }));
  body.replaceChildren(...parts);
  find.hidden = !rows.length;
  filter();
}

function setOpen(open) {
  if (open === !panel.hidden) return;
  panel.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-pressed', String(open));
  if (!open) return;
  find.value = '';
  render().then(() => (find.hidden ? panel.querySelector('.lp-allow, .lp-note') : find)?.focus?.());
}

export function toggleLater(context) {
  ctx = context;
  if (!panel) build();
  setOpen(panel.hidden);
}
