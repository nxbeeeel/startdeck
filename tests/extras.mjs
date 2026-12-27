// Prayer times, daily wallpaper, countdown and own quotes, in a clean, separate Chrome.
//   node tests/extras.mjs [folder for pictures]
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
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

const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 520000);
let b;
try {
  b = await chrome(root);
  let t = await b.open();
  const reload = async (list) => { await t.ev(widgets(list)); await t.close(); t = await b.open(); };

  /* ---------- prayer times ---------- */
  const saved = (id) => t.ev(`chrome.storage.local.get('state').then(({state})=>state.profiles.find((p)=>p.id===state.activeProfile).widgets.find((w)=>w.id===${JSON.stringify(id)}).data)`);
  const noTimes = (id) => t.ev(`(()=>{const e=document.querySelector('.widget[data-id="${id}"]');return !!e.querySelector('.pt-empty') && !e.querySelector('.pt-big, .pt-cols, .pt-rows, .pt-ticks') && !/\\d:\\d\\d/.test(e.innerText);})()`);
  const form = () => t.ev("({pressed:document.querySelectorAll('.pt-form [aria-pressed=true]').length,row:document.querySelector('.pt-select span').textContent,off:document.querySelector('.pt-form .primary').disabled,hint:document.querySelector('.pt-missing').textContent})");
  const openSetup = async (id, label) => { await t.ev(clickIn(`.widget[data-id="${id}"] button`, label), true); await sleep(700); };

  // As 1.3.0 left a widget that was added but never set up: its own values, no place.
  await reload([W('p1', 'prayer', { method: 'MuslimWorldLeague', madhab: 'shafi', adj: {} }, '4x2')]);
  check('asks for a city first', /Choose your city/.test(await t.ev(textOf('p1'))) && await noTimes('p1'), await t.ev(textOf('p1')));
  await openSetup('p1', 'Choose your city');
  let f = await form();
  check('setup: nothing is chosen beforehand, Save is off', f.pressed === 0 && f.row === 'Choose a method' && f.off && /a city, a calculation method and an Asr school/.test(f.hint), JSON.stringify(f));
  check('setup: method list, two Asr choices, five steppers', (await t.ev("[document.querySelectorAll('.pt-methods button').length === 13, document.querySelectorAll('.pt-seg:not(.pt-even) button').length, document.querySelectorAll('.pt-step').length].join()")) === 'true,2,5');
  check('setup: says By the maker of Deen.in', /By the maker of Deen\.in/.test(await t.ev("document.querySelector('.pt-form').innerText")));
  await t.shot('prayer-setup-empty');

  // A place alone, or with only one of the two choices, shows no times.
  for (const [name, data] of [['a place only', { place: EDI, adj: {} }], ['no Asr school', { place: EDI, method: 'Egyptian', adj: {} }], ['no method', { place: EDI, madhab: 'hanafi', adj: {} }]]) {
    await reload([W('p1', 'prayer', data, '4x2')]);
    check(`no times with ${name}`, await noTimes('p1') && /Finish setup/.test(await t.ev(textOf('p1'))), await t.ev(textOf('p1')));
  }
  await openSetup('p1', 'Finish setup');
  f = await form();
  check('setup: keeps the one choice made and waits for the other', f.pressed === 1 && f.off && f.hint === 'To save, choose a calculation method.', JSON.stringify(f));
  await t.ev("document.querySelector('.pt-select').click()"); await sleep(300);
  await t.ev(clickIn('.pt-methods button', 'Egyptian'));
  await t.ev("document.querySelectorAll('.pt-step button')[1].click()");
  f = await form();
  check('method, Asr and minutes can be chosen', !f.off && f.row === 'Egyptian' && f.hint === '' && (await t.ev("[document.querySelector('.pt-methods').hidden, document.querySelector('.pt-step output').textContent].join()")) === 'true,+1', JSON.stringify(f));
  await t.shot('prayer-settings');
  await t.ev("document.querySelector('.pt-form .primary').click()"); await sleep(700);
  const kept = await saved('p1');
  check('saving stores the choices and shows times', kept.method === 'Egyptian' && kept.madhab === 'hanafi' && /Maghrib/.test(await t.ev(textOf('p1'))), JSON.stringify(kept));

  // A widget just added from the gallery has no method or school in it.
  await reload([]);
  await t.ev("import(chrome.runtime.getURL('js/prayer-widget.js')).then((m)=>{window.__new=m.prayerWidgets.prayer.create()})");
  check('a new widget starts with no method or Asr school', (await t.ev('JSON.stringify(window.__new)')) === '{"adj":{}}');

  // Set up in 1.3.0: the saved choices are used and shown as chosen.
  const old = { place: EDI, method: 'Karachi', madhab: 'hanafi', adj: { asr: 3 } };
  await reload([W('p1', 'prayer', old, '4x4')]);
  check('1.3.0 setup: times show with the saved choices', /Karachi \(South Asia\), Hanafi Asr/.test(await t.ev(textOf('p1'))), await t.ev(textOf('p1')));
  await t.ev("document.querySelector('.widget[data-id=\"p1\"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:700,clientY:200}))"); await sleep(400);
  await t.ev("[...document.querySelectorAll('button,[role=menuitem]')].find((x)=>x.textContent.trim()==='Settings' && x.offsetParent && !x.closest('#settingsDialog,#dock'))?.click()"); await sleep(700);
  f = await form();
  check('1.3.0 setup: Settings shows them chosen', f.pressed === 2 && f.row === 'Karachi (South Asia)' && !f.off, JSON.stringify(f));
  await t.ev("document.querySelector('.pt-form .primary').click()"); await sleep(600);
  check('1.3.0 setup: saving again changes nothing', isDeepStrictEqual(await saved('p1'), old), JSON.stringify(await saved('p1')));

  // Saved with a method that is now hidden: no times, a plain reason, and nothing changed until chosen.
  const gone = { place: EDI, method: 'Dubai', madhab: 'hanafi', adj: { asr: 2 } };
  await reload([W('p1', 'prayer', gone, '4x2')]);
  check('hidden method: no times, says why, asks again', await noTimes('p1') && /Dubai is no longer offered: its values are not confirmed\./.test(await t.ev(textOf('p1'))) && /Choose again/.test(await t.ev(textOf('p1'))), await t.ev(textOf('p1')));
  await openSetup('p1', 'Choose again');
  f = await form();
  check('hidden method: setup chooses nothing in its place', f.pressed === 1 && f.row === 'Choose a method' && f.off && /Dubai is no longer offered/.test(await t.ev("document.querySelector('.pt-form .pt-gone').innerText")), JSON.stringify(f));
  await t.shot('prayer-hidden-setup');
  await t.ev(clickIn('.pt-form button', 'Cancel')); await sleep(500);
  check('hidden method: Cancel leaves the saved data alone', isDeepStrictEqual(await saved('p1'), gone) && await noTimes('p1'), JSON.stringify(await saved('p1')));
  await openSetup('p1', 'Choose again');
  await t.ev("document.querySelector('.pt-select').click()"); await sleep(300);
  await t.ev(clickIn('.pt-methods button', 'Muslim World League'));
  await t.ev("document.querySelector('.pt-form .primary').click()"); await sleep(700);
  check('hidden method: after choosing, times show and the rest is kept', isDeepStrictEqual(await saved('p1'), { ...gone, method: 'MuslimWorldLeague' }) && /Maghrib/.test(await t.ev(textOf('p1'))), JSON.stringify(await saved('p1')));
  const longGone = { ...gone, method: 'Kementerian' };
  await reload([W('h1', 'prayer', longGone, '2x2'), W('h2', 'prayer', longGone, '4x2', 0.2), W('h3', 'prayer', longGone, '2x4', 0, 0.3), W('h4', 'prayer', longGone, '4x4', 0.55)]);
  const tight = "JSON.stringify([...document.querySelectorAll('.type-prayer .pt')].filter((c)=>c.scrollHeight>c.clientHeight+1||c.scrollWidth>c.clientWidth+1||[...c.querySelectorAll('.pt-gone,.pt-choose')].some((e)=>e.getBoundingClientRect().bottom>c.getBoundingClientRect().bottom+1)).map((c)=>[c.className,c.scrollHeight,c.clientHeight]))";
  for (const size of [[1440, 900], [1100, 650]]) {
    await t.size(...size); await sleep(900);
    check(`hidden method cards at ${size.join('x')}: nothing spills`, (await t.ev(tight)) === '[]', await t.ev(tight));
  }
  await t.shot('prayer-hidden');
  await t.size(1440, 900); await sleep(600);

  await reload([W('p1', 'prayer', pray(EDI), '4x2'), W('p2', 'prayer', pray(KOC, { madhab: 'hanafi' }), '4x4', 0.45), W('p3', 'prayer', pray(KOC), '2x2', 0, 0.4), W('p4', 'prayer', pray(EDI), '2x4', 0.2, 0.3)]);
  const wide = await t.ev(textOf('p1'));
  check('wide: city, countdown and the five prayers', /Edinburgh/.test(wide) && /in \d/.test(wide) && /Fajr[\s\S]*Dhuhr[\s\S]*Asr[\s\S]*Maghrib[\s\S]*Isha/.test(wide), wide);
  const large = await t.ev(textOf('p2'));
  check('large: Sunrise, method, Hanafi', /Sunrise/.test(large) && /Muslim World League, Hanafi Asr/.test(large), large);
  check('small: next prayer and countdown', /in \d/.test(await t.ev(textOf('p3'))) && /Kochi/.test(await t.ev(textOf('p3'))), await t.ev(textOf('p3')));
  check('every size says By the maker of Deen.in', await t.ev("[...document.querySelectorAll('.type-prayer .pt')].length === 4 && [...document.querySelectorAll('.type-prayer .pt')].every((e)=>e.innerText.includes('By the maker of Deen.in'))"));
  const spill = "JSON.stringify([...document.querySelectorAll('.type-prayer .pt')].filter((e)=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map((e)=>[e.className,e.scrollHeight,e.clientHeight,e.scrollWidth,e.clientWidth]))";
  check('nothing spills out of any size', (await t.ev(spill)) === '[]', await t.ev(spill));
  // The note and the title are never cut off or pushed outside the card, filled or empty, big or small screen.
  const cut = "JSON.stringify([...document.querySelectorAll('.type-prayer .pt')].flatMap((c)=>{const box=c.getBoundingClientRect();return [...c.querySelectorAll('.pt-from, .pt-title, .pt-choose')].filter((e)=>{const r=e.getBoundingClientRect();return e.scrollWidth>e.clientWidth+1||r.right>box.right+1||r.bottom>box.bottom+1;}).map((e)=>c.className+' '+e.textContent);}))";
  check('title and note are whole at every size', (await t.ev(cut)) === '[]', await t.ev(cut));
  await sleep(600); await t.shot('prayer');
  await t.size(1100, 650); await sleep(900);
  check('small screen: nothing spills or is cut', (await t.ev(spill)) === '[]' && (await t.ev(cut)) === '[]', await t.ev(spill) + await t.ev(cut));
  await reload([W('e1', 'prayer', { adj: {} }, '2x2'), W('e2', 'prayer', { adj: {} }, '4x2', 0.2), W('e3', 'prayer', { place: EDI, adj: {} }, '2x4', 0, 0.3), W('e4', 'prayer', { adj: {} }, '4x4', 0.55)]);
  for (const size of [[1440, 900], [1100, 650]]) {
    await t.size(...size); await sleep(900);
    check(`empty cards at ${size.join('x')}: nothing spills or is cut`, (await t.ev(spill)) === '[]' && (await t.ev(cut)) === '[]', await t.ev(spill) + await t.ev(cut));
  }
  await t.shot('prayer-empty');
  await reload([W('p1', 'prayer', pray({ name: 'Tromsø', lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' }), '2x2'), W('p2', 'prayer', pray(EDI), '4x2', 0.2)]);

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

  /* ---------- prayer: the estimate sign explained, and the rule named ---------- */
  await reload([W('e1', 'prayer', pray(EDI), '2x2'), W('e2', 'prayer', pray(EDI), '4x2', 0.3)]);
  await t.close(); t = await b.open(Date.parse('2026-06-21T21:30:00Z')); await sleep(600);
  const est = await t.ev("JSON.stringify([...document.querySelectorAll('.type-prayer .pt')].map((p)=>[!!p.querySelector('.pt-est'),p.scrollHeight<=p.clientHeight+1&&p.scrollWidth<=p.clientWidth+1,[...p.children].every((c)=>c.getBoundingClientRect().bottom<=p.getBoundingClientRect().bottom+1)]))");
  check('prayer: small and wide say what the estimate sign means, nothing spills', est === '[[true,true,true],[true,true,true]]', est);
  await t.shot('prayer-estimated');

  /* ---------- the screen on Dark desk ---------- */
  const desk = async (wall, style, words = '') => {
    await t.ev(`chrome.storage.local.get('state').then(({state})=>{for(const p of state.profiles){p.wallpaper='${wall}';p.widgets=[];delete p.daily;}state.settings.deskScreen=${JSON.stringify(style)};state.settings.deskWords=${JSON.stringify(words)};return chrome.storage.local.set({state});})`);
    await t.close(); t = await b.open(); await sleep(1200);
  };
  const screen = () => t.ev("(()=>{const c=document.querySelector('#deskScreen');return {on:c.classList.contains('ready'),word:c.dataset.word||'',running:c.dataset.running||''}})()");
  await t.ev("chrome.storage.local.get('state').then(({state})=>{delete state.settings.deskScreen;for(const p of state.profiles)p.wallpaper='desk';return chrome.storage.local.set({state});})");
  await t.close(); t = await b.open(); await sleep(1200);
  check('desk screen: Slab is the style you start with', await t.ev("import(chrome.runtime.getURL('js/store.js')).then(()=>document.querySelector('#deskSpill').classList.contains('ready'))"));
  await desk('desk', 'dots');
  const atStart = await screen();
  check('desk screen: on over Dark desk, with the usual words', atStart.on && atStart.running === 'true' && ['PLAN', 'FOCUS', 'BUILD', 'REVIEW', 'SHIP IT'].includes(atStart.word), JSON.stringify(atStart));
  const lined = () => t.ev("(()=>{const r=document.querySelector('#deskScreen').getBoundingClientRect(),k=Math.max(innerWidth/2560,innerHeight/1440);return Math.abs(r.left-((innerWidth-2560*k)/2+990*k))<1.5&&Math.abs(r.top-((innerHeight-1440*k)*.42+600*k))<1.5&&Math.abs(r.width-610*k)<1.5})()");
  for (const [w, h] of [[1440, 900], [900, 1100], [2200, 900]]) { await t.size(w, h); await sleep(600); check(`desk screen: lined up with the monitor at ${w}x${h}`, await lined()); }
  await t.ev("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))");
  const before = await t.ev("document.querySelector('#deskScreen').toDataURL()"); await sleep(600);
  check('desk screen: stands still while the tab is hidden', before === await t.ev("document.querySelector('#deskScreen').toDataURL()"));
  await desk('desk', 'dots');
  await t.stillPlease(); await sleep(500);
  const still = await t.ev("document.querySelector('#deskScreen').toDataURL()"); await sleep(600);
  check('desk screen: a still picture under reduced motion', (await screen()).on && still === await t.ev("document.querySelector('#deskScreen').toDataURL()"));
  await desk('quiet', 'dots');
  check('desk screen: not on other wallpapers', !(await screen()).on);
  await desk('desk', 'off');
  check('desk screen: Off turns it off', !(await screen()).on);
  for (const style of ['slab', 'dots', 'relief', 'instrument', 'monument', 'glass', 'card', 'terminal', 'flip', 'neon']) {
    await desk('desk', style, 'my own words that are far too long, two');
    await sleep(2200);
    const drawn = await screen();
    check(`desk screen: ${style} shows own words, cut to fit`, drawn.on && ["MY OWN WORDS", "TWO"].includes(drawn.word), JSON.stringify(drawn));
    await t.shot('desk-' + style);
  }
  check('desk screen: words are trimmed, capped and never empty', await t.ev("import(chrome.runtime.getURL('js/desk-screen.js')).then((m)=>m.screenWords(' a ,, <b>x</b> ,abcdefghijklmnop').join('|')==='A|<B>X</B>|ABCDEFGHIJKL'&&m.screenWords(' , ').length===5)"));
  check('desk screen: style and words are in backups', await t.ev("import(chrome.runtime.getURL('js/backup.js')).then((m)=>m.backupText()).then((s)=>{const x=JSON.parse(s).state.settings;return x.deskScreen==='neon'&&x.deskWords.includes('two')})"));
  await t.ev("document.querySelector('#settingsBtn').click()"); await sleep(600);
  await t.ev("document.querySelector('.s-section[data-id=wallpaper]:not(.open) .s-head')?.click()"); await sleep(700);
  await t.ev("(()=>{const i=document.querySelector('.desk-words');i.value=' study , rest ';i.dispatchEvent(new Event('change'));const s=document.querySelector('.desk-style');s.value='card';s.dispatchEvent(new Event('change'));})()"); await sleep(900);
  check('desk screen: chosen in Settings, Wallpaper', await t.ev("chrome.storage.local.get('state').then(({state})=>state.settings.deskScreen==='card'&&state.settings.deskWords==='STUDY, REST')"));
  await t.ev("document.querySelector('.desk-style').scrollIntoView({block:'center'})"); await sleep(500); await t.shot('desk-settings');

  check('no script errors', b.errors.length === 0, b.errors.slice(0, 3).join(' // '));
} catch (e) { check('test run', false, e.stack); }
clearTimeout(guard); await b?.quit(); process.exit(bad ? 1 : 0);
