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

const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 280000);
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

  /* ---------- daily wallpaper ---------- */
  const st = () => t.ev("chrome.storage.local.get('state').then(({state})=>{const p=state.profiles.find((x)=>x.id===state.activeProfile);return {w:p.wallpaper,daily:p.daily||null,h24:state.settings.clock24,saved:p.wallClocks||{}};})");
  const openWall = async () => { await t.ev("document.querySelector('#settingsBtn').click()"); await sleep(500); await t.ev("document.querySelector('.s-section[data-id=wallpaper]:not(.open) .s-head')?.click()"); await sleep(700); };
  const tile = async (id) => { await t.ev(`document.querySelector('.wall-item[data-id="${id}"]').click()`); await sleep(1600); };
  await openWall();
  check('daily wallpaper is off until turned on', (await t.ev("document.querySelector('.daily-toggle').checked")) === false && !(await st()).daily);
  await t.ev("document.querySelector('.daily-toggle').click()"); await sleep(400);
  let s0 = await st();
  check('turning it on ticks only the picture on screen', s0.daily.on && s0.daily.ids.join() === s0.w && (await t.ev("document.querySelectorAll('.wall-item[aria-checked=true]').length")) === 1, JSON.stringify(s0.daily));
  await tile(s0.w);
  check('the last ticked picture stays ticked', (await st()).daily.ids.length === 1);
  await tile('city');
  s0 = await st();
  check('ticking adds to the rotation and keeps today', s0.daily.ids.includes('city') && s0.w !== 'city', JSON.stringify(s0));
  // Give each picture its own clock, then move to the next day.
  const first = s0.w;
  await t.ev(`chrome.storage.local.get('state').then(({state})=>{const p=state.profiles.find((x)=>x.id===state.activeProfile);p.wallClocks={...p.wallClocks,[p.wallpaper]:{...p.wallClocks?.[p.wallpaper],top:9,clock24:false},city:{top:21,clock24:true}};state.settings.clock24=false;p.daily.day='2000-01-01';return chrome.storage.local.set({state});})`);
  await t.close(); t = await b.open(); await sleep(800);
  const s1 = await st();
  check('a new day shows the next one, with its own clock', s1.w === 'city' && s1.saved.city.top === 21 && s1.h24 === true, JSON.stringify(s1));
  check('the picture before keeps its clock', s1.saved[first].top === 9 && s1.saved[first].clock24 === false, JSON.stringify(s1.saved));
  check('the picture really is on screen', /wallpaper-city/.test(await t.ev("document.querySelector('#wallBg').src")));
  await openWall(); await tile('city');
  const s2 = await st();
  check('unticking today’s picture moves on at once', s2.w === first && s2.daily.ids.join() === first && s2.h24 === false && s2.saved.city.top === 21, JSON.stringify(s2));
  // Your own photo can be added and joins the rotation.
  await t.ev(`new Promise((done)=>{const c=new OffscreenCanvas(320,200),g=c.getContext('2d');g.fillStyle='#345';g.fillRect(0,0,320,200);c.convertToBlob().then((blob)=>{const i=document.querySelector('#wallFile'),dt=new DataTransfer();dt.items.add(new File([blob],'My beach.png',{type:'image/png'}));i.files=dt.files;i.dispatchEvent(new Event('change'));setTimeout(done,2200);});})`);
  const s3 = await st();
  check('your own photo joins the rotation and shows', /^wp_/.test(s3.w) && s3.daily.ids.includes(s3.w) && s3.daily.ids.length === 2, JSON.stringify(s3.daily));
  await t.shot('daily-settings');
  await t.ev("document.querySelector('.daily-toggle').click()"); await sleep(500);
  const s4 = await st();
  check('turning it off keeps the picture and remembers the ticks', !s4.daily.on && s4.w === s3.w && s4.daily.ids.length === 2, JSON.stringify(s4));

  // A tab left open past midnight.
  const late = new Date(); late.setHours(23, 59, 55, 0);
  await t.ev(`chrome.storage.local.get('state').then(({state})=>{const p=state.profiles.find((x)=>x.id===state.activeProfile);const n=new Date(${+late});p.wallpaper='builtin';p.daily={on:true,ids:['builtin','concrete'],day:n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0')};p.wallClocks.concrete={top:17};return chrome.storage.local.set({state});})`);
  await t.close(); t = await b.open(+late);
  await sleep(6000);
  const s5 = await st();
  check('past midnight an open tab moves on by itself', s5.w === 'concrete' && s5.saved.concrete.top === 17 && s5.saved.builtin.top === 9, JSON.stringify(s5));
  await t.ev("chrome.storage.local.get('state').then(({state})=>{for(const p of state.profiles)delete p.daily;return chrome.storage.local.set({state});})");

  /* ---------- countdown ---------- */
  const iso = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const cd = (title, days, over = {}) => ({ title, date: iso(days), time: '', from: Date.now() - 20 * 86400000, ...over });
  await reload([W('c0', 'countdown', { title: '', date: '', time: '' }, '2x2')]);
  check('countdown: asks for a date first', /Count the days to anything[\s\S]*Set a date/.test(await t.ev(textOf('c0'))), await t.ev(textOf('c0')));
  await t.ev(clickIn('.widget[data-id="c0"] button', 'Set a date'), true); await sleep(600);
  check('countdown: Save waits for a date', await t.ev("document.querySelector('.pt-form .primary').disabled"));
  await t.ev(`{const [n,d]=document.querySelectorAll('.pt-form input');n.value='Holiday in Kochi';d.value='${iso(12)}';d.dispatchEvent(new Event('input'));document.querySelector('.pt-form .primary').click()}`); await sleep(600);
  check('countdown: saved and counting', /Holiday in Kochi[\s\S]*12[\s\S]*days to go/.test(await t.ev(textOf('c0'))), await t.ev(textOf('c0')));
  await reload([W('c1', 'countdown', cd('Exam', 1), '2x2'), W('c2', 'countdown', cd('A very long name for a countdown that goes on and on and on for ever', 1234), '4x2', 0.2), W('c3', 'countdown', cd('Moved house', -400), '4x4', 0.55), W('c4', 'countdown', cd('Birthday', 0), '2x4', 0, 0.3), W('c5', 'countdown', cd('Flight', 0, { time: '23:59' }), '4x2', 0.2, 0.4)]);
  check('countdown: tomorrow is 1 day', /1\s+day to go/.test(await t.ev(textOf('c1'))), await t.ev(textOf('c1')));
  check('countdown: a past date counts since', /400\s+days ago[\s\S]*57 weeks and 1 day/.test(await t.ev(textOf('c3'))), await t.ev(textOf('c3')));
  check('countdown: the day itself', /Today/.test(await t.ev(textOf('c4'))));
  check('countdown: hours left when a time is set', /to go/.test(await t.ev(textOf('c5'))) && !/days/.test(await t.ev(textOf('c5'))), await t.ev(textOf('c5')));
  const cdSpill = "JSON.stringify([...document.querySelectorAll('.cd')].filter((e)=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map((e)=>[e.className,e.scrollHeight,e.clientHeight,e.scrollWidth,e.clientWidth]))";
  check('countdown: nothing spills out', (await t.ev(cdSpill)) === '[]', await t.ev(cdSpill));
  check('countdown: kept in backups', await t.ev("import(chrome.runtime.getURL('js/backup.js')).then((m)=>m.backupText()).then((s)=>s.includes('Moved house'))"));
  await sleep(500); await t.shot('countdown');

  /* ---------- own quotes ---------- */
  await reload([W('q0', 'quotes', { quotes: [], every: 'day' }, '4x2')]);
  check('quotes: none come with it', /Write your own[\s\S]*Add a quote/.test(await t.ev(textOf('q0'))), await t.ev(textOf('q0')));
  await t.ev(clickIn('.widget[data-id="q0"] button', 'Add a quote'), true); await sleep(600);
  await t.ev("document.querySelector('.qt-input').value = 'First line of mine\\n\\n  Second   line of mine \\n'; document.querySelector('.pt-form .primary').click()"); await sleep(800);
  const stored = () => t.ev("chrome.storage.local.get('state').then(({state})=>state.profiles.find((p)=>p.id===state.activeProfile).widgets.find((w)=>w.id==='q0').data)");
  check('quotes: one per line, blank lines left out', (await stored()).quotes.join('|') === 'First line of mine|Second line of mine', JSON.stringify(await stored()));
  const one = await t.ev("document.querySelector('.widget[data-id=q0] .qt-text').textContent");
  await t.ev("document.querySelector('.widget[data-id=q0] .qt-next').click()"); await sleep(300);
  const two = await t.ev("document.querySelector('.widget[data-id=q0] .qt-text').textContent");
  check('quotes: Next shows the other one', one !== two && /of mine/.test(two), one + ' / ' + two);
  await t.close(); t = await b.open();
  check('quotes: the same one for the whole day', (await t.ev("document.querySelector('.widget[data-id=q0] .qt-text').textContent")) === one);
  await reload([W('q0', 'quotes', { quotes: ['Alpha', 'Beta', 'Gamma'], every: 'tab' }, '4x2')]);
  const seen = [await t.ev("document.querySelector('.qt-text').textContent")];
  await t.close(); t = await b.open(); seen.push(await t.ev("document.querySelector('.qt-text').textContent"));
  check('quotes: a different one on each new tab', seen[0] !== seen[1], seen.join());
  const long = 'This is a very long line of my own that keeps going to see that it gets smaller and then is cut neatly. '.repeat(4).trim();
  await reload([W('q1', 'quotes', { quotes: [long], every: 'day' }, '2x2'), W('q2', 'quotes', { quotes: ['Keep going.'], every: 'day' }, '4x2', 0.2), W('q3', 'quotes', { quotes: [long], every: 'day' }, '4x4', 0.55), W('q4', 'quotes', { quotes: ['Averylongwordwithoutanyspaceatallthatcannotwrapnormally'], every: 'day' }, '2x4', 0, 0.3)]);
  await sleep(500);
  const qtSpill = "JSON.stringify([...document.querySelectorAll('.qt')].filter((e)=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1||e.querySelector('.qt-text').offsetHeight>e.querySelector('.qt-box').clientHeight+1||e.querySelector('.qt-text').scrollWidth>e.querySelector('.qt-text').clientWidth+1).map((e)=>[e.className,e.querySelector('.qt-text').offsetHeight,e.querySelector('.qt-box').clientHeight]))";
  check('quotes: long text stays inside', (await t.ev(qtSpill)) === '[]', await t.ev(qtSpill));
  check('quotes: kept in backups', await t.ev("import(chrome.runtime.getURL('js/backup.js')).then((m)=>m.backupText()).then((s)=>s.includes('Keep going.'))"));
  await t.shot('quotes');

  /* ---------- start over ---------- */
  await reload([W('q0', 'quotes', { quotes: ['Alpha', 'Beta'], every: 'tab' }, '4x2')]);
  const turns = () => t.ev("Object.keys(localStorage).filter((k)=>k.startsWith('quoteTurn:')).length");
  check('start over: a quote turn is saved first', (await turns()) > 0);
  await t.ev(`(async()=>{const wait=()=>new Promise((r)=>setTimeout(r,600));document.querySelector('#settingsBtn').click();await wait();const reset=()=>[...document.querySelectorAll('#settingsBody button')].find((e)=>e.textContent.trim()==='Reset everything');if(!reset()){[...document.querySelectorAll('#settingsDialog label, #settingsDialog button')].find((e)=>/Advanced/.test(e.textContent))?.click();await wait();}reset().click();await wait();[...document.querySelectorAll('button')].filter((e)=>e.textContent.trim()==='Reset everything').pop().click();})()`, true).catch(() => {});
  await sleep(3000);
  await t.close(); t = await b.open();
  check('start over: quote turns are cleared', (await turns()) === 0);

  check('no script errors', b.errors.length === 0, b.errors.slice(0, 3).join(' // '));
} catch (e) { check('test run', false, e.stack); }
clearTimeout(guard); await b?.quit(); process.exit(bad ? 1 : 0);
