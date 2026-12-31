// Top bar switches and Minimal look: hidden things stay reachable by keyboard.
// node tests/topbar.mjs [folder for pictures]
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const chrome = harness(process.argv[2]);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 99000);
const set = (patch) => `chrome.storage.local.get('state').then(({state})=>{Object.assign(state.settings,${JSON.stringify(patch)});state.settings.widgetsShown=state.settings.widgetsShown??true;return chrome.storage.local.set({state});})`;
const shown = (t, sel) => t.ev(`getComputedStyle(document.querySelector('${sel}')).display!=='none'`);
const see = (t, sel) => t.ev(`Number(getComputedStyle(document.querySelector('${sel}')).opacity)`);
let c;
try {
  c = await chrome(root);
  let t = await c.open();
  const reload = async (p) => { await t.ev(set(p)); await t.close(); t = await c.open(); };
  check('both buttons show at first, no minimal look', await shown(t, '#widgetsBtn') && await shown(t, '#nightBtn') && !(await t.ev("document.body.classList.contains('minimal')")));
  const right = await t.ev("document.querySelector('#nightBtn').getBoundingClientRect().right");
  await reload({ widgetsButton: false, nightButton: false });
  check('switched off, they are gone', !(await shown(t, '#widgetsBtn')) && !(await shown(t, '#nightBtn')));
  check('the top bar keeps its height and edge', await t.ev("document.querySelector('.topbar').getBoundingClientRect().height") >= 88 && Math.abs((await t.ev("innerWidth-26")) - right) < 2);
  await t.ev("document.querySelector('#settingsBtn').click()", true); await sleep(900);
  await t.ev("[...document.querySelectorAll('#settingsBody button')].find((b)=>/^Top bar/.test(b.innerText.trim())).click()", true); await sleep(600);
  const rows = await t.ev("[...document.querySelectorAll('#settingsBody .s-row')].filter((r)=>r.offsetParent).map((r)=>r.innerText.split('\\n')[0]).join()");
  check('what they did is in Settings, Top bar', /Show widgets/.test(rows) && /Night mode/.test(rows) && /Minimal look/.test(rows), rows);
  await t.shot('topbar-settings');
  await reload({ widgetsButton: true, nightButton: true, minimalUI: true });
  await sleep(1200);
  // A screen with nothing to point with (GitHub's test machines say so) keeps the controls in view.
  if (await t.ev("matchMedia('(hover: none)').matches")) check('with no mouse, the controls stay in view', await see(t, '.top-actions') === 1 && await see(t, '.dock-fixed') === 1);
  // Take that rule out, so the hiding itself is checked on every machine.
  await t.ev("for(const sheet of document.styleSheets)for(let i=sheet.cssRules.length-1;i>=0;i--)if(sheet.cssRules[i].media?.mediaText==='(hover: none)'&&/minimal/.test(sheet.cssRules[i].cssText))sheet.deleteRule(i)"); await sleep(3200);
  check('minimal look hides the top bar, Settings and +', await see(t, '.top-actions') === 0 && await see(t, '#profiles') === 0 && await see(t, '.dock-fixed') === 0);
  await t.shot('minimal');
  await t.ev("document.querySelector('#nightBtn').focus({focusVisible:true})"); await sleep(500);
  check('reached by keyboard, they show', await see(t, '.top-actions') === 1 && await see(t, '#profiles') === 1);
  await t.ev("document.querySelector('#settingsBtn').focus({focusVisible:true})"); await sleep(500);
  check('Settings shows when focused', await see(t, '.dock-fixed') === 1);
  check('no script errors', c.errors.length === 0, c.errors.slice(0, 2).join(' // '));
} finally {
  clearTimeout(guard);
  await c?.quit();
}
process.exit(bad ? 1 : 0);
