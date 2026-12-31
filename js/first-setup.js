// First-minute setup: apps, a wallpaper and up to three widgets, for a brand-new install (or
// Settings → About → Run setup again). Fetched only when it is shown, styles and all.
// It adds things the same way the + menu and Settings do; `ctx` comes from app.js.
import * as store from './store.js';
import { uiConfirm } from './ui-dialog.js';

// Only widgets that work with no account, no permission and no website access.
export const SETUP_WIDGETS = ['todo', 'habits', 'pomodoro', 'calendar', 'capture', 'countdown', 'worldclock'];
const MAX_WIDGETS = 3;

const CSS = `
dialog.add-sheet.setup { width: min(660px, calc(100vw - 24px)); height: min(580px, calc(100vh - 24px)); }
dialog.add-sheet.setup::backdrop { background: rgba(0, 6, 8, .15); backdrop-filter: none; }
.su-head { flex: none; padding: 18px 22px 10px; }
.su-step { margin: 0 0 4px; font-size: 12px; font-weight: 600; color: rgba(255,255,255,.55); }
.su-head h2 { margin: 0; font-size: 20px; font-weight: 700; outline: none; }
.su-sub { margin: 6px 0 0; font-size: 13.5px; line-height: 1.45; color: rgba(255,255,255,.66); }
.su-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 4px 22px 14px; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.18) transparent; }
.su-sets { display: flex; justify-content: flex-end; margin-bottom: 8px; }
.su-sets .s-seg { display: inline-flex; }
.su-sets button { padding: 5px 11px; font-size: 12px; }
/* Ticked apps stay bright with a ring; the others step back. */
.setup .pop-item.added .pop-icon { opacity: 1; outline: 2px solid #fff; outline-offset: 2px; }
.setup .pop-item:not(.added) .pop-icon { opacity: .55; }
.setup .pop-item:not(.added):hover .pop-icon { opacity: .85; }
.setup .wall-grid { grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; padding: 3px; }
.setup .wall-item[aria-pressed="true"] { box-shadow: 0 0 0 2px #fff; }
.setup .widget-cards { grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; padding: 2px; }
.setup .widget-card { min-height: 0; padding: 11px 13px; gap: 3px; text-align: left; }
.setup .widget-card .wc-name { font-size: 14px; }
.setup .widget-card .wc-desc { font-size: 12px; line-height: 1.35; }
.setup .widget-card[aria-pressed="true"] { box-shadow: inset 0 0 0 2px #fff; background: rgba(255,255,255,.12); }
.setup .widget-card[aria-disabled="true"] { opacity: .45; cursor: default; }
.su-count { margin: 0 0 10px; font-size: 13px; color: rgba(255,255,255,.66); }
.su-end { margin: 14px 0 0; font-size: 13px; color: rgba(255,255,255,.66); }
.su-foot { flex: none; display: flex; align-items: center; gap: 8px; padding: 12px 22px 16px; border-top: 1px solid rgba(255,255,255,.07); }
.su-foot .su-skip { margin-right: auto; }
.setup .btn:focus-visible, .setup .su-sets button:focus-visible, .setup .widget-card:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
@media (max-height: 520px) {
  .su-head { padding: 10px 18px 6px; }
  .su-head h2 { font-size: 16px; }
  .su-sub { margin-top: 3px; font-size: 12.5px; }
  .su-foot { padding: 8px 18px 10px; }
}
@media (prefers-reduced-motion: reduce) { dialog.add-sheet.setup[open] { animation: none; } .setup .pop-item *, .setup .wall-item img { transition: none !important; } }
`;

const STEPS = [
  { title: 'Pick your apps', sub: 'Tick what you use. They sit in the bar at the bottom.' },
  { title: 'Pick a wallpaper', sub: 'It changes behind this card as you choose.' },
  { title: 'Pick up to three widgets', sub: 'Small cards on your new tab. None of these needs an account.' },
];

let current = null; // the card on screen

export function openSetup(ctx) {
  if (current?.open) return;
  if (!document.getElementById('setupStyle')) {
    const s = document.createElement('style');
    s.id = 'setupStyle';
    s.textContent = CSS;
    document.head.append(s);
  }
  const d = document.createElement('dialog');
  current = d;
  d.className = 'add-sheet setup';
  d.setAttribute('aria-labelledby', 'suTitle');
  d.innerHTML = `
    <div class="su-head"><p class="su-step"></p><h2 id="suTitle" tabindex="-1"></h2><p class="su-sub"></p></div>
    <div class="su-body">
      <div data-step="0"><div class="su-sets"><div class="s-seg as-chips"></div></div><div class="pop-grid"></div></div>
      <div data-step="1"><div class="wall-grid" role="group" aria-label="Wallpaper"></div></div>
      <div data-step="2"><p class="su-count" aria-live="polite"></p><div class="widget-cards"></div><p class="su-end">Everything can be changed with + and Settings.</p></div>
    </div>
    <div class="su-foot"><button type="button" class="btn ghost su-skip">Skip</button><button type="button" class="btn ghost su-back">Back</button><button type="button" class="btn primary su-next">Next</button></div>`;
  const $ = (s) => d.querySelector(s);
  const body = $('.su-body');
  const mode = ctx.modeName();
  const modeId = ctx.modeId(); // what is picked here belongs to this mode
  let step = 0;

  function show(n) {
    step = n;
    $('.su-step').textContent = `Step ${n + 1} of ${STEPS.length}`;
    $('h2').textContent = STEPS[n].title;
    const goes = mode && n === 0 ? ` This sets up ${mode}. Other modes don’t change.` : '';
    $('.su-sub').textContent = STEPS[n].sub + goes;
    d.querySelectorAll('[data-step]').forEach((el) => { el.hidden = Number(el.dataset.step) !== n; });
    $('.su-back').hidden = n === 0;
    $('.su-next').textContent = n === STEPS.length - 1 ? 'Start' : 'Next';
    body.scrollTop = 0;
    $('h2').focus();
  }

  /* ---------- wallpaper ---------- */
  const walls = $('.wall-grid');
  const paintWalls = () => walls.querySelectorAll('.wall-item').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === ctx.wallpaper())));
  for (const w of ctx.wallpapers()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wall-item';
    b.dataset.id = w.id;
    b.innerHTML = '<img alt=""><span class="wi-name"></span>';
    b.querySelector('img').src = w.thumb;
    b.querySelector('.wi-name').textContent = w.name;
    b.addEventListener('click', () => { ctx.useWallpaper(w.id); paintWalls(); });
    walls.append(b);
  }
  paintWalls();

  /* ---------- widgets ---------- */
  const cards = $('.widget-cards');
  const had = new Set(ctx.widgetList().map((w) => w.type)); // there before: ask before removing
  const picked = () => SETUP_WIDGETS.filter((type) => ctx.widgetList().some((w) => w.type === type));
  let full = false;
  function paintWidgets() {
    const on = picked();
    cards.querySelectorAll('.widget-card').forEach((c) => {
      const has = on.includes(c.dataset.type);
      c.setAttribute('aria-pressed', String(has));
      c.setAttribute('aria-disabled', String(!has && on.length >= MAX_WIDGETS));
    });
    $('.su-count').textContent = full ? 'No room for another widget on this screen.' : `${Math.min(on.length, MAX_WIDGETS)} of ${MAX_WIDGETS} picked`;
  }
  for (const type of SETUP_WIDGETS) {
    const info = ctx.widgetInfo(type);
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'widget-card';
    c.dataset.type = type;
    c.innerHTML = '<span class="wc-name"></span><span class="wc-desc"></span>';
    c.querySelector('.wc-name').textContent = info.name;
    c.querySelector('.wc-desc').textContent = info.description;
    c.addEventListener('click', async () => {
      full = false;
      if (picked().includes(type)) {
        if (had.has(type) && !(await uiConfirm({ title: `Remove ${info.name}?`, message: 'What you put in it is removed too.', confirmLabel: 'Remove', danger: true }))) return;
        had.delete(type);
        ctx.removeWidgets(type);
      } else if (picked().length < MAX_WIDGETS) {
        ctx.addWidget(type);
        full = !picked().includes(type);
      }
      paintWidgets();
    });
    cards.append(c);
  }
  paintWidgets();

  /* ---------- leaving ---------- */
  // Done or skipped, it does not come back by itself. Everything picked so far is already saved.
  let elsewhere = false;
  d.addEventListener('close', () => {
    if (!elsewhere) store.set({ setup: 'done' });
    d.remove();
    ctx.closed?.();
  });
  store.onChange((changes) => {
    if (!d.open) return;
    if (changes.setup?.newValue) { elsewhere = true; d.close(); } // finished in another tab
    else if (changes.state?.newValue && changes.state.newValue.activeProfile !== modeId) d.close(); // another tab changed mode
  });
  $('.su-skip').addEventListener('click', () => d.close());
  $('.su-back').addEventListener('click', () => show(step - 1));
  $('.su-next').addEventListener('click', () => (step === STEPS.length - 1 ? d.close() : show(step + 1)));

  document.body.append(d);
  ctx.renderApps($('.pop-grid'), $('.su-sets .s-seg'));
  d.showModal();
  show(0);
}
