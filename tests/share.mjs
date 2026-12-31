// Sharing: the corner line, its close button, and the share card. node tests/share.mjs [folder for pictures]
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
const STORE = 'https://chromewebstore.google.com/detail/plmjnjdimmopoocjgieifcgonmhkkjmd';
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const chrome = harness(process.argv[2]);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 90000);
const LINE = "getComputedStyle(document.getElementById('shareLine')).display!=='none'";
const OPEN = "!!document.querySelector('dialog.share[open]')";
let c;
try {
  c = await chrome(root);
  let t = await c.open();
  check('the line is on the new tab', await t.ev(LINE));
  check('share.js is not loaded on open', !(await t.scripts()).includes('share.js'));
  await t.shot('share-line');
  const clear = await t.ev("(()=>{const a=document.getElementById('shareLine').getBoundingClientRect(),b=document.getElementById('dockStack').getBoundingClientRect();return a.left>=b.right||a.top>=b.bottom})()");
  check('it does not cover the app bar', clear);
  await t.ev("document.querySelector('#shareLine .share-go').click()", true); await sleep(500);
  check('Share it opens the card', await t.ev(OPEN));
  await t.shot('share-card');
  const links = await t.ev("[...document.querySelectorAll('dialog.share a')].map((a)=>a.textContent+' '+decodeURIComponent(a.href)).join('\\n')");
  check('every place carries the store link', links.split('\n').length === 4 && links.split('\n').every((l) => l.includes(STORE)), links);
  await t.ev("navigator.clipboard.writeText=async(x)=>{window.copied=x;}");
  await t.ev("document.querySelector('dialog.share .primary').click()", true); await sleep(200);
  check('Copy link copies and says so', (await t.ev('window.copied')) === STORE && (await t.ev("document.querySelector('dialog.share .primary').textContent")) === 'Copied');
  await t.ev("document.querySelector('dialog.share').requestClose()", true); await sleep(300);
  check('Escape closes it', !(await t.ev(OPEN)));
  await t.ev("document.getElementById('settingsBtn').click()", true); await sleep(600);
  await t.ev("document.getElementById('shareBtn').click()", true); await sleep(400);
  check('Settings has Share too', await t.ev(OPEN));
  await t.ev("document.querySelector('dialog.share .share-close').click()", true);
  await t.ev("window.opened=[];window.open=(u)=>{window.opened.push(u)};for(const n of ['Source code on GitHub','Report a problem','Rate it in the store'])[...document.querySelectorAll('#settingsBody button')].find((b)=>b.textContent.trim()===n).click()", true);
  const opened = await t.ev('window.opened.join()');
  check('About links to GitHub and the store', opened === `https://github.com/nxbeeeel/startdeck,https://github.com/nxbeeeel/startdeck/issues,${STORE}/reviews`, opened);
  // A row's words must never be squeezed under its buttons (the three About buttons did this in 1.6.0).
  const squeezed = `(()=>{document.querySelector('dialog.settings').classList.add('show-adv');document.querySelectorAll('.s-section').forEach((s)=>s.classList.add('open'));
    return [...document.querySelectorAll('dialog.settings .s-btnrow')].filter((r)=>r.offsetWidth&&r.querySelector('.s-label')).flatMap((r)=>{
      const w=document.createRange();w.selectNodeContents(r.querySelector('.s-title'));const words=[...w.getClientRects()];
      const hit=[...r.querySelectorAll('.btn')].some((b)=>{const k=b.getBoundingClientRect();return words.some((x)=>x.left<k.right&&x.right>k.left&&x.top<k.bottom&&x.bottom>k.top)});
      return hit||words.length>2?[r.querySelector('.s-title').textContent]:[]}).join()})()`;
  for (const [w, h] of [[1440, 900], [420, 800]]) {
    await t.size(w, h); await sleep(300);
    const rows = await t.ev(squeezed);
    check(`Settings words stay clear of their buttons at ${w} wide`, rows === '', rows);
  }
  await t.size(1440, 900);
  await t.ev("[...document.querySelectorAll('#settingsBody button')].find((b)=>b.textContent.trim()==='Rate it in the store').scrollIntoView({block:'center'})"); await sleep(600);
  await t.shot('settings-about');
  await t.size(900, 700); await sleep(400);
  check('a narrow window leaves the corner empty', !(await t.ev(LINE)));
  await t.size(1440, 900); await sleep(300);
  const other = await c.open();
  await other.ev("document.querySelector('#shareLine .share-x').click()", true); await sleep(500);
  check('the close button hides it, in other open tabs too', !(await other.ev(LINE)) && !(await t.ev(LINE)));
  await other.close(); await t.close(); t = await c.open();
  check('and it stays hidden', !(await t.ev(LINE)));
  check('no script errors', c.errors.length === 0, c.errors.join(' // '));
} catch (e) { check('test run', false, e.stack); }
await c?.quit();
clearTimeout(guard);
process.exit(bad ? 1 : 0);
