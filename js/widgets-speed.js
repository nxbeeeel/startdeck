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
  const signal = within(stop, 6000); // a busy line can take seconds to answer at first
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

// One connection seldom fills a line, so each way runs six side by side (two on a slow line).
// What moved is noted as parts, [from, to, bytes], and the speed is read after the slow start,
// up to the moment the first of the six has nothing more to do.
const FILL = 3000; // no new requests after this
const clamp = (n) => Math.round(Math.min(2e6, Math.max(25000, n)));

async function together(stop, first, budget, move) {
  const failed = new AbortController();
  const signal = AbortSignal.any([within(stop, 4500), failed.signal]);
  const began = performance.now(), parts = [], ends = [];
  let left = budget;
  const lane = async () => {
    let next = Math.min(clamp(first * 400), 4e5), last = 0; // bigger once a lane has shown its speed
    try {
      while (left > 0 && performance.now() < began + FILL) {
        const bytes = Math.min(next, left);
        left -= bytes;
        const t = performance.now();
        await move(bytes, signal, parts);
        last = performance.now();
        next = clamp((bytes / (last - t)) * 900); // about a second's worth for this lane
      }
    } finally { if (last) ends.push(last); }
  };
  try {
    await Promise.all(Array.from({ length: first < 250 ? 2 : 6 }, () => lane().catch((e) => {
      onlyTimeUp(e, stop);
    }).catch((e) => { failed.abort(); throw e; })));
  } finally { failed.abort(); }
  if (!parts.length) return null;
  const end = ends.length ? Math.min(...ends) : Math.max(...parts.map((p) => p[1]));
  const from = began + (end - began) / 4;
  let bytes = 0;
  for (const [f, t, n] of parts) bytes += (n * Math.max(0, Math.min(t, end) - Math.max(f, from))) / (t - f);
  return bytes / (end - from);
}

/** Bytes per millisecond coming down. */
async function download(stop) {
  const pull = async (bytes, signal, parts) => {
    let before = performance.now();
    const reader = (await ask(`/__down?bytes=${bytes}`, signal)).body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      const now = performance.now();
      parts.push([Math.min(before, now - 0.1), now, value.length]);
      before = now;
    }
  };
  // A small first piece says how big the next ones should be.
  const first = 200000, probe = [], t = performance.now();
  try { await pull(first, within(stop, 5000), probe); } catch (e) { onlyTimeUp(e, stop); if (!probe.length) throw e; }
  const own = probe.reduce((n, p) => n + p[2], 0) / (performance.now() - t);
  return (await together(stop, own, DOWN_CAP - first, pull)) ?? own;
}

/** Bytes per millisecond going up, or null when not even the first small piece got there in time. */
async function upload(stop, ping) {
  const data = new Uint8Array(2e6);
  for (let i = 0; i < data.length; i += 65536) crypto.getRandomValues(data.subarray(i, i + 65536));
  // A piece counts when the server has answered for it, so its bytes are spread over that time.
  const push = async (bytes, signal, parts) => {
    const t = performance.now();
    await (await ask('/__up', signal, { method: 'POST', body: data.subarray(0, bytes) })).arrayBuffer();
    parts.push([t, performance.now(), bytes]);
  };
  const first = 100000, probe = [];
  try { await push(first, within(stop, 4000), probe); } catch (e) { onlyTimeUp(e, stop); return null; }
  const took = probe[0][1] - probe[0][0];
  const own = first / Math.max(1, took - ping, took / 2);
  return (await together(stop, own, UP_CAP - first, push)) ?? own;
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
          : note || (last ? `A short test, ${ago(last.at)}. Other tests may read higher.` : 'Uses up to 25 MB. Cloudflare will see your IP address.');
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
