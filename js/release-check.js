// "New version" notice for copies installed from GitHub (loaded from a folder). Chrome updates a
// Chrome Web Store copy by itself, so a store copy never comes here to GitHub.
// Nothing about you or your setup is sent: it is one plain request for the newest release's number.
import { BROWSER } from './browser-name.js';
import * as store from './store.js';
import { note } from './quiet-errors.js';

export const LATEST_URL = 'https://api.github.com/repos/nxbeeeel/startdeck/releases/latest';
export const RELEASE_PAGE = 'https://github.com/nxbeeeel/startdeck/releases/latest';
export const STORE_PAGE = 'https://chromewebstore.google.com/detail/plmjnjdimmopoocjgieifcgonmhkkjmd';
export const STEPS = `1. Export a backup (Settings, Advanced, Backup).\n2. Download startdeck.zip and unzip it.\n3. Copy everything in the new Startdeck folder into the same folder you loaded before, replacing files.\n4. At ${BROWSER.toLowerCase()}://extensions, press reload on Startdeck.\nDon’t press Remove.`;
const KEY = 'upd:gh'; // { at: last try, latest: newest version seen, skipped: version not to show again }
const DAY = 24 * 60 * 60 * 1000;

/**
 * Loaded from a folder, and not a store copy. Chrome reports "development" only for a folder, and
 * only a copy that Chrome updates by itself has update_url in its manifest.
 */
export const isFolderCopy = (manifest, installType) => installType === 'development' && !manifest?.update_url;

export async function folderCopy() {
  try { return isFolderCopy(chrome.runtime.getManifest(), (await chrome.management.getSelf()).installType); }
  catch { return false; } // not sure: never contact GitHub
}

/** "v1.10.0" → [1, 10, 0], or null when it isn't a plain version number. */
const parts = (v) => (/^v?\d{1,6}(\.\d{1,6}){0,3}$/.test(v) ? v.replace('v', '').split('.').map(Number) : null);
export function newer(a, b) {
  const x = parts(a), y = parts(b);
  if (!x || !y) return false;
  for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

const read = async () => (await store.get(KEY))[KEY] || {};
export const skipVersion = async (version) => store.set({ [KEY]: { ...await read(), skipped: version } });

/**
 * Asks GitHub at most once a day (always when `force`, for "Check now").
 * Gives { ok, version, skipped }: ok is false if GitHub could not be asked just now,
 * version is set only when it is newer than this copy.
 */
export async function checkRelease(current, { force = false } = {}) {
  let s = await read(), ok = true;
  if (force || !s.at || Math.abs(Date.now() - s.at) >= DAY) {
    await store.set({ [KEY]: { ...s, at: Date.now() } }); // first, so a failure also waits a day
    try {
      const r = await fetch(LATEST_URL, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`GitHub said ${r.status}`);
      const tag = String((await r.json()).tag_name);
      if (!parts(tag)) throw new Error('no version number in the release');
      await store.set({ [KEY]: { ...await read(), latest: tag.replace('v', '') } });
    } catch (e) { note('release check', e); ok = false; }
    s = await read();
  }
  const version = s.latest && newer(s.latest, current) ? s.latest : '';
  return { ok, version, skipped: !!version && s.skipped === version };
}
