// Website access, asked for one site at a time.
//
// Startdeck installs with no access to any website. When a widget first needs one (Gmail accounts,
// GitHub, Pinterest, a calendar link…), siteFetch() asks for that site only:
//   - straight after a click, with Chrome's own "Allow?" window
//   - otherwise (a new tab just opened) with a small card, because Chrome only lets us ask on a click
// Settings → Website access lists what's allowed and turns it off again.
import * as store from './store.js';
import { note } from './quiet-errors.js';

const api = globalThis.chrome?.permissions;
export const EVERY_SITE = 'https://*/*';
const LATER = 'access:later'; // sites you said "Not now" to: listed in Settings, not asked about again

const NAMES = {
  'mail.google.com': 'Gmail', 'github.com': 'GitHub', 'www.pinterest.com': 'Pinterest', 'api.pinterest.com': 'Pinterest sign-in',
  'calendar.google.com': 'Google Calendar', 'gitlab.com': 'GitLab', 'itunes.apple.com': 'App Store icons',
};
/** "https://github.com/x" → "https://github.com/*" (null when it isn't a web address) */
export function originOf(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? `${u.protocol}//${u.hostname}/*` : null; } catch { return null; }
}
export function siteName(origin) {
  const host = origin.replace(/^\w+:\/\/|^\*:\/\/|\/\*$/g, '');
  return NAMES[host] || host.replace(/^\*\.|^www\./g, '');
}

/** Outside the extension (a local preview) there is nothing to ask, so the answer is yes. */
export async function hasAccess(origins) {
  if (!api) return true;
  try { return await api.contains({ origins: [].concat(origins) }); } catch { return false; }
}
const listeners = new Set();
export const onAccess = (fn) => listeners.add(fn);
const tell = () => listeners.forEach((fn) => { try { fn(); } catch (e) { note('access listener', e); } });
api?.onAdded.addListener(tell);
api?.onRemoved.addListener(tell);

/** Chrome's own "Allow?" window. Must follow a click. */
export async function requestAccess(origins) {
  if (!api) return true;
  origins = [].concat(origins);
  try {
    const ok = await api.request({ origins });
    if (ok) await setLater((l) => l.filter((o) => !origins.includes(o)));
    return ok;
  } catch (e) { note('access request failed', e); return false; }
}
export async function dropAccess(origins) {
  if (!api) return false;
  try { return await api.remove({ origins: [].concat(origins) }); } catch (e) { note('access removal failed', e); return false; }
}
/** Sites allowed now (without the streaming ones, which have their own switches). */
export async function allowedOrigins() {
  try { return (await api?.getAll())?.origins || []; } catch { return []; }
}
export async function laterOrigins() { return (await store.get(LATER))[LATER] || []; }
async function setLater(change) {
  const next = [...new Set(change(await laterOrigins()))];
  await store.set({ [LATER]: next });
}
export const askLater = (origins) => setLater((l) => [...l, ...origins]);

/* ---------- the card ---------- */
const wanted = new Set();
let showCard = null;
/** app.js draws the card: fn(origins) with the sites waiting for an answer. */
export function onWanted(fn) { showCard = fn; if (wanted.size) fn([...wanted]); }
export const clearWanted = () => wanted.clear();

const asking = new Map(); // origin -> the request in progress, so two widgets don't ask twice
async function obtain(origin) {
  if (await hasAccess(origin)) return true;
  if ((await laterOrigins()).includes(origin) && !navigator.userActivation?.isActive) return false;
  if (navigator.userActivation?.isActive) {
    if (!asking.has(origin)) asking.set(origin, requestAccess(origin).finally(() => asking.delete(origin)));
    if (await asking.get(origin)) return true;
    await askLater([origin]);
    return false;
  }
  if (!wanted.has(origin)) { wanted.add(origin); showCard?.([...wanted]); }
  return false;
}

export class AccessError extends Error {
  constructor(origin) {
    super(`Startdeck needs your OK to read ${siteName(origin)}.`);
    this.name = 'AccessError';
    this.origin = origin;
  }
}
/** Throws AccessError when the site isn't allowed. */
export async function needAccess(url) {
  const origin = originOf(url);
  if (origin && !(await obtain(origin))) throw new AccessError(origin);
}
/** fetch() for sites that need your OK first. */
export async function siteFetch(url, opts) {
  await needAccess(url);
  return fetch(url, opts);
}
