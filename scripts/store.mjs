// Sends a zip to the Chrome Web Store and submits it for review.
//   node scripts/store.mjs status
//   node scripts/store.mjs submit <zip> <version>
// Needs CWS_PUBLISHER_ID, CWS_ITEM_ID and CWS_TOKEN (a short-lived access token). Never prints the token.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const HOST = 'https://chromewebstore.googleapis.com';
const short = (s) => String(s || '').replace(/^UPLOAD_/, '');
const versionOf = (rev) => rev?.distributionChannels?.[0]?.crxVersion || '';

export const compare = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1;
  return 0;
};

export function store({ publisher, item, token, fetch = globalThis.fetch, wait = 5000, tries = 36, log = console.log }) {
  if (!publisher || !item || !token) throw new Error('CWS_PUBLISHER_ID, CWS_ITEM_ID and CWS_TOKEN are all needed.');
  const name = `publishers/${encodeURIComponent(publisher)}/items/${encodeURIComponent(item)}`;
  const call = async (url, options = {}) => {
    const r = await fetch(HOST + url, { ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers } });
    const text = await r.text();
    if (!r.ok) throw new Error(`The store answered ${r.status}: ${text.slice(0, 1500)}`);
    return text ? JSON.parse(text) : {};
  };
  const status = () => call(`/v2/${name}:fetchStatus`);

  async function submit(zip, version) {
    const now = await status();
    if (now.takenDown || now.warned) throw new Error('The store has a policy warning on this item. Read it on the developer page first.');
    const live = versionOf(now.publishedItemRevisionStatus), sent = now.submittedItemRevisionStatus, sentState = sent?.state;
    log(`Live now: ${live || 'nothing'}. Last submission: ${sent ? `${versionOf(sent)} ${sentState}` : 'none'}.`);
    if (live && compare(version, live) <= 0) {
      if (compare(version, live) === 0) { log(`${version} is already live. Nothing to do.`); return 'live'; }
      throw new Error(`The store already has ${live}, which is newer than ${version}.`);
    }
    if (sentState === 'PENDING_REVIEW' || sentState === 'STAGED') {
      if (versionOf(sent) === version) { log(`${version} was already submitted (${sentState}). Nothing to do.`); return 'submitted'; }
      // Never cancel a review by itself: that is the owner's choice.
      throw new Error(`${versionOf(sent)} is ${sentState}. Wait for it, or cancel it on the developer page, then run this again.`);
    }
    const up = await call(`/upload/v2/${name}:upload`, { method: 'POST', body: zip });
    let state = short(up.uploadState);
    if (up.crxVersion && up.crxVersion !== version) throw new Error(`Uploaded ${up.crxVersion}, expected ${version}. Not submitted.`);
    for (let i = 0; state === 'IN_PROGRESS' && i < tries; i++) {
      await new Promise((r) => setTimeout(r, wait));
      state = short((await status()).lastAsyncUploadState);
    }
    if (state !== 'SUCCEEDED') throw new Error(`The upload did not finish (${state || 'no state'}). Not submitted.`);
    log(`Uploaded ${version}.`);
    const done = await call(`/v2/${name}:publish`, { method: 'POST' });
    for (const w of done.warningInfo?.warnings || []) log(`Store warning: ${w.reason}: ${w.description}`);
    if (!['PENDING_REVIEW', 'PUBLISHED', 'STAGED'].includes(done.state)) throw new Error(`Unexpected answer after submitting: ${done.state || 'no state'}. Check the developer page.`);
    log(`Submitted ${version}: ${done.state}.`);
    return 'submitted';
  }
  return { status, submit };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [what, zip, version] = process.argv.slice(2);
  try {
    const s = store({ publisher: process.env.CWS_PUBLISHER_ID, item: process.env.CWS_ITEM_ID, token: process.env.CWS_TOKEN });
    if (what === 'status') {
      const n = await s.status();
      console.log(`Live: ${versionOf(n.publishedItemRevisionStatus) || 'nothing'}. Submission: ${versionOf(n.submittedItemRevisionStatus) || 'none'} ${n.submittedItemRevisionStatus?.state || ''}`);
    } else if (what === 'submit' && zip && version) await s.submit(readFileSync(zip), version);
    else throw new Error('Use: store.mjs status, or store.mjs submit <zip> <version>');
  } catch (e) { console.error(e.message); process.exit(1); }
}
