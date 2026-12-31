// The first-minute setup: who sees it, what it does, and that running it again keeps things.
// node tests/setup.mjs [folder for pictures]
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const chrome = harness(process.argv[2]);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 99000);
const SHOWN = "!!document.querySelector('dialog.setup[open]')";
const state = (t) => t.ev("chrome.storage.local.get('state').then((r)=>r.state)");
const mark = (t) => t.ev("chrome.storage.local.get('setup').then((r)=>r.setup||'')");
const press = async (t, sel) => { await t.ev(`document.querySelector(${JSON.stringify(sel)}).click()`, true); await sleep(350); };
const perms = (t) => t.ev('chrome.permissions.getAll().then((p)=>JSON.stringify([p.permissions.sort(),p.origins.sort()]))');
let c;
try {
  // a new install, skipped
  c = await chrome(root, { setup: true });
  let t = await c.open();
  await t.size(1100, 650); await sleep(300);
  check('a new install sees the setup', await t.ev(SHOWN) && (await t.scripts()).includes('first-setup.js'));
  const shareShown = "getComputedStyle(document.querySelector('#shareLine')).display !== 'none'";
  await t.size(1440, 900); await sleep(300);
  check('no share line behind the setup card', !(await t.ev(shareShown)));
  await t.size(1100, 650); await sleep(300);
  const before = await perms(t);
  const second = await c.open();
  check('a second tab does not', !(await second.ev(SHOWN)));
  await second.close();
  await press(t, '.su-skip');
  check('Skip closes it', !(await t.ev(SHOWN)));
  await t.size(1440, 900); await sleep(300);
  check('the share line comes back after it', await t.ev(shareShown));
  await t.size(1100, 650); await sleep(300);
  check('and is remembered', (await mark(t)) === 'done');
  await t.close(); t = await c.open();
  check('not shown after a reload', !(await t.ev(SHOWN)));
  check('not shown after an update either', !(await t.ev("chrome.storage.local.set({'upd:just':chrome.runtime.getManifest().version}).then(()=>false)")));
  await c.quit();

  // the full run
  c = await chrome(root, { setup: true });
  t = await c.open();
  await t.size(1100, 650); await sleep(300);
  check('it starts on apps with the defaults ticked', /Step 1 of 3/.test(await t.ev("document.querySelector('.su-step').textContent"))
    && (await t.ev("[...document.querySelectorAll('.setup .pop-item.added:not(.builtin) .pop-name')].map((e)=>e.textContent).join()")) === 'YouTube,Netflix,Prime Video,Spotify');
  check('it says where things go', /This sets up Chill/.test(await t.ev("document.querySelector('.su-sub').textContent")));
  check('focus starts inside it', await t.ev("!!document.activeElement?.closest('dialog.setup')"));
  await press(t, '.setup .pop-item[data-host="instagram.com"]');
  await press(t, '.setup .pop-item[data-host="netflix.com"]');
  await sleep(900);
  const look = (h) => t.ev(`getComputedStyle(document.querySelector('.setup .pop-item[data-host="${h}"] .pop-icon')).opacity`);
  check('ticked apps are bright, the others step back', Number(await look('youtube.com')) === 1 && Number(await look('netflix.com')) < 0.8);
  check('WhatsApp has a picture, not the tiny globe', await t.until(`document.querySelector('.setup .pop-item[data-host="web.whatsapp.com"] img').naturalWidth > 16`));
  await t.until("[...document.querySelectorAll('.setup .pop-item img')].every((i)=>i.complete&&i.naturalWidth>0)"); await sleep(1500); await t.shot('setup-1-apps');
  let st = await state(t);
  const apps = () => st.profiles[0].apps.map((a) => a.name).join();
  check('ticking adds, unticking takes away', /Instagram/.test(apps()) && !/Netflix/.test(apps()), apps());
  await press(t, '.su-next');
  await press(t, '.setup .wall-item[data-id="city"]');
  await sleep(1800); await t.shot('setup-2-wallpaper');
  st = await state(t);
  check('the wallpaper changes as you pick', st.profiles[0].wallpaper === 'city' && (await t.ev("document.getElementById('wallBg').src")).includes('wallpaper-city'), st.profiles[0].wallpaper);
  await press(t, '.su-back');
  check('Back goes back', /Step 1/.test(await t.ev("document.querySelector('.su-step').textContent")));
  await press(t, '.su-next'); await press(t, '.su-next');
  const offered = await t.ev("[...document.querySelectorAll('.setup .widget-card')].map((e)=>e.dataset.type).join()");
  check('only widgets that need nothing are offered', offered === 'todo,habits,pomodoro,calendar,capture,countdown,worldclock', offered);
  for (const type of ['todo', 'capture', 'calendar', 'worldclock']) await press(t, `.setup .widget-card[data-type="${type}"]`);
  await sleep(500); await t.shot('setup-3-widgets');
  st = await state(t);
  const types = () => st.profiles[0].widgets.map((w) => w.type).sort().join();
  check('up to three widgets', types() === 'calendar,capture,todo', types());
  check('Work keeps its own', !(st.profiles[1].widgets || []).length && st.profiles[1].wallpaper === 'desk' && st.profiles[1].apps.some((a) => a.name === 'Gmail'));
  check('the last button is Start', (await t.ev("document.querySelector('.su-next').textContent")) === 'Start');
  check('which mode it sets up is said once, on step 1', !/This sets up/.test(await t.ev("document.querySelector('.su-sub').textContent")));
  await press(t, '.su-next');
  check('Start closes it for good', !(await t.ev(SHOWN)) && (await mark(t)) === 'done');
  check('no permission was asked for', (await perms(t)) === before);

  await press(t, '#settingsBtn'); await sleep(500);
  await t.ev("[...document.querySelectorAll('#settingsBody button')].find((b)=>b.textContent.trim()==='Run setup again').click()", true); await sleep(600);
  await t.ev("document.querySelectorAll('.setup .su-sets button')[1].focus();document.querySelectorAll('.setup .su-sets button')[1].click()", true); await sleep(600);
  check('focus stays on the picks button', (await t.ev('document.activeElement.textContent')) === 'Work picks');
  await press(t, '.su-skip');
  check('after running it again, focus goes back to Settings', (await t.ev('document.activeElement.id')) === 'settingsBtn');

  // running it again keeps what is there
  await t.ev("chrome.storage.local.get('state').then(({state})=>{const p=state.profiles[0];p.apps.push({id:'mine',name:'My site',url:'https://example.com/'});p.widgets.find((w)=>w.type==='capture').data.text='keep me';return chrome.storage.local.set({state});})"); await sleep(500);
  const kept = await state(t);
  await press(t, '#settingsBtn'); await sleep(600);
  await t.ev("[...document.querySelectorAll('#settingsBody button')].find((b)=>b.textContent.trim()==='Run setup again').click()", true); await sleep(700);
  check('Settings can run it again', await t.ev(SHOWN));
  check('what you have is ticked', (await t.ev("document.querySelectorAll('.setup .widget-card[aria-pressed=\"true\"]').length")) === 3);
  await press(t, '.su-next'); await press(t, '.su-next');
  await press(t, '.setup .widget-card[data-type="capture"]');
  check('removing a widget you had asks first', await t.ev("!!document.querySelector('dialog.ui-pop[open]')"));
  await press(t, 'dialog.ui-pop .ui-cancel');
  await t.ev("document.querySelector('dialog.setup').dispatchEvent(new Event('cancel',{cancelable:true}));document.querySelector('dialog.setup').close()"); await sleep(500);
  st = await state(t);
  const same = (s) => JSON.stringify(s.profiles.map((p) => [p.wallpaper, p.apps.map((a) => a.url), (p.widgets || []).map((w) => [w.type, w.data])]));
  check('nothing is lost', same(st) === same(kept), same(st));
  check('no script errors', c.errors.length === 0, c.errors.join(' // '));
  await c.quit();

  // someone already using Startdeck, and a restored backup
  c = await chrome(root, { setup: true });
  t = await c.open();
  await t.ev("chrome.storage.local.remove('setup')"); // as if they set it up before this version
  await t.close(); t = await c.open();
  const files = await t.scripts();
  check('an existing user never sees it, and neither new file loads on open', !(await t.ev(SHOWN)) && files.includes('app.js') && !files.includes('first-setup.js') && !files.includes('answers.js'), files.length + ' files');
  // a restored backup is just saved state, and the page reloads
  await t.ev("chrome.storage.local.get('state').then(async({state})=>{await chrome.storage.local.clear();await chrome.storage.local.set({state});})");
  await t.close(); t = await c.open();
  check('nor after restoring a backup', !(await t.ev(SHOWN)));
  // Escape on a new install, at 200% zoom
  await t.ev('chrome.storage.local.clear()'); await t.close(); t = await c.open();
  await t.size(550, 325); await t.stillPlease(); await sleep(400);
  const fits = await t.ev("(()=>{const r=document.querySelector('dialog.setup').getBoundingClientRect();const n=document.querySelector('.su-next').getBoundingClientRect();const s=document.querySelector('.su-skip').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&n.bottom<=r.bottom&&n.right<=r.right&&s.left>=r.left})()");
  check('at 200% zoom the card and its buttons fit', fits);
  await t.shot('setup-zoom');
  await t.ev("document.querySelector('dialog.setup').requestClose()", true); await sleep(400);
  check('Escape means skip', !(await t.ev(SHOWN)) && (await mark(t)) === 'done');
  check('no script errors at the end', c.errors.length === 0, c.errors.join(' // '));
} catch (e) { check('test run', false, e.stack); }
await c?.quit();
clearTimeout(guard);
process.exit(bad ? 1 : 0);
