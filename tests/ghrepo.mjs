// The GitHub repo widget, with GitHub faked: nothing loads unless it is added; a token is asked for
// GitHub's site and stays out of backups.
// node tests/ghrepo.mjs [folder for pictures]
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const chrome = harness(process.argv[2]);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 99000);
const fake = `(()=>{window.ghAsks=[];const real=fetch.bind(window);window.fetch=(u,o)=>{const s=String(u);if(!s.startsWith('https://api.github.com/'))return real(u,o);ghAsks.push([s,o.headers.Authorization||'']);
const j=(d,h={})=>Promise.resolve(new Response(JSON.stringify(d),{status:200,headers:h}));
if(s.includes('/search/'))return j({total_count:2,items:[{number:7,title:'<b>Broken</b> clock',html_url:'https://github.com/o/r/issues/7'}]});
if(s.includes('/pulls?state=open&per_page=1'))return j([{}],{Link:'<x?page=3>; rel="last"'});
if(s.includes('/pulls'))return j([{number:8,title:'Fix it',html_url:'javascript:alert(1)'}]);
if(s.includes('/releases'))return j({tag_name:'v2',html_url:'https://github.com/o/r/releases/tag/v2'});
if(s.includes('/compare'))return j({ahead_by:4,behind_by:0});
return j({full_name:'o/r',default_branch:'main',stargazers_count:12,forks_count:3,open_issues_count:5,html_url:'https://github.com/o/r'});};})()`;
const W = { id: 'gr1', type: 'ghrepo', size: '4x4', sz: 2, x: 0.02, y: 0.1, gx: 0, gy: 0, data: { repo: 'o/r' } };
const put = (list) => `chrome.storage.local.get('state').then(({state})=>{for(const p of state.profiles)p.widgets=${JSON.stringify(list)};state.settings.widgetsShown=true;return chrome.storage.local.set({state});})`;
const text = "(document.querySelector('.type-ghrepo')?.innerText || '')";
let c;
try {
  c = await chrome(root);
  let t = await c.open();
  check('nobody without the widget loads it', !(await t.scripts()).includes('widgets-github.js'));
  await t.ev(fake);
  await t.ev(put([W])); await sleep(2500);
  check('added: it loads and draws', (await t.scripts()).includes('widgets-github.js') && /o\/r/.test(await t.ev(text)) && /Stars/.test(await t.ev(text)), await t.ev(text));
  check('counts, titles and release', /12/.test(await t.ev(text)) && /v2/.test(await t.ev(text)) && /4 commits ahead/.test(await t.ev(text)) && /Fix it/.test(await t.ev(text)), await t.ev(text));
  check('titles are text, and only github.com links', await t.ev("!document.querySelector('.type-ghrepo .gr-list b b') && [...document.querySelectorAll('.type-ghrepo a')].every((a)=>a.href.startsWith('https://github.com/'))"));
  check('no token sent without one', await t.ev("ghAsks.length>0 && ghAsks.every((a)=>!a[1])"));
  await t.shot('github-widget');
  const inside = (sel) => t.ev(`(()=>{const m=document.querySelector('.type-ghrepo .gr-more').getBoundingClientRect(),b=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return b.bottom<=m.bottom+0.5&&b.top>=m.top-0.5})()`);
  check('Sign in is not cut off by the widget edge', await inside('.type-ghrepo .gr-signin'));
  check('more underneath fades out', await t.ev("(()=>{const m=document.querySelector('.type-ghrepo .gr-more');return m.classList.contains('more-below')===(m.scrollHeight-m.clientHeight>2)})()"));
  await t.ev("document.querySelector('.type-ghrepo .gr-more').scrollTop=999"); await sleep(400);
  check('scrolled to the end: nothing faded, release in view', await t.ev("!document.querySelector('.type-ghrepo .gr-more').classList.contains('more-below')") && await inside('.type-ghrepo .gr-rel-line'));
  await t.shot('github-widget-end');
  await t.ev("document.querySelector('.type-ghrepo .gr-more').scrollTop=0");
  await t.close(); t = await c.open(); await sleep(500);
  await t.ev(fake); // any ask made while opening would have gone to the real fetch: count saved time instead
  const at = () => t.ev("chrome.storage.local.get('github:cache:gr1').then((r)=>r['github:cache:gr1']?.at)");
  const first = await at();
  await t.close(); t = await c.open(); await sleep(1500);
  check('a new tab uses the saved answer', !!first && (await at()) === first && /o\/r/.test(await t.ev(text)));
  await t.ev(fake);
  await t.ev("chrome.storage.local.set({'github:auth':{token:'ghp_SECRET'}})");
  check('the token is not in a backup', !/ghp_SECRET/.test(await t.ev("import('./js/backup.js').then((m)=>m.backupText())")));
  await t.ev("ghAsks.length=0;document.querySelector('.type-ghrepo .tw-refresh').click()"); await sleep(1500);
  check('with a token but GitHub not yet allowed, the token is not sent', await t.ev("ghAsks.every((a)=>!a[1])"), await t.ev("JSON.stringify(ghAsks.slice(0,2))"));
  check('no script errors', c.errors.length === 0, c.errors.slice(0, 2).join(' // '));
} finally {
  clearTimeout(guard);
  await c?.quit();
}
process.exit(bad ? 1 : 0);
