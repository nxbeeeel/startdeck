// Automatic backups. Off until you turn them on. Saved as ordinary files in
// Downloads/Startdeck backups, so they stay on this computer even if Startdeck is removed, and the
// Import button reads them. At most one a day, only when something changed, newest 10 kept.
// Chrome's "downloads" permission is asked for when you turn it on, and given back when you turn it off.
import { BROWSER } from './browser-name.js';
import * as store from './store.js';
import { backupText } from './backup.js';
import { fmtTime } from './timefmt.js';
import { note } from './quiet-errors.js';

const KEY = 'autobk'; // { on, last, hash, files: [download ids], error, errorAt, refused }
export const FOLDER = 'Startdeck backups';
const KEEP = 10;
const DAY = 864e5;
const RETRY = 36e5; // after a failure, try again an hour later
const NEEDS = { permissions: ['downloads'] };

let info = {};
const listeners = new Set();
export const onBackupChange = (fn) => listeners.add(fn);
const tell = () => listeners.forEach((fn) => { try { fn(info); } catch (e) { note('backup listener', e); } });
export const backupInfo = () => info;

async function read() { info = (await store.get(KEY))[KEY] || {}; return info; }
async function write(change) {
  info = { ...(await read()), ...change };
  await store.set({ [KEY]: info });
  tell();
}
store.onChange((changes) => { if (changes[KEY]) read().then(tell); });

/** Turning it on. Must follow a click: Chrome only asks then. */
export async function turnOnBackups() {
  let ok = false;
  try { ok = await chrome.permissions.request(NEEDS); } catch (e) { note('downloads request failed', e); }
  if (!ok) return write({ on: false, refused: true });
  await write({ on: true, refused: false, error: null });
  await runAutoBackup({ force: true });
}
export async function turnOffBackups() {
  await write({ on: false, refused: false, error: null });
  try { await chrome.permissions.remove(NEEDS); } catch (e) { note('downloads removal failed', e); }
}

const pad = (n) => String(n).padStart(2, '0');
const fileName = (d) => `${FOLDER}/startdeck-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
async function hashOf(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function finished(id) {
  for (const end = Date.now() + 60000; Date.now() < end; await new Promise((r) => setTimeout(r, 200))) {
    const [item] = await chrome.downloads.search({ id });
    if (!item || item.state === 'interrupted') throw new Error(item?.error === 'USER_CANCELED' ? 'The save was cancelled' : `${BROWSER} stopped the save${item?.error ? ` (${item.error})` : ''}`);
    if (item.state === 'complete') return;
  }
  throw new Error('The save didn’t finish');
}
/** Keeps the newest 10. Only files Chrome still remembers downloading can be removed. */
async function prune(ids) {
  for (const id of ids.slice(0, -KEEP)) {
    try { await chrome.downloads.removeFile(id); } catch { /* already gone */ }
    try { await chrome.downloads.erase({ id }); } catch { /* not in the list any more */ }
  }
  return ids.slice(-KEEP);
}

/** Saves a backup if one is due. force: the "Back up now" button and switching on. */
export function runAutoBackup({ force = false, now = Date.now() } = {}) {
  // One at a time, however many new tabs are open.
  return navigator.locks.request('startdeck-backup', async () => {
    await read();
    if (!info.on) return;
    if (!force && (info.error ? now - info.errorAt < RETRY : now - (info.last || 0) < DAY)) return;
    try {
      if (!(await chrome.permissions.contains(NEEDS))) throw new Error(`${BROWSER}’s OK to save downloads was removed. Turn automatic backups off and on again`);
      const text = await backupText();
      const hash = await hashOf(text);
      if (!force && !info.error && hash === info.hash) return;
      const id = await chrome.downloads.download({
        url: 'data:application/json;charset=utf-8,' + encodeURIComponent(text),
        filename: fileName(new Date(now)), conflictAction: 'uniquify', saveAs: false,
      });
      const files = [...(info.files || []), id];
      await write({ files }); // noted at once, so a tab closed mid-save doesn't lose track of it
      try { await finished(id); } catch (e) {
        await write({ files: files.filter((x) => x !== id) }); // a save that failed isn't one of the 10 kept
        throw e;
      }
      await write({ last: now, hash, files: await prune(files), error: null, errorAt: null });
    } catch (e) {
      note('automatic backup failed', e);
      await write({ error: e?.message || 'Something went wrong', errorAt: now });
    }
  });
}

const when = (ts) => {
  const d = new Date(ts), today = new Date();
  const time = fmtTime(d);
  return d.toDateString() === today.toDateString() ? `today at ${time}` : `${d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })} at ${time}`;
};
/** The line under the switch in Settings. */
export function backupStatus() {
  if (info.refused) return `${BROWSER} didn’t allow it, so automatic backups are still off.`;
  if (!info.on) return '';
  const last = info.last ? `Last backup: ${when(info.last)}` : 'No backup made yet';
  return info.error ? `Last try failed: ${info.error}. ${last}.` : `${last}, in Downloads › ${FOLDER}.`;
}

/** Call once per new tab: loads the record, then saves if a day has passed. */
export async function initBackups() {
  await read();
  tell();
  setTimeout(() => runAutoBackup().catch((e) => note('automatic backup failed', e)), 1500);
}
