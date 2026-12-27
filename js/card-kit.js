// Small pieces shared by the flat cards (countdown, own quotes). Styled like the prayer card.
export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

export const button = (cls, text, onClick) => {
  const b = el('button', cls, text);
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick);
  return b;
};

/** The thin line with the red dot, `part` from 0 to 1 (null: an empty line). */
export function progress(part) {
  const t = el('div', 'pt-track');
  t.setAttribute('aria-hidden', 'true');
  if (part == null) return t;
  const done = el('u'), dot = el('b');
  done.style.width = dot.style.left = part * 100 + '%';
  t.append(done, dot);
  return t;
}
