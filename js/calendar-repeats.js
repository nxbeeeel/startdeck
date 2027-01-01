// Repeating events in a calendar's .ics link: on which days they fall, in the calendar's own time zone, without the
// days that were moved or cancelled. No DOM in here. From BetterTab (MIT).
const DAY = 86400000, DOW = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/* ---------------- times ---------------- */
const zones = new Map();
/** A wall-clock time in a zone, as a moment. day: days since 1970. No zone: this computer's. */
function moment(day, mins, tz) {
  const utc = day * DAY + mins * 60000;
  if (tz === 'Z') return utc;
  const d = new Date(utc);
  if (tz) {
    try {
      if (!zones.has(tz)) zones.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }));
      const off = (ms) => { const p = Object.fromEntries(zones.get(tz).formatToParts(ms).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms; };
      const first = utc - off(utc);
      return utc - off(first); // asked twice, so days when the clocks change come out right
    } catch { /* a zone this browser doesn't know (Outlook has its own names): read it as local time */ }
  }
  return +new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
}
/** "DTSTART;TZID=Asia/Kolkata:20261229T114500" → { day, mins, tz, all } */
function when(row) {
  const i = row ? row.search(/:\d{8}/) : -1, m = i >= 0 && row.slice(i + 1).match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d*(Z?))?/);
  if (!m) return null;
  return { day: Date.UTC(+m[1], m[2] - 1, +m[3]) / DAY, mins: m[4] ? m[4] * 60 + +m[5] : 0, tz: m[6] || row.slice(0, i).match(/TZID="?([^";:]+)/)?.[1] || '', all: !m[4] };
}
const at = (w) => moment(w.day, w.mins, w.tz);

/** Does a repeating event fall on this day? r: the rule's parts, s: the first day. */
function falls(r, s, day) {
  if (r.BYSETPOS && r.FREQ === 'MONTHLY') { // "the last weekday": pick from the days that fit
    const { BYSETPOS, ...rest } = r;
    if (!falls(rest, s, day)) return false;
    const b = new Date(day * DAY), first = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 1) / DAY, size = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate();
    const fit = Array.from({ length: size }, (_, i) => first + i).filter((x) => falls(rest, s, x));
    return BYSETPOS.split(',').some((n) => fit.at(+n > 0 ? +n - 1 : +n) === day);
  }
  const k = +r.INTERVAL || 1, a = new Date(s * DAY), b = new Date(day * DAY), dow = b.getUTCDay(), date = b.getUTCDate();
  const by = r.BYDAY?.split(',').map((x) => ({ n: parseInt(x, 10) || 0, d: DOW.indexOf(x.slice(-2)) }));
  if (r.FREQ === 'DAILY') return (day - s) % k === 0 && (!by || by.some((x) => x.d === dow));
  if (r.FREQ === 'WEEKLY') return Math.floor((day - s + (a.getUTCDay() + 6) % 7) / 7) % k === 0 && (by ? by.some((x) => x.d === dow) : dow === a.getUTCDay());
  const months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth(), last = new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0)).getUTCDate();
  if (r.FREQ === 'YEARLY') { if (months % (12 * k)) return false; } else if (r.FREQ !== 'MONTHLY' || months % k) return false;
  if (r.BYMONTHDAY) return r.BYMONTHDAY.split(',').some((x) => (+x > 0 ? +x === date : last + 1 + +x === date));
  if (by) return by.some((x) => x.d === dow && (!x.n || (x.n > 0 ? Math.ceil(date / 7) === x.n : Math.ceil((last - date + 1) / 7) === -x.n)));
  return date === a.getUTCDate();
}

/* An event here is its lines: ['UID:…', 'DTSTART;TZID=…:…', …]. */
const field = (c, n) => c.find((r) => r.startsWith(`${n}:`) || r.startsWith(`${n};`));
/** Is this the event that repeats? Not one changed day of it, which stands on its own. */
export const repeats = (c) => !!field(c, 'RRULE') && !field(c, 'RECURRENCE-ID');
/** Days of repeating events that were changed or cancelled, by event: the usual one isn't there that day. */
export function movedDays(found) {
  const moved = new Map();
  for (const c of found) { const w = when(field(c, 'RECURRENCE-ID')); if (w) { const id = (field(c, 'UID') || '').slice(4).trim(); moved.set(id, (moved.get(id) || new Set()).add(at(w))); } }
  return moved;
}
/** When a repeating event starts between two moments. len: how long it lasts; gone: its days from movedDays(). */
export function startsOf(c, { from, to, len = 0, gone = [] }) {
  const out = [], s = when(field(c, 'DTSTART')), rule = field(c, 'RRULE');
  if (!s) return out;
  const r = Object.fromEntries(rule.slice(rule.indexOf(':') + 1).split(';').map((x) => x.split('=')));
  const until = r.UNTIL && when(`UNTIL:${r.UNTIL}`), end = !until ? Infinity : until.all ? moment(until.day, 1439, s.tz) : at({ ...until, tz: until.tz || s.tz });
  const skip = new Set(gone);
  for (const x of c.filter((q) => q.startsWith('EXDATE'))) for (const v of x.slice(x.indexOf(':') + 1).split(',')) { const w = when(`${x.slice(0, x.indexOf(':'))}:${v}`); if (w) skip.add(at(w)); }
  const last = Math.ceil(to / DAY) + 1;
  let left = +r.COUNT || Infinity; // counted from the first one, so those are walked from the start
  for (let day = left < Infinity ? s.day : Math.max(s.day, Math.floor((from - len) / DAY) - 1); day <= last && left > 0; day++) {
    if (!falls(r, s.day, day)) continue;
    left--;
    const start = moment(day, s.mins, s.tz);
    if (start > end) break;
    if (!skip.has(start) && start < to && start + len > from) out.push(start);
  }
  return out;
}

