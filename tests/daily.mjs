// 1.4: a to-do from the search bar, forgiving app search, the Habits widget and typed jamaat times.
//   node tests/daily.mjs [folder for pictures]
import './node-shim.mjs';
import path from 'node:path';
import { score, typoScore } from '../js/search.js';
import { streak, week, toggleDay, dayKey } from '../js/habit-widget.js';
import { jamaatFor, timesFor } from '../js/prayer-widget.js';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..'), shots = process.argv[2];
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };

/* ---------- spelling ---------- */
const app = (name, host = name.toLowerCase().replace(/ /g, '')) => ({ name, url: `https://${host}.com/` });
const apps = ['Netflix', 'YouTube', 'Gmail', 'Prime Video', 'WhatsApp', 'Spotify', 'Maps', 'Cars'].map((n) => app(n));
const found = (q) => apps.map((a) => [a.name, score(a, q)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).map((x) => x[0]);
for (const [q, want] of [['netfilx', 'Netflix'], ['youtbe', 'YouTube'], ['gmial', 'Gmail'], ['spotfy', 'Spotify'], ['whatsap', 'WhatsApp'], ['primevideo', 'Prime Video'], ['primm', 'Prime Video'], ['wahtsapp', 'WhatsApp']]) check(`"${q}" finds ${want}`, found(q)[0] === want, found(q).join());
check('short words are never guessed', !typoScore('Maps', 'mpa') && !typoScore('Cars', 'cat'));
check('unrelated words find nothing', !found('weather tomorrow').length && !found('recipes').length, found('recipes').join());
check('exact, then prefix, stay above a guess', score(app('Maps'), 'maps') === 100 && score(app('Mapsy'), 'maps') > score(app('Mops'), 'maps') && score(app('Mops'), 'maps') < 30);
/* ---------- habits ---------- */
const now = new Date(2026, 2, 30, 9); // the morning after the UK clocks change
const d = (n) => dayKey(new Date(2026, 2, 30 - n, 12));
check('seven days, ending today', week(now).length === 7 && dayKey(week(now)[6]) === '2026-03-30' && dayKey(week(now)[0]) === '2026-03-24');
check('today not ticked yet keeps the run', streak([d(1), d(2)], now) === 2);
check('today ticked adds to it', streak([d(0), d(1), d(2)], now) === 3);
check('a gap ends it', streak([d(0), d(2), d(3)], now) === 1 && streak([d(2)], now) === 0);
const h = { days: [] };
toggleDay(h, d(0)); toggleDay(h, d(1)); toggleDay(h, d(0));
check('ticking twice takes the tick back', h.days.join() === d(1));

/* ---------- jamaat ---------- */
const jam = { jamaat: { fajr: '06:30', dhuhr: '13:15', jumuah: '13:30', asr: 'soon' } };
const thu = new Date(2026, 11, 24, 12), fri = new Date(2026, 11, 25, 12);
check('shows what was typed', jamaatFor(jam, 'fajr', thu) === '06:30' && jamaatFor(jam, 'dhuhr', thu) === '13:15');
check('on Friday Dhuhr shows Jumu’ah', jamaatFor(jam, 'dhuhr', fri) === '13:30');
check('nothing is filled in', jamaatFor(jam, 'maghrib', thu) === '' && jamaatFor(jam, 'asr', thu) === '' && jamaatFor({}, 'fajr', thu) === '' && jamaatFor({ jamaat: { dhuhr: '13:15' } }, 'dhuhr', fri) === '');
const place = { name: 'Kochi', lat: 9.9312, lon: 76.2673, tz: 'Asia/Kolkata' };
const base = { place, method: 'Karachi', madhab: 'shafi', adj: {} };
check('jamaat times change no calculated time', JSON.stringify(timesFor(base, thu)) === JSON.stringify(timesFor({ ...base, ...jam }, thu)));

/* ---------- in Chrome ---------- */
const chrome = harness(shots);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 150000);
const W = (id, type, data, size, gx, gy = 0) => ({ id, type, size, sz: 2, x: 0.02, y: 0.1, gx, gy, data });
let b;
try {
  b = await chrome(root);
  let t = await b.open();
  const reload = async (list) => {
    await t.ev(`chrome.storage.local.get('state').then(({state})=>{for(const p of state.profiles)p.widgets=${JSON.stringify(list)};state.settings.widgetsShown=true;return chrome.storage.local.set({state});})`);
    await t.close(); t = await b.open();
  };
  const saved = () => t.ev("chrome.storage.local.get('state').then(({state})=>state.profiles.find(p=>p.id===state.activeProfile).widgets)");
  const type = (text) => t.ev(`(()=>{const i=document.querySelector('.sr-input');i.focus();i.value=${JSON.stringify(text)};i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const key = (k, extra = '') => t.ev(`document.querySelector('.sr-input').dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',bubbles:true,cancelable:true${extra}}))`);
  const hint = () => t.ev("document.querySelector('.sr-hint-inner').textContent");
  const spy = () => t.ev("window.searched=[];chrome.search.query=async(q)=>{window.searched.push(q.text)}");

  await reload([]);
  await spy();
  await type('buy milk'); await sleep(500);
  check('the hint offers the to-do', /add to to-do/.test(await hint()), await hint());
  await t.shot('search-todo-hint');
  await key('Enter', ',metaKey:true'); await sleep(800);
  let list = await saved();
  check('with no list yet, one is added with the task', list.length === 1 && list[0].type === 'todo' && list[0].data.items[0].text === 'buy milk', JSON.stringify(list));
  check('it says where it went and searched nothing', /Added to To-do/.test(await hint()) && !(await t.ev('window.searched.length')), await hint());
  await t.shot('search-todo-added');
  await type('call mum'); await t.ev("document.querySelector('.sr-todo').click()"); await sleep(800);
  list = await saved();
  check('clicking the hint adds to the same list', list.length === 1 && list[0].data.items.length === 2, JSON.stringify(list));
  await type('todo apps'); await key('Enter'); await sleep(500);
  check('a normal Enter still searches the same words', (await t.ev('window.searched.join()')) === 'todo apps' && (await saved())[0].data.items.length === 2, await t.ev('window.searched.join()'));

  /* typo search */
  await reload([]); await spy();
  await t.ev("chrome.storage.local.get('state').then(({state})=>{const a=state.profiles.find(p=>p.id===state.activeProfile).apps;a.length=0;a.push({id:'a1',name:'Netflix',url:'https://www.netflix.com/'},{id:'a2',name:'Gmail',url:'https://mail.google.com/'});return chrome.storage.local.set({state});})");
  await t.close(); t = await b.open(); await spy();
  await type('netfilx'); await sleep(500);
  check('a slip shows the app, and Tab is offered', /^Press Enter to search.*Tab for Netflix/.test(await hint()), await hint());
  await t.shot('search-typo');
  await key('Tab'); await sleep(300);
  check('Tab picks it for Enter', /open Netflix/.test(await hint()), await hint());
  await type('switch');
  await t.ev("chrome.storage.local.get('state').then(({state})=>{state.profiles.find(p=>p.id===state.activeProfile).apps.push({id:'a3',name:'Twitch',url:'https://www.twitch.tv/'});return chrome.storage.local.set({state});})");
  await t.close(); t = await b.open(); await spy();
  for (const word of ['switch', 'email']) { await type(word); await sleep(400); await key('Enter'); await sleep(400); }
  check('Enter searches a real word that is near an app name', (await t.ev('window.searched.join()')) === 'switch,email', await t.ev('window.searched.join()'));

  /* habits */
  await reload([W('h1', 'habits', { habits: [] }, '4x2', 0)]);
  const hb = "document.querySelector('.type-habits')";
  check('empty: a plain invitation', /Add a small daily habit/.test(await t.ev(`${hb}.textContent`)));
  await t.shot('habits-empty');
  const add = (name) => t.ev(`(()=>{const w=${hb};if(w.querySelector('.hb-add').hidden)w.querySelector('.hb-fab').click();const i=w.querySelector('.hb-add input');i.value=${JSON.stringify(name)};w.querySelector('.hb-add').requestSubmit();})()`);
  for (const n of ['Drink water', 'Read two pages', 'Walk outside']) await add(n);
  await t.ev(`${hb}.querySelector('.hb-add input').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  await t.ev(`${hb}.querySelector('.hb-today').click()`); await sleep(500);
  check('one click ticks today', (await saved())[0].data.habits[0].days.length === 1);
  const data = (await saved())[0].data;
  const today = new Date(), ago = (n) => dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - n, 12));
  data.habits[0].days = [ago(3), ago(2), ago(1), ago(0)]; data.habits[1].days = [ago(5), ago(2), ago(1)];
  for (const size of ['2x2', '2x4', '4x2', '4x4']) {
    await reload([W('h1', 'habits', data, size, 0)]);
    const fits = await t.ev(`(()=>{const s=${hb}.querySelector('.hb-scroll');return s.scrollWidth<=s.clientWidth+1})()`);
    check(`${size}: nothing runs off the side`, fits);
    await t.shot('habits-' + size);
  }
  check('the run is shown, and nothing about missed days', /4 days/.test(await t.ev(`${hb}.textContent`)) && !/miss|broke|lost|fail/i.test(await t.ev(`${hb}.textContent`)));

  /* jamaat */
  const pr = { place, method: 'Karachi', madhab: 'shafi', adj: {}, jamaat: { fajr: '05:45', dhuhr: '13:00', jumuah: '13:15', asr: '16:30', maghrib: '18:12', isha: '20:00' } };
  for (const size of ['2x2', '2x4', '4x2', '4x4']) {
    await reload([W('p1', 'prayer', pr, size, 0)]);
    const text = await t.ev("document.querySelector('.type-prayer .pt').textContent");
    check(`${size}: shows a jamaat time`, /\d:\d\d/.test(text) && (size === '2x2' ? /Jamaat/.test(text) : /5:45/.test(text)), text);
    const tight = await t.ev("(()=>{const c=document.querySelector('.type-prayer .pt');return [c.scrollHeight-c.clientHeight,c.scrollWidth-c.clientWidth]})()");
    check(`${size}: fits`, tight[0] <= 1 && tight[1] <= 1, String(tight));
    await t.shot('jamaat-' + size);
  }
  await t.ev("document.querySelector('.type-prayer').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:300,clientY:300}))"); await sleep(600);
  await t.ev("[...document.querySelectorAll('[data-act=edit]')].filter((e)=>e.textContent==='Settings').pop().click()"); await sleep(800);
  check('settings show what was typed', (await t.ev("document.querySelector('.pt-jamform input').value")) === '05:45');
  await t.ev("document.querySelector('.pt-jamform').scrollIntoView({block:'center'})"); await sleep(300);
  await t.shot('jamaat-settings');
  await t.ev("(()=>{for(const i of document.querySelectorAll('.pt-jamform input')){i.value='';i.dispatchEvent(new Event('input'));}[...document.querySelectorAll('.pt-form .btn.primary')][0].click()})()"); await sleep(700);
  check('clearing them removes them', !('jamaat' in (await saved())[0].data));

  /* narrow window */
  await reload([W('h1', 'habits', data, '2x2', 0), W('p1', 'prayer', pr, '2x2', 2)]);
  await t.size(800, 700); await sleep(900);
  await type('netfilx plan for tonight'); await sleep(500);
  await t.shot('narrow');
  check('no script errors', b.errors.length === 0, b.errors.join(' // '));
} catch (e) {
  check('ran to the end', false, e.stack);
} finally {
  clearTimeout(guard);
  await b?.quit();
}
process.exit(bad ? 1 : 0);
