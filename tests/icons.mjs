// App Store icons: nothing is sent to Apple until access is given, and with it Apple's answer can be read.
//   node tests/icons.mjs      (the second part asks Apple for real)
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };
const chrome = harness();
const ask = `(async()=>{const m=await import(chrome.runtime.getURL('js/icons.js'));let calls=0;const f=window.fetch;window.fetch=(...a)=>{if(String(a[0]).includes('itunes.apple.com'))calls++;return f(...a);};let url=null,error='';try{url=await m.appStoreIconUrl('https://www.netflix.com/','Netflix');}catch(e){error=e.message;}window.fetch=f;return {calls,url,error};})()`;
const toggle = `[...document.querySelectorAll('#settingsBody label')].find((l)=>l.textContent.includes('Use App Store icons'))?.querySelector('input').checked`;

const granted = mkdtempSync(path.join(tmpdir(), 'sd-ext-'));
for (const f of ['assets', 'js', 'vendor', 'manifest.json', 'newtab.html', 'engine.html', 'engine.css', 'styles.css', 'widgets']) cpSync(path.join(root, f), path.join(granted, f), { recursive: true });
const man = JSON.parse(readFileSync(path.join(granted, 'manifest.json'), 'utf8'));
man.host_permissions = ['https://itunes.apple.com/*'];
writeFileSync(path.join(granted, 'manifest.json'), JSON.stringify(man));

const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 120000);
let b;
try {
  for (const [dir, on] of [[root, false], [granted, true]]) {
    b = await chrome(dir);
    const t = await b.open();
    await sleep(1500);
    const r = await t.ev(ask);
    if (on) check('with access, Apple answers with an icon', /^https:\/\/.+mzstatic\.com/.test(r.url || ''), JSON.stringify(r));
    else check('without access, nothing is sent to Apple', r.calls === 0 && r.url === null && !r.error, JSON.stringify(r));
    check(`the switch is in Settings and ${on ? 'on' : 'off'}`, (await t.ev(toggle)) === on, String(await t.ev(toggle)));
    check('no script errors', b.errors.length === 0, b.errors.slice(0, 3).join(' // '));
    await b.quit(); b = null;
  }
} catch (e) { check('test run', false, e.stack); }
clearTimeout(guard); await b?.quit(); rmSync(granted, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
