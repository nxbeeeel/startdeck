// Bookmarks widget and automatic backups, in a clean, separate Chrome.
//   node tests/features.mjs [folder for pictures]
// Chrome's own "Allow?" window can't be clicked here, so this runs two copies: the real one
// (nothing granted yet) and one whose manifest already allows bookmarks and downloads.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, cpSync, readFileSync, writeFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), shots = process.argv[2];
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function chrome(extDir) {
  const prof = mkdtempSync(path.join(tmpdir(), 'sd-prof-')), dl = mkdtempSync(path.join(tmpdir(), 'sd-dl-'));
  mkdirSync(path.join(prof, 'Default'));
  writeFileSync(path.join(prof, 'Default', 'Preferences'), JSON.stringify({ download: { default_directory: dl, prompt_for_download: false }, savefile: { default_directory: dl } }));
  const c = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-mock-keychain', '--password-store=basic', '--no-first-run', `--user-data-dir=${prof}`, '--enable-unsafe-extension-debugging', '--remote-debugging-pipe', '--window-size=1440,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let id = 0, buf = ''; const wait = new Map(), errors = [];
  c.stdio[4].on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\0')) >= 0) {
      const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
      if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); }
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((a, b) => { wait.set(++id, [a, b]); c.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0'); });
  const { id: ext } = await send('Extensions.loadUnpacked', { path: extDir });
  const open = async () => {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Runtime.enable', {}, sessionId); await send('Page.enable', {}, sessionId);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'if(self===top){const h=setInterval(()=>dispatchEvent(new Event("resize")),4);setTimeout(()=>clearInterval(h),900)}' }, sessionId);
    await send('Page.navigate', { url: `chrome-extension://${ext}/newtab.html` }, sessionId); await sleep(3000);
    const ev = async (e, userGesture = false) => {
      const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture }, sessionId);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
      return r.result.value;
    };
    return {
      ev,
      until: async (e, ms = 8000) => { const end = Date.now() + ms; let v; while (!(v = await ev(e)) && Date.now() < end) await sleep(150); return v; },
      shot: async (n) => { if (shots) writeFileSync(path.join(shots, n + '.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64')); },
      size: (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId),
      close: () => send('Target.closeTarget', { targetId }),
    };
  };
  const folder = path.join(dl, 'Startdeck backups');
  return {
    open, errors,
    files: () => (existsSync(folder) ? readdirSync(folder).filter((f) => f.endsWith('.json')).sort() : []),
    read: (f) => readFileSync(path.join(folder, f), 'utf8'),
    quit: async () => { c.kill(); await sleep(500); for (const d of [prof, dl]) try { rmSync(d, { recursive: true, force: true }); } catch { /* still closing */ } },
  };
}

const widgets = (list) => `chrome.storage.local.get('state').then(({state})=>{for(const p of state.profiles)p.widgets=${JSON.stringify(list)};state.settings.widgetsShown=true;return chrome.storage.local.set({state});})`;
const BK = (data, size = '4x4') => ({ id: 'bm1', type: 'bookmarks', size, sz: 2, x: 0.02, y: 0.1, gx: 0, gy: 0, data });
const text = "(document.querySelector('.type-bookmarks')?.innerText || '')";
const clickText = (sel, t) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((e)=>e.textContent.trim().startsWith(${JSON.stringify(t)}))?.click()`;
const openBackupSettings = `(async()=>{document.querySelector('#settingsBtn,[aria-label="Settings"]').click();await new Promise(r=>setTimeout(r,700));
  const h=[...document.querySelectorAll('#settingsBody button')].find(b=>/^Backup/.test(b.innerText.trim()));
  if(!h||!h.offsetParent){const adv=[...document.querySelectorAll('#settingsDialog label, #settingsDialog button')].find(e=>/Advanced/.test(e.textContent));adv?.click();await new Promise(r=>setTimeout(r,400));}
  [...document.querySelectorAll('#settingsBody button')].find(b=>/^Backup/.test(b.innerText.trim()))?.click();await new Promise(r=>setTimeout(r,500));})()`;

// The copy with access already granted.
const granted = mkdtempSync(path.join(tmpdir(), 'sd-ext-'));
for (const f of ['assets', 'js', 'vendor', 'manifest.json', 'newtab.html', 'engine.html', 'engine.css', 'styles.css']) if (existsSync(path.join(root, f))) cpSync(path.join(root, f), path.join(granted, f), { recursive: true });
const man = JSON.parse(readFileSync(path.join(granted, 'manifest.json'), 'utf8'));
man.permissions.push(...(man.optional_permissions || [])); delete man.optional_permissions;
writeFileSync(path.join(granted, 'manifest.json'), JSON.stringify(man));

const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 150000);
let b;
try {
  /* ---------- the real manifest: nothing granted ---------- */
  b = await chrome(root);
  let t = await b.open();
  const real = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  check('bookmarks and downloads are optional, not install permissions', ['bookmarks', 'downloads'].every((p) => real.optional_permissions?.includes(p) && !real.permissions.includes(p)));
  const held = (await t.ev('chrome.permissions.getAll()')).permissions;
  check('neither is granted at install', !held.includes('bookmarks') && !held.includes('downloads'), String(held));
  // Adding the widget asks, straight from the click; here the answer is "no".
  await t.ev("window.asked=[];chrome.permissions.request=async(q)=>{window.asked.push(q);return false;}");
  await t.ev("document.getElementById('addBtn').click()"); await sleep(700);
  await t.ev(clickText('.widget-card', 'Bookmarks'), true); await sleep(1200);
  check('adding the widget asks for bookmarks', (await t.ev('JSON.stringify(window.asked)')) === '[{"permissions":["bookmarks"]}]', await t.ev('JSON.stringify(window.asked)'));
  check('refused: the widget says so and offers to ask again', /needs your OK/.test(await t.ev(text)) && /Allow bookmarks/.test(await t.ev(text)), await t.ev(text));
  await t.shot('bookmarks-refused');
  await t.ev(openBackupSettings);
  check('automatic backups start off', await t.ev("document.querySelector('.ab-toggle')?.checked === false"));
  await t.ev("document.querySelector('.ab-toggle').click()", true); await sleep(800);
  check('refused: automatic backups stay off and say why', await t.ev("document.querySelector('.ab-toggle').checked === false && /didn.t allow/i.test(document.querySelector('.ab-status').textContent)"), await t.ev("document.querySelector('.ab-status')?.textContent"));
  check('no script errors (nothing granted)', b.errors.length === 0, b.errors.join(' // '));
  await b.quit();

  /* ---------- the granted copy: bookmarks ---------- */
  b = await chrome(granted);
  t = await b.open();
  const ids = await t.ev(`(async()=>{const mk=(o)=>chrome.bookmarks.create(o);
    const f=await mk({parentId:'1',title:'Reading list'});
    for(const [title,url] of [['Alpha site','https://alpha.example.com/page'],['Beta site','http://beta.example.com/'],['<img src=x onerror="window.pwned=1">','https://html.example.com/'],['Run me','javascript:window.pwned=2'],['Data page','data:text/html,<script>1</script>'],['Chrome page','chrome://settings/']]) await mk({parentId:f.id,title,url});
    const s=await mk({parentId:f.id,title:'Deeper'});await mk({parentId:s.id,title:'Gamma inside',url:'https://gamma.example.com/'});
    const s2=await mk({parentId:s.id,title:'Deepest'});await mk({parentId:s2.id,title:'Delta deepest',url:'https://delta.example.com/'});
    await mk({parentId:f.id,title:'Nothing here'});
    const long=await mk({parentId:'1',title:'Long one'});for(let i=0;i<320;i++)await mk({parentId:long.id,title:'Item '+i,url:'https://n'+i+'.example.com/'});
    return {f:f.id,long:long.id,added:f.dateAdded};})()`);
  await t.ev(widgets([BK({})])); await t.close(); t = await b.open();
  check('a new widget asks you to choose a folder', /Choose a folder/.test(await t.ev(text)), await t.ev(text));
  await t.ev(clickText('.type-bookmarks button', 'Choose a folder'), true); await sleep(700);
  await t.ev(clickText('.bm-pick', 'Reading list'), true); await sleep(900);
  let shown = await t.ev(text);
  check('shows the folder, by name, with its links', /Reading list/.test(shown) && /Alpha site/.test(shown) && /Beta site/.test(shown) && /Deeper/.test(shown), shown);
  const hrefs = await t.ev("[...document.querySelectorAll('.type-bookmarks a')].map((a)=>a.getAttribute('href'))");
  check('only http and https links can be clicked', hrefs.length === 3 && hrefs.every((h) => /^https?:\/\//.test(h)), JSON.stringify(hrefs));
  check('other links are counted, not shown', /3 links that aren.t web pages/.test(shown) && !/Run me|Data page|Chrome page/.test(shown), shown);
  check('a site with no icon gets a letter, not a grey globe', await t.until("document.querySelectorAll('.type-bookmarks .bm-letter').length === 3"));
  check('a title with HTML in it stays text', await t.ev("!window.pwned && !document.querySelector('.type-bookmarks img[src=x]')") && /onerror/.test(shown));
  const saved = await t.ev("chrome.storage.local.get('state').then(({state})=>JSON.stringify(state.profiles[0].widgets[0].data))");
  check('only the folder choice is stored', /"folder":/.test(saved) && !/example\.com|Alpha|Beta/.test(saved), saved);
  await t.ev(clickText('.type-bookmarks .bm-folder', 'Deeper')); await sleep(300);
  check('opens a folder inside the folder', /Gamma inside/.test(await t.ev(text)) && !/Alpha site/.test(await t.ev(text)));
  await t.ev(clickText('.type-bookmarks .bm-folder', 'Deepest')); await sleep(300);
  check('and one inside that', /Delta deepest/.test(await t.ev(text)));
  await t.ev("document.querySelector('.bm-back').click()"); await sleep(300); await t.ev("document.querySelector('.bm-back').click()"); await sleep(300);
  check('Back returns to the chosen folder', /Alpha site/.test(await t.ev(text)));
  await t.ev(clickText('.type-bookmarks .bm-folder', 'Nothing here')); await sleep(300);
  check('an empty folder says so', /empty/i.test(await t.ev(text)), await t.ev(text));
  await t.ev(`chrome.bookmarks.update(${JSON.stringify(ids.f)},{title:'Renamed list'})`); await sleep(500);
  await t.close(); t = await b.open();
  check('a renamed folder is still the chosen one', /Renamed list/.test(await t.ev(text)) && /Alpha site/.test(await t.ev(text)), await t.ev(text));
  await t.ev("chrome.bookmarks.create({parentId:'1',title:'Extra'})");
  await t.ev(`chrome.bookmarks.create({parentId:${JSON.stringify(ids.f)},title:'Added just now',url:'https://new.example.com/'})`); await sleep(600);
  check('a new bookmark appears without reloading', /Added just now/.test(await t.ev(text)));
  await t.ev(`chrome.bookmarks.removeTree(${JSON.stringify(ids.f)})`); await sleep(600);
  check('a deleted folder says so', /can.t find/i.test(await t.ev(text)) && /Choose another/.test(await t.ev(text)), await t.ev(text));
  await t.ev("chrome.bookmarks.create({parentId:'2',title:'Renamed list'}).then((f)=>chrome.bookmarks.create({parentId:f.id,title:'Came back',url:'https://back.example.com/'}))"); await sleep(700);
  check('a folder made again with the same name is picked up', /Came back/.test(await t.ev(text)), await t.ev(text));
  await t.ev(widgets([BK({ folder: ids.long, added: 0, name: 'Long one' })])); await t.close(); t = await b.open();
  const rows = await t.ev("document.querySelectorAll('.type-bookmarks a').length");
  check('a long folder scrolls and is capped', rows === 300 && /20 more/.test(await t.ev(text)) && await t.ev("(()=>{const s=document.querySelector('.bm-scroll');return s.scrollHeight>s.clientHeight;})()"), String(rows));
  await t.ev("chrome.permissions.contains=async(q)=>false"); await t.ev("import('./js/bookmarks-widget.js').then((m)=>m.redrawBookmarks())"); await sleep(500);
  check('access removed later: the widget asks again, no links left', /Allow bookmarks/.test(await t.ev(text)) && (await t.ev("document.querySelectorAll('.type-bookmarks a').length")) === 0);

  /* ---------- automatic backups ---------- */
  await t.ev(widgets([
    BK({ folder: ids.long, added: 0, name: 'Long one' }),
    { id: 'bk1', type: 'gaccounts', size: '2x2', data: { open: 'gmail', hidden: ['someone@example.com'], showDomain: true } },
    { id: 'bk2', type: 'agenda', size: '2x2', data: { url: 'https://example.com/secret.ics' } },
  ]));
  await t.ev("chrome.storage.local.set({'gitlab:test':{token:'tok-secret'},'gacc:list':[{email:'someone@example.com',name:'Some One'}],'jira:x':{token:'tok-jira'},'pinterest:x':'tok-pin','broken:state':{old:'secret.ics'},'popicons':{a:1},notes:{list:[{id:'n1',text:'keep me'}]}})");
  await t.close(); t = await b.open(); await sleep(2500);
  check('nothing is saved while it is off', b.files().length === 0, b.files().join());
  await t.ev(openBackupSettings);
  await t.ev("document.querySelector('.ab-toggle').click()", true);
  await t.until("/Last backup/.test(document.querySelector('.ab-status')?.textContent)");
  check('turning it on saves one at once, into "Startdeck backups"', b.files().length === 1 && /^startdeck-backup-\d{4}-\d\d-\d\d-\d{4}\.json$/.test(b.files()[0]), b.files().join());
  check('shows when it was made', /Last backup: today/.test(await t.ev("document.querySelector('.ab-status').textContent")), await t.ev("document.querySelector('.ab-status').textContent"));
  await t.ev("document.querySelector('.ab-status').scrollIntoView({block:'center'})"); await sleep(400); await t.shot('backup-settings');
  const auto = b.files()[0] ? b.read(b.files()[0]) : '';
  const secrets = ['tok-secret', 'tok-jira', 'tok-pin', 'someone@example.com', 'secret.ics', 'popicons', 'autobk', 'n0.example.com', 'Item 1'];
  check('automatic backup leaves out what a manual one does, and bookmarks', auto.includes('betterTab') && secrets.every((s) => !auto.includes(s)), secrets.filter((s) => auto.includes(s)).join());
  const manual = await t.ev(`(async()=>{let blob;const real=URL.createObjectURL;URL.createObjectURL=(x)=>{if(x.type==='application/json')blob=x;return real.call(URL,x);};const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=()=>{};
    [...document.querySelectorAll('button')].find((e)=>e.textContent.trim()==='Export').click();for(let i=0;i<30&&!blob;i++)await new Promise(r=>setTimeout(r,100));HTMLAnchorElement.prototype.click=click;return blob?blob.text():'';})()`);
  const same = (s) => { const o = JSON.parse(s || '{}'); return JSON.stringify([Object.keys(o).sort(), o.state?.profiles, o.notes]); };
  check('automatic and manual backups hold the same things', same(auto) === same(manual), 'differ');
  await t.close(); t = await b.open(); await sleep(3000);
  check('not saved again the same day', b.files().length === 1, b.files().join());
  // A day later, nothing changed: still no new file. Changed: a new one.
  const run = (o) => t.ev(`import('./js/auto-backup.js').then((m)=>m.runAutoBackup(${o}))`);
  await t.close(); t = await b.open();
  await run("{now:Date.now()+2*864e5}");
  check('a day later with nothing changed: no new file', b.files().length === 1, b.files().join());
  await t.ev("chrome.storage.local.set({notes:{list:[{id:'n1',text:'changed'}]}})");
  await run("{now:Date.now()+2*864e5}");
  check('a day later after a change: a new file', b.files().length === 2, b.files().join());
  for (let i = 0; i < 12; i++) await run(`{force:true,now:Date.now()+${(i + 3) * 864e5}}`);
  check('keeps the newest 10', b.files().length === 10, String(b.files().length));
  // A save that Chrome stops must not count as one of the 10 kept.
  const kept = () => t.ev("chrome.storage.local.get('autobk').then((g)=>JSON.stringify(g.autobk.files))");
  const before = await kept();
  await t.ev("window.realSearch=chrome.downloads.search;chrome.downloads.search=async()=>[{state:'interrupted',error:'FILE_NO_SPACE'}];");
  await run('{force:true}');
  check('a stopped save does not count towards the 10', (await kept()) === before, `${before} -> ${await kept()}`);
  await t.ev("chrome.downloads.search=window.realSearch");
  // A failure is shown, and the next good one clears it.
  await t.ev("window.realDl=chrome.downloads.download;chrome.downloads.download=async()=>{throw new Error('Disk is full');}");
  await run('{force:true}'); await sleep(500);
  const card = await t.ev("document.getElementById('backupNote')?.innerText||''");
  check('a failed backup shows a card saying why', /backup/i.test(card) && /Disk is full/.test(card), card);
  await t.shot('backup-failed');
  await t.ev(openBackupSettings);
  check('and Settings says it too', /failed.*Disk is full/i.test(await t.ev("document.querySelector('.ab-status').textContent")), await t.ev("document.querySelector('.ab-status')?.textContent"));
  await t.ev("chrome.downloads.download=window.realDl");
  await t.ev(clickText('#settingsBody button', 'Back up now'), true);
  await t.until("!/failed/i.test(document.querySelector('.ab-status').textContent)"); await sleep(600);
  check('"Back up now" works and clears the error', !/failed/i.test(await t.ev("document.querySelector('.ab-status').textContent")) && !(await t.ev("!!document.getElementById('backupNote')?.classList.contains('in')")));

  /* ---------- restore from an automatic backup with the existing Import button ---------- */
  const newest = b.read(b.files().at(-1));
  await t.ev(widgets([])); await t.ev("chrome.storage.local.remove('notes')");
  await t.close(); t = await b.open();
  await t.ev(openBackupSettings);
  await t.ev(`(()=>{const input=[...document.querySelectorAll('#settingsBody input[type=file]')].find((i)=>i.accept==='application/json');const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(newest)}],'startdeck-backup.json',{type:'application/json'}));input.files=dt.files;input.dispatchEvent(new Event('change'));})()`);
  await sleep(3500);
  const back = await t.ev("chrome.storage.local.get(['state','notes']).then((g)=>JSON.stringify([g.state.profiles[0].widgets.map((w)=>w.id).sort(), g.notes?.list?.[0]?.text, g.state.profiles[0].widgets.find((w)=>w.id==='bm1')?.data.name]))");
  check('Import brings it back', back === '[["bk1","bk2","bm1"],"changed","Long one"]', back);
  check('the restored bookmarks widget shows its folder', /Long one/.test(await t.ev(text)) && /Item 1/.test(await t.ev(text)));
  await t.ev(openBackupSettings);
  await t.ev("document.querySelector('.ab-toggle').click()", true); await sleep(900);
  check('it can be turned off', await t.ev("chrome.storage.local.get('autobk').then((g)=>g.autobk.on===false)"));
  check('no script errors (granted)', b.errors.length === 0, b.errors.slice(0, 3).join(' // '));
} catch (e) { check('test run', false, e.stack); }
clearTimeout(guard); await b?.quit(); rmSync(granted, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
