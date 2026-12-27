// The Chrome Web Store sender, against a pretend store. Nothing leaves this computer. node tests/store.mjs
import assert from 'node:assert/strict';
import { store, compare } from '../scripts/store.mjs';

const rev = (state, crxVersion) => ({ state, distributionChannels: [{ crxVersion }] });
function pretend({ statuses, upload = { uploadState: 'SUCCEEDED', crxVersion: '1.4.0' }, publish = { state: 'PENDING_REVIEW' }, code = 200 }) {
  const calls = [];
  const fetch = async (url, o = {}) => {
    const what = url.split(':').pop(); calls.push(what);
    assert.ok(url.startsWith('https://chromewebstore.googleapis.com/')); assert.equal(o.headers.Authorization, 'Bearer secret-token');
    if (what === 'upload') { assert.ok(url.includes('/upload/v2/publishers/p/items/i')); assert.equal(String(o.body), 'zip'); }
    const body = what === 'fetchStatus' ? (statuses.length > 1 ? statuses.shift() : statuses[0]) : what === 'upload' ? upload : publish;
    return new Response(JSON.stringify(body), { status: what === 'fetchStatus' ? 200 : code });
  };
  const lines = [];
  return { calls, lines, s: store({ publisher: 'p', item: 'i', token: 'secret-token', fetch, wait: 1, tries: 3, log: (l) => lines.push(l) }) };
}
const live = { publishedItemRevisionStatus: rev('PUBLISHED', '1.3.2') };
let n = 0;
const test = async (name, fn) => { try { await fn(); console.log('PASS', name); } catch (e) { n++; console.log('FAIL', name, e.message); } };
const refuses = async (o, why) => { const t = pretend(o); await assert.rejects(t.s.submit('zip', '1.4.0'), why); return t.calls; };

await test('version order', () => { assert.equal(compare('1.10.0', '1.9.9'), 1); assert.equal(compare('1.3', '1.3.0'), 0); assert.equal(compare('1.3.1', '1.3.2'), -1); });
await test('uploads, then submits', async () => { const t = pretend({ statuses: [live] }); assert.equal(await t.s.submit('zip', '1.4.0'), 'submitted'); assert.deepEqual(t.calls, ['fetchStatus', 'upload', 'publish']); });
await test('waits for a slow upload', async () => { const t = pretend({ statuses: [live, { ...live, lastAsyncUploadState: 'IN_PROGRESS' }, { ...live, lastAsyncUploadState: 'SUCCEEDED' }], upload: { uploadState: 'UPLOAD_IN_PROGRESS' } }); await t.s.submit('zip', '1.4.0'); assert.equal(t.calls.at(-1), 'publish'); });
await test('an upload that never finishes is not submitted', async () => assert.ok(!(await refuses({ statuses: [{ ...live, lastAsyncUploadState: 'IN_PROGRESS' }], upload: { uploadState: 'IN_PROGRESS' } }, /did not finish/)).includes('publish')));
await test('a failed upload is not submitted', async () => assert.ok(!(await refuses({ statuses: [live], upload: { uploadState: 'FAILED' } }, /did not finish/)).includes('publish')));
await test('the wrong version is not submitted', async () => assert.ok(!(await refuses({ statuses: [live], upload: { uploadState: 'SUCCEEDED', crxVersion: '1.3.9' } }, /expected 1\.4\.0/)).includes('publish')));
await test('a version in review is left alone', async () => assert.deepEqual(await refuses({ statuses: [{ ...live, submittedItemRevisionStatus: rev('PENDING_REVIEW', '1.3.9') }] }, /is PENDING_REVIEW/), ['fetchStatus']));
await test('running twice does nothing the second time', async () => { const t = pretend({ statuses: [{ ...live, submittedItemRevisionStatus: rev('PENDING_REVIEW', '1.4.0') }] }); await t.s.submit('zip', '1.4.0'); assert.deepEqual(t.calls, ['fetchStatus']); });
await test('already live does nothing', async () => { const t = pretend({ statuses: [{ publishedItemRevisionStatus: rev('PUBLISHED', '1.4.0') }] }); assert.equal(await t.s.submit('zip', '1.4.0'), 'live'); assert.deepEqual(t.calls, ['fetchStatus']); });
await test('an older version is refused', async () => assert.deepEqual(await refuses({ statuses: [{ publishedItemRevisionStatus: rev('PUBLISHED', '1.5.0') }] }, /newer than/), ['fetchStatus']));
await test('a rejected version can be replaced', async () => { const t = pretend({ statuses: [{ ...live, submittedItemRevisionStatus: rev('REJECTED', '1.3.9') }] }); assert.equal(await t.s.submit('zip', '1.4.0'), 'submitted'); });
await test('a policy warning stops it', async () => assert.deepEqual(await refuses({ statuses: [{ ...live, warned: true }] }, /policy warning/), ['fetchStatus']));
await test('a store error stops it, and the token is never shown', async () => { const t = pretend({ statuses: [live], code: 403 }); await assert.rejects(t.s.submit('zip', '1.4.0'), (e) => /403/.test(e.message) && !/secret-token/.test(e.message + t.lines)); });
await test('store warnings are shown', async () => { const t = pretend({ statuses: [live], publish: { state: 'PENDING_REVIEW', warningInfo: { warnings: [{ reason: 'X', description: 'slow review' }] } } }); await t.s.submit('zip', '1.4.0'); assert.ok(t.lines.some((l) => l.includes('slow review'))); });
await test('missing settings are refused', () => assert.throws(() => store({ publisher: '', item: 'i', token: 't' }), /all needed/));
process.exit(n ? 1 : 0);
