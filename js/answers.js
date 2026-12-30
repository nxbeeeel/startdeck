// Sums and unit changes typed in the search bar. Pure functions: no network, no eval, no library.
// answer(text) returns { sum, value, copy } or null for anything that reads like an ordinary search.

const MAX_LENGTH = 100;

/* ---------- numbers in the person's own format ---------- */
function localeInfo(locale) {
  const parts = new Intl.NumberFormat(locale).formatToParts(1.5);
  return { decimal: parts.find((p) => p.type === 'decimal')?.value === ',' ? ',' : '.', region: new Intl.Locale(locale || new Intl.NumberFormat().resolvedOptions().locale).maximize().region };
}

/** "1,234.5" (or "1.234,5" where the comma is the decimal mark). null when it isn't a number. */
function toNumber(s, decimal) {
  if (decimal === ',') {
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || /^\d+,\d+$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'));
    return /^(\d+(\.\d+)?|\.\d+)$/.test(s) ? Number(s) : null;
  }
  // 1,234 and the Indian 12,34,567
  if (/^(\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''));
  return /^(\d+(\.\d+)?|\.\d+)$/.test(s) ? Number(s) : null;
}

/* ---------- sums ---------- */
// Things that look like sums but are what people search for: dates, phone numbers, ranges, names.
function looksLikeSearch(s) {
  return /^(24\/7|24x7|9\/11|50\/50|4x4|7-11)$/.test(s)
    || /^\d{1,4}\s*\/\s*\d{1,2}\s*\/\s*\d{1,4}$/.test(s)          // 12/01/2027
    || /^0\d\s*\/\s*\d{1,2}$|^\d{1,2}\/0\d$/.test(s)              // 12/01
    || /^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}-\d{1,2}-(\d\d|\d{4})$/.test(s) // 2027-01-12, 12-01-2027
    || /^\+?\(?\d+\)?(-\d+)+$/.test(s)                              // 555-1234, 1800-123-4567, 737-800: codes, not sums
    || /^\d{1,2}\/(19|20)\d\d$/.test(s)                              // 12/2027
    || /^(19|20)\d\d\s*-\s*(19|20)\d\d$/.test(s)                  // 2024 - 2025
    || /(^|[^\d.,])0\d/.test(s);                                     // 07700 900123
}

function tokens(s, decimal) {
  const out = [];
  const re = /\s*(?:(\d[\d.,]*|\.\d+)|(of\b)|([-+*/^()%x]))/y;
  let at = 0;
  while (at < s.length) {
    re.lastIndex = at;
    const m = re.exec(s);
    if (!m) return /^\s*$/.test(s.slice(at)) ? out : null;
    at = re.lastIndex;
    if (m[1]) {
      const n = toNumber(m[1], decimal);
      if (n === null) return null;
      out.push({ n });
    } else out.push({ op: m[2] || (m[3] === 'x' ? '*' : m[3]) });
  }
  return out;
}

/** Works out a sum. Returns the number, or null when it isn't a finished one. */
export function calculate(input, decimal = '.') {
  const s = input.toLowerCase().replace(/[×]/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s*=\s*$/, '').trim();
  if (!s || s.length > MAX_LENGTH || looksLikeSearch(s)) return null;
  const list = tokens(s, decimal);
  if (!list) return null;
  let i = 0;
  let worked = false; // a plain number is not a sum
  const is = (...ops) => ops.includes(list[i]?.op);
  const bad = () => { throw new Error('not a sum'); };

  // Each step returns { v, pct }: pct marks a bare "10%".
  const expr = () => {
    let left = term();
    while (is('+', '-')) {
      const sign = list[i++].op === '+' ? 1 : -1;
      const right = term();
      const a = left.pct ? left.v / 100 : left.v;
      left = { v: right.pct ? a * (1 + sign * right.v / 100) : a + sign * right.v };
      worked = true;
    }
    return left;
  };
  const term = () => {
    let left = unary();
    while (is('*', '/', 'of')) {
      const op = list[i++].op;
      if (op === 'of' && !left.pct) bad();
      const right = unary();
      const a = left.pct ? left.v / 100 : left.v;
      const b = right.pct ? right.v / 100 : right.v;
      left = { v: op === '/' ? a / b : a * b };
      worked = true;
    }
    return left;
  };
  const unary = () => {
    if (is('-', '+')) {
      const minus = list[i++].op === '-';
      const x = unary();
      return { v: minus ? -x.v : x.v, pct: x.pct };
    }
    return power();
  };
  const power = () => {
    let base = primary();
    if (is('^')) {
      i++;
      const up = unary();
      base = { v: (base.pct ? base.v / 100 : base.v) ** (up.pct ? up.v / 100 : up.v) };
      worked = true;
    }
    return base;
  };
  const primary = () => {
    let x;
    if (is('(')) {
      i++;
      x = expr();
      if (!is(')')) bad();
      i++;
    } else if (list[i] && 'n' in list[i]) x = { v: list[i++].n };
    else bad();
    if (is('%')) { i++; x = { v: x.pct ? x.v / 100 : x.v, pct: true }; }
    return x;
  };

  try {
    const r = expr();
    if (i !== list.length || !worked) return null;
    const v = r.pct ? r.v / 100 : r.v;
    return Number.isFinite(v) && Math.abs(v) < 1e15 ? v : null;
  } catch {
    return null;
  }
}

/* ---------- units ---------- */
// size = how many base units one is. names: the first is what the row shows.
const unit = (size, ...names) => ({ size, names });
const KINDS = [
  [ // length, in metres
    unit(0.001, 'mm', 'millimetre', 'millimetres', 'millimeter', 'millimeters'),
    unit(0.01, 'cm', 'centimetre', 'centimetres', 'centimeter', 'centimeters'),
    unit(1, 'm', 'metre', 'metres', 'meter', 'meters'),
    unit(1000, 'km', 'kms', 'kilometre', 'kilometres', 'kilometer', 'kilometers'),
    unit(0.0254, 'in', 'inch', 'inches'),
    unit(0.3048, 'ft', 'foot', 'feet'),
    unit(0.9144, 'yd', 'yds', 'yard', 'yards'),
    unit(1609.344, 'miles', 'mi', 'mile'),
    unit(1852, 'nmi', 'nautical mile', 'nautical miles'),
  ],
  [ // weight, in grams
    unit(0.001, 'mg', 'milligram', 'milligrams'),
    unit(1, 'g', 'gram', 'grams'),
    unit(1000, 'kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms'),
    unit(1e6, 'tonnes', 'tonne', 't', 'metric ton', 'metric tons'),
    unit(28.349523125, 'oz', 'ounce', 'ounces'),
    unit(453.59237, 'lb', 'lbs', 'pound', 'pounds'),
    unit(6350.29318, 'stone', 'st', 'stones'),
  ],
  [ // volume, in litres
    unit(0.001, 'ml', 'millilitre', 'millilitres', 'milliliter', 'milliliters'),
    unit(1, 'l', 'litre', 'litres', 'liter', 'liters'),
    unit(0.00492892159375, 'US tsp', 'tsp', 'teaspoon', 'teaspoons'),
    unit(0.01478676478125, 'US tbsp', 'tbsp', 'tablespoon', 'tablespoons'),
    unit(0.2365882365, 'US cups', 'cup', 'cups', 'us cup', 'us cups'),
    unit(0.0295735295625, 'US fl oz', 'us fl oz', 'us fluid ounce', 'us fluid ounces'),
    unit(0.0284130625, 'UK fl oz', 'uk fl oz', 'uk fluid ounce', 'uk fluid ounces', 'imperial fl oz'),
    unit(0.473176473, 'US pints', 'us pint', 'us pints', 'us pt'),
    unit(0.56826125, 'UK pints', 'uk pint', 'uk pints', 'uk pt', 'imperial pint', 'imperial pints'),
    unit(0.946352946, 'US quarts', 'us quart', 'us quarts', 'us qt'),
    unit(1.1365225, 'UK quarts', 'uk quart', 'uk quarts', 'uk qt', 'imperial quart', 'imperial quarts'),
    unit(3.785411784, 'US gal', 'us gal', 'us gallon', 'us gallons'),
    unit(4.54609, 'UK gal', 'uk gal', 'uk gallon', 'uk gallons', 'imperial gallon', 'imperial gallons'),
  ],
  [ // speed, in metres a second
    unit(1, 'm/s', 'mps'),
    unit(1 / 3.6, 'km/h', 'kmh', 'kph'),
    unit(0.44704, 'mph'),
    unit(1852 / 3600, 'knots', 'knot', 'kn', 'kt'),
    unit(0.3048, 'ft/s', 'fps'),
  ],
  [ // area, in square metres
    unit(1e-4, 'cm²', 'cm2', 'sq cm'),
    unit(1, 'm²', 'm2', 'sq m', 'sqm', 'square metre', 'square metres', 'square meter', 'square meters'),
    unit(1e6, 'km²', 'km2', 'sq km', 'square km'),
    unit(0.00064516, 'sq in', 'in2', 'square inch', 'square inches'),
    unit(0.09290304, 'sq ft', 'ft2', 'sqft', 'square foot', 'square feet'),
    unit(0.83612736, 'sq yd', 'yd2', 'square yard', 'square yards'),
    unit(4046.8564224, 'acres', 'acre'),
    unit(1e4, 'hectares', 'ha', 'hectare'),
    unit(2589988.110336, 'sq miles', 'sq mi', 'mi2', 'square mile', 'square miles'),
  ],
  [ // data, in bytes. KB is 1000, KiB is 1024.
    unit(0.125, 'bits', 'bit'),
    unit(125, 'kbit', 'kilobit', 'kilobits'),
    unit(125000, 'Mbit', 'mbit', 'megabit', 'megabits'),
    unit(1.25e8, 'Gbit', 'gbit', 'gigabit', 'gigabits'),
    unit(1, 'bytes', 'byte', 'b'),
    unit(1e3, 'KB', 'kb', 'kilobyte', 'kilobytes'),
    unit(1e6, 'MB', 'mb', 'megabyte', 'megabytes'),
    unit(1e9, 'GB', 'gb', 'gigabyte', 'gigabytes'),
    unit(1e12, 'TB', 'tb', 'terabyte', 'terabytes'),
    unit(1024, 'KiB', 'kib'),
    unit(1024 ** 2, 'MiB', 'mib'),
    unit(1024 ** 3, 'GiB', 'gib'),
    unit(1024 ** 4, 'TiB', 'tib'),
  ],
  [ // time, in seconds
    unit(0.001, 'ms', 'millisecond', 'milliseconds'),
    unit(1, 's', 'sec', 'secs', 'second', 'seconds'),
    unit(60, 'min', 'mins', 'minute', 'minutes'),
    unit(3600, 'hours', 'h', 'hr', 'hrs', 'hour'),
    unit(86400, 'days', 'day', 'd'),
    unit(604800, 'weeks', 'week', 'wk', 'wks'),
  ],
];
const UNITS = new Map();
KINDS.forEach((list, kind) => list.forEach((u) => u.names.forEach((n) => UNITS.set(n.toLowerCase(), { kind, size: u.size, show: u.names[0] }))));

// Temperature is not a plain multiple, so it goes through celsius.
const TEMPS = [
  { show: '°C', names: ['c', '°c', 'celsius', 'centigrade'], to: (v) => v, from: (c) => c },
  { show: '°F', names: ['f', '°f', 'fahrenheit'], to: (v) => (v - 32) * 5 / 9, from: (c) => c * 9 / 5 + 32 },
  { show: 'K', names: ['k', 'kelvin'], to: (v) => v - 273.15, from: (c) => c + 273.15 },
];
for (const t of TEMPS) for (const n of t.names) UNITS.set(n, { kind: 'temp', ...t });

// A gallon, pint, quart or fluid ounce differs between the US and the UK: with neither said,
// use the one for the person's region, and the row always names it.
const EITHER = { gal: 'gal', gallon: 'gal', gallons: 'gal', pint: 'pint', pints: 'pint', pt: 'pint', quart: 'quart', quarts: 'quart', qt: 'quart', 'fl oz': 'fl oz', floz: 'fl oz', 'fluid ounce': 'fl oz', 'fluid ounces': 'fl oz' };
const findUnit = (name, region) => {
  const n = name.replace(/\s+/g, ' ').replace(/²/g, '2');
  return UNITS.get(n) || (EITHER[n] ? UNITS.get(`${region === 'GB' ? 'uk' : 'us'} ${EITHER[n]}`) : undefined);
};

function convert(text, { decimal, region }) {
  const m = /^([-−]?\s*(?:\d[\d.,]*|\.\d+))\s*(\D.*?)\s+(?:in|to|into|as)\s+(.+?)\s*=?$/.exec(text);
  if (!m) return null;
  const size = toNumber(m[1].replace(/^[-−]\s*/, ''), decimal);
  const from = findUnit(m[2], region), to = findUnit(m[3], region);
  if (size === null || !from || !to || from.kind !== to.kind) return null;
  const amount = /^[-−]/.test(m[1]) ? -size : size;
  const out = from.kind === 'temp' ? to.from(from.to(amount)) : amount * from.size / to.size;
  return Number.isFinite(out) && Math.abs(out) < 1e15 ? { amount, from: from.show, to: to.show, out } : null;
}

/* ---------- the answer ---------- */
/** Takes off the tiny errors of computer arithmetic: 0.1 + 0.2 is 0.3. */
const tidy = (v, digits) => (Number.isSafeInteger(v) ? v || 0 : Number(v.toPrecision(digits)) || 0); // whole numbers stay exact

export function answer(input, locale) {
  const text = String(input).trim();
  if (!text || text.length > MAX_LENGTH || !/\d/.test(text)) return null;
  const info = localeInfo(locale);
  const show = (v, digits) => v.toLocaleString(locale, { maximumSignificantDigits: Number.isInteger(v) ? 21 : digits });
  const plain = (v, digits) => v.toLocaleString(locale, { maximumSignificantDigits: Number.isInteger(v) ? 21 : digits, useGrouping: false });
  const c = convert(text.toLowerCase(), info);
  if (c) {
    const out = tidy(c.out, 7);
    return { sum: `${show(c.amount, 12)} ${c.from}`, value: `${show(out, 7)} ${c.to}`, copy: plain(out, 7) };
  }
  const result = calculate(text, info.decimal);
  if (result === null) return null;
  const v = tidy(result, 12);
  return { sum: text.replace(/\s*=$/, ''), value: show(v, 12), copy: plain(v, 12) };
}
