import { WATCH_SITES } from './watch-sites.js';
import { saveForLater } from './later.js';

// Startdeck's background service worker.
//
// Gmail accounts (js/google-widget.js) asks Gmail's inbox feed which email is signed in at
// /u/0, /u/1, … until a number isn't signed in. For that last number Gmail answers with an
// old-style "sign in required" (HTTP Basic auth), and when a page makes the request the browser
// pops up a Username / Password box over the new tab. Requests made here, in the background,
// never show that box: the answer just comes back as "not signed in".

// Second safeguard: take the "sign in required" header off Gmail's feed replies to these requests,
// so there's nothing a browser could show a sign-in box for. Re-added each time this worker starts
// (session rules last until the browser closes). If a browser refuses it, nothing else changes.
const NO_SIGNIN_BOX = {
  id: 1,
  priority: 1,
  action: { type: 'modifyHeaders', responseHeaders: [{ header: 'www-authenticate', operation: 'remove' }] },
  condition: { urlFilter: '|https://mail.google.com/mail/u/*/feed/atom', resourceTypes: ['xmlhttprequest', 'other'] },
};
try {
  chrome.declarativeNetRequest?.updateSessionRules({ removeRuleIds: [1], addRules: [NO_SIGNIN_BOX] }).catch(() => {});
} catch { /* not supported: the background request alone already avoids the box */ }

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

async function readGmailSlot(u) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    // Don't follow a redirect to Google's sign-in page; a signed-in inbox answers on its own.
    const r = await fetch(`https://mail.google.com/mail/u/${u}/feed/atom`, { credentials: 'include', redirect: 'manual', cache: 'no-store', signal: ctrl.signal });
    if (r.type === 'opaqueredirect' || !r.ok) return null;
    const xml = await r.text();
    // <title>Gmail - Inbox for name@gmail.com</title>
    const email = ((xml.match(/<title>([^<]*)<\/title>/) || [])[1]?.match(EMAIL) || xml.match(EMAIL) || [])[0];
    return email ? { index: u, email } : null;
  } catch {
    return { error: true }; // offline, or took too long: not the same as "nobody signed in here"
  } finally {
    clearTimeout(t);
  }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // Only Startdeck's own pages ask (content scripts on websites never send this).
  if (msg?.type !== 'gmail-slot' || sender.id !== chrome.runtime.id || sender.tab?.url?.startsWith('http')) return false;
  readGmailSlot(Number(msg.u) | 0).then(reply);
  return true; // reply comes later
});

/* ---------- Keep watching: readers only on the services you allowed ---------- */
async function syncWatch() {
  const have = new Set((await chrome.scripting.getRegisteredContentScripts()).map((s) => s.id));
  for (const [id, site] of Object.entries(WATCH_SITES)) {
    const allowed = [];
    for (const o of [...site.origins, ...(site.more || [])]) if (await chrome.permissions.contains({ origins: [o] })) allowed.push(o);
    const key = `watch-${id}`;
    if (!allowed.length) { if (have.has(key)) await chrome.scripting.unregisterContentScripts({ ids: [key] }); continue; }
    const script = { id: key, matches: allowed.map((o) => (site.matches ? site.matches(o) : o)), js: site.js, runAt: 'document_idle', persistAcrossSessions: true };
    if (have.has(key)) await chrome.scripting.updateContentScripts([script]);
    else await chrome.scripting.registerContentScripts([script]);
  }
}
let syncing = Promise.resolve();
const sync = () => { syncing = syncing.then(syncWatch).catch((e) => console.debug('[Startdeck] watch sync', e)); };
chrome.permissions.onAdded.addListener(sync);
chrome.permissions.onRemoved.addListener(sync);

/* ---------- updates from the Chrome Web Store ---------- */
// Chrome installs a new version by itself once Startdeck isn't open anywhere. With a new tab always
// open that can take a while, so open tabs offer a Refresh button (app.js reads 'upd:ready').
chrome.runtime.onUpdateAvailable.addListener((d) => { chrome.storage.local.set({ 'upd:ready': d.version }); });
chrome.runtime.onInstalled.addListener((d) => {
  chrome.storage.local.remove('upd:ready');
  if (d.reason === 'update' && d.previousVersion !== chrome.runtime.getManifest().version) chrome.storage.local.set({ 'upd:just': chrome.runtime.getManifest().version });
  sync();
});

/* ---------- "Save for later" in the right-click menu (off until turned on in Settings) ---------- */
const SAVE_PAGE = 'later-page', SAVE_LINK = 'later-link';
const WEB = ['http://*/*', 'https://*/*'];
function onMenu(info, tab) {
  if (info.menuItemId === SAVE_LINK) saveForLater({ url: info.linkUrl, title: info.selectionText || info.linkUrl });
  else if (info.menuItemId === SAVE_PAGE) saveForLater({ url: info.pageUrl, title: tab?.title });
}
// chrome.contextMenus is only there once the permission has been given.
const listen = () => { if (chrome.contextMenus && !chrome.contextMenus.onClicked.hasListener(onMenu)) chrome.contextMenus.onClicked.addListener(onMenu); };
listen();
let menuWork = Promise.resolve(); // one rebuild at a time, or two could add the same item twice
function buildMenu() {
  menuWork = menuWork.then(async () => {
    listen();
    if (!chrome.contextMenus) return;
    const { state } = await chrome.storage.local.get('state');
    await chrome.contextMenus.removeAll();
    if (!state?.settings?.laterOn) return;
    chrome.contextMenus.create({ id: SAVE_PAGE, title: 'Save page for later', contexts: ['page'], documentUrlPatterns: WEB });
    chrome.contextMenus.create({ id: SAVE_LINK, title: 'Save link for later', contexts: ['link'], targetUrlPatterns: WEB });
  }).catch((e) => console.debug('[Startdeck] menu', e));
}
chrome.permissions.onAdded.addListener(buildMenu);
chrome.runtime.onInstalled.addListener(buildMenu);
chrome.runtime.onStartup.addListener(buildMenu);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.state && !!changes.state.oldValue?.settings?.laterOn !== !!changes.state.newValue?.settings?.laterOn) buildMenu();
});
