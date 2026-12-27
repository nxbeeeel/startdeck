// The four black and white desk screen styles: Slab, Relief, Instrument and Monument. Loaded only
// when one of them is chosen. Each draws one frame on a 598 x 255 screen. s: t and dt in seconds,
// words, i (the word now), word, prev, since (seconds on this word), day (how much of today has
// passed, 0 to 1, from the clock) and still. Returns how strongly the screen lights the desk.

export const SLOT = 5; // seconds on each word
const W = 598, H = 255, RED = '#ff3b5c', INK = '#f2f2f0';
const COND = '"Avenir Next Condensed","Helvetica Neue",Impact,sans-serif', FUT = 'Futura,"Avenir Next",sans-serif';
const segmenter = new Intl.Segmenter();
const letters = (s) => Array.from(segmenter.segment(s), (c) => c.segment);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (v) => 1 - Math.pow(1 - clamp(v), 3);
const back = (v) => { v = clamp(v) - 1; return 1 + v * v * (2.7 * v + 1.7); };
const F = (s, fam = COND, w = 800) => w + ' ' + s + 'px ' + fam;
function fit(c, s, fam, size, max, w = 800) { c.font = F(size, fam, w); const m = c.measureText(s).width; if (m > max) { size *= max / m; c.font = F(size, fam, w); } return size; }

let x; // the screen being drawn on
const rect = (a, b, w, h, f) => { x.fillStyle = f; x.fillRect(a, b, w, h); };
const line = (a, b, c, d, s, w = 1) => { x.strokeStyle = s; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
const circle = (a, b, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };

/* Slab: the word is the whole screen, letters breathe like bellows, the day inverts it. */
function slab(s) {
  rect(0, 0, W, H, '#000');
  const chars = letters(s.word), L = chars.length;
  x.font = F(100, COND, 900);
  const base = chars.map((c) => (c === ' ' ? 28 : Math.max(x.measureText(c).width, 24)));
  const wave = base.map((b, i) => b * (1 + .62 * Math.sin(s.t * 2.1 - i * .9)));
  const sum = wave.reduce((a, b) => a + b, 0), gap = 5, avail = Math.min(562, L * 170) - gap * (L - 1);
  let px = (W - avail - gap * (L - 1)) / 2;
  x.save(); x.beginPath(); x.rect(0, 8, W, 190); x.clip(); x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  x.font = F(250, COND, 900);
  chars.forEach((c, i) => {
    const w = wave[i] / sum * avail;
    const inn = back(s.since * 2.2 - i * .09), out = s.still ? 0 : ease((s.since - (SLOT - .55)) * 2.6 - i * .07);
    const dy = (1 - inn) * 200 - out * 200;
    const m = x.measureText(c), cw = m.width || 1, asc = m.actualBoundingBoxAscent || 180, dsc = m.actualBoundingBoxDescent || 0;
    x.save(); x.translate(px, 192 + dy); x.scale(w / cw, 182 / (asc + dsc)); x.fillStyle = INK; x.fillText(c, 0, -dsc); x.restore(); px += w + gap;
  });
  x.restore();
  // The list along the bottom: up to six at a time, so each name stays readable.
  const n = s.words.length, count = Math.min(n, 6), from = n > 6 ? Math.floor(s.i / 6) * 6 : 0, seg = 570 / count;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let k = 0; k < count && from + k < n; k++) {
    const a = 14 + k * seg, name = s.words[from + k];
    line(a, 205, a, 236, '#777', 1);
    fit(x, name, COND, 22, seg - 12, 700); x.fillStyle = from + k === s.i ? INK : '#8a8a8a'; x.fillText(name, a + seg / 2, 221);
  }
  const edge = 14 + 570 * s.day;
  x.globalCompositeOperation = 'difference'; rect(0, 0, edge, H, '#fff'); x.globalCompositeOperation = 'source-over';
  rect(edge - 2, 0, 4, H, RED);
  return .12 + .6 * s.day;
}

/* Relief: ridge lines rise into the shape of the word, the red ridge is now. */
const COLS = 146, ROWS = 31, maps = new Map();
let m = null;
function heights(word) {
  if (maps.has(word)) return maps.get(word);
  if (!m) { const mc = document.createElement('canvas'); mc.width = COLS; mc.height = ROWS; m = mc.getContext('2d', { willReadFrequently: true }); }
  const long = letters(word).length > 7;
  m.fillStyle = '#000'; m.fillRect(0, 0, COLS, ROWS); m.save(); m.scale(1 / 4, 1 / 6.2); m.textAlign = 'center'; m.textBaseline = 'middle'; m.fillStyle = '#fff'; m.letterSpacing = long ? '4px' : '14px';
  const size = fit(m, word, COND, 150, long ? 520 : 470, 900); m.translate(292, 97); m.scale(1, clamp(150 / size, 1, 1.5)); m.fillText(word, 0, 0); m.restore();
  const d = m.getImageData(0, 0, COLS, ROWS).data, raw = new Float32Array(COLS * ROWS);
  for (let i = 0; i < raw.length; i++) raw[i] = d[i * 4] / 255;
  const out = raw.map((v, i) => v * .86 + ((raw[i - 1] || 0) + (raw[i + 1] || 0)) * .07);
  if (maps.size > 40) maps.clear();
  maps.set(word, out);
  return out;
}
function relief(s) {
  rect(0, 0, W, H, '#000');
  const a = heights(s.prev), b = heights(s.word), now = Math.round(s.day * (ROWS - 1));
  x.lineJoin = 'round';
  for (let r = 0; r < ROWS; r++) {
    const base = 38 + r * 6.5, pts = [], hs = [];
    for (let c = 0; c < COLS; c++) {
      const k = s.still ? 1 : ease(s.since * 1.7 - c / COLS * .8), i = r * COLS + c, h = a[i] + (b[i] - a[i]) * k;
      const px = 6 + c * 4.04, ripple = Math.sin(c * .19 + r * .8 + s.t * 1.6) * 1.3 + Math.sin(c * .07 - r * .5 - s.t) * 1.6;
      pts.push([px, base - h * 13 + ripple * (1 - h)]); hs.push(h);
    }
    x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
    x.lineTo(596, base + 22); x.lineTo(6, base + 22); x.fillStyle = '#000'; x.fill();
    const red = r === now;
    x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.strokeStyle = red ? RED : r < now ? '#77777a' : '#3e3e41'; x.lineWidth = red ? 2 : 1.1; x.stroke();
    x.beginPath(); let on = false; pts.forEach((p, i) => { if (hs[i] > .42) { if (on) x.lineTo(...p); else x.moveTo(...p); on = true; } else on = false; });
    x.strokeStyle = red ? RED : '#fff'; x.lineWidth = 3.2; x.stroke();
  }
  return .3;
}

/* Instrument: a meter with a moving needle, a word drum, and a dial for how far today is. */
const ph = { drum: 0, dv: 0, need: .4, nv: 0 };
function instrument(s) {
  let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2c2c2e'); g.addColorStop(1, '#141416'); rect(0, 0, W, H, g);
  for (let i = 0; i < H; i += 3) rect(0, i, W, 1, 'rgba(255,255,255,.025)');
  const n = s.words.length;
  if (s.still) { ph.drum = s.i; ph.need = .62; } else {
    let diff = ((s.i - ph.drum) % n + n) % n; if (diff > n / 2) diff -= n;
    ph.dv += (diff * 90 - ph.dv * 9) * s.dt; ph.drum += ph.dv * s.dt;
    const target = clamp(.52 + .22 * Math.sin(s.t * 2.3) + .16 * Math.sin(s.t * 5.7) + .1 * Math.sin(s.t * 11));
    ph.nv += ((target - ph.need) * 120 - ph.nv * 8) * s.dt; ph.need += ph.nv * s.dt;
  }
  // meter (decoration, not a measurement)
  x.fillStyle = '#e9e9e5'; x.beginPath(); x.roundRect(20, 48, 150, 128, 8); x.fill();
  const cx = 95, cy = 184;
  x.save(); x.beginPath(); x.rect(24, 52, 142, 120); x.clip();
  for (let i = 0; i <= 20; i++) {
    const an = -2.26 + i / 20 * 1.38, big = i % 5 === 0;
    line(cx + Math.cos(an) * (big ? 92 : 99), cy + Math.sin(an) * (big ? 92 : 99), cx + Math.cos(an) * 108, cy + Math.sin(an) * 108, '#111', big ? 2.4 : 1);
  }
  x.strokeStyle = '#111'; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, 110, -1.2, -.88); x.stroke();
  const an = -2.26 + clamp(ph.need) * 1.38; line(cx, cy, cx + Math.cos(an) * 116, cy + Math.sin(an) * 116, '#000', 2.2);
  circle(cx, cy, 30, '#1a1a1c'); x.restore();
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = F(14, FUT, 500); x.fillStyle = '#111'; x.fillText('effort', 95, 128);
  // drum
  rect(188, 20, 262, 208, '#000');
  x.save(); x.beginPath(); x.rect(194, 26, 250, 196); x.clip();
  g = x.createLinearGradient(0, 26, 0, 222); g.addColorStop(0, '#111'); g.addColorStop(.5, '#f4f4f0'); g.addColorStop(1, '#111'); rect(194, 26, 250, 196, g);
  for (let k = Math.floor(ph.drum) - 3; k <= ph.drum + 4; k++) {
    const a = (k - ph.drum) * .56; if (Math.abs(a) > 1.45) continue;
    const y = 124 + Math.sin(a) * 104, c = Math.cos(a), word = s.words[((k % n) + n) % n];
    x.save(); x.translate(319, y); x.scale(1, c); x.globalAlpha = clamp(c * c * 1.1); x.fillStyle = '#0c0c0d'; fit(x, word, FUT, 46, 214, 700); x.fillText(word, 0, 2); x.restore();
    const ys = 124 + Math.sin(a + .28) * 104; line(194, ys, 444, ys, 'rgba(0,0,0,.28)', 1);
  }
  x.restore();
  x.fillStyle = RED; x.beginPath(); x.moveTo(186, 113); x.lineTo(208, 124); x.lineTo(186, 135); x.fill();
  x.beginPath(); x.moveTo(452, 113); x.lineTo(430, 124); x.lineTo(452, 135); x.fill();
  // dial
  const kx = 522, ky = 112, from = 2.356, span = 4.712;
  for (let i = 0; i <= 36; i++) {
    const a = from + i / 36 * span, lit = i / 36 <= s.day;
    line(kx + Math.cos(a) * 55, ky + Math.sin(a) * 55, kx + Math.cos(a) * (lit ? 67 : 61), ky + Math.sin(a) * (lit ? 67 : 61), lit ? INK : '#5a5a5d', 2.6);
  }
  circle(kx + 2, ky + 6, 48, 'rgba(0,0,0,.6)');
  const rot = from + s.day * span;
  for (let i = 0; i < 44; i++) { const a = rot + i / 44 * 6.283; x.fillStyle = i % 2 ? '#8d8d90' : '#3c3c3f'; x.beginPath(); x.moveTo(kx, ky); x.arc(kx, ky, 48, a, a + .15); x.fill(); }
  g = x.createLinearGradient(kx - 40, ky - 40, kx + 40, ky + 40); g.addColorStop(0, '#d8d8da'); g.addColorStop(.5, '#6d6d70'); g.addColorStop(1, '#2a2a2c'); circle(kx, ky, 40, g);
  line(kx + Math.cos(rot) * 14, ky + Math.sin(rot) * 14, kx + Math.cos(rot) * 36, ky + Math.sin(rot) * 36, '#000', 5);
  x.fillStyle = INK; x.font = F(24, FUT, 500); x.fillText(Math.floor(s.day * 100) + '%', kx, 197);
  x.font = F(13, FUT, 500); x.fillStyle = '#a5a5a8'; x.fillText('of the day', kx, 218);
  return .38;
}

/* Monument: the word is built floor by floor out of its own letters. */
function monument(s) {
  rect(0, 0, W, H, '#000');
  const word = s.word, n = s.words.length;
  x.save(); x.translate(306, 166); x.transform(1, .11, -.45, .72, 0, 0);
  for (let i = -9; i <= 9; i++) { line(i * 48, -170, i * 48, 110, '#232325', 1); line(-430, i * 30, 430, i * 30, '#232325', 1); }
  x.restore();
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const size = fit(x, word, COND, 128, 500, 900), leave = s.still ? 0 : ease((s.since - (SLOT - .6)) * 2);
  const floors = 18, built = clamp(s.since / (SLOT - 1.4)) * floors, top = Math.floor(built), f = built - top;
  const layer = (lift, fill, edge, alpha = 1) => {
    x.save(); x.globalAlpha = alpha; x.translate(300, 206 - lift + leave * 120); x.transform(1, .07, -.28, .82, 0, 0); x.font = F(size, COND, 900);
    if (edge) { x.strokeStyle = edge; x.lineWidth = 2; x.strokeText(word, 0, 0); } if (fill) { x.fillStyle = fill; x.fillText(word, 0, 0); } x.restore();
  };
  const H1 = 4.6;
  layer(0, null, '#59595c', 1 - leave);
  for (let i = 0; i < top; i++) for (let k = 0; k < 4; k++) layer(i * H1 + k * 1.15, k === 3 ? '#1b1b1d' : (i % 2 ? '#66666a' : '#7c7c80'), null, 1 - leave);
  if (top > 0) layer(top * H1, INK, null, 1 - leave);
  if (built < floors && !s.still) layer(top * H1 + 5 + (1 - ease(f * 1.6)) * 55, null, RED, clamp(f * 4) * (1 - leave));
  else if (top > 0) layer(top * H1 + 1, null, RED, 1 - leave);
  // today as a row of blocks, one for each word
  const seg = Math.min(70, 300 / n);
  for (let i = 0; i < n; i++) { const a = 18 + i * seg, w = seg - 6; rect(a, 22, w, 9, '#2e2e31'); rect(a, 22, w * clamp(s.day * n - i), 9, INK); }
  x.textAlign = 'left'; x.font = F(16, COND, 600); x.fillStyle = '#a5a5a8'; x.fillText('task ' + (s.i + 1) + ' of ' + n, 18, 52);
  const next = 'next: ' + s.words[(s.i + 1) % n];
  x.textAlign = 'right'; x.fillStyle = INK; fit(x, next, COND, 16, 200, 600); x.fillText(next, 578, 32);
  return .22;
}

const STYLES = { slab, relief, instrument, monument };
export function drawMono(style, context, s) { x = context; return STYLES[style](s); }
