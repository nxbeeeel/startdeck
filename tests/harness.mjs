// A clean, separate headless Chrome with the extension loaded. Shared by the browser tests.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function harness(shots) {
async function chrome(extDir, { setup = false, args = [] } = {}) { // setup: true leaves a new install as it is; args: more for the browser
  const prof = mkdtempSync(path.join(tmpdir(), 'sd-prof-')), dl = mkdtempSync(path.join(tmpdir(), 'sd-dl-'));
  mkdirSync(path.join(prof, 'Default'));
  writeFileSync(path.join(prof, 'Default', 'Preferences'), JSON.stringify({ download: { default_directory: dl, prompt_for_download: false }, savefile: { default_directory: dl } }));
  const c = spawn(process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', ...(process.env.CHROME_ARGS || '').split(' ').filter(Boolean), ...args, '--use-mock-keychain', '--password-store=basic', '--no-first-run', `--user-data-dir=${prof}`, '--enable-unsafe-extension-debugging', '--remote-debugging-pipe', '--window-size=1440,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let id = 0, buf = ''; const wait = new Map(), errors = [], parsed = [];
  c.stdio[4].on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\0')) >= 0) {
      const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
      if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); }
      else if (m.method === 'Debugger.scriptParsed') parsed.push([m.sessionId, m.params.url]);
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((a, b) => { wait.set(++id, [a, b]); c.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0'); });
  const { id: ext } = await send('Extensions.loadUnpacked', { path: extDir });
  const open = async (fake) => { // fake: start the page's clock at this time (ms)
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Runtime.enable', {}, sessionId); await send('Page.enable', {}, sessionId);
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'if(self===top){const h=setInterval(()=>dispatchEvent(new Event("resize")),4);setTimeout(()=>clearInterval(h),900)}' }, sessionId);
    // A new install opens the first-minute setup (tests/setup.mjs checks it): mark it done everywhere else.
    if (!setup) await send('Page.addScriptToEvaluateOnNewDocument', { source: "globalThis.chrome?.storage?.local.set({setup:'done'})" }, sessionId);
    // No test asks GitHub for real: the release check gets whatever the test put in localStorage.testRelease
    // ({ tag } or { status }), and behaves as offline otherwise. Every ask is counted.
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `{const real=fetch.bind(globalThis);globalThis.fetch=(u,o)=>{if(!String(u?.url||u).startsWith('https://api.github.com/repos/nxbeeeel/startdeck/'))return real(u,o);localStorage.testAsks=+(localStorage.testAsks||0)+1;localStorage.testSent=JSON.stringify([String(u),o]);const f=JSON.parse(localStorage.testRelease||'null');return f?Promise.resolve(new Response(JSON.stringify({tag_name:f.tag}),{status:f.status||200})):Promise.reject(new TypeError('Failed to fetch'));};}` }, sessionId);
    if (fake) await send('Page.addScriptToEvaluateOnNewDocument', { source: `{const R=Date,off=${fake}-R.now();globalThis.Date=class extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}}` }, sessionId);
    await send('Page.navigate', { url: `chrome-extension://${ext}/newtab.html` }, sessionId); await sleep(3000);
    const ev = async (e, userGesture = false) => {
      const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture }, sessionId);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
      return r.result.value;
    };
    return {
      ev,
      // The script files this tab has loaded (resource timing leaves out an extension's own files).
      scripts: async () => {
        parsed.length = 0;
        await send('Debugger.enable', {}, sessionId); await sleep(200); await send('Debugger.disable', {}, sessionId);
        return parsed.filter((p) => p[0] === sessionId && p[1].includes('/js/')).map((p) => p[1].split('/').pop());
      },
      until: async (e, ms = 8000) => { const end = Date.now() + ms; let v; while (!(v = await ev(e)) && Date.now() < end) await sleep(150); return v; },
      shot: async (n) => { if (shots) writeFileSync(path.join(shots, n + '.png'), Buffer.from((await send('Page.captureScreenshot', { format: 'png' }, sessionId)).data, 'base64')); },
      size: (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId),
      stillPlease: () => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId),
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
  return chrome;
}
