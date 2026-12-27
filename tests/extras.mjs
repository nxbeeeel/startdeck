// Prayer times, daily wallpaper, countdown and own quotes, in a clean, separate Chrome.
//   node tests/extras.mjs [folder for pictures]
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..'), shots = process.argv[2];
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const chrome = harness(shots);
const widgets = (list) => `chrome.storage.local.get('state').then(({state})=>{for(const p of state.profiles)p.widgets=${JSON.stringify(list)};state.settings.widgetsShown=true;return chrome.storage.local.set({state});})`;
const W = (id, type, data, size, gx = 0, gy = 0) => ({ id, type, size, sz: 2, x: 0.02 + gx, y: 0.1 + gy, gx: 0, gy: 0, data });
const textOf = (id) => `(document.querySelector('.widget[data-id="${id}"]')?.innerText || '')`;
const clickIn = (sel, t) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((e)=>e.textContent.trim().startsWith(${JSON.stringify(t)}))?.click()`;
const EDI = { name: 'Edinburgh', lat: 55.9533, lon: -3.1883, tz: 'Europe/London' };
const KOC = { name: 'Kochi', lat: 9.9312, lon: 76.2673, tz: 'Asia/Kolkata' };
const pray = (place, over = {}) => ({ place, method: 'MuslimWorldLeague', madhab: 'shafi', adj: {}, ...over });

const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 180000);
let b;
try {
  b = await chrome(root);
  let t = await b.open();
  const reload = async (list) => { await t.ev(widgets(list)); await t.close(); t = await b.open(); };

  /* ---------- prayer times ---------- */
  await reload([W('p1', 'prayer', { method: 'MuslimWorldLeague', madhab: 'shafi', adj: {} }, '4x2')]);
  check('asks for a city first', /Choose your city/.test(await t.ev(textOf('p1'))), await t.ev(textOf('p1')));
  await t.ev(clickIn('.widget[data-id="p1"] button', 'Choose your city'), true); await sleep(700);
  check('the form has method, madhab and five steppers, Save waits for a place', (await t.ev("[document.querySelectorAll('.pt-methods button').length > 20, document.querySelectorAll('.pt-seg button').length, document.querySelectorAll('.pt-step').length, document.querySelector('.pt-form .primary').disabled].join()")) === 'true,2,5,true');
  await t.ev("document.querySelector('.pt-select').click()"); await sleep(300);
  await t.ev(clickIn('.pt-methods button', 'Egyptian'));
  await t.ev("document.querySelectorAll('.pt-step button')[1].click()");
  await t.ev("document.querySelectorAll('.pt-seg button')[1].click()");
  check('method, Asr and minutes can be changed', (await t.ev("[document.querySelector('.pt-select span').textContent, document.querySelector('.pt-methods').hidden, document.querySelector('.pt-step output').textContent, document.querySelectorAll('.pt-seg button')[1].getAttribute('aria-pressed')].join()")) === 'Egyptian,true,+1,true');
  await t.shot('prayer-settings');
  await reload([W('p1', 'prayer', pray(EDI), '4x2'), W('p2', 'prayer', pray(KOC, { madhab: 'hanafi' }), '4x4', 0.45), W('p3', 'prayer', pray(KOC), '2x2', 0, 0.4), W('p4', 'prayer', pray(EDI), '2x4', 0.2, 0.3)]);
  const wide = await t.ev(textOf('p1'));
  check('wide: city, countdown and the five prayers', /Edinburgh/.test(wide) && /in \d/.test(wide) && /Fajr[\s\S]*Dhuhr[\s\S]*Asr[\s\S]*Maghrib[\s\S]*Isha/.test(wide), wide);
  const large = await t.ev(textOf('p2'));
  check('large: Sunrise, method, Hanafi', /Sunrise/.test(large) && /Muslim World League, Hanafi Asr/.test(large), large);
  check('small: next prayer and countdown', /in \d/.test(await t.ev(textOf('p3'))) && /Kochi/.test(await t.ev(textOf('p3'))), await t.ev(textOf('p3')));
  check('every size says From deen.in', await t.ev("[...document.querySelectorAll('.type-prayer .pt')].length === 4 && [...document.querySelectorAll('.type-prayer .pt')].every((e)=>e.innerText.includes('From deen.in'))"));
  const spill = "JSON.stringify([...document.querySelectorAll('.type-prayer .pt')].filter((e)=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map((e)=>[e.className,e.scrollHeight,e.clientHeight,e.scrollWidth,e.clientWidth]))";
  check('nothing spills out of any size', (await t.ev(spill)) === '[]', await t.ev(spill));
  await sleep(600); await t.shot('prayer');

  check('no script errors', b.errors.length === 0, b.errors.slice(0, 3).join(' // '));
} catch (e) { check('test run', false, e.stack); }
clearTimeout(guard); await b?.quit(); process.exit(bad ? 1 : 0);
