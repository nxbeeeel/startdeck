// "Calculated" and the method on every size of the prayer card, and the Ramadan timing by date.
//   node tests/labels.mjs [folder for pictures]
import path from 'node:path';
import './node-shim.mjs';
import { METHODS } from '../js/prayer-widget.js';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..'), shots = process.argv[2];
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const chrome = harness(shots);
const EDI = { name: 'Llanfairpwllgwyngyll, Isle of Anglesey', lat: 55.9533, lon: -3.1883, tz: 'Europe/London' };
const W = (id, size, data, x, y) => ({ id, type: 'prayer', size, sz: 2, x, y, gx: 0, gy: 0, data });
const all = (data) => [W('a', '2x2', data, 0.02, 0.1), W('b', '4x2', data, 0.22, 0.1), W('c', '2x4', data, 0.02, 0.4), W('d', '4x4', data, 0.55, 0.3)];
const data = (method, over = {}) => ({ place: EDI, method, madhab: 'hanafi', adj: {}, ...over });
// Every card shows the line whole, inside the card, with nothing spilling or lying over it.
const problems = `JSON.stringify([...document.querySelectorAll('.type-prayer .pt')].flatMap((c)=>{
  const out=[],box=c.getBoundingClientRect(),m=c.querySelector('.pt-method'),r=m?.getBoundingClientRect();
  if(!m||!/^Calculated: \\S/.test(m.innerText)||getComputedStyle(m).visibility!=='visible'||r.height<6) return [c.className+' no label'];
  if(m.scrollWidth>m.clientWidth+1||r.bottom>box.bottom-2||r.right>box.right+1||r.left<box.left-1) out.push('label cut '+[m.scrollWidth,m.clientWidth,r.left,r.right,r.bottom,box.left,box.right,box.bottom,m.innerText].join(' '));
  if(c.scrollHeight>c.clientHeight+1||c.scrollWidth>c.clientWidth+1) out.push('card spills '+c.scrollHeight+'>'+c.clientHeight);
  for(const e of c.querySelectorAll('.pt-rows, .pt-row, .pt-line')) if(e.scrollHeight>e.clientHeight+1) out.push(e.className+' squeezed '+e.scrollHeight+'>'+e.clientHeight);
  const parts=[...c.children].map((e)=>e.getBoundingClientRect());
  for(let i=1;i<parts.length;i++) if(parts[i].top<parts[i-1].bottom-1) out.push('overlap '+c.children[i].className);
  return out.map((o)=>c.className+' '+o);}))`;

const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 400000);
let b;
try {
  b = await chrome(root);
  let t = await b.open();
  const show = async (list, fake) => {
    await t.ev(`chrome.storage.local.get('state').then(({state})=>{for(const p of state.profiles)p.widgets=${JSON.stringify(list)};state.settings.widgetsShown=true;return chrome.storage.local.set({state});})`);
    await t.close(); t = await b.open(fake);
  };
  // June in Scotland (estimated times, the tightest cards), then Ramadan (the longest Umm al-Qura line).
  for (const [method] of METHODS) {
    await show(all(data(method)), Date.parse('2026-06-21T21:30:00Z'));
    for (const size of [[1440, 900], [1100, 650]]) {
      await t.size(...size); await sleep(600);
      const got = await t.ev(problems);
      check(`${method} at ${size.join('x')}: calculated and method on all four sizes, nothing spills`, got === '[]' && await t.ev("document.querySelectorAll('.type-prayer .pt-method').length===4"), got);
    }
    if (['MuslimWorldLeague', 'MoonsightingCommittee'].includes(method)) await t.shot('label-' + method);
  }
  await show(all(data('UmmAlQuraRamadan')), Date.parse('2027-02-20T12:00:00Z'));
  check('Ramadan: the card says so, nothing spills', await t.ev("[...document.querySelectorAll('.type-prayer .pt-method')].every((e)=>/^Calculated: Umm al-Qura( \\(Saudi Arabia\\))?, Ramadan/.test(e.innerText))") && (await t.ev(problems)) === '[]', await t.ev(problems));
  await t.shot('label-ramadan');
  await show(all(data('UmmAlQuraRamadan')), Date.parse('2027-04-20T12:00:00Z'));
  check('after Ramadan a saved Ramadan switch is off', await t.ev("[...document.querySelectorAll('.type-prayer .pt-method')].every((e)=>!e.innerText.includes('Ramadan'))"));

  // Settings on the last day of Sha'ban: the one-day change is offered, saved with its date, and gone next day.
  const setup = async () => {
    await t.ev("import(chrome.runtime.getURL('js/prayer-widget.js')).then((m)=>{const box=document.createElement('div');box.id='probe';box.className='menu';document.body.append(box);window.__w={data:" + JSON.stringify(data('UmmAlQura')) + "};m.prayerWidgets.prayer.connect.render(box,window.__w,{done(){},close(){}})})");
  };
  const probe = (e) => t.ev(`(()=>{const p=document.querySelector('#probe');return ${e}})()`);
  await show([], Date.parse('2027-02-07T12:00:00Z'));
  await setup();
  check('settings: says automatic and may differ by a day', /automatic, by the Umm al-Qura calendar.*differ by a day/.test(await probe("p.innerText.replace(/\\n/g,' ')")));
  check('settings: day before Ramadan offers the change, 90 pressed', await probe("!p.querySelector('.pt-ramadan').hidden && p.querySelector('.pt-ramadan [aria-pressed=true]').textContent==='90 minutes'"));
  await probe("p.querySelectorAll('.pt-ramadan button')[1].click(),p.querySelector('.pt-form .primary').click(),1");
  check('settings: the change is saved for that date', await t.ev("JSON.stringify(window.__w.data.ramadan)") === '{"day":"2027-02-07","on":true}', await t.ev("JSON.stringify(window.__w.data)"));
  await show([], Date.parse('2027-06-07T12:00:00Z'));
  await setup();
  check('settings: far from Ramadan no switch is shown', await probe("p.querySelector('.pt-ramadan').hidden"));
} catch (e) { bad++; console.log('FAIL', e.message); }
check('no page errors', !b?.errors.length, JSON.stringify(b?.errors));
clearTimeout(guard);
await b?.quit();
process.exit(bad ? 1 : 0);
