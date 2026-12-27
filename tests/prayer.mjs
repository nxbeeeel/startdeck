// The widget's times against the bundled library's own output: Edinburgh and Kochi, winter and June.
import './node-shim.mjs';
import assert from 'node:assert/strict';
import { calculatePrayerTimes } from '../vendor/prayer-times-kit/prayer-times-kit.js';
import { METHODS, MADHABS, hiddenNote, timesFor, nextPrayer, until, dayAt, view, choices, isReady, prayerWidgets, highLatitudeNote } from '../js/prayer-widget.js';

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
const GONE = ['Dubai', 'Turkey', 'JAKIM', 'Kementerian', 'Algeria', 'Tunisia', 'Morocco', 'Jordan', 'Qatar'];
check('the offered methods are exactly the confirmed ones', () => assert.deepEqual(METHODS.map(([id]) => id), ['MuslimWorldLeague', 'Egyptian', 'Karachi', 'UmmAlQura', 'UmmAlQuraRamadan', 'NorthAmerica', 'Kuwait', 'MoonsightingCommittee', 'Singapore', 'Russia', 'Gulf', 'UOIF', 'Tehran', 'ShiaIthnaAshari']));
check('a saved hidden method gives no times, is not replaced and says why', () => {
  for (const method of [...GONE, 'France15', 'Custom']) {
    const d = { place: places.Kochi, method, madhab: 'hanafi', adj: { asr: 2 } };
    const before = JSON.stringify(d);
    assert.deepEqual(choices(d), { method: null, madhab: 'hanafi' }, method);
    assert.equal(isReady(d), false, method);
    for (const fn of [timesFor, nextPrayer, view]) assert.throws(() => fn(d, noon), method);
    assert.match(hiddenNote(d), /is no longer offered: its values are not confirmed\./, method);
    assert.equal(JSON.stringify(d), before, method);
  }
  assert.match(hiddenNote({ place: places.Kochi, method: 'Dubai' }), /^Dubai /);
});
check('nothing to explain for an offered method, none yet, or a widget never set up', () => {
  for (const d of [{ place: places.Kochi, method: 'Karachi' }, { place: places.Kochi }, { method: 'Dubai' }]) assert.equal(hiddenNote(d), '');
});
// The values behind each offered method, against the named sources: any change in the library shows here.
check('offered presets still apply the confirmed minute offsets', () => {
  const off = { MuslimWorldLeague: { dhuhr: 1 }, Egyptian: { dhuhr: 1 }, Karachi: { dhuhr: 1 }, NorthAmerica: { dhuhr: 1 }, Singapore: { dhuhr: 1 }, MoonsightingCommittee: { dhuhr: 5, maghrib: 3 } };
  const at = { latitude: places.Kochi.lat, longitude: places.Kochi.lon }, day = new Date(2026, 11, 21, 12);
  const plain = calculatePrayerTimes(at, day, { method: 'Kuwait', rounding: 'none' });
  for (const [method] of METHODS) {
    const t = calculatePrayerTimes(at, day, { method, rounding: 'none' });
    assert.equal(Math.round((t.dhuhr - plain.dhuhr) / 60000), off[method]?.dhuhr || 0, `${method} dhuhr`);
    assert.equal(Math.round((t.maghrib - t.sunset) / 60000) > 0, ['MoonsightingCommittee', 'Tehran', 'ShiaIthnaAshari'].includes(method), `${method} maghrib`);
    assert.equal(t.sunrise.getTime(), plain.sunrise.getTime(), `${method} sunrise`);
    assert.equal(t.asr.getTime(), plain.asr.getTime(), `${method} asr`);
  }
});
check('every offered preset gives times', () => { for (const [m] of METHODS) assert.ok(timesFor({ ...data, method: m }, noon).dhuhr, m); });
check('countdown wording', () => { assert.equal(until(80 * 60000), 'in 1h 20m'); assert.equal(until(30000), 'in 1 min'); assert.equal(until(54 * 60000), 'in 54 min'); assert.equal(until(7200000), 'in 2h'); });
check('the line: before Fajr, between prayers, and tomorrow after Isha', () => {
  const at = (h, m = 0) => view(data, new Date(Date.UTC(2026, 11, 21, h, m)));
  const early = at(-1, 0); // 04:30 in Kochi
  assert.equal(early.next.key, 'fajr'); assert.equal(early.plus, 0); assert.ok(early.at > 0 && early.at < 10, `early ${early.at}`);
  const mid = at(8); assert.equal(mid.next.key, 'asr'); assert.ok(mid.at > 30 && mid.at < 50, `mid ${mid.at}`);
  const late = at(17); assert.equal(late.next.key, 'fajr'); assert.equal(late.plus, 1); assert.ok(late.at > 0 && late.at < 10, `late ${late.at}`);
});
check('a new widget has nothing chosen', () => assert.deepEqual(prayerWidgets.prayer.create(), { adj: {} }));
check('no times unless place, method and Asr school are all chosen', () => {
  const full = { place: places.Kochi, method: 'Karachi', madhab: 'shafi', adj: {} };
  for (const bad of [{ method: undefined }, { madhab: undefined }, { place: null }, { method: 'Custom' }, { method: '' }, { madhab: 'other' }]) {
    const d = { ...full, ...bad };
    assert.equal(isReady(d), false, JSON.stringify(bad));
    assert.throws(() => timesFor(d, noon), JSON.stringify(bad));
    assert.throws(() => nextPrayer(d, noon), JSON.stringify(bad));
  }
});
check('1.3.0 saved choices are kept, every method and school', () => {
  for (const [method] of METHODS) for (const [madhab] of MADHABS) {
    const d = { place: places.Kochi, method, madhab, adj: {} };
    assert.deepEqual(choices(d), { method, madhab });
    assert.ok(isReady(d));
  }
});
check('Asr choices are Standard and Hanafi, with the saved values unchanged', () => assert.deepEqual(MADHABS, [['shafi', 'Standard'], ['hanafi', 'Hanafi']]));
check('the high latitude note names the rule the library marks its estimates with', () => {
  const june = new Date(Date.UTC(2026, 5, 21, 10));
  for (const [place, mark, words] of [[places.Edinburgh, 'seventh-of-the-night', /one seventh of the night/], [{ ...places.Edinburgh, lat: 47.5 }, 'middle-of-the-night', /middle of the night/]]) {
    const t = timesFor({ place, method: 'MuslimWorldLeague', madhab: 'shafi', adj: {} }, june);
    if (t.estimated.fajr) assert.equal(t.estimated.fajr, mark);
    assert.match(highLatitudeNote(place, 'MuslimWorldLeague'), words);
  }
  assert.match(highLatitudeNote(places.Edinburgh, 'MoonsightingCommittee'), /season-adjusted twilight, with one seventh/);
  assert.match(highLatitudeNote(null, 'Karachi'), /set by your city/);
});
check('1.3.0 values on a widget never set up do not count', () => assert.deepEqual(choices({ method: 'MuslimWorldLeague', madhab: 'shafi', adj: {} }), { method: null, madhab: null }));
process.exit(n ? 1 : 0);
