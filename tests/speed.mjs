// The speed test widget against a local fake server with a known speed: the numbers, the 25 MB cap,
// Stop, the 30 second gap, offline and errors. Nothing here reaches Cloudflare.
// node tests/speed.mjs [folder for pictures]
import http from 'node:http';
import path from 'node:path';
import { harness, sleep } from './harness.mjs';

const root = path.resolve(import.meta.dirname, '..');
let bad = 0;
const check = (name, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra); };

// The line: bytes per millisecond each way, the delay, and how it answers. All requests share it.
const line = { down: 5000, up: 2500, ping: 40, status: 200, each: Infinity }; // each: the most one request gets
let asks = [], busy = { down: 0, up: 0 };
const turn = (way, bytes, own) => { // when this many bytes would have got through
  busy[way] = Math.max(busy[way], performance.now()) + bytes / line[way];
  own.at = Math.max(own.at || 0, performance.now()) + bytes / line.each;
  return new Promise((r) => setTimeout(r, Math.max(busy[way], own.at) - performance.now()));
};
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const head = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
  if (req.method === 'OPTIONS') return res.writeHead(204, head).end();
  const ask = { path: url.pathname, bytes: +url.searchParams.get('bytes') || 0, headers: req.headers };
  asks.push(ask);
  if (line.status !== 200) return res.writeHead(line.status, head).end();
  if (url.pathname === '/__up') {
    const own = {}; // taken in as it arrives, so requests side by side share the line, as they do for real
    for await (const c of req) { ask.bytes += c.length; await turn('up', c.length, own); }
    return res.writeHead(200, head).end();
  }
  if (!ask.bytes) await sleep(line.ping);
  res.writeHead(200, { ...head, 'Content-Length': ask.bytes });
  const own = {};
  for (let left = ask.bytes; left > 0 && !res.destroyed; left -= 65536) {
    const n = Math.min(65536, left);
    await turn('down', n, own);
    res.write(Buffer.alloc(n));
  }
  res.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const chrome = harness(process.argv[2]);
const guard = setTimeout(() => { console.log('FAIL timed out'); process.exit(1); }, 99000);
const fake = `(()=>{window.sent=[];const real=fetch.bind(window);window.fetch=(u,o={})=>{const s=String(u);if(!s.startsWith('https://speed.cloudflare.com/'))return real(u,o);sent.push([s,o.credentials,o.referrerPolicy]);return real(s.replace('https://speed.cloudflare.com','http://127.0.0.1:${port}'),o);};})()`;
const W = { id: 'sp1', type: 'speed', size: '4x2', sz: 2, x: 0.02, y: 0.1, gx: 0, gy: 0, data: {} };
const put = (list) => `chrome.storage.local.get('state').then(({state})=>{for(const p of state.profiles)p.widgets=${JSON.stringify(list)};state.settings.widgetsShown=true;return chrome.storage.local.set({state});})`;
const Q = (s) => `document.querySelector('.type-speed ${s}')`;
let c;
try {
  // The real server's name resolves to nothing in this browser, so a slip could not reach it.
  c = await chrome(root, { args: ['--host-resolver-rules=MAP speed.cloudflare.com ~NOTFOUND'] });
  const t = await c.open();
  check('nobody without the widget loads it', !(await t.scripts()).includes('widgets-speed.js'));
  await t.ev(fake);
  await t.ev(put([W]));
  await t.until(`!!${Q('.spd-go')}`);
  const note = () => t.ev(`${Q('.spd-note')}.textContent`);
  const nums = async () => (await t.ev(`[...document.querySelectorAll('.type-speed .spd-nums b')].map((b)=>b.textContent).join('|')`)).split('|');
  const press = () => t.ev(`${Q('.spd-go')}.click()`, true);
  const idle = () => t.until(`${Q('.spd-go')}.textContent === 'Start' && !/^Testing/.test(${Q('.spd-note')}.textContent)`, 16000);
  const again = async () => { asks = []; busy = { down: 0, up: 0 }; await t.ev("chrome.storage.local.remove('speed:try')"); await press(); };
  const asked = () => asks.reduce((n, a) => n + a.bytes, 0);

  check('added: it loads, and tests nothing by itself', (await t.scripts()).includes('widgets-speed.js') && asks.length === 0);
  check('before the first test it says what it will do', /25 MB/.test(await note()) && /IP address/.test(await note()), await note());
  await t.shot('speed-before');

  // a normal line: 40 Mbps down, 20 up, 40 ms
  await again(); await sleep(1500);
  check('a Stop button while it runs', (await t.ev(`${Q('.spd-go')}.textContent`)) === 'Stop' && /Testing/.test(await note()), await note());
  await t.shot('speed-running');
  const began = performance.now();
  await idle();
  let [down, up, ping] = (await nums()).map(Number);
  check('download is near 40 Mbps', down > 33 && down < 46, down);
  check('upload is near 20 Mbps', up > 15 && up < 23, up);
  check('delay is near 40 ms', ping >= 38 && ping < 60, ping);
  check('about ten seconds', performance.now() - began < 12000);
  check('at most 25 MB asked for', asked() <= 25e6 && asked() > 15e6, asked());
  check('no cookies, no referrer', (await t.ev("sent.every((s)=>s[1]==='omit'&&s[2]==='no-referrer')")) && asks.every((a) => !a.headers.cookie && !a.headers.referer));
  check('says it is a short test, with the time', /short test, just now\. Other tests may read higher/.test(await note()), await note());
  check('the result is not in a backup', !/speed:/.test(await t.ev("import('./js/backup.js').then((m)=>m.backupText())")));
  await t.shot('speed-done');

  asks = []; await press(); await sleep(600);
  check('a second test within 30 seconds waits', /wait \d+ seconds/.test(await note()) && asks.length === 0, await note());

  // a fast line: still no more than the cap
  Object.assign(line, { down: 1e5, up: 1e5, ping: 1 });
  await again(); await sleep(300); await idle();
  check('a fast line stays within the cap', asked() <= 25e6, asked());

  // one connection gets little, the whole line much more: both ways must use several at once
  Object.assign(line, { down: 2500, up: 2500, ping: 40, each: 500 });
  await again(); await sleep(300); await idle();
  [down, up] = (await nums()).map(Number);
  check('several connections at once find the whole line', down > 16 && down < 23 && up > 16 && up < 23, [down, up].join(' '));
  line.each = Infinity;

  // a very slow line: little is asked for, and it still ends
  Object.assign(line, { down: 60, up: 40, ping: 20 });
  await again(); await sleep(1000); await idle();
  [down, up] = (await nums()).map(Number);
  check('a slow line: little data, honest numbers', asked() < 2e6 && down > 0.3 && down < 0.7 && !(up > 0.5), [asked(), down, up].join(' '));

  Object.assign(line, { down: 500, up: 500, ping: 40 });
  const before = (await nums()).join();
  await again(); await sleep(1500); await press(); await sleep(700);
  const count = asks.length; await sleep(800);
  check('Stop ends it, keeps the last result', (await note()) === 'Stopped.' && asks.length === count && (await nums()).join() === before, [await note(), count, asks.length].join(' '));

  line.status = 429; await again(); await sleep(1200);
  check('busy says so', /busy/.test(await note()) && (await nums()).join() === before, await note());
  line.status = 503; await again(); await sleep(1200);
  check('an error says so', /didn’t answer properly/.test(await note()), await note());
  line.status = 200;
  await t.ev("Object.defineProperty(navigator,'onLine',{get:()=>false,configurable:true})");
  await again(); await sleep(600);
  check('offline says so and asks nothing', /offline/.test(await note()) && asks.length === 0, await note());
  await t.ev("delete navigator.onLine");
  server.close(); server.closeAllConnections();
  await again(); await sleep(1500);
  check('blocked says so, with no made-up number', /Couldn’t reach/.test(await note()) && (await nums()).join() === before, await note());
  await t.shot('speed-blocked');
  check('no script errors', c.errors.length === 0, c.errors.slice(0, 2).join(' // '));
} finally {
  clearTimeout(guard);
  server.close(); server.closeAllConnections();
  await c?.quit();
}
process.exit(bad ? 1 : 0);
