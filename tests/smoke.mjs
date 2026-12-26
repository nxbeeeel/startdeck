// Loads Startdeck in a clean, separate Chrome and checks the basics. node tests/smoke.mjs [folder for pictures]
import { spawn } from 'node:child_process'; import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import path from 'node:path';
const root = path.resolve(process.env.STARTDECK_DIR || path.join(import.meta.dirname, '..')), granted = !!process.env.STARTDECK_DIR, shots = process.argv[2], prof = mkdtempSync(path.join(tmpdir(), 'startdeck-'));
const c = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-mock-keychain', '--password-store=basic', '--no-first-run', `--user-data-dir=${prof}`, '--enable-unsafe-extension-debugging', '--remote-debugging-pipe', '--window-size=1440,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
let id = 0, buf = ''; const wait = new Map(), errors = [];
c.stdio[4].on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\0')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
  if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); } });
const send = (method, params = {}, sessionId) => new Promise((a, b) => { wait.set(++id, [a, b]); c.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0'); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, extra); };
const guard = setTimeout(() => { console.log('FAIL timed out'); c.kill(); process.exit(1); }, 60000);
try {
  const { id: ext } = await send('Extensions.loadUnpacked', { path: root });
  const open = async (url) => { const { targetId } = await send('Target.createTarget', { url: 'about:blank' }); const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }); await send('Runtime.enable', {}, sessionId); await send('Page.enable', {}, sessionId); await send('Page.addScriptToEvaluateOnNewDocument', { source: 'if(self===top){const h=setInterval(()=>dispatchEvent(new Event("resize")),4);setTimeout(()=>clearInterval(h),900)}' }, sessionId); await send('Page.navigate', { url }, sessionId); await send('Page.enable', {}, sessionId); await sleep(3500);
    const ev = async (e, userGesture = false) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture }, sessionId); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
    return { ev, shot: async (n) => { if (shots) writeFileSync(path.join(shots, n + '.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64')); }, close: () => send('Target.closeTarget', { targetId }) }; };
  const url = `chrome-extension://${ext}/newtab.html`;
  if (granted) { // a copy whose manifest already allows GitHub, Gmail and Netflix
    let g = await open(url);
    const reg = await g.ev('chrome.scripting.getRegisteredContentScripts()');
    check('Netflix reader registered, others not', reg.length === 1 && reg[0].id === 'watch-netflix', JSON.stringify(reg.map((r) => [r.id, r.matches])));
    await g.ev(`(async()=>{const {state}=await chrome.storage.local.get('state');for(const p of state.profiles)p.widgets=[{id:'t1',type:'github',size:'4x2',x:0,y:0,data:{user:'octocat'}},{id:'t2',type:'gaccounts',size:'2x2',x:.8,y:0,data:{open:'gmail',hidden:[],showDomain:true}}];state.settings.widgetsShown=true;await chrome.storage.local.set({state});})()`);
    await g.close(); g = await open(url);
    check('GitHub widget reads its page', !/needs your OK|Couldn/.test(await g.ev("document.querySelector('.widget')?.innerText || 'Couldn'")), (await g.ev("document.querySelector('.widget')?.innerText")).slice(0, 80).replace(/\n+/g, ' | '));
    check('Gmail checked quietly', (await g.ev("chrome.storage.local.get('gacc:at')"))['gacc:at'] > 0);
    check('no card', !(await g.ev("!!document.getElementById('accessNote')")));
    check('no script errors', errors.length === 0, errors.join(' // ')); await g.shot('granted');
    clearTimeout(guard); c.kill(); process.exit(bad ? 1 : 0);
  }
  let t = await open(url);
  const perms = await t.ev('chrome.permissions.getAll()');
  check('no website access at install', perms.origins.length === 0, JSON.stringify(perms));
  check('clock shows', /\d/.test(await t.ev("document.getElementById('clock').textContent")));
  check('app icons drawn', await t.ev("[...document.querySelectorAll('#dock img, .dock img')].filter(i=>i.naturalWidth>0).length") > 0, await t.ev("document.querySelectorAll('#dock img, .dock img').length + ' icons'"));
  check('nothing asked on first open', !(await t.ev("!!document.getElementById('accessNote')")));
  await t.shot('first');
  const st = await t.ev("chrome.storage.local.get('state').then((r) => r.state.profiles.map((p) => p.id + ':' + p.wallpaper).join(' '))");
  const bk = await (async () => {
    const b = await open(url);
    await b.ev("chrome.storage.local.get('state').then(({state})=>{const w=state.profiles[0].widgets=state.profiles[0].widgets||[];w.push({id:'bk1',type:'gaccounts',size:'2x2',side:'left',dock:'left',data:{open:'gmail',hidden:['someone@example.com'],showDomain:true}},{id:'bk2',type:'agenda',size:'2x2',side:'left',dock:'left',data:{url:'https://example.com/secret.ics'}});return chrome.storage.local.set({state,'broken:state':{old:'secret.ics someone@example.com'},'gitlab:test':{token:'tok-secret'}});})");
    await b.close();
    const c = await open(url);
    const out = await c.ev(`(async()=>{let blob;const real=URL.createObjectURL;URL.createObjectURL=(x)=>{if(x.type==='application/json')blob=x;return real.call(URL,x);};HTMLAnchorElement.prototype.click=()=>{};
      const find=()=>[...document.querySelectorAll('button')].find((e)=>e.textContent.trim()==='Export');
      if(!find()){document.querySelector('#settingsBtn,[aria-label="Settings"]')?.click();await new Promise((r)=>setTimeout(r,600));}
      find()?.click();for(let i=0;i<20&&!blob;i++)await new Promise((r)=>setTimeout(r,100));const txt=blob?await blob.text():'none';
      return JSON.stringify({made:txt.includes('betterTab'),widgets:txt.includes('bk1')&&txt.includes('bk2'),token:txt.includes('tok-secret'),email:txt.includes('someone@example.com'),link:txt.includes('secret.ics')});})()`);
    await c.ev("chrome.storage.local.get('state').then(({state})=>{state.profiles[0].widgets=state.profiles[0].widgets.filter((w)=>!/^bk/.test(w.id));return chrome.storage.local.set({state});}).then(()=>chrome.storage.local.remove(['gitlab:test','broken:state']))");
    await c.close(); return out;
  })();
  check('backup leaves out Gmail addresses, sign-ins and the calendar link', bk === '{"made":true,"widgets":true,"token":false,"email":false,"link":false}', bk);
  const icons = await t.ev(`(async()=>{const m=await import('./js/icons.js');const real=window.fetch;const out={};
    try{window.fetch=async(u,o)=>String(u).includes('itunes.apple.com')?new Response('',{status:403}):String(u).includes('_favicon')?real(u,o):Promise.reject(new Error('off'));
    const r=await m.resolveIcon('https://nothing-here.invalid/',{name:'Nothing'});out.busy=[r.source,r.retry];
    window.fetch=async()=>new Response(JSON.stringify({results:[{trackName:'Calendar',artistName:'Apple',artworkUrl512:'apple'},{trackName:'Google Calendar: Get Organised',artistName:'Google',artworkUrl512:'google'}]}));
    out.maker=await m.appStoreIconUrl('https://calendar.google.com/','Calendar');}finally{window.fetch=real;}return JSON.stringify(out);})()`);
  check('icons: letter not globe when busy, right maker', icons === '{"busy":["letter",true],"maker":"google"}', icons);
  check('each mode has its own wallpaper', st === 'chill:dusk work:desk', st);
  const missing = await t.ev("Promise.all(['desk','quiet','concrete','city','dusk','glen','mist'].flatMap((n)=>['','-thumb'].map((x)=>'assets/wallpaper-'+n+x+'.jpg')).map((u)=>fetch(u).then((r)=>r.ok?null:u,()=>u))).then((l)=>l.filter(Boolean).join(' '))");
  check('every wallpaper file is there', missing === '', missing);
  const asked = await t.ev(`(async()=>{let got=null;chrome.search.query=async(o)=>{got=o;};const i=document.querySelector('.sr-input');i.focus();i.value='zzqq hills';i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await new Promise(r=>setTimeout(r,200));i.value='';i.blur();return JSON.stringify(got);})()`);
  check("search uses Chrome's own search engine", asked === '{"text":"zzqq hills","disposition":"CURRENT_TAB"}', asked);
  check('no stream readers registered', (await t.ev('chrome.scripting.getRegisteredContentScripts()')).length === 0);
  await t.ev(`(async()=>{const {state}=await chrome.storage.local.get('state');for(const p of state.profiles)p.widgets=[{id:'t1',type:'github',size:'4x2',x:0,y:0,data:{user:'octocat'}},{id:'t2',type:'gaccounts',size:'2x2',x:4,y:0,data:{open:'gmail',hidden:[],showDomain:true}}];state.settings.widgetsShown=true;await chrome.storage.local.set({state,'upd:just':chrome.runtime.getManifest().version});})()`);
  await t.close(); t = await open(url);
  const card = await t.ev("document.getElementById('accessNote')?.innerText || ''");
  check('asks for the widget sites only', /GitHub/.test(card) && /Gmail/.test(card), card.replace(/\n+/g, ' | '));
  await t.shot('ask');
  await t.ev("[...document.querySelectorAll('#accessNote button')].find(b=>b.textContent==='Not now').click()"); await sleep(600);
  check('"Not now" is remembered', (await t.ev("chrome.storage.local.get('access:later')"))['access:later']?.length === 2);
  await t.close(); t = await open(url);
  check('not asked again', !(await t.ev("!!document.getElementById('accessNote')")));
  await t.ev("chrome.storage.local.set({'upd:ready':'9.9.9'})"); await sleep(800);
  check('update card shows', /9\.9\.9/.test(await t.ev("document.getElementById('updNote')?.innerText||''")));
  await t.shot('update');
  await t.ev("(document.querySelector('#settingsBtn,[aria-label=\"Settings\"]')).click()"); await sleep(900);
  await t.ev("document.querySelectorAll('#accessList')[0]?.closest('section,.s-section')?.querySelector('button')?.click()"); await sleep(700);
  check('Website access lists the two sites', (await t.ev("document.querySelectorAll('#accessList .access-row').length")) === 3);
  await t.ev("document.getElementById('accessList').scrollIntoView({block:'center'})"); await sleep(300); await t.shot('settings');
  await t.close();
  const e = await open(`chrome-extension://${ext}/engine.html`); check('3D wallpaper page opens', (await e.ev('document.body.innerText.length')) > 20);
  check('no script errors', errors.length === 0, errors.slice(0, 3).join(' // '));
} catch (e) { check('test run', false, e.stack); }
clearTimeout(guard); c.kill(); await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch { /* still closing */ } process.exit(bad ? 1 : 0);
