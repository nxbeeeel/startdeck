// What goes into a backup. Manual Export, automatic backups and the rescue file all use this, so
// they always leave out the same things.
import * as store from './store.js';

/** Everything saved, without what must stay on this computer. */
export function withoutPrivate(all) {
  delete all['broken:state']; // a damaged old setup kept by the start-fresh button can still hold the private details below
  // Sign-ins, caches and Keep watching history stay on this computer, and so does the automatic backups switch and its record.
  for (const k of Object.keys(all)) if (/^(pinterest|gitlab|jira|github|gacc|upd|watch|speed):/.test(k) || k === 'popicons' || k === 'autobk') delete all[k];
  // The Events widget's calendar link is a secret address (anyone with it can read the calendar):
  // it stays on this computer too. After a restore, the widget asks to connect again.
  for (const p of Array.isArray(all.state?.profiles) ? all.state.profiles : []) {
    for (const w of Array.isArray(p?.widgets) ? p.widgets : []) {
      if (w?.type === 'agenda' && w.data?.url) { w.data = { ...w.data }; delete w.data.url; }
      // Gmail addresses taken off the Google widget's list are personal too.
      if (w?.data?.hidden) w.data = { ...w.data, hidden: [] };
    }
  }
  return all;
}

/** The text of a backup file. (The Bookmarks widget only ever stores which folder you chose.) */
export async function backupText() {
  return JSON.stringify({ betterTab: 1, ...withoutPrivate(await store.getAll()) }, null, 1);
}
