// Google apps launcher: the menu from Chrome's normal new tab page, behind a white Google G.
// On in new installs; its switch is in Settings, Top bar. Fetched only when first opened, styles and all, and
// nothing is asked of Google before that.
import * as store from './store.js';
import { note } from './quiet-errors.js';
import { hasAccess, requestAccess } from './access.js';

// [name, link, icon], in the order of the Google apps menu. The first nine are the favourites.
const FAVOURITES = [
  ['Account', 'https://myaccount.google.com/', null],
  ['Drive', 'https://drive.google.com/', 'https://www.gstatic.com/images/branding/productlogos/drive_2026/v1/web-96dp/logo_drive_2026_color_2x_web_96dp.png'],
  ['Gmail', 'https://mail.google.com/', 'https://www.gstatic.com/images/branding/productlogos/gmail_2026/v1/web-96dp/logo_gmail_2026_color_2x_web_96dp.png'],
  ['YouTube', 'https://www.youtube.com/', 'https://www.gstatic.com/images/branding/product/2x/youtube_48dp.png'],
  ['Gemini', 'https://gemini.google.com/', 'https://www.gstatic.com/images/branding/productlogos/gemini_2026/v1/web-96dp/logo_gemini_2026_color_2x_web_96dp.png'],
  ['Maps', 'https://maps.google.com/', 'https://www.gstatic.com/images/branding/productlogos/maps_2025/v1/web-96dp/logo_maps_2025_color_2x_web_96dp.png'],
  ['Search', 'https://www.google.com/', 'https://www.gstatic.com/images/branding/product/2x/googleg_48dp.png'],
  ['Calendar', 'https://calendar.google.com/', 'https://www.gstatic.com/images/branding/productlogos/calendar_2026/v1/web-96dp/logo_calendar_2026_color_2x_web_96dp.png'],
  ['News', 'https://news.google.com/', 'https://www.gstatic.com/images/branding/product/2x/news_48dp.png'],
];
const MORE = [
  ['Photos', 'https://photos.google.com/', 'https://www.gstatic.com/images/branding/productlogos/photos_2025/v1/web-96dp/logo_photos_2025_color_2x_web_96dp.png'],
  ['Meet', 'https://meet.google.com/', 'https://www.gstatic.com/images/branding/productlogos/meet_2026/v1/web-96dp/logo_meet_2026_color_2x_web_96dp.png'],
  ['Translate', 'https://translate.google.com/', 'https://www.gstatic.com/images/branding/productlogos/translate_2026/v1/web-96dp/logo_translate_2026_color_2x_web_96dp.png'],
  ['Vids', 'https://docs.google.com/videos/', 'https://www.gstatic.com/images/branding/productlogos/vids_2026/v1/web-96dp/logo_vids_2026_color_2x_web_96dp.png'],
  ['Sheets', 'https://docs.google.com/spreadsheets/', 'https://www.gstatic.com/images/branding/productlogos/sheets_2026/v1/web-96dp/logo_sheets_2026_color_2x_web_96dp.png'],
  ['Docs', 'https://docs.google.com/document/', 'https://www.gstatic.com/images/branding/productlogos/docs_2026/v1/web-96dp/logo_docs_2026_color_2x_web_96dp.png'],
  ['Slides', 'https://docs.google.com/presentation/', 'https://www.gstatic.com/images/branding/productlogos/slides_2026/v1/web-96dp/logo_slides_2026_color_2x_web_96dp.png'],
  ['Google One', 'https://one.google.com/', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://one.google.com/'],
  ['Shopping', 'https://shopping.google.com/', 'https://www.gstatic.com/images/branding/product/2x/shopping_48dp.png'],
  ['Store', 'https://store.google.com/', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://store.google.com/'],
  ['Play', 'https://play.google.com/', 'https://www.gstatic.com/images/branding/product/2x/play_prism_48dp.png'],
  ['Finance', 'https://www.google.com/finance/', 'https://www.gstatic.com/images/branding/product/2x/finance_48dp.png'],
  ['Keep', 'https://keep.google.com/', 'https://www.gstatic.com/images/branding/productlogos/keep_2026/v1/web-96dp/logo_keep_2026_color_2x_web_96dp.png'],
  ['My Ad Center', 'https://myadcenter.google.com/', 'https://www.gstatic.com/images/branding/product/2x/my_ad_center_48dp.png'],
  ['Classroom', 'https://classroom.google.com/', 'https://www.gstatic.com/classroom/logo_square_48.svg'],
  ['Chat', 'https://chat.google.com/', 'https://www.gstatic.com/images/branding/productlogos/chat_2026/v1/web-96dp/logo_chat_2026_color_2x_web_96dp.png'],
  ['Earth', 'https://earth.google.com/web/', 'https://www.gstatic.com/images/branding/product/2x/earth_48dp.png'],
  ['Saved', 'https://www.google.com/interests/saved', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://www.google.com/interests/saved'],
  ['Arts and Culture', 'https://artsandculture.google.com/', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://artsandculture.google.com/'],
  ['Google Ads', 'https://ads.google.com/', 'https://www.gstatic.com/images/branding/product/2x/ads_48dp.png'],
  ['Merchant Center', 'https://merchants.google.com/', 'https://www.gstatic.com/images/branding/product/2x/merchant_center_48dp.png'],
  ['Contacts', 'https://contacts.google.com/', 'https://www.gstatic.com/images/branding/productlogos/contacts_2026/v1/web-96dp/logo_contacts_2026_color_2x_web_96dp.png'],
  ['Travel', 'https://www.google.com/travel/', 'https://www.gstatic.com/images/branding/product/2x/travel_48dp.png'],
  ['Forms', 'https://docs.google.com/forms/', 'https://www.gstatic.com/images/branding/productlogos/forms_2026/v1/web-96dp/logo_forms_2026_color_2x_web_96dp.png'],
  ['Books', 'https://books.google.com/', 'https://www.gstatic.com/images/branding/product/2x/play_books_48dp.png'],
  ['Chrome Web Store', 'https://chromewebstore.google.com/', 'https://www.gstatic.com/images/branding/product/2x/chrome_store_48dp.png'],
  ['Password Manager', 'https://passwords.google.com/', 'https://www.gstatic.com/images/branding/product/2x/password_manager_48dp.png'],
  ['Google Analytics', 'https://analytics.google.com/', 'https://www.gstatic.com/images/branding/product/2x/analytics_48dp.png'],
  ['Blogger', 'https://www.blogger.com/', 'https://www.gstatic.com/images/branding/product/2x/blogger_48dp.png'],
  ['YouTube Music', 'https://music.youtube.com/', 'https://www.gstatic.com/images/branding/product/2x/youtube_music_48dp.png'],
  ['Wallet', 'https://wallet.google.com/', 'https://www.gstatic.com/images/branding/product/2x/wallet_48dp.png'],
  ['Notebook', 'https://notebooklm.google.com/', 'https://www.gstatic.com/images/branding/product/2x/notebooklm_48dp.png'],
  ['Tasks', 'https://tasks.google.com/', 'https://www.gstatic.com/images/branding/productlogos/tasks_2026/v1/web-96dp/logo_tasks_2026_color_2x_web_96dp.png'],
  ['Flow', 'https://labs.google/fx/tools/flow', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://labs.google/fx/tools/flow'],
  ['Stitch', 'https://stitch.withgoogle.com/', 'https://www.google.com/s2/favicons?sz=128&domain_url=https://stitch.withgoogle.com/'],
];

const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

// Favourites can be edited like Chrome's menu: pencil, then click or drag. Saved with the rest of
// Startdeck's data, so backups and Reset everything include them.
const ALL = [...FAVOURITES, ...MORE];
const KEY = 'gapps:favs';

async function loadFavs() {
  const saved = (await store.get(KEY))[KEY];
  if (Array.isArray(saved)) return [...new Set(saved)].map((n) => ALL.find((a) => a[0] === n)).filter(Boolean);
  return FAVOURITES.slice();
}

let favs = FAVOURITES.slice();
let editing = false;
let dragged = null;
let initial = 'G';
let panel, btn;

function move(app, toFav, before) {
  if (app === before) return;
  const to = favs.indexOf(before);
  favs = favs.filter((a) => a !== app);
  if (toFav) favs.splice(to < 0 ? favs.length : to, 0, app);
  store.set({ [KEY]: favs.map((a) => a[0]) }).catch((e) => note('favourites not saved', e));
  render();
}

function tile(app, isFav) {
  const [name, href, src] = app;
  const a = el('a', { className: 'gapp', href, draggable: editing });
  a.dataset.name = name;
  const pic = src ? el('img', { src, alt: '', draggable: false }) : el('span', { className: 'gapp-me', textContent: initial });
  a.append(pic, el('span', { textContent: name }));
  if (editing) {
    a.prepend(el('b', { className: 'gapp-badge', textContent: isFav ? '-' : '+' }));
    a.title = (isFav ? 'Remove from favourites: ' : 'Add to favourites: ') + name;
    a.addEventListener('click', (e) => { e.preventDefault(); move(app, !isFav); });
    a.addEventListener('dragstart', () => { dragged = app; });
    a.addEventListener('dragend', () => { dragged = null; });
  }
  return a;
}

function group(title, apps, isFav) {
  const box = el('div', { className: 'gapps-group' });
  if (title) {
    const head = el('div', { className: 'gapps-head' });
    const edit = el('button', { className: 'gapps-edit', type: 'button', title: editing ? 'Done' : 'Edit favourites' });
    edit.setAttribute('aria-label', edit.title);
    if (editing) edit.textContent = 'Done';
    else edit.innerHTML = `<svg viewBox='0 0 24 24' width='16' height='16' fill='currentColor' aria-hidden='true'><path d='M3 17.2V21h3.8L17.8 9.9 14.1 6.1zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7z'/></svg>`;
    edit.addEventListener('click', () => { editing = !editing; render(); });
    head.append(el('h2', { textContent: title }), edit);
    box.append(head);
  }
  const grid = el('div', { className: 'gapps-grid' });
  grid.append(...apps.map((app) => tile(app, isFav)));
  box.append(grid);
  box.addEventListener('dragover', (e) => { if (dragged) e.preventDefault(); });
  box.addEventListener('drop', (e) => {
    if (!dragged) return;
    e.preventDefault();
    const over = e.target.closest('.gapp');
    move(dragged, isFav, over && ALL.find((a) => a[0] === over.dataset.name));
    dragged = null;
  });
  return box;
}

function render() {
  const top = panel.scrollTop;
  // rebuilding drops keyboard focus, so note which control had it
  const active = panel.contains(document.activeElement) ? document.activeElement : null;
  const name = active?.dataset.name;
  const byKeyboard = active?.matches(':focus-visible');
  panel.replaceChildren(accountRow(), group('Your favourites', favs, true), group('', ALL.filter((a) => !favs.includes(a)), false));
  panel.scrollTop = top;
  if (active) {
    const same = [...panel.querySelectorAll('.gapp')].find((a) => a.dataset.name === name);
    (same || panel.querySelector('.gapps-edit'))?.focus({ preventScroll: !byKeyboard });
  }
}

const CSS = `
#gappsPanel {
  position: absolute; top: 76px; right: 26px; width: 324px;
  max-height: calc(100vh - 100px); overflow-y: auto; overscroll-behavior: contain;
  padding: 10px; border-radius: 24px;
  /* plain grey, not --glass-strong (which leans teal), and no saturate(): no colour of its own */
  background: rgba(24, 24, 24, .72); border: 1px solid var(--stroke);
  backdrop-filter: blur(28px); -webkit-backdrop-filter: blur(28px);
  color: #fff; box-shadow: 0 18px 50px rgba(0, 0, 0, .35);
}
#gappsPanel[hidden] { display: none; }
.gapps-account { display: block; margin: 6px 6px 0; padding: 9px 12px; border-radius: 12px; font-size: 12.5px; overflow-wrap: anywhere; color: rgba(255,255,255,.82); background: rgba(255,255,255,.07); }
.gapps-ask { width: calc(100% - 12px); border: 0; cursor: pointer; font-family: inherit; text-align: left; }
.gapps-ask small { display: block; margin-top: 1px; font-size: 11.5px; color: rgba(255,255,255,.6); }
.gapps-ask:hover, .gapps-ask:focus-visible { background: rgba(255,255,255,.14); }
.gapps-group + .gapps-group { border-top: 1px solid var(--stroke); margin-top: 8px; padding-top: 8px; }
.gapps-group h2 { margin: 6px 10px 8px; font-size: 15px; font-weight: 600; }
.gapps-grid { display: grid; grid-template-columns: repeat(3, 1fr); }
.gapp {
  display: flex; flex-direction: column; align-items: center; gap: 7px;
  padding: 12px 4px; border-radius: 14px;
  color: inherit; text-decoration: none; font-size: 13px;
}
.gapp:hover, .gapp:focus-visible { background: rgba(255, 255, 255, .12); }
.gapp img, .gapp-me { width: 40px; height: 40px; object-fit: contain; }
.gapp-me {
  display: grid; place-items: center; border-radius: 50%;
  background: #fff; color: #0f1d21; font-size: 19px; font-weight: 600;
}
.topbar:has(#gappsPanel:not([hidden])) { z-index: 6; } /* above the app bar on small windows */

/* every label on one centred line, long names cut short like Google's menu */
.gapps-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.gapp { min-width: 0; text-align: center; }
.gapp span:last-child { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* Notebook's mark is black, so give it a white circle to show on the dark panel */
.gapp img[src*='notebooklm'] { background: #fff; border-radius: 50%; padding: 4px; box-sizing: border-box; }

/* hover or keyboard focus swaps the dots for the full name, without moving the rows */
.gapp span:last-child { height: 18px; line-height: 18px; }
.gapp:hover span:last-child, .gapp:focus-visible span:last-child { white-space: normal; overflow: visible; }

/* same on-screen size and spacing as the menu on Chrome's own new tab page */
#gappsPanel { width: 345px; max-height: min(556px, calc(100vh - 100px)); }
.gapps-group h2 { margin: 16px 14px 18px; }
.gapp { padding-top: 13px; padding-bottom: 13px; }
.gapps-group + .gapps-group { margin-top: 14px; padding-top: 14px; }

/* compact: scale menu to 85%, keeping its position under the button */
#gappsPanel { zoom: .85; top: calc(76px / .85); right: calc(26px / .85); }

/* editing favourites */
.gapps-head { display: flex; align-items: center; justify-content: space-between; margin-right: 6px; }
.gapps-edit { min-width: 32px; height: 32px; padding: 0 9px; border: 0; border-radius: 16px; background: rgba(255, 255, 255, .12); color: inherit; font: inherit; font-size: 12px; display: grid; place-items: center; cursor: pointer; }
.gapps-grid { min-height: 60px; }
.gapp { position: relative; }
.gapp-badge { position: absolute; top: 6px; right: 18px; width: 18px; height: 18px; line-height: 17px; border-radius: 50%; background: #fff; color: #111; font-size: 14px; text-align: center; }
`;

// Who is signed in. Reading it needs access to Gmail, asked only by the "Show my account" button.
const GMAIL = 'https://mail.google.com/*';
let account = null; // { allowed, email } once looked up
let asking = false;
let onAllowed = () => {};

async function findAccount(force = false) {
  const allowed = await hasAccess(GMAIL);
  let email = '';
  if (allowed) {
    const { loadGoogleAccounts } = await import('./google-widget.js');
    email = (await loadGoogleAccounts({ force }))[0]?.email || '';
  }
  account = { allowed, email };
  initial = email ? email[0].toUpperCase() : 'G';
  if (panel.hasChildNodes()) render();
}

async function askAccount() {
  asking = true; // Chrome's question takes the focus: that must not close the menu
  const ok = await requestAccess(GMAIL); // asked straight from the click
  asking = false;
  if (!ok) return;
  onAllowed();
  await findAccount(true);
  panel.querySelector('.gapps-edit')?.focus({ preventScroll: true });
}

function accountRow() {
  if (!account) return '';
  if (!account.allowed) {
    const b = el('button', { className: 'gapps-account gapps-ask', type: 'button' });
    b.append(el('span', { textContent: 'Show my account' }), el('small', { textContent: 'Asks for access to Gmail' }));
    b.addEventListener('click', () => askAccount().catch((e) => note('account not shown', e)));
    return b;
  }
  return el('p', { className: 'gapps-account', textContent: account.email || 'Not signed in to Gmail' });
}

// Saved favourites, now and whenever another tab changes them.
const syncFavs = () => loadFavs().then((saved) => {
  if (editing || saved.join() === favs.join()) return; // while editing, this tab has the newest list
  favs = saved;
  if (panel.hasChildNodes()) render();
}).catch((e) => note('favourites not readable', e));

function setOpen(open) {
  if (open && !panel.hasChildNodes()) render();
  panel.hidden = !open;
  if (open) panel.scrollTop = 0;
  else if (editing) { editing = false; render(); }
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-pressed', String(open));
}

async function build() {
  document.head.append(el('style', { textContent: CSS }));
  btn = document.getElementById('gappsBtn');
  panel = el('nav', { id: 'gappsPanel', hidden: true });
  panel.setAttribute('aria-label', 'Google apps');
  document.querySelector('.topbar').append(panel);
  document.addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) setOpen(false);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) { setOpen(false); btn.focus(); }
  });
  // like Chrome's menu, close when the window or tab loses focus
  window.addEventListener('blur', () => { if (!panel.hidden && !asking) setOpen(false); });
  store.onChange((c) => { if (c[KEY]) syncFavs(); });
  await syncFavs();
  findAccount().catch((e) => note('account not readable', e));
}

let built = null;
export async function toggleGoogleApps(context) {
  onAllowed = context?.allowed || onAllowed;
  await (built ||= build());
  setOpen(panel.hidden);
}
