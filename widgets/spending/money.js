// Reading "coffee 3" and writing amounts, for the Spendings widget. No DOM in here. From BetterTab (MIT).
import { ymd, addDays } from '../../js/widget-kit.js';

const price = (v) => (Number.isFinite(v) && v > 0 && v <= 1e13 ? Math.round(v * 100) / 100 : 0);

export const CURRENCIES = ['₹', '$', '€', '£', '¥', '₩', 'A$', 'C$', 'R$', 'CHF ', 'AED ', 'S$', '₺', 'zł ', 'kr '];
export function hereCurrency() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const region = (globalThis.navigator?.language || '').split('-')[1];
  return /Kolkata|Calcutta/.test(tz) || region === 'IN' ? '₹' : region === 'GB' || tz === 'Europe/London' ? '£' : tz.startsWith('Europe/') ? '€' : tz === 'Asia/Tokyo' ? '¥' : '$';
}
export const money = (n, cur, digits = 2) => `${n < 0 ? '−' : ''}${cur}${Math.abs(n).toLocaleString(cur === '₹' ? 'en-IN' : undefined, { minimumFractionDigits: Number.isInteger(n) ? 0 : digits, maximumFractionDigits: digits })}`;
/** An amount as people type it: "1,200", "₹1.5k". 0 when it isn't one. */
function amount(text) {
  const m = String(text).replace(/[,\s]/g, '').match(/^\D*(\d+(?:\.\d+)?)(k?)$/i);
  return m ? price(+m[1] * (m[2] ? 1000 : 1)) : 0;
}

/** "chai 20", "20 chai", "salary +50000", "bus 40 yesterday" → { n, v, in, day }, or null without a price. */
export function readMoney(text, today = ymd()) {
  let day = today, t = text.replace(/\s+/g, ' ').trim().replace(/\byesterday\b/i, () => { day = addDays(today, -1); return ''; }).replace(/\btoday\b/i, '').replace(/\s+/g, ' ').trim();
  const num = '([+]?)\\s?(?:[₹$€£¥]|rs\\.?\\s?)?(\\d[\\d,]*(?:\\.\\d+)?)(k?)', m = t.match(new RegExp(`(?:^|\\s)${num}$`, 'i')) || t.match(new RegExp(`^${num}(?=\\s)`, 'i')), v = m && amount(m[2] + m[3]);
  if (!v) return null;
  const n = t.replace(m[0], ' ').replace(/\s+/g, ' ').trim() || (m[1] ? 'Income' : 'Something');
  return { n: (n[0].toUpperCase() + n.slice(1)).slice(0, 80), v, in: !!m[1] || /^(salary|refund|cashback|bonus|interest|dividend|payday|freelance)\b/i.test(n), day };
}
