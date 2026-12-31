// Speed test: download, upload and delay, only when someone presses Start.
//
// It uses Cloudflare's public test server. Nothing is sent but the requests themselves and random
// bytes: no cookies, no referrer, no results. The last result stays in this browser, under
// 'speed:', which backups leave out. One test is at most 25 MB and about 10 seconds.
import * as store from './store.js';

const HOST = 'https://speed.cloudflare.com';
const DOWN_CAP = 18e6, UP_CAP = 7e6; // 25 MB together, counted as asked for, not as received
const GAP = 30000; // between two tests
const LAST = 'speed:last', TRIED = 'speed:try';

const CSS = `
.widget.type-speed .spd { justify-content: space-between; gap: 6px; }
.widget.type-speed .tw-head { padding: 0; }
.spd-nums { display: flex; gap: 10px; }
.spd-nums div { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.spd-nums b { font-size: 26px; line-height: 1.1; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; white-space: nowrap; }
.spd-nums span { font-size: 12px; color: var(--tw-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.spd-foot { display: flex; align-items: center; gap: 10px; }
.spd-note { flex: 1; min-width: 0; margin: 0; font-size: 12px; line-height: 1.35; color: var(--tw-muted); }
.spd-go { flex: none; border: 0; padding: 7px 16px; border-radius: 999px; cursor: pointer; background: rgba(255,255,255,.92); color: #111; font: 600 12.5px Inter, system-ui, sans-serif; }
.spd-go:hover { background: #fff; }
.spd-go:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
`;
document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));

async function ask(path, signal, init = {}) {
  const r = await fetch(HOST + path, { ...init, signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
  if (!r.ok) throw Object.assign(new Error('refused'), { status: r.status });
  return r;
}

/** A signal that ends with Stop, or after `ms`. */
const within = (stop, ms) => AbortSignal.any([stop, AbortSignal.timeout(ms)]);

/** Running out of time is normal on a slow line. Stop and real errors are not. */
function onlyTimeUp(e, stop) {
  if (stop.aborted || e.name !== 'TimeoutError') throw e;
}

async function delay(stop) {
  const signal = within(stop, 4000);
  const times = [];
  try {
    for (let i = 0; i < 7; i++) {
      const t = performance.now();
      const r = await ask('/__down?bytes=0', signal);
      const ms = performance.now() - t;
      await r.arrayBuffer();
      const server = +(/cfSpeedWorker;dur=([\d.]+)/.exec(r.headers.get('server-timing') || '')?.[1] || 0);
      if (i) times.push(Math.max(1, ms - server)); // the first one also opens the connection
    }
  } catch (e) { onlyTimeUp(e, stop); if (!times.length) throw e; }
  return times.sort((a, b) => a - b)[times.length >> 1];
}

/** Bytes per millisecond coming down. */
async function download(stop) {
  const signal = within(stop, 5000);
  let got = 0;
  const seen = []; // [time, bytes so far]
  const pull = async (bytes) => {
    const reader = (await ask(`/__down?bytes=${bytes}`, signal)).body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      got += value.length;
      seen.push([performance.now(), got]);
    }
  };
  let from = performance.now(), base = 0, firstRate = 0;
  try {
    const first = 200000;
    await pull(first);
    // Start small, and ask for about four seconds' worth: a lot only when the line is fast.
    firstRate = got / (performance.now() - from);
    const total = Math.min(DOWN_CAP - first, Math.max(first, firstRate * 4000));
    from = performance.now(); base = got; seen.length = 0;
    await Promise.all([0, 1, 2, 3].map(() => pull(Math.floor(total / 4))));
  } catch (e) { onlyTimeUp(e, stop); if (!got) throw e; }
  const end = seen.at(-1);
  if (!end) return firstRate || got / (performance.now() - from); // nothing more arrived in time
  // Leave out the slow start: count from where a fifth of the bytes had arrived.
  const start = seen.find((s) => s[1] - base >= (end[1] - base) / 5);
  return end[0] - start[0] > 100 ? (end[1] - start[1]) / (end[0] - start[0]) : (end[1] - base) / (end[0] - from);
}

/** Bytes per millisecond going up, or null when not even the first small piece got there in time. */
async function upload(stop, ping) {
  const signal = within(stop, 4000);
  const data = new Uint8Array(1e6);
  for (let i = 0; i < data.length; i += 65536) crypto.getRandomValues(data.subarray(i, i + 65536));
  let left = UP_CAP, done = 0, end = 0;
  const push = async (bytes) => {
    left -= bytes;
    await (await ask('/__up', signal, { method: 'POST', body: data.subarray(0, bytes) })).arrayBuffer();
    done += bytes;
    end = performance.now();
  };
  const t = performance.now();
  let rate = null, from = 0, base = 0;
  try {
    await push(100000);
    rate = done / Math.max(1, end - t - ping);
    from = end; base = done;
    const size = Math.round(Math.min(data.length, Math.max(100000, rate * 500)));
    await Promise.all([0, 1, 2].map(async () => { while (left > 0) await push(Math.min(size, left)); }));
  } catch (e) { onlyTimeUp(e, stop); }
  return done > base && base ? (done - base) / (end - from) : rate;
}

/* One test at a time, shared by every speed widget on the page. */
let run = null; // { stop, step, found } while testing
let note = ''; // why the last try did not finish
let last = null;
const views = new Set();
const paintAll = () => views.forEach((v) => (v.body.isConnected ? v.paint() : views.delete(v)));
const mbps = (rate) => (rate == null ? null : (rate * 8) / 1000);

function problem(e) {
  if (e.status === 429) return 'The test server is busy. Try again later.';
  if (e.status) return 'The test server didn’t answer properly. Try again later.';
  return 'Couldn’t reach speed.cloudflare.com. You may be offline, or it is blocked.';
}

async function start() {
  if (run) return;
  const stop = new AbortController();
  run = { stop, step: 'delay', found: {} };
  note = '';
  let watch;
  try {
    if (!navigator.onLine) { note = 'You are offline.'; return; }
    const tried = (await store.get(TRIED))[TRIED] || 0;
    const since = Date.now() - tried;
    if (since >= 0 && since < GAP) {
      const wait = Math.ceil((GAP - since) / 1000);
      note = `Please wait ${wait === 1 ? '1 second' : `${wait} seconds`} before the next test.`;
      return;
    }
    await store.set({ [TRIED]: Date.now() });
    paintAll();
    // Removed from the page (widget closed, another mode): the test ends too.
    watch = setInterval(() => { paintAll(); if (!views.size) stop.abort(); }, 500);
    const found = run.found;
    found.ping = await delay(stop.signal);
    run.step = 'download'; paintAll();
    found.down = mbps(await download(stop.signal));
    run.step = 'upload'; paintAll();
    found.up = mbps(await upload(stop.signal, found.ping));
    stop.signal.throwIfAborted();
    last = { ...found, at: Date.now() };
    await store.set({ [LAST]: last });
    if (found.up == null) note = 'Upload was too slow to measure.';
  } catch (e) {
    note = stop.signal.aborted ? 'Stopped.' : problem(e);
  } finally {
    clearInterval(watch);
    stop.abort(); // ends any request still open
    run = null;
    paintAll();
  }
}

const num = (n) => (n == null ? '-' : n < 10 ? n.toFixed(1) : String(Math.round(n)));

function ago(at) {
  const min = Math.floor((Date.now() - at) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export const speedWidget = {
  mount(body) {
    body.innerHTML = `
      <div class="tw spd">
        <div class="tw-head"><span class="tw-title">Speed test</span></div>
        <div class="spd-nums">
          <div><b data-k="down">-</b><span>Download Mbps</span></div>
          <div><b data-k="up">-</b><span>Upload Mbps</span></div>
          <div><b data-k="ping">-</b><span>Delay ms</span></div>
        </div>
        <div class="spd-foot"><p class="spd-note" aria-live="polite"></p><button type="button" class="spd-go">Start</button></div>
      </div>`;
    const $ = (s) => body.querySelector(s);
    const view = {
      body,
      paint() {
        const shown = run && run.step !== 'delay' ? run.found : run ? {} : last || {};
        for (const k of ['down', 'up', 'ping']) {
          const text = run && shown[k] == null ? '…' : num(shown[k]);
          const b = $(`[data-k="${k}"]`);
          if (b.textContent !== text) b.textContent = text;
        }
        const words = run ? `Testing ${run.step}…`
          : note || (last ? `An estimate, tested ${ago(last.at)}.` : 'Uses up to 25 MB. Cloudflare will see your IP address.');
        if ($('.spd-note').textContent !== words) $('.spd-note').textContent = words;
        const go = run ? 'Stop' : 'Start';
        if ($('.spd-go').textContent !== go) $('.spd-go').textContent = go;
      },
    };
    $('.spd-go').addEventListener('click', () => (run ? run.stop.abort() : start()));
    views.add(view);
    view.paint();
    store.get(LAST).then((r) => { last = r[LAST] || last; view.paint(); });
  },
};
