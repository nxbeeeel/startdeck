// The widget's times against the bundled library's own output: Edinburgh and Kochi, winter and June.
import './node-shim.mjs';
import assert from 'node:assert/strict';
import { calculatePrayerTimes } from '../vendor/prayer-times-kit/prayer-times-kit.js';
import { METHODS, MADHABS, hiddenNote, timesFor, nextPrayer, until, dayAt, view, inRamadan, ramadanTiming, ramadanChoice, methodLabel, choices, isReady, prayerWidgets, highLatitudeNote } from '../js/prayer-widget.js';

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
check('the offered methods are exactly the confirmed ones', () => assert.deepEqual(METHODS.map(([id]) => id), ['MuslimWorldLeague', 'Egyptian', 'Karachi', 'UmmAlQura', 'NorthAmerica', 'Kuwait', 'MoonsightingCommittee', 'Singapore', 'Russia', 'Gulf', 'UOIF', 'Tehran', 'ShiaIthnaAshari']));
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

// Ramadan 1448 by the Umm al-Qura calendar: 8 February to 8 March 2027. Riyadh, UTC+3.
const riyadh = { name: 'Riyadh', lat: 24.7136, lon: 46.6753, tz: 'Asia/Riyadh' };
const uq = { place: riyadh, method: 'UmmAlQura', madhab: 'shafi', adj: {} };
const at = (iso, time = '12:00') => new Date(`${iso}T${time}:00+03:00`);
const gap = (d, now, plus = 0) => { const t = timesFor(d, now, plus); return Math.round((t.isha - t.maghrib) / 60000); };
const without = (fake, fn) => { const real = Intl.DateTimeFormat; Intl.DateTimeFormat = fake(real); try { fn(); } finally { Intl.DateTimeFormat = real; } };
check('the calendar knows the first and last day of Ramadan', () => {
  for (const [iso, want] of [['2027-02-07', false], ['2027-02-08', true], ['2027-03-08', true], ['2027-03-09', false], ['2026-12-27', false]]) assert.equal(inRamadan(dayAt(at(iso), riyadh.tz)), want, iso);
});
check('Isha is 90 minutes before, 120 during and 90 after Ramadan', () => {
  assert.equal(gap(uq, at('2027-01-15')), 90);
  assert.equal(gap(uq, at('2027-02-07')), 90);
  assert.equal(gap(uq, at('2027-02-08')), 120);
  assert.equal(gap(uq, at('2027-03-08')), 120);
  assert.equal(gap(uq, at('2027-03-09')), 90);
});
check('a saved Ramadan switch is automatic now, and a saved plain one gets Ramadan', () => {
  const old = { ...uq, method: 'UmmAlQuraRamadan' };
  assert.deepEqual(choices(old), { method: 'UmmAlQura', madhab: 'shafi' });
  assert.equal(hiddenNote(old), '');
  assert.equal(gap(old, at('2027-01-15')), 90);
  assert.equal(gap(old, at('2027-03-20')), 90);
  assert.equal(gap(old, at('2027-02-20')), 120);
  assert.equal(methodLabel(old, at('2027-03-20')), 'Calculated: Umm al-Qura');
});
check('each day is worked out on its own, across both ends', () => {
  assert.equal(gap(uq, at('2027-02-07'), 0), 90); assert.equal(gap(uq, at('2027-02-07'), 1), 120);
  assert.equal(gap(uq, at('2027-03-08'), 0), 120); assert.equal(gap(uq, at('2027-03-08'), 1), 90);
  for (const [now, next] of [['2027-02-07', '2027-02-08'], ['2027-03-08', '2027-03-09']]) {
    const v = view(uq, at(now, '23:00'));
    assert.equal(v.next.key, 'fajr'); assert.equal(v.plus, 1);
    assert.equal(v.next.at.getTime(), timesFor(uq, at(next)).fajr.getTime());
    assert.equal(Math.round((v.day.isha - v.day.maghrib) / 60000), next === '2027-02-08' ? 120 : 90);
  }
});
check('the next prayer is Isha at the right time on either side', () => {
  assert.equal(nextPrayer(uq, at('2027-02-07', '19:00')).at.getTime(), timesFor(uq, at('2027-02-07')).isha.getTime());
  const x = nextPrayer(uq, at('2027-02-08', '19:30'));
  assert.equal(x.key, 'isha'); assert.equal(Math.round((x.at - timesFor(uq, at('2027-02-08')).maghrib) / 60000), 120);
});
check('the day changes at the place’s midnight', () => {
  assert.equal(gap(uq, new Date('2027-02-07T20:59Z')), 90);
  assert.equal(gap(uq, new Date('2027-02-07T21:01Z')), 120);
});
check('a change by hand lasts for its one date only', () => {
  const early = { ...uq, ramadan: { day: '2027-02-07', on: true } };
  assert.equal(gap(early, at('2027-02-07')), 120);
  assert.equal(gap(early, at('2027-02-07'), -1), 90);
  assert.equal(gap(early, at('2027-02-09')), 120);
  const eid = { ...uq, ramadan: { day: '2027-03-08', on: false } };
  assert.equal(gap(eid, at('2027-03-08')), 90);
  assert.equal(gap(eid, at('2027-03-07')), 120);
  for (const later of ['2027-05-01', '2028-01-01']) assert.equal(gap(early, at(later)), 90, later);
  assert.equal(ramadanTiming(early, dayAt(at('2027-05-01'), riyadh.tz)), false);
});
check('the change is offered only around the start and end', () => {
  for (const [iso, offer] of [['2027-02-06', false], ['2027-02-07', true], ['2027-02-08', true], ['2027-02-09', false], ['2027-02-20', false], ['2027-03-08', true], ['2027-03-09', true], ['2027-03-10', false]]) assert.equal(ramadanChoice(uq, at(iso)).offer, offer, iso);
});
check('no Umm al-Qura calendar: normal timing, never Ramadan, and the change is offered', () => {
  const none = [
    () => function () { throw new RangeError('no calendar'); },
    (Real) => function (locale, o) { return new Real(String(locale).replace('-u-ca-islamic-umalqura', ''), o); }, // answers in another calendar
  ];
  for (const fake of none) without((Real) => {
    const F = fake(Real);
    return function (locale, o) { return String(locale).includes('umalqura') ? F(locale, o) : new Real(locale, o); };
  }, () => {
    assert.equal(inRamadan(dayAt(at('2027-02-20'), riyadh.tz)), null);
    assert.equal(gap(uq, at('2027-02-20')), 90);
    assert.deepEqual(ramadanChoice(uq, at('2027-06-01')), { day: '2027-06-01', calendar: null, on: false, offer: true });
    assert.equal(gap({ ...uq, ramadan: { day: '2027-02-20', on: true } }, at('2027-02-20')), 120);
  });
});
check('the card label says calculated and names the method', () => {
  const now = at('2027-01-15');
  for (const [method] of METHODS) {
    const text = methodLabel({ ...uq, method }, now);
    assert.match(text, /^Calculated: \S/, method);
    assert.ok(text.length <= 32, text);
  }
  assert.equal(methodLabel({ ...uq, method: 'MoonsightingCommittee' }, now), 'Calculated: Moonsighting');
  assert.equal(methodLabel({ ...uq, method: 'MuslimWorldLeague' }, now), 'Calculated: Muslim World League');
  assert.equal(methodLabel(uq, now), 'Calculated: Umm al-Qura');
  assert.equal(methodLabel(uq, at('2027-02-20')), 'Calculated: Umm al-Qura, Ramadan');
  assert.equal(methodLabel(uq, at('2027-02-07', '23:00'), 1), 'Calculated: Umm al-Qura, Ramadan');
  assert.equal(methodLabel({ ...uq, method: 'Karachi' }, at('2027-02-20')), 'Calculated: Karachi');
  assert.equal(methodLabel({ ...uq, method: 'Dubai' }, now), '');
});
process.exit(n ? 1 : 0);
