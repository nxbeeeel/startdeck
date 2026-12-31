// The "New version" notice for copies from GitHub, in a clean, separate Chrome. GitHub is never really
// asked: the harness answers in its place.
//   node tests/release.mjs [folder for pictures]
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import './node-shim.mjs';
import { newer, isFolderCopy, LATEST_URL } from '../js/release-check.js';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..'), shots = process.argv[2];
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const VERSION = JSON.parse(readFileSync(path.join(root, 'manifest.json'))).version;

check('versions compare as numbers', newer('1.10', '1.9') && newer('v1.10.0', '1.9.9') && newer('2.0', '1.99.99') && !newer('1.9', '1.10'));
check('the same version is not newer', !newer('1.3.1', '1.3.1') && !newer('1.3', '1.3.0') && !newer('v1.3.0', '1.3.1'));
check('a tag that is not a version is ignored', !newer('nightly', '1.0') && !newer('2.0-beta', '1.0') && !newer('', '1.0'));
check('only a folder copy counts as a GitHub copy', isFolderCopy({}, 'development') && !isFolderCopy({}, 'normal') && !isFolderCopy({ update_url: 'x' }, 'normal')
  && !isFolderCopy({ update_url: 'x' }, 'development') && !isFolderCopy({}, 'admin') && !isFolderCopy({}, undefined));

const chrome = harness(shots);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 200000);
let b, storeDir;
try {
  b = await chrome(root);
  let t = await b.open();
  const asks = () => t.ev("+(localStorage.testAsks||0)");
  const card = () => t.ev("document.querySelector('#ghNote')?.innerText || ''");
  const state = () => t.ev("chrome.storage.local.get('upd:gh').then((g)=>g['upd:gh']||null)");
  // What GitHub would answer (null: offline), optionally a day later, then a new tab.
  const tab = async (answer, { nextDay = false, fresh = false } = {}) => {
    await t.ev(`localStorage.testRelease=${JSON.stringify(JSON.stringify(answer))};localStorage.testAsks=0;`);
    if (fresh) await t.ev("chrome.storage.local.remove('upd:gh')");
    if (nextDay) await t.ev("chrome.storage.local.get('upd:gh').then((g)=>chrome.storage.local.set({'upd:gh':{...g['upd:gh'],at:Date.now()-25*3600000}}))");
    await t.close(); t = await b.open(); await sleep(400);
  };

  check('Chrome says this folder copy is one', await t.ev("import(chrome.runtime.getURL('js/release-check.js')).then((m)=>m.folderCopy())"));

  await tab(null, { fresh: true });
  check('offline: asked once, no card, no error', (await asks()) === 1 && (await card()) === '' && b.errors.length === 0, await card() + b.errors.join());
  await tab({ tag: 'v99.0.0' });
  check('after a failure it still waits a day', (await asks()) === 0 && (await card()) === '');
  const sent = JSON.parse(await t.ev('localStorage.testSent'));
  check('the request carries no data of its own', sent[0] === LATEST_URL && !sent[1].body && !sent[1].headers && !sent[1].method && sent[1].credentials === 'omit', JSON.stringify(sent));

  await tab({ status: 403 }, { fresh: true });
  check('GitHub refusing is quiet', (await asks()) === 1 && (await card()) === '');
  await tab({ tag: `v${VERSION}` }, { fresh: true });
  check('same version: no card', (await card()) === '', await card());
  await tab({ tag: 'v1.0.0' }, { fresh: true });
  check('older release: no card', (await card()) === '', await card());

  await tab({ tag: 'v99.10.0' }, { fresh: true });
  const text = await card();
  check('newer: card with version, Download and the steps', /99\.10\.0/.test(text) && /Download/.test(text) && /same folder/.test(text) && /(chrome|edge):\/\/extensions/.test(text) && /Don’t press Remove/.test(text), text);
  await sleep(500); await t.shot('release-card');
  check('the card is inside the window', await t.ev("(()=>{const r=document.querySelector('#ghNote').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;})()"));
  await t.ev("window.open=(...a)=>{window.__opened=a;};[...document.querySelectorAll('#ghNote button')].find((e)=>e.textContent==='Download').click()");
  check('Download opens the release page', (await t.ev('window.__opened?.[0]')) === 'https://github.com/nxbeeeel/startdeck/releases/latest');
  await tab({ tag: 'v99.10.0' });
  check('same day: not asked again, card still shown', (await asks()) === 0 && /99\.10\.0/.test(await card()));
  await tab({ tag: 'v99.10.0' }, { nextDay: true });
  check('a day later it asks once more', (await asks()) === 1);

  await t.ev("document.querySelector('#ghNote .upd-x').click()"); await sleep(500);
  await tab({ tag: 'v99.10.0' }, { nextDay: true });
  check('dismissed: that version stays away', (await card()) === '' && (await state()).skipped === '99.10.0', await card());
  await tab({ tag: 'v99.11.0' }, { nextDay: true });
  check('dismissed: a newer one shows again', /99\.11\.0/.test(await card()), await card());
  await t.ev("[...document.querySelectorAll('#ghNote button')].find((e)=>e.textContent==='Skip this version').click()"); await sleep(500);
  check('Skip this version closes it', (await card()) === '' && (await state()).skipped === '99.11.0');
  check('not put in backups', await t.ev("import(chrome.runtime.getURL('js/backup.js')).then((m)=>m.backupText()).then((s)=>!s.includes('upd:gh'))"));

  const about = async () => {
    await t.ev("document.querySelector('#settingsBtn').click()"); await sleep(500);
    await t.ev("document.querySelector('.s-section[data-id=about]:not(.open) .s-head')?.click()"); await sleep(600);
    // Wait for the section to open. textContent, because a long hint can be tucked behind the i button.
    await t.until("document.querySelector('.s-section[data-id=about]').matches('.open')");
    return t.ev("document.querySelector('.s-section[data-id=about]').textContent");
  };
  const checkNow = async () => { await t.ev("[...document.querySelectorAll('.s-section[data-id=about] button')].find((e)=>e.textContent.trim()==='Check now').click()"); await sleep(700); return t.ev("document.querySelector('dialog.ui-pop')?.innerText || ''"); };
  await tab({ tag: `v${VERSION}` }, { fresh: true });
  const hint = await about();
  check('About no longer says Chrome updates it', /from GitHub/.test(hint) && !/(Chrome|Edge) updates/.test(hint), hint);
  // Shown on screen, not only in the page: rows that do not apply stay in the page, hidden.
  const shown = (sel, text) => t.ev(`[...document.querySelectorAll('${sel}')].some((e)=>e.textContent.includes('${text}')&&e.checkVisibility())`);
  const coffee = () => t.ev("(()=>{const a=document.querySelector('#settingsDialog a.coffee');return a.checkVisibility()&&a.querySelector('img').naturalWidth>0&&a.href==='https://buymeacoffee.com/mnabeelca1k'})()");
  check('About offers the store version', await shown('.s-section[data-id=about] .s-row', 'Automatic updates'));
  check('Settings shows the coffee button', await coffee());
  await t.ev("localStorage.testAsks=0");
  let pop = await checkNow();
  check('Check now asks even on the same day', (await asks()) === 1 && /latest version/.test(pop), pop);
  await t.ev("document.querySelector('.ui-pop .ui-ok').click();localStorage.testRelease='null'"); await sleep(300);
  pop = await checkNow();
  check('Check now offline says so', /Couldn’t check right now/.test(pop), pop);
  await t.ev("document.querySelector('.ui-pop .ui-ok').click();localStorage.testRelease=JSON.stringify({tag:'v99.11.0'})"); await sleep(300);
  pop = await checkNow();
  check('Check now shows even a skipped version', /99\.11\.0 is available/.test(pop) && /same folder/.test(pop), pop);
  check('no script errors', b.errors.length === 0, b.errors.slice(0, 3).join(' // '));
  await b.quit();

  // A store copy: the same files, plus the update_url the Chrome Web Store adds.
  storeDir = mkdtempSync(path.join(tmpdir(), 'sd-store-'));
  cpSync(root, storeDir, { recursive: true, filter: (f) => !f.endsWith('/.git') });
  const manifest = JSON.parse(readFileSync(path.join(storeDir, 'manifest.json')));
  writeFileSync(path.join(storeDir, 'manifest.json'), JSON.stringify({ ...manifest, update_url: 'https://clients2.google.com/service/update2/crx' }));
  b = await chrome(storeDir);
  t = await b.open();
  await tab({ tag: 'v99.0.0' }, { fresh: true });
  check('store copy: never asks GitHub, no card', (await asks()) === 0 && (await card()) === '' && (await state()) === null);
  const storeHint = await about();
  const own = await t.ev("navigator.userAgentData.brands.some((b)=>b.brand==='Microsoft Edge')?'Edge':'Chrome'");
  check(`store copy: About says ${own} updates it`, storeHint.includes(`${own} updates Startdeck by itself`), storeHint);
  check('the browser name follows the browser', await t.ev("import(chrome.runtime.getURL('js/browser-name.js')).then((m)=>m.browserName([{brand:'Chromium'},{brand:'Microsoft Edge'}])==='Edge'&&m.browserName([{brand:'Google Chrome'}])==='Chrome'&&m.browserName(undefined)==='Chrome')"));
  check('store copy: no store offer, coffee button still there', !(await shown('.s-section[data-id=about] .s-row', 'Automatic updates')) && await coffee());
  await checkNow();
  check('store copy: Check now uses Chrome, not GitHub', (await asks()) === 0 && (await t.ev("!!document.querySelector('dialog.ui-pop')")));
} catch (e) { check('test run', false, e.stack); }
clearTimeout(guard); await b?.quit(); if (storeDir) rmSync(storeDir, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
