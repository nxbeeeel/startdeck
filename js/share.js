// Share Startdeck: copy the store link, or open it in an app. Fetched only when someone asks to
// share; nothing is sent anywhere until they click a place.
import { STORE_PAGE } from './release-check.js';

const WORDS = 'Startdeck, a free and open-source new tab page.';
const both = encodeURIComponent(`${WORDS} ${STORE_PAGE}`);
const link = encodeURIComponent(STORE_PAGE);
export const PLACES = [
  ['WhatsApp', `https://wa.me/?text=${both}`],
  ['X', `https://x.com/intent/post?text=${encodeURIComponent(WORDS)}&url=${link}`],
  ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${link}`],
  ['Email', `mailto:?subject=Startdeck&body=${both}`],
];

const CSS = `
dialog.add-sheet.share { width: min(360px, calc(100vw - 32px)); height: fit-content; max-height: calc(100vh - 24px); padding: 20px; overflow: auto; }
.share h2 { margin: 0 0 6px; font-size: 17px; }
.share p { margin: 0 0 14px; font-size: 13.5px; color: rgba(255,255,255,.66); }
.share .btn { display: block; width: 100%; box-sizing: border-box; margin-top: 8px; text-align: center; text-decoration: none; }
.share .btn:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
@media (prefers-reduced-motion: reduce) { dialog.add-sheet.share[open] { animation: none; } }
`;

export function openShare() {
  if (document.querySelector('dialog.share')) return;
  if (!document.getElementById('shareStyle')) {
    const s = document.createElement('style');
    s.id = 'shareStyle';
    s.textContent = CSS;
    document.head.append(s);
  }
  const d = document.createElement('dialog');
  d.className = 'add-sheet share';
  d.setAttribute('aria-labelledby', 'shareTitle');
  d.innerHTML = `<h2 id="shareTitle">Share Startdeck</h2><p></p><button type="button" class="btn primary">Copy link</button><div></div><button type="button" class="btn ghost share-close">Close</button>`;
  d.querySelector('p').textContent = WORDS;
  const copy = d.querySelector('.primary');
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(STORE_PAGE); copy.textContent = 'Copied'; } catch { copy.textContent = 'Couldn’t copy'; }
  });
  copy.setAttribute('aria-live', 'polite');
  for (const [name, url] of PLACES) {
    const a = document.createElement('a');
    a.className = 'btn ghost';
    a.href = url;
    a.textContent = name;
    if (!url.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    d.querySelector('div').append(a);
  }
  d.querySelector('.share-close').addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}
