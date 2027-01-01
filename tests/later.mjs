// Save for later: off at first, permission only when turned on, the menu, the panel, backups.
// node tests/later.mjs [folder for pictures]
// Chrome's own "Allow?" window can't be clicked here, and neither can its right-click menu: the
// menu is checked on a copy whose manifest already allows it.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const chrome = harness(process.argv[2]);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 99000);
const man = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const granted = mkdtempSync(path.join(tmpdir(), 'sd-ext-'));
for (const f of ['assets', 'js', 'vendor', 'manifest.json', 'newtab.html', 'engine.html', 'engine.css', 'styles.css', 'widgets']) if (existsSync(path.join(root, f))) cpSync(path.join(root, f), path.join(granted, f), { recursive: true });
writeFileSync(path.join(granted, 'manifest.json'), JSON.stringify({ ...man, permissions: [...man.permissions, 'contextMenus'], optional_permissions: man.optional_permissions.filter((p) => p !== 'contextMenus') }));
// whether the menu item exists: making a second one with its id fails
const inMenu = "new Promise((r)=>chrome.contextMenus.create({id:'later-page',title:'x'},()=>{const e=chrome.runtime.lastError;if(!e)chrome.contextMenus.remove('later-page',()=>r(false));else r(true)}))";
let c;
try {
  check('contextMenus is optional; no tabs, history or sessions', man.optional_permissions.includes('contextMenus') && !man.permissions.includes('contextMenus')
    && !['tabs', 'history', 'sessions'].some((p) => [...man.permissions, ...man.optional_permissions].includes(p)));
  c = await chrome(root);
  let t = await c.open();
  check('off at first: no button, neither file loaded', await t.ev("document.querySelector('#laterBtn').offsetParent===null") && !(await t.scripts()).some((f) => /^later/.test(f)));
  await c.quit();

  c = await chrome(granted);
  t = await c.open();
  await t.ev("chrome.storage.local.get('state').then(({state})=>{state.settings.laterOn=true;return chrome.storage.local.set({state})})"); await sleep(1500);
  check('on: the right-click items are added', await t.ev(inMenu));
  await t.close(); t = await c.open();
  check('on: the button shows', await t.ev("document.querySelector('#laterBtn').offsetParent!==null"));
  await t.ev("document.querySelector('#laterBtn').click()", true); await sleep(900);
  check('empty panel says how to save', /Nothing saved yet/.test(await t.ev("document.querySelector('#laterPanel').innerText")));
  await t.ev("import('./js/later.js').then(async(m)=>{await m.saveForLater({url:'https://example.com/a',title:'First page'});await m.saveForLater({url:'javascript:alert(1)',title:'bad'});await m.saveForLater({url:'https://example.org/b',title:'Second page'})})"); await sleep(600);
  const titles = () => t.ev("[...document.querySelectorAll('#laterPanel .lp-title')].map((e)=>e.textContent).join()");
  check('saved pages appear, newest first, web links only', (await titles()) === 'Second page,First page', await titles());
  await t.shot('later-panel');
  await t.ev("(()=>{const f=document.querySelector('.lp-find');f.value='first';f.dispatchEvent(new Event('input'))})()");
  check('filtering', await t.ev("[...document.querySelectorAll('#laterPanel li')].filter((l)=>!l.hidden).length===1"));
  await t.ev("document.querySelector('#laterPanel .lp-x').click()", true); await sleep(700);
  check('remove takes one off', (await titles()) === 'First page', await titles());
  await t.ev("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  check('Escape closes it', await t.ev("document.querySelector('#laterPanel').hidden && document.activeElement?.id==='laterBtn'"));
  check('saved pages are in backups', /example\.com\/a/.test(await t.ev("import('./js/backup.js').then((m)=>m.backupText())")));
  await t.ev("document.querySelector('#settingsBtn').click()", true); await sleep(900);
  await t.ev("[...document.querySelectorAll('#settingsBody button')].find((b)=>/^Top bar/.test(b.innerText.trim())).click()", true); await sleep(600);
  await t.shot('later-settings');
  await t.ev("[...document.querySelectorAll('#settingsBody .s-row')].find((r)=>/^Save for later/.test(r.innerText)).querySelector('input').click()", true); await sleep(1500);
  check('switched off: button gone, saved pages kept', await t.ev("document.querySelector('#laterBtn').offsetParent===null") && await t.ev("chrome.storage.local.get('later').then((r)=>r.later.length===1)"));
  check('no script errors', c.errors.length === 0, c.errors.slice(0, 2).join(' // '));
} finally {
  clearTimeout(guard);
  await c?.quit();
  rmSync(granted, { recursive: true, force: true });
}
process.exit(bad ? 1 : 0);
