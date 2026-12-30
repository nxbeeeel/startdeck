// The Google apps menu: off at first, nothing fetched before it is opened, favourites.
// node tests/gapps.mjs [folder for pictures]
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const chrome = harness(process.argv[2]);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 99000);
const googleAsks = "performance.getEntriesByType('resource').filter((e)=>/gstatic\\.com|google\\.com\\/s2/.test(e.name)&&/drive|gmail|logos|domain_url/.test(e.name)).length";
let c;
try {
  c = await chrome(root);
  let t = await c.open();
  check('off at first: no button, the file is not loaded', await t.ev("document.querySelector('#gappsBtn').offsetParent===null") && !(await t.scripts()).includes('google-apps.js'));
  await t.ev("chrome.storage.local.get('state').then(({state})=>{state.settings.googleApps=true;return chrome.storage.local.set({state})})");
  await t.close(); t = await c.open(); await sleep(1500);
  check('on: a button, still nothing loaded or asked of Google', await t.ev("document.querySelector('#gappsBtn').offsetParent!==null") && !(await t.scripts()).includes('google-apps.js') && (await t.ev(googleAsks)) === 0, String(await t.ev(googleAsks)));
  await t.ev("document.querySelector('#gappsBtn').click()", true); await sleep(2500);
  check('opens with favourites and the rest', await t.ev("document.querySelectorAll('#gappsPanel .gapps-group').length===2 && document.querySelectorAll('#gappsPanel .gapp').length>40"));
  await t.shot('gapps');
  await t.ev("document.querySelector('#gappsPanel .gapps-edit').click()", true);
  await t.ev("document.querySelector('#gappsPanel .gapp[data-name=\"Drive\"]').click()", true); await sleep(500);
  check('removing a favourite is saved', await t.ev("chrome.storage.local.get('gapps:favs').then((r)=>r['gapps:favs'].length===8&&!r['gapps:favs'].includes('Drive'))"));
  check('favourites are in backups', /gapps:favs/.test(await t.ev("import('./js/backup.js').then((m)=>m.backupText())")));
  await t.ev("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  check('Escape closes it', await t.ev("document.querySelector('#gappsPanel').hidden"));
  await t.size(520, 700); await sleep(500);
  check('a narrow window gives up the button but keeps the page', await t.ev("document.documentElement.scrollWidth<=innerWidth"));
  check('no script errors', c.errors.length === 0, c.errors.slice(0, 2).join(' // '));
} finally {
  clearTimeout(guard);
  await c?.quit();
}
process.exit(bad ? 1 : 0);
