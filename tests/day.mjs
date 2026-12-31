// The eleven day widgets (Water, Sleep, Goals…) and repeating calendar events, in a clean, separate Chrome.
//   node tests/day.mjs [folder for pictures]
import './node-shim.mjs';
import path from 'node:path';
import { harness, sleep } from './harness.mjs';
import { dayWidgets } from '../js/day-widgets.js';
import { ymd, addDays } from '../js/widget-kit.js';
import { readMoney, money } from '../widgets/spending/money.js';

globalThis.window ||= globalThis;
const { parseIcs } = await import('../js/widgets-more.js');

const root = path.resolve(import.meta.dirname, '..'), shots = process.argv[2];
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const TYPES = Object.keys(dayWidgets);

/* ---------- the list says the same as each widget's own file ---------- */
for (const type of TYPES) {
  const own = (await import(`../widgets/${type}/widget.js`)).default, here = dayWidgets[type];
  check(`${type}: listed as its own file says`, ['name', 'description', 'icon', 'size'].every((k) => own[k] === here[k]) && own.sizes.join() === here.sizes.join() && !!own.settings === !!here.settings);
}

/* ---------- money ---------- */
const m = (t) => { const x = readMoney(t, '2027-01-10'); return x && [x.n, x.v, x.in, x.day.slice(5)].join('|'); };
check('money: read as typed', m('chai 20') === 'Chai|20|false|01-10' && m('20 chai') === 'Chai|20|false|01-10' && m('rent £1,250.50') === 'Rent|1250.5|false|01-10' && m('bus 40 yesterday') === 'Bus|40|false|01-09' && m('salary 2k') === 'Salary|2000|true|01-10');
check('money: no price, no entry', readMoney('chai') === null && readMoney('0') === null);
check('money: written', money(8.5, '£') === '£8.50' && money(20, '₹') === '₹20' && money(-5, '€') === '−€5');

/* ---------- repeating events ---------- */
const now = Date.UTC(2027, 2, 24, 12); // the week the UK clocks change (28 March 2027)
const ics = (...ev) => 'BEGIN:VCALENDAR\r\n' + ev.map((e) => `BEGIN:VEVENT\r\n${e.join('\r\n')}\r\nEND:VEVENT`).join('\r\n') + '\r\nEND:VCALENDAR';
const days = (title, ...ev) => parseIcs(ics(...ev), now).filter((e) => e.title === title).map((e) => e.start.toISOString().slice(5, 16));
const gym = ['UID:gym', 'SUMMARY:Gym', 'DTSTART;TZID=Europe/London:20260105T180000', 'DTEND;TZID=Europe/London:20260105T190000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TH'];
let got = days('Gym', gym);
check('repeats: every Monday and Thursday, same clock time after the clocks change', got.includes('03-25T18:00') && got.includes('03-29T17:00') && !got.some((x) => x.startsWith('03-26')), got.join());
got = days('Gym', [...gym, 'EXDATE;TZID=Europe/London:20270325T180000']);
check('repeats: a deleted day is left out', !got.includes('03-25T18:00') && got.includes('03-29T17:00'), got.join());
got = parseIcs(ics(gym, ['UID:gym', 'SUMMARY:Gym late', 'RECURRENCE-ID;TZID=Europe/London:20270325T180000', 'DTSTART;TZID=Europe/London:20270325T200000', 'DTEND;TZID=Europe/London:20270325T210000']), now).filter((e) => e.start.toISOString().startsWith('2027-03-25')).map((e) => e.title);
check('repeats: a moved day shows once', got.join() === 'Gym late', got.join());
check('repeats: a cancelled event is not shown', !days('Gym', [...gym, 'STATUS:CANCELLED']).length);
check('repeats: stops on its last day', !days('Gym', [...gym.slice(0, 4), 'RRULE:FREQ=WEEKLY;BYDAY=MO,TH;UNTIL=20270320T000000Z']).some((x) => x > '03-20'));
got = days('Pay', ['UID:pay', 'SUMMARY:Pay', 'DTSTART:20260130T090000Z', 'RRULE:FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1']);
check('repeats: the last weekday of the month', got.join() === '03-31T09:00', got.join());
const bd = parseIcs(ics(['UID:bd', 'SUMMARY:Birthday', 'DTSTART;VALUE=DATE:19900327', 'DTEND;VALUE=DATE:19900328', 'RRULE:FREQ=YEARLY']), now);
check('repeats: a birthday, all day', bd.length === 1 && bd[0].allDay && ymd(bd[0].start) === '2027-03-27' && ymd(bd[0].end) === '2027-03-28', JSON.stringify(bd));
check('an event that does not repeat is as before', days('Once', ['UID:o', 'SUMMARY:Once', 'DTSTART:20270325T090000Z', 'DTEND:20270325T100000Z']).join() === '03-25T09:00');

/* ---------- in Chrome ---------- */
const today = ymd(), back = (f) => Object.fromEntries([6, 5, 4, 3, 2, 1, 0].map((n, i) => [addDays(today, -n), f(i)]));
const FULL = {
  goals: { list: [{ id: 'a', t: 'Send the proposal', ok: false }, { id: 'b', t: 'Walk by the canal for half an hour before lunch', ok: false }, { id: 'c', t: 'Call Mum', ok: true }], morning: 'keep', day: today },
  dayring: { list: [{ id: 'a', name: 'Deep work', from: '09:00', to: '12:00' }, { id: 'b', name: 'Gym', from: '17:30', to: '18:30' }, { id: 'c', name: 'Sleep', from: '23:00', to: '07:00' }] },
  candle: { mins: 25, end: 0, left: 900, sound: false, shape: 'candle' }, breathe: { way: 'box' }, eyes: { every: 20, last: Date.now() },
  water: { goal: 8, ml: 250, bottle: 500, days: { [today]: { log: [250, 500, 250] } } }, coffee: { drink: 'coffee', days: back((i) => ({ coffee: [1, 3, 2, 2, 4, 1, 2][i] })) },
  sleep: { wake: '07:00', goal: 8, days: back((i) => ({ h: [7, 6, 8, 5, 7.5, 9, 7.75][i] })) }, reading: { book: 'The Little Prince and a very long subtitle', pages: 320, at: 128, goal: 20, color: '#2d6a9f', days: back((i) => ({ p: [10, 25, 0, 18, 30, 12, 14][i] })) },
  spending: { cur: '£', limit: 40, list: [{ id: 'a', n: 'Coffee', v: 3.4, in: false, day: today }, { id: 'b', n: 'Lunch', v: 8.5, in: false, day: today }] }, year: {},
};
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 420000);
let b;
try {
  b = await harness(shots)(root);
  let t = await b.open();
  const widgets = (list) => `chrome.storage.local.get('state').then(({state})=>{for(const p of state.profiles)p.widgets=${JSON.stringify(list)};state.settings.widgetsShown=true;state.settings.widgetsFree=true;return chrome.storage.local.set({state});})`;
  const reload = async (list) => { await t.ev(widgets(list)); await t.close(); t = await b.open(); };
  const data = (id) => t.ev(`chrome.storage.local.get('state').then(({state})=>state.profiles.find((p)=>p.id===state.activeProfile).widgets.find((w)=>w.id===${JSON.stringify(id)})?.data)`);
  const q = (id, sel) => `document.querySelector('.widget[data-id="${id}"] ${sel}')`;
  const click = async (id, sel) => { await t.ev(`${q(id, sel)}.click()`); await sleep(900); };
  // Text and buttons that stick out of the widget, or lie outside the part that shows.
  const spill = (id) => `(()=>{const w=document.querySelector('.widget[data-id="${id}"]'),r=w.getBoundingClientRect();return [...w.querySelectorAll('.dw b,.dw p,.dw span,.dw button,.dw input')].filter((e)=>{if(e.closest('.dw-list')||!e.offsetParent)return false;const s=e.getBoundingClientRect();return s.width&&(s.left<r.left-1||s.right>r.right+1||s.top<r.top-1||s.bottom>r.bottom+1);}).map((e)=>e.className+':'+e.textContent.slice(0,20)).join(' / ');})()`;

  await t.ev("document.getElementById('addBtn').click()"); await sleep(500);
  const cards = await t.ev("[...document.querySelectorAll('.widget-card .wc-name')].map((e)=>e.textContent)");
  check('all eleven are in the Add screen', TYPES.every((x) => cards.includes(dayWidgets[x].name)), cards.join());
  check('nobody downloads them until they are added', !(await t.ev("[...document.querySelectorAll('link')].some((l)=>l.href.includes('/widgets/'))")));
  await t.ev("[...document.querySelectorAll('.widget-card')].find((c)=>c.querySelector('.wc-name').textContent==='Water').click()"); await sleep(1800);
  check('added from the Add screen, in its own look', await t.ev("!!document.querySelector('.widget.type-water.theme-own .wa-glass')"));

  // Every widget, at every size it has, empty and with something in it.
  for (const size of ['2x2', '2x4', '4x2', '4x4']) {
    const step = { '2x2': [0.16, 0.27], '2x4': [0.16, 0.5], '4x2': [0.32, 0.27], '4x4': [0.33, 0.5] }[size], per = { '2x2': [6, 3], '2x4': [6, 1], '4x2': [3, 3], '4x4': [3, 1] }[size];
    const all = TYPES.filter((x) => dayWidgets[x].sizes.includes(size)).flatMap((type) => [[type, FULL[type], 'full'], [type, dayWidgets[type].create(), 'new']]);
    for (let i = 0; i < all.length; i += per[0] * per[1]) {
      const page = all.slice(i, i + per[0] * per[1]);
      await reload(page.map(([type, d, kind], n) => ({ id: `${type}-${kind}`, type, size, sz: 2, dock: 'free', data: d, x: 0.01 + (n % per[0]) * step[0], y: 0.09 + Math.floor(n / per[0]) * step[1] })));
      await sleep(600);
      for (const [type, , kind] of page) {
        const id = `${type}-${kind}`, there = await t.ev(`!!${q(id, '.dw')}?.children.length`), out = there ? await t.ev(spill(id)) : 'not drawn';
        check(`${type} ${size} ${kind}: drawn, nothing sticks out`, there && !out, out);
      }
      await t.shot(`day-${size}-${i}`);
    }
  }

  // Large sizes: the words stay clear of the drawing beside them, and inside the margin.
  await reload(['sleep', 'reading', 'water'].map((type, n) => ({ id: type, type, size: '4x4', sz: 2, dock: 'free', data: { ...FULL[type], ...(type === 'reading' ? { goal: 200 } : {}) }, x: 0.01 + n * 0.33, y: 0.09 })));
  const clear = (id, text, art) => t.ev(`(()=>{const w=document.querySelector('.widget[data-id="${id}"]'),words=w.querySelector('${text}'),g=document.createRange();g.selectNodeContents(words);const a=g.getBoundingClientRect(),b=w.querySelector('${art}').getBoundingClientRect(),r=w.getBoundingClientRect();return (a.right<=b.left+4||a.left>=b.right)&&a.right<=r.right-8;})()`);
  check('large: sleep, reading and water words are clear of the drawings', await clear('sleep', '.dw-n', '.sl-moon') && await clear('reading', '.dw-n', '.rd-cover') && await clear('water', '.dw-n', '.wa-glass'));
  check('large: reading shows both its small lines in full', await t.ev(`(()=>{const [a,b]=[...document.querySelectorAll('.widget[data-id="reading"] .rd-far span')],x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return y.top>=x.bottom-1&&a.scrollWidth<=a.clientWidth&&b.scrollWidth<=b.clientWidth;})()`));
  await t.shot('day-large');

  // Using them.
  await reload(['water', 'sleep', 'spending', 'goals', 'coffee', 'reading', 'breathe', 'candle'].map((type, n) => ({ id: type, type, size: '4x2', sz: 2, dock: 'free', data: dayWidgets[type].create(), x: 0.01 + (n % 3) * 0.32, y: 0.09 + Math.floor(n / 3) * 0.27 })));
  await click('water', '[data-a="glass"]'); await click('water', '[data-a="bottle"]');
  check('water: a glass and a bottle are saved', (await data('water')).days[today]?.log.join() === '250,500', JSON.stringify(await data('water')));
  await click('water', '[data-a="undo"]');
  check('water: undo', (await data('water')).days[today].log.join() === '250');
  await click('coffee', '[data-a="drink"]');
  check('coffee: counted', (await data('coffee')).days[today]?.coffee === 1);
  await t.ev(`(()=>{const e=${q('sleep', '.sl-moon')};e.focus();e.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));})()`); await sleep(900);
  check('sleep: the arrow keys log the night', (await data('sleep')).days[today]?.h === 7.75, JSON.stringify(await data('sleep')));
  const drag = await t.ev(`(()=>{const e=${q('sleep', '.sl-moon svg')},r=e.getBoundingClientRect(),w=document.querySelector('.widget[data-id="sleep"]').getBoundingClientRect(),p=(type,x,y)=>new PointerEvent(type,{pointerId:7,button:0,buttons:1,clientX:r.left+r.width*x,clientY:r.top+r.height*y,bubbles:true,cancelable:true});e.dispatchEvent(p('pointerdown',.5,.06));dispatchEvent(p('pointermove',.3,.12));dispatchEvent(p('pointerup',.3,.12));const n=document.querySelector('.widget[data-id="sleep"]').getBoundingClientRect();return n.left===w.left&&n.top===w.top;})()`); await sleep(900);
  check('sleep: dragging the star logs it and leaves the widget where it is', drag && (await data('sleep')).days[today].h < 7, JSON.stringify(await data('sleep')));
  const type = async (id, form, text) => { await t.ev(`(()=>{const f=${q(id, `form[data-f="${form}"]`)};f.elements.t.value=${JSON.stringify(text)};f.requestSubmit();})()`); await sleep(900); };
  await type('spending', 'add', 'chai 20'); await type('spending', 'add', '<img src=x onerror=alert(1)> 5');
  const sp = await data('spending');
  check('spendings: typed and added, as plain text', sp.list.map((x) => x.v).join() === '20,5' && !(await t.ev(`!!${q('spending', 'img')}`)) && /25/.test(await t.ev(`${q('spending', '.dw-n')}.textContent`)), JSON.stringify(sp));
  await type('goals', 'add', 'Finish the slides');
  await click('goals', '[data-a="done"]');
  check('goals: added and ticked', (await data('goals')).list.map((x) => x.t + x.ok).join() === 'Finish the slidestrue', JSON.stringify(await data('goals')));
  await click('candle', '[data-a="go"]');
  check('focus candle: runs', (await data('candle')).end > Date.now());
  await click('breathe', '[data-a="go"]');
  check('breathe: moves', await t.ev(`${q('breathe', '.dw-orb i')}.style.scale !== ''`));
  await click('reading', '[data-a="edit"]');
  check('reading: Add a book opens its settings', await t.ev("!document.querySelector('.w-menu').hidden && !!document.querySelector('.w-menu .w-input')"));
  await t.ev("(()=>{const i=document.querySelector('.w-menu .w-input');i.value='Dune';i.dispatchEvent(new Event('change'));})()"); await sleep(900);
  check('reading: the book is saved and shown', (await data('reading')).book === 'Dune' && await t.ev(`!!${q('reading', '.rd-cover')}`));
  await t.shot('day-used');
  check('kept in backups', await t.ev("import(chrome.runtime.getURL('js/backup.js')).then((m)=>m.backupText()).then((s)=>s.includes('Finish the slides')&&s.includes('Dune'))"));
  await t.close(); t = await b.open(); await sleep(500);
  check('still there in the next tab', /Finish the slides/.test(await t.ev("document.querySelector('.widget[data-id=\"goals\"]').innerHTML")));
  check('no errors in the page', !b.errors.length, b.errors.slice(0, 3).join(' | '));
} finally {
  clearTimeout(guard);
  await b?.quit();
}
process.exit(bad ? 1 : 0);
