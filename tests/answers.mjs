// Sums and unit changes in the search bar: what gets an answer and what stays an ordinary search.
// node tests/answers.mjs [folder for pictures]
import path from 'node:path';
import { harness, sleep } from './harness.mjs';
import { answer } from '../js/answers.js';

const root = path.resolve(import.meta.dirname, '..');
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const is = (text, value, copy, locale = 'en-US') => {
  const r = answer(text, locale);
  check(`${locale} ${text} is ${value}`, r?.value === value && (copy === undefined || r.copy === copy), r ? `got ${r.value} (copy ${r.copy})` : 'no answer');
};
const none = (text, locale = 'en-US') => {
  const r = answer(text, locale);
  check(`no answer for "${text}"`, r === null, r ? `got ${r.value}` : '');
};

// sums
is('2+2', '4'); is('2 + 3 * 4', '14'); is('(2+3)*4', '20'); is('10/4', '2.5'); is('12/4', '3');
is('2^10', '1,024', '1024'); is('-2^2', '-4'); is('2^-1', '0.5'); is('12x3', '36'); is('12 × 3', '36'); is('9 ÷ 3', '3');
is('0.1+0.2', '0.3', '0.3'); is('1,000 + 2,500', '3,500', '3500'); is('-5 + 2', '-3'); is('100 - 30 - 20', '50'); is('1000000000000+1', '1,000,000,000,001', '1000000000001'); is('1234567*1234567', '1,524,155,677,489');
is('12% of 340', '40.8', '40.8'); is('200 + 10%', '220'); is('200 - 15%', '170'); is('200*10%', '20'); is('7*8=', '56');
is('1/3', '0.333333333333');
// units
is('5 miles in km', '8.04672 km', '8.04672'); is('70 kg to lb', '154.3236 lb'); is('20 c in f', '68 °F'); is('20c to f', '68 °F');
is('-40 c to f', '-40 °F'); is('0 k to c', '-273.15 °C'); is('5 ft in in', '60 in'); is('5 in in cm', '12.7 cm'); is('10 inches to cm', '25.4 cm');
is('100 km/h to mph', '62.13712 mph'); is('1 acre in m2', '4,046.856 m²'); is('2 GB in MB', '2,000 MB'); is('1 GiB to MiB', '1,024 MiB');
is('90 min in hours', '1.5 hours'); is('2 weeks to days', '14 days'); is('1,000 m to km', '1 km'); is('12 stone in kg', '76.20352 kg');
// US and UK
is('1 gallon in l', '3.785412 l'); is('1 gallon in l', '4.54609 l', undefined, 'en-GB'); is('1 uk gallon in l', '4.54609 l');
check('the row says which gallon', answer('1 gallon in l', 'en-US').sum === '1 US gal' && answer('1 gallon in l', 'en-GB').sum === '1 UK gal');
is('1 us pint to ml', '473.1765 ml'); is('1 uk pint to ml', '568.2613 ml');
// the person's number format
is('1,5 + 2', '3,5', '3,5', 'de-DE'); is('1.000 + 5', '1.005', '1005', 'de-DE'); is('5 km in m', '5.000 m', '5000', 'de-DE');
is('1,00,000 + 1', '1,00,001', '100001', 'en-IN');
// ordinary searches
for (const q of ['42', '-5', '3.14', '1,000', '2027', '(5)', '50%', '12/01/2027', '2027-01-12', '12-01-2027', '12/01', '01/12', '2024-2025',
  '+44 7700 900123', '1800-123-4567', '91-98765-43210', '98765-43210', '2024-25', '12/2027', '800-53', '737-800', '90210-1234', '07700 900123', '07700-900-123', '555-1234', '555-123-4567', '1-800-555-1234', '(555) 123-4567',
  'iphone 17', '24/7', '24x7', '50/50', '4x4', '9/11', 'covid-19', 'c++', '7-eleven', 'windows 11', 'ps5', '1.4.1', '192.168.0.1', 'f1 2027',
  '5/0', '0/0', '9^9999', '5+', '(2+3', '2**3', '*5', '1,5', '5 miles', '5 miles in kg', '5 usd to gbp', '10 to 12', '3 in 1', 'how to 2+2', '', '   ', 'a'.repeat(200) + '1+1', '('.repeat(60) + '1+1']) none(q);

/* ---------- in the search bar ---------- */
const chrome = harness(process.argv[2]);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 90000);
let c;
try {
  c = await chrome(root);
  const t = await c.open();
  const type = (v) => t.ev(`(()=>{const i=document.querySelector('.sr-input');i.focus();i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const row = () => t.ev("(()=>{const r=document.querySelector('.sr-answer');return r.hidden?'':r.innerText.replace(/\\s+/g,' ')})()");
  const loaded = async () => (await t.scripts()).includes('answers.js');
  const key = (k, extra = '') => t.ev(`document.querySelector('.sr-input').dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',bubbles:true,cancelable:true${extra}}))`);
  await type('youtube');
  check('words alone load nothing', !(await loaded()) && (await row()) === '');
  await type('12% of 340');
  await t.until("!document.querySelector('.sr-answer').hidden");
  check('and the file is fetched on the first number', await loaded());
  check('the answer shows', /12% of 340 = 40\.8 Copy/.test(await row()), await row());
  check('the results area opens for it, without an empty Apps list', await t.ev("document.querySelector('.search').classList.contains('has-results') && document.querySelector('.sr-label').hidden"));
  await sleep(700); await t.shot('answer-sum');
  await type('5 miles in km');
  check('units show', /5 miles = 8\.04672 km/.test(await row()), await row());
  await sleep(700); await t.shot('answer-units');
  await t.ev("navigator.clipboard.writeText=async(x)=>{window.copied=x;}");
  await t.ev("document.querySelector('.sr-answer').click()", true);
  check('clicking copies the plain result and says so', (await t.ev('window.copied')) === '8.04672' && /Copied/.test(await t.ev("document.querySelector('.sr-hint').innerText")));
  await t.ev("chrome.search.query=async(o)=>{window.asked=o.text;}");
  await key('Enter'); await sleep(200);
  check('Enter still searches the web', (await t.ev('window.asked')) === '5 miles in km');
  await key('Enter', ',metaKey:true,ctrlKey:true'); await sleep(400);
  const task = await t.ev("chrome.storage.local.get('state').then(({state})=>state.profiles[0].widgets.find((w)=>w.type==='todo')?.data.items[0]?.text)");
  check('Ctrl or Command + Enter still adds a to-do', task === '5 miles in km', String(task));
  check('the answer goes with the words', (await row()) === '');
  // an answer must not change which app is picked
  await t.ev("chrome.storage.local.get('state').then(({state})=>{state.profiles[0].apps.push({id:'sum',name:'1+1 Club',url:'https://example.com/'});return chrome.storage.local.set({state});})"); await sleep(500);
  await type('1+1');
  await t.until("!document.querySelector('.sr-answer').hidden");
  check('the matching app stays picked', (await t.ev("document.querySelector('.sr-app.sel')?.innerText")) === '1+1 Club' && /= 2 /.test(await row()), await row());
  await type('hello');
  check('it goes for an ordinary search', (await row()) === '');
  await type('2+2'); await key('Escape');
  check('and when the box is emptied', (await row()) === '');
  check('no script errors', c.errors.length === 0, c.errors.join(' // '));
} catch (e) { check('test run', false, e.stack); }
await c?.quit();
clearTimeout(guard);
process.exit(bad ? 1 : 0);
