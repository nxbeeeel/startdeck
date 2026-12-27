// The animated screen on the monitor in the Dark desk wallpaper: your own words, one at a time,
// with something moving. The graphs and meter are decoration, not real data; the four black and
// white styles also show how far today is, from the clock. Drawn on a small canvas over the
// monitor, at 12 to 25 frames a second, and not at all while the tab is hidden.

export const SCREEN_STYLES = [['off', 'Off'], ['slab', 'Slab'], ['dots', 'Dots'], ['relief', 'Relief'], ['instrument', 'Instrument'], ['monument', 'Monument'], ['glass', 'Glass'], ['card', 'Clean card'], ['terminal', 'Code terminal'], ['flip', 'Flip board'], ['neon', 'Neon']];
const MONO_STYLES = ['slab', 'relief', 'instrument', 'monument']; // drawn by desk-styles-mono.js
export const DEFAULT_WORDS = 'PLAN, FOCUS, BUILD, REVIEW, SHIP IT';
const MAX_LETTERS = 12, MAX_WORDS = 12;

const segmenter = new Intl.Segmenter();
const letters = (s) => Array.from(segmenter.segment(s), (x) => x.segment);

/** "plan, ship it" -> ['PLAN', 'SHIP IT']. Nothing usable gives the usual words. */
export function screenWords(text) {
  const list = String(text ?? '').split(',')
    .map((w) => letters(w.trim().replace(/\s+/g, ' ').toUpperCase()).slice(0, MAX_LETTERS).join('').trim())
    .filter(Boolean).slice(0, MAX_WORDS);
  return list.length ? list : DEFAULT_WORDS.split(', ');
}

// Positions are pixels of the picture at 2560 x 1440.
const PIC_W = 2560, PIC_H = 1440;
const BOX = { x: 990, y: 600, w: 610, h: 265 };
const SCREEN = 'M993 605 L1591 605 L1587 857 Q1292 838 996 857 Z';
const SANS = "Inter, -apple-system, sans-serif", MONO = 'ui-monospace, Menlo, monospace';
const RED = '#ff3b5c';
const FRAME = { slab: 40, relief: 50, instrument: 40, monument: 50 }; // ms a frame; the others 80
const val = (i, t) => (Math.sin(i * 1.7 + t * .9) + Math.sin(i * .6 - t * .5) + 2) / 4;

// 5 by 7 dot letters: one byte a row.
const FONT = { 0: '0E11131519110E', 1: '040C040404040E', 2: '0E11010204081F', 3: '1F02040201110E', 4: '02060A121F0202', 5: '1F101E0101110E', 6: '0608101E11110E', 7: '1F010204080808', 8: '0E11110E11110E', 9: '0E11110F01020C',
  ':': '00040400040400', ' ': '00000000000000', '!': '04040404040004', '?': '0E110102040004', '.': '00000000000C0C', '-': '0000001F000000', "'": '0C040800000000', '&': '0C12140815120D',
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1C12111111121C', E: '1F10101E10101F', F: '1F10101E101010', G: '0E11101713110F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C', K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11111915131111', O: '0E11111111110E', P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404', U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '1111110A040404', Z: '1F01020408101F' };

function circle(g, x, y, r, fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function rect(g, x, y, w, h, fill, r = 0) { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }
function path(g, points, stroke, width) {
  g.strokeStyle = stroke; g.lineWidth = width; g.lineJoin = g.lineCap = 'round';
  g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
}
/** Text that shrinks until the widest it will get (`fit`) is within `max`. */
function type(g, text, x, y, { size, max, fit = text, fill, font = SANS, weight = 700, spacing = 0, align = 'left' }) {
  g.letterSpacing = spacing + 'px';
  g.font = `${weight} ${size}px ${font}`;
  const wide = g.measureText(fit).width;
  if (wide > max) { g.font = `${weight} ${size * max / wide}px ${font}`; g.letterSpacing = spacing * max / wide + 'px'; }
  g.textAlign = align; g.fillStyle = fill; g.fillText(text, x, y);
  g.letterSpacing = '0px';
}

// Each style draws one frame. t: seconds, word: the whole word, typed: what is on screen so far,
// on: the blink, p: how far through this word (0 to 1), n: letters typed.
const DRAW = {
  dots(g, { t, word, n, on, calm }) {
    rect(g, BOX.x, BOX.y, BOX.w, BOX.h, '#050608');
    const COLS = 54, ROWS = 22, P = 11, lit = new Array(COLS * ROWS);
    const set = (x, y, c) => { if (x >= 0 && x < COLS && y >= 0 && y < ROWS) lit[y * COLS + x] = c; };
    const all = letters(word), known = all.every((ch) => FONT[ch]);
    const columns = (chars) => chars.flatMap((ch) => {
      const h = FONT[ch];
      return [0, 1, 2, 3, 4, -1].map((c) => (c < 0 ? 0 : [0, 1, 2, 3, 4, 5, 6].reduce((col, r) => col | (parseInt(h.slice(r * 2, r * 2 + 2), 16) & (16 >> c) ? 1 << r : 0), 0)));
    }).slice(0, -1);
    const full = known ? columns(all).length : 0;
    const small = !known || full > 41; // too wide for the grid: its own, finer row
    const cols = known && n ? columns(all.slice(0, n)) : [];
    const showCaret = calm || on;
    if (!small) {
      cols.forEach((col, i) => { for (let r = 0; r < 7; r++) if (col >> r & 1) set(3 + i, 2 + r, '#f4f6fb'); });
      if (showCaret) for (let y = 2; y < 9; y++) set(3 + (n ? cols.length + 1 : 0), y, RED);
    }
    for (const [x, y] of [[49, 3], [50, 3], [49, 4], [50, 4]]) set(x, y, '#34d399');
    for (let i = 0; i < 16; i++) {
      const v = 1 + Math.round(val(i, t) * 8);
      for (let y = 0; y < v; y++) for (let a = 0; a < 2; a++) set(3 + i * 3 + a, 20 - y, i === 15 ? RED : y > v - 3 ? '#7aa2ff' : '#3b5bb5');
    }
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (small && y >= 1 && y <= 9 && x < 48) continue;
      circle(g, 1001 + x * P, 613 + y * P, 3.7, lit[y * COLS + x] || '#161a20');
    }
    if (!small) return;
    // Finer unlit dots where the grid was left out, so the board stays dotted all over.
    const k = known ? 44 / (full + 2) : 1, pitch = P * k, top = 613 + 5 * P - 3 * pitch, left = 1001 + 3 * P;
    for (let y = top - Math.floor((top - 613 - P) / pitch) * pitch; y < 613 + 9.5 * P; y += pitch) for (let x = left - Math.floor((left - 1001) / pitch) * pitch; x < 1001 + 47.5 * P; x += pitch) circle(g, x, y, 3.7 * k, '#161a20');
    if (!known) { type(g, all.slice(0, n).join(''), 1030, 695, { size: 64, max: 470, fit: word, fill: '#f4f6fb', font: MONO }); return; }
    cols.forEach((col, i) => { for (let r = 0; r < 7; r++) if (col >> r & 1) circle(g, left + i * pitch, top + r * pitch, 3.7 * k, '#f4f6fb'); });
    if (showCaret) for (let r = 0; r < 7; r++) circle(g, left + (n ? cols.length + 1 : 0) * pitch, top + r * pitch, 3.7 * k, RED);
  },

  glass(g, { t, word, typed, on }) {
    rect(g, BOX.x, BOX.y, BOX.w, BOX.h, '#0c1424');
    [['63,109,240', 1120, 690, 0], ['182,92,255', 1350, 800, 2], ['40,211,196', 1500, 660, 4]].forEach(([c, x, y, ph]) => {
      const cx = x + Math.sin(t / 4 + ph) * 70, cy = y + Math.cos(t / 5 + ph) * 30;
      const glow = g.createRadialGradient(cx, cy, 30, cx, cy, 200);
      glow.addColorStop(0, `rgba(${c},.95)`); glow.addColorStop(.45, `rgba(${c},.55)`); glow.addColorStop(1, `rgba(${c},0)`);
      circle(g, cx, cy, 200, glow);
    });
    rect(g, 1018, 624, 548, 214, 'rgba(255,255,255,.1)', 18);
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1.5; g.stroke();
    type(g, typed, 1046, 710, { size: 56, max: 460, fit: word, fill: '#fff', weight: 300, spacing: 6 });
    circle(g, 1532, 654, 6, on ? RED : 'rgba(255,59,92,.4)');
    const p = Array.from({ length: 12 }, (_, i) => [1046 + i * 44.7, 806 - val(i, t) * 62]);
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(...p[0]);
    for (let i = 1; i < p.length; i++) { const m = (p[i - 1][0] + p[i][0]) / 2; g.bezierCurveTo(m, p[i - 1][1], m, p[i][1], ...p[i]); }
    g.stroke();
    circle(g, ...p[11], 6, RED);
  },

  card(g, { t, word, typed, on }) {
    rect(g, BOX.x, BOX.y, BOX.w, BOX.h, '#0d1017');
    type(g, 'Now', 1022, 655, { size: 20, max: 200, fill: '#8b93a7' });
    type(g, typed, 1022, 718, { size: 62, max: 540, fit: word, fill: '#fff', spacing: -1.5 });
    circle(g, 1558, 642, 7, on ? RED : 'rgba(255,59,92,.35)');
    const p = Array.from({ length: 24 }, (_, i) => [1022 + i * 23.4, 815 - val(i, t) * 70]);
    g.fillStyle = 'rgba(255,59,92,.12)'; g.beginPath(); p.forEach((q) => g.lineTo(...q)); g.lineTo(1560, 835); g.lineTo(1022, 835); g.fill();
    path(g, p, RED, 3);
    circle(g, ...p[23], 6, RED);
  },

  terminal(g, { t, word, typed, on }) {
    rect(g, BOX.x, BOX.y, BOX.w, BOX.h, '#07110c');
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => circle(g, 1020 + i * 20, 626, 6, c));
    type(g, '$ today --now', 1022, 678, { size: 24, max: 540, fill: '#4f8f6a', font: MONO, weight: 400 });
    type(g, '> ' + typed + (on ? '\u2588' : ''), 1022, 728, { size: 42, max: 545, fit: '> ' + word + '\u2588', fill: '#7dffb0', font: MONO });
    for (let i = 0; i < 28; i++) { const h = 8 + val(i, t) * 62; rect(g, 1022 + i * 19.6, 832 - h, 12, h, `rgba(47,191,113,${Math.min(1, .3 + i / 40)})`); }
  },

  flip(g, { t, word, p, calm }) {
    rect(g, BOX.x, BOX.y, BOX.w, BOX.h, '#111214');
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', chars = letters(word);
    const count = Math.max(7, chars.length), gap = count > 7 ? 5 : 8, wide = (7 * 78 - 8 - (count - 1) * gap) / count;
    for (let i = 0; i < count; i++) {
      const x = 1026 + i * (wide + gap), target = chars[i] || ' ';
      const done = calm || p > .25 + i * .91 / count; // the last tile still lands before the word changes
      rect(g, x, 636, wide, 104, '#1d1f23', 8);
      type(g, done ? target : A[Math.floor(t * 18 + i * 5) % 26], x + wide / 2, 712, { size: 66 * Math.min(1, wide / 62), max: wide - 4, fill: '#f5f1e6', align: 'center' });
      rect(g, x, 687, wide, 2.5, '#0a0a0b');
    }
    for (let i = 0; i < 34; i++) rect(g, 1026 + i * 16, 775, 9, 48, i < 34 * ((t % 20) / 20) ? '#ffb020' : '#26282d', 2);
  },

  neon(g, { t, word, typed, on }) {
    rect(g, BOX.x, BOX.y, BOX.w, BOX.h, '#0b0716');
    for (let i = 0; i < 7; i++) rect(g, 990, 760 + i * i * 3, 610, 1, 'rgba(91,42,134,.5)');
    g.save();
    g.shadowColor = '#ff4fd8'; g.shadowBlur = 10 * g.getTransform().a;
    type(g, typed + (on ? '_' : ' '), 1292, 702, { size: 68, max: 540, fit: word + '_', fill: '#ffd6f5', spacing: 6, align: 'center' });
    g.shadowColor = '#4ff3ff'; g.shadowBlur = 8 * g.getTransform().a;
    path(g, Array.from({ length: 40 }, (_, i) => [990 + i * 15.7, 800 - val(i, t * 1.4) * 55]), '#4ff3ff', 3.5);
    g.restore();
  },
};

/** Puts the screen on `canvas`. wall(id): the picture on screen. set(style, words): the settings. */
export function deskScreen(canvas, spill) {
  const g = canvas.getContext('2d'), clip = new Path2D(SCREEN);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let wallId = '', style = 'off', words = screenWords(), timer = null, scale = 1, since = performance.now();

  let mono = null; // the black and white styles, once one is chosen
  const isMono = () => MONO_STYLES.includes(style);
  const shown = () => wallId === 'desk' && (isMono() ? !!mono : !!DRAW[style]);

  function draw() {
    const still = calm.matches;
    const t = still ? 2 : (performance.now() - since) / 1000;
    g.setTransform(scale, 0, 0, scale, -BOX.x * scale, -BOX.y * scale);
    g.save();
    g.clip(clip);
    let word, light = 0;
    if (isMono()) {
      const count = words.length, every = mono.SLOT;
      const i = still ? Math.min(2, count - 1) : Math.floor(t / every) % count;
      const d = new Date();
      word = words[i];
      g.setTransform(scale, 0, 0, scale, 3 * scale, 5 * scale); // its own 598 x 255 screen
      light = mono.drawMono(style, g, {
        t: still ? 1.2 : t, dt: Math.min(FRAME[style] / 1000, .05), still, words, i, word,
        since: still ? 3.4 : t % every, prev: still ? word : words[(i + count - 1) % count],
        day: (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400,
      });
    } else {
      word = words[Math.floor(t / 4) % words.length];
      const all = letters(word);
      const n = still ? all.length : Math.min(all.length, Math.floor((t % 4) * (style === 'dots' ? 7 : 8)));
      DRAW[style](g, { t, word, n, typed: all.slice(0, n).join(''), on: still || Math.floor(t * 2) % 2 === 1, p: (t % 4) / 4, calm: still });
    }
    g.restore();
    spill.style.setProperty('--spill', light.toFixed(2));
    canvas.dataset.word = word; // for the tests
  }

  // Lined up with the picture: the same cover crop as .wall (object-position 50% 42%).
  function place() {
    const W = innerWidth, H = innerHeight, k = Math.max(W / PIC_W, H / PIC_H);
    const left = (W - PIC_W * k) * .5 + BOX.x * k, top = (H - PIC_H * k) * .42 + BOX.y * k;
    Object.assign(canvas.style, { left: left + 'px', top: top + 'px', width: BOX.w * k + 'px', height: BOX.h * k + 'px', transformOrigin: `${W / 2 - left}px ${H / 2 - top}px` });
    // The light the screen throws on the wall and desk (black and white styles only).
    Object.assign(spill.style, { left: left - 218 * k + 'px', top: top - 175 * k + 'px', width: 1040 * k + 'px', height: 600 * k + 'px', transformOrigin: `${W / 2 - left + 218 * k}px ${H / 2 - top + 175 * k}px` });
    scale = k * Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.ceil(BOX.w * scale);
    canvas.height = Math.ceil(BOX.h * scale);
  }

  function run() {
    clearInterval(timer);
    timer = null;
    canvas.classList.toggle('ready', shown());
    spill.classList.toggle('ready', shown() && isMono());
    canvas.dataset.running = 'false';
    if (!shown() || document.hidden) return;
    draw();
    // A still picture is redrawn once a minute in the styles that show the time of day.
    if (!calm.matches) timer = setInterval(draw, FRAME[style] || 80);
    else if (isMono()) timer = setInterval(draw, 60000);
    canvas.dataset.running = String(!!timer && !calm.matches);
  }

  addEventListener('resize', () => { place(); if (shown()) draw(); });
  document.addEventListener('visibilitychange', run);
  calm.addEventListener('change', run);
  document.fonts.ready.then(() => { if (shown()) draw(); });
  place();

  return {
    wall(id) { if (id !== wallId) { wallId = id; since = performance.now(); run(); } },
    set(nextStyle, text) {
      const next = screenWords(text);
      if (nextStyle === style && next.join() === words.join()) return;
      style = nextStyle || 'slab';
      words = next;
      if (isMono() && !mono) import('./desk-styles-mono.js').then((m) => { mono = m; run(); });
      since = performance.now();
      place();
      run();
    },
  };
}
