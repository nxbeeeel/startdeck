// Bookmarks widget: the links in one Chrome bookmarks folder.
// Chrome's "bookmarks" permission is asked for when the widget is added, never at install.
// Nothing about your bookmarks is saved except which folder you chose (its number, when it was
// made, and its name). Titles and links are read from Chrome each time and drawn on screen only.
import { BROWSER } from './browser-name.js';
import { note } from './quiet-errors.js';

const NEEDS = { permissions: ['bookmarks'] };
const MOST = 300; // rows drawn for one folder
const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/></svg>';
const FOLDER_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 6.5A1.5 1.5 0 0 1 5.5 5h4l2 2.2h7A1.5 1.5 0 0 1 20 8.700V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/></svg>';
const CHEVRON = '<svg class="bm-go" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M9 6l6 6-6 6"/></svg>';

const askAccess = async () => {
  try { return await chrome.permissions.request(NEEDS); } catch (e) { note('bookmarks request failed', e); return false; }
};
const allowed = async () => {
  try { return (await chrome.permissions.contains(NEEDS)) && !!chrome.bookmarks; } catch { return false; }
};

const live = new Set(); // the widgets on screen, redrawn when bookmarks change
let timer = 0;
export function redrawBookmarks() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    for (const w of [...live]) { if (w.body.isConnected) w.draw(); else live.delete(w); }
  }, 80);
}
let watching = false;
function watch() {
  if (watching || !chrome.bookmarks) return;
  watching = true;
  for (const ev of ['onCreated', 'onRemoved', 'onChanged', 'onMoved', 'onChildrenReordered', 'onImportEnded']) chrome.bookmarks[ev]?.addListener(redrawBookmarks);
}

const getNode = async (id) => { try { return (await chrome.bookmarks.get(id))[0] || null; } catch { return null; } };

/** The chosen folder. Falls back to the only folder with the same name (a restored backup on
    another computer, or a folder deleted and made again). */
async function chosen(d) {
  const node = await getNode(d.folder);
  if (node && !node.url && (node.dateAdded === d.added || node.title === d.name)) return node;
  const same = d.name ? (await chrome.bookmarks.search({ title: d.name })).filter((n) => !n.url && n.title === d.name) : [];
  return same.length === 1 ? same[0] : null;
}

/** An address the page may link to: http and https only, so a bookmark can never run code here. */
function webAddress(url) {
  try { const u = new URL(url); return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null; } catch { return null; }
}
function favicon(url) {
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', url);
  u.searchParams.set('size', '64');
  return u.href;
}

// Chrome answers with a grey globe for a site it has no icon for. Those get a letter tile instead.
const bytes = async (src) => new Uint8Array(await (await fetch(src)).arrayBuffer()).join();
let globe = null;
async function letterIfBlank(img, name) {
  try {
    globe ||= bytes(favicon('http://no-icon.invalid/'));
    if ((await bytes(img.src)) === (await globe)) img.replaceWith(el('span', 'bm-ico bm-letter', (name.match(/[\p{L}\p{N}]/u)?.[0] || '•').toUpperCase()));
  } catch (e) { note('bookmark icon', e); }
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
function message(body, text, button, onClick) {
  const box = el('div', 'bm-empty');
  const art = el('span', 'bm-art');
  art.innerHTML = ICON;
  box.append(art, el('p', '', text));
  if (button) {
    const b = el('button', '', button);
    b.type = 'button';
    b.addEventListener('click', onClick);
    box.append(b);
  }
  body.replaceChildren(box);
}

function linkRow(node, url) {
  const a = el('a', 'bm-row');
  a.href = url;
  a.title = `${node.title || url}\n${url}`;
  a.rel = 'noreferrer';
  const img = el('img', 'bm-ico');
  img.alt = '';
  img.src = favicon(url);
  const name = node.title || new URL(url).hostname;
  a.append(img, el('span', 'bm-name', name));
  letterIfBlank(img, name);
  return a;
}
function folderRow(node, open) {
  const b = el('button', 'bm-row bm-folder');
  b.type = 'button';
  const ico = el('span', 'bm-ico');
  ico.innerHTML = FOLDER_ICON;
  b.append(ico, el('span', 'bm-name', node.title || 'Untitled folder'));
  b.insertAdjacentHTML('beforeend', CHEVRON);
  b.addEventListener('click', open);
  return b;
}

function mount(body, w, api) {
  const d = w.data;
  const title = body.closest('.widget')?.querySelector('.w-name');
  let path = []; // folders opened inside the chosen one
  let turn = 0;
  async function draw() {
    const mine = ++turn;
    const ok = await allowed();
    if (mine !== turn) return;
    api.setCount('');
    if (!ok) {
      message(body, 'Startdeck needs your OK to show your bookmarks.', 'Allow bookmarks', async () => { if (await askAccess()) draw(); });
      return;
    }
    watch();
    if (!d.folder) { message(body, 'Show the links from one of your bookmark folders.', 'Choose a folder', () => api.connect()); return; }
    const root = await chosen(d);
    if (mine !== turn) return;
    if (!root) { message(body, `Startdeck can’t find the folder “${d.name || ''}”. It may have been deleted.`, 'Choose another', () => api.connect()); return; }
    if (d.folder !== root.id || d.added !== root.dateAdded || d.name !== root.title) {
      Object.assign(d, { folder: root.id, added: root.dateAdded, name: root.title });
      api.save();
    }
    if (title) title.textContent = root.title || 'Bookmarks';

    // Walk down to the open subfolder, dropping anything that has since gone.
    let here = root;
    const kept = [];
    for (const id of path) {
      const next = await getNode(id);
      if (!next || next.url || next.parentId !== here.id) break;
      kept.push(id); here = next;
    }
    const kids = await chrome.bookmarks.getChildren(here.id);
    if (mine !== turn) return;
    path = kept;

    const usable = kids.map((n) => ({ n, url: n.url ? webAddress(n.url) : null })).filter((x) => !x.n.url || x.url);
    const hidden = kids.length - usable.length;
    const list = el('div', 'bm-list');
    for (const { n, url } of usable.slice(0, MOST)) {
      list.append(n.url ? linkRow(n, url) : folderRow(n, () => { path.push(n.id); draw(); }));
    }
    const scroll = el('div', 'bm-scroll');
    scroll.append(list);
    if (!kids.length) scroll.append(el('p', 'bm-note bm-middle', 'This folder is empty.'));
    if (usable.length > MOST) scroll.append(el('p', 'bm-note', `${usable.length - MOST} more in ${BROWSER}’s bookmarks.`));
    if (hidden) scroll.append(el('p', 'bm-note', hidden === 1 ? '1 link that isn’t a web page is not shown.' : `${hidden} links that aren’t web pages are not shown.`));
    const parts = [scroll];
    if (path.length) {
      const back = el('button', 'bm-back', here.title || 'Untitled folder');
      back.type = 'button';
      back.title = 'Back';
      back.insertAdjacentHTML('afterbegin', CHEVRON);
      back.addEventListener('click', () => { path.pop(); draw(); });
      parts.unshift(back);
    }
    body.replaceChildren(...parts);
  }
  live.add({ body, draw });
  draw();
}

/** Every folder, with how deep it sits. */
async function allFolders() {
  const out = [];
  const walk = (nodes, depth) => {
    for (const n of nodes) {
      if (n.url) continue;
      out.push({ node: n, depth, links: (n.children || []).filter((c) => c.url).length });
      walk(n.children || [], depth + 1);
    }
  };
  walk((await chrome.bookmarks.getTree())[0].children || [], 0);
  return out;
}

const connect = {
  title: 'Choose a folder',
  render(box, w, { done, close }) {
    const show = async () => {
      if (!(await allowed())) {
        message(box, 'Startdeck needs your OK to show your bookmarks.', 'Allow bookmarks', async () => { if (await askAccess()) show(); });
        return;
      }
      const list = el('div', 'bm-picker');
      for (const { node, depth, links } of await allFolders()) {
        const b = el('button', 'bm-pick' + (node.id === w.data.folder ? ' on' : ''));
        b.type = 'button';
        b.style.paddingLeft = `${10 + depth * 16}px`;
        const ico = el('span', 'bm-ico');
        ico.innerHTML = FOLDER_ICON;
        b.append(ico, el('span', 'bm-name', node.title || 'Untitled folder'), el('span', 'bm-num', links ? String(links) : ''));
        b.addEventListener('click', () => { Object.assign(w.data, { folder: node.id, added: node.dateAdded, name: node.title }); done(); });
        list.append(b);
      }
      const cancel = el('button', 'btn ghost', 'Cancel');
      cancel.type = 'button';
      cancel.addEventListener('click', close);
      const actions = el('div', 'wcn-actions');
      actions.append(el('span'), cancel);
      box.replaceChildren(list, actions);
    };
    show();
  },
};

export const bookmarkWidgets = {
  bookmarks: {
    name: 'Bookmarks',
    description: `The links from one of your ${BROWSER} bookmark folders.`,
    icon: ICON,
    showName: true, // the chosen folder's name
    theme: {}, // its own look ("Default"): silver white
    size: '4x2',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    create: () => ({}),
    askOnAdd: askAccess, // straight from the click that adds it
    mount,
    connect,
    settings: () => [
      { actions: [{ label: 'Stop reading bookmarks', run: () => { chrome.permissions.remove(NEEDS).catch((e) => note('bookmarks removal failed', e)); } }] },
    ],
  },
};
