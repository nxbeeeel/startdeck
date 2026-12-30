// Safety: what a restored backup, a feed or a calendar can carry, and moving apps between modes.
// node tests/safety.mjs
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const chrome = harness(process.argv[2]);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 99000);
const state = (t) => t.ev("chrome.storage.local.get('state').then((r)=>r.state)");
const restore = (t, data) => t.ev(`(()=>{const input=[...document.querySelectorAll('#settingsBody input[type=file]')].find((i)=>i.accept==='application/json');const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(JSON.stringify(data))}],'b.json',{type:'application/json'}));input.files=dt.files;input.dispatchEvent(new Event('change'));})()`);
const menuOn = (t) => t.ev("(()=>{const e=document.querySelector('.tile[data-id]');e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:300,clientY:700}));return [...document.querySelectorAll('#menu button')].filter((b)=>!b.closest('[hidden]')&&!b.hidden).map((b)=>b.textContent).join('|')})()");
let c;
try {
  c = await chrome(root);
  let t = await c.open();
  check('links: http and https only', await t.ev("import('./js/icons.js').then((m)=>['https://a.com','http://a.com'].every(m.isSafeUrl)&&!['javascript:alert(1)','data:text/html,x','file:///etc/passwd','',null].some(m.isSafeUrl))"));

  await t.ev("chrome.storage.local.set({'watch:prime':{items:[{title:'SECRET-SHOW'}]},'gitlab:auth':{token:'SECRET-TOKEN'}})");
  const text = await t.ev("import('./js/backup.js').then((m)=>m.backupText())");
  check('a backup leaves out watch history and tokens', !/SECRET/.test(text) && /"state"/.test(text));

  const data = JSON.parse(text);
  data.state.profiles[0].apps = [
    { id: 'a1', name: 'Good', url: 'https://example.com/' },
    { id: 'a2', name: 'Bad', url: 'javascript:alert(1)' },
    { id: 'a3', name: 'Notes', url: 'chrome-extension://old/newtab.html#notes', builtin: 'notes' },
  ];
  await t.ev("document.querySelector('#settingsBtn').click()", true); await sleep(900);
  await restore(t, data); await sleep(900);
  await t.ev("document.querySelector('dialog[open] .btn.primary, dialog[open] .btn.danger')?.click()", true); await sleep(2500);
  await t.close(); t = await c.open();
  let st = await state(t);
  const apps = st.profiles[0].apps;
  check('restore drops a script link and keeps a good one', apps.map((a) => a.name).join() === 'Good,Notes', apps.map((a) => a.name).join());
  check('restore repairs the Notes link', apps[1]?.url.startsWith(await t.ev("location.href.split('#')[0]")), apps[1]?.url);

  check('one other mode: "Move to Work"', /Move to Work/.test(await menuOn(t)));
  await t.ev("chrome.storage.local.get('state').then(({state})=>{state.profiles.push({id:'m1',name:'Study',apps:[],widgets:[]});return chrome.storage.local.set({state})})");
  await t.close(); t = await c.open();
  check('several: "Move to…"', /Move to…/.test(await menuOn(t)));
  await t.ev("[...document.querySelectorAll('#menu button')].find((b)=>b.textContent==='Move to…').click()", true);
  check('then every other mode', (await t.ev("[...document.querySelectorAll('#menuModes button')].map((b)=>b.textContent).join()")) === 'Work,Study');
  await t.ev("[...document.querySelectorAll('#menuModes button')].find((b)=>b.textContent==='Study').click()", true); await sleep(900);
  st = await state(t);
  check('the app moves to the one picked', st.profiles.find((p) => p.id === 'm1').apps[0]?.name === 'Good');
  await t.ev("chrome.storage.local.get('state').then(({state})=>{state.settings.modesOn=false;return chrome.storage.local.set({state})})");
  await t.close(); t = await c.open();
  const one = await menuOn(t);
  check('modes off: no "Move to", and the menu still opens', /Remove/.test(one) && !/Move to (?!left|right)/.test(one.replace(/Move (left|right)/g, '')), one);

  await t.ev("chrome.storage.local.get('state').then(({state})=>{state.profiles=[state.profiles[0]];return chrome.storage.local.set({state})})");
  await t.close(); t = await c.open();
  check('a single mode is kept as it is', (await state(t)).profiles.length === 1 && !c.errors.length, c.errors.slice(0, 2).join(' // '));
} finally {
  clearTimeout(guard);
  await c?.quit();
}
process.exit(bad ? 1 : 0);
