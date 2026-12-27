// The widget's times against the bundled library's own output: Edinburgh and Kochi, winter and June.
import './node-shim.mjs';
import assert from 'node:assert/strict';
import { calculatePrayerTimes } from '../vendor/prayer-times-kit/prayer-times-kit.js';
import { METHODS, timesFor, nextPrayer, until, dayAt } from '../js/prayer-widget.js';

const places = {
  Edinburgh: { name: 'Edinburgh', lat: 55.9533, lon: -3.1883, tz: 'Europe/London' },
  Kochi: { name: 'Kochi', lat: 9.9312, lon: 76.2673, tz: 'Asia/Kolkata' },
};
let n = 0;
const check = (name, fn) => { try { fn(); console.log('ok', name); } catch (e) { n++; console.log('FAIL', name, e.message); } };
const clock = (t, tz) => (t ? new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t) : null);

for (const [city, place] of Object.entries(places)) {
  for (const [season, month] of [['winter', 11], ['June', 5]]) {
    for (const [method, madhab] of [['MuslimWorldLeague', 'shafi'], ['MoonsightingCommittee', 'hanafi'], ['Karachi', 'hanafi']]) {
      const now = new Date(Date.UTC(2026, month, 21, 10));
      const data = { place, method, madhab, adj: {} };
      const mine = timesFor(data, now);
      const theirs = calculatePrayerTimes({ latitude: place.lat, longitude: place.lon }, new Date(2026, month, 21, 12), { method, madhab });
      const all = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
      check(`${city} ${season} ${method} ${madhab}`, () => {
        for (const k of all) assert.equal(mine[k]?.getTime() ?? null, theirs[k]?.getTime() ?? null, k);
        assert.deepEqual(mine.estimated, theirs.estimated);
      });
      if (method === 'MuslimWorldLeague') console.log('   ', all.map((k) => `${k} ${clock(mine[k], place.tz)}${mine.estimated[k] ? '~' : ''}`).join(', '));
    }
  }
}
const data = { place: places.Kochi, method: 'Karachi', madhab: 'shafi', adj: {} };
const noon = new Date(Date.UTC(2026, 11, 21, 4));
check('minute adjustments move a time', () => assert.equal(timesFor({ ...data, adj: { asr: 7 } }, noon).asr - timesFor(data, noon).asr, 7 * 60000));
check('after Isha the next prayer is tomorrow’s Fajr', () => {
  const x = nextPrayer(data, new Date(Date.UTC(2026, 11, 21, 17)));
  assert.equal(x.key, 'fajr'); assert.ok(x.at > new Date(Date.UTC(2026, 11, 21, 17)));
});
check('the day is the place’s day, not this computer’s', () => assert.equal(dayAt(new Date(Date.UTC(2026, 11, 21, 20)), 'Asia/Kolkata').getDate(), 22));
check('unverified presets are not offered', () => { for (const m of ['France15', 'France18', 'Oman', 'UAE', 'Custom']) assert.ok(!METHODS.some(([id]) => id === m), m); });
check('every offered preset gives times', () => { for (const [m] of METHODS) assert.ok(timesFor({ ...data, method: m }, noon).dhuhr, m); });
check('countdown wording', () => { assert.equal(until(80 * 60000), 'in 1h 20m'); assert.equal(until(30000), 'in 1m'); assert.equal(until(7200000), 'in 2h'); });
process.exit(n ? 1 : 0);
