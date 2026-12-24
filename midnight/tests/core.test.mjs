import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../docs/core.js';
import { CITIES } from '../docs/cities.js';
import { T, LANGS } from '../docs/i18n.js';

// Offsets on 1 January 2027 and 2028 compiled from the official IANA release 2026f.
const REF = JSON.parse(fs.readFileSync(new URL('./reference-2026f.json', import.meta.url)));
const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN;
const at = (iso) => Date.parse(iso);

test('every zone this engine knows matches the official data for 2027 and 2028', () => {
  let n = 0;
  for (const [zone, offs] of Object.entries(REF)) {
    if (!C.knowsZone(zone)) continue;
    [2027, 2028].forEach((y, i) => assert.equal(C.newYear(zone, y), Date.UTC(y, 0, 1) - offs[i] * MIN, `${zone} ${y}`));
    n++;
  }
  assert.ok(n > 550, String(n));
});
test('known answers', () => {
  const want = { kiritimati: '2026-12-31T10:00Z', chatham: '2026-12-31T10:15Z', auckland: '2026-12-31T11:00Z', eucla: '2026-12-31T15:15Z',
    hanoi: '2026-12-31T17:00Z', kathmandu: '2026-12-31T18:15Z', delhi: '2026-12-31T18:30Z', almaty: '2026-12-31T19:00Z', casablanca: '2027-01-01T00:00Z',
    stjohns: '2027-01-01T03:30Z', havana: '2027-01-01T04:00Z', newyork: '2027-01-01T05:00Z', winnipeg: '2027-01-01T05:00Z', calgary: '2027-01-01T06:00Z',
    vancouver: '2027-01-01T07:00Z', losangeles: '2027-01-01T08:00Z', marquesas: '2027-01-01T09:30Z', honolulu: '2027-01-01T10:00Z', niue: '2027-01-01T11:00Z', baker: '2027-01-01T12:00Z' };
  for (const [k, iso] of Object.entries(want)) assert.equal(new Date(C.newYear(C.zoneOf(k), 2027)).toISOString().slice(0, 16) + 'Z', iso, k);
});
test('agrees with Intl one second before and at midnight, for every zone of the browser', () => {
  for (const zone of Intl.supportedValuesOf('timeZone')) {
    const t = C.newYear(zone, 2027);
    const raw = C.rawOffset(zone, t);
    if (C.corrected(zone, t, raw) !== raw) continue;           // outdated here on purpose, checked against REF above
    const f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    assert.match(f.format(t), /2027.*00:00:00/, zone); assert.match(f.format(t - 1), /2026.*23:59:59/, zone);
  }
});
test('Samoa skipped a day before 2012 and still gets its new year', () => {
  assert.equal(C.newYear('Pacific/Apia', 2012), at('2011-12-31T10:00Z'));
});
test('corrections: every outdated value becomes the official one; fresh data is left alone', () => {
  const t = at('2027-01-01T05:00Z');
  const pairs = [['America/Vancouver', -480], ['America/Edmonton', -420], ['America/Inuvik', -420], ['America/Winnipeg', -360], ['Africa/Casablanca', 60], ['America/Havana', -300],
    ['Asia/Almaty', 360], ['America/Nuuk', -180], ['America/Scoresbysund', -60], ['Antarctica/Vostok', 420], ['Antarctica/Casey', 660], ['Asia/Amman', 120], ['Asia/Damascus', 120],
    ['America/Chihuahua', -420], ['America/Ojinaga', -420], ['Pacific/Fiji', 780], ['Pacific/Apia', 840], ['Africa/Juba', 180], ['Europe/Volgograd', 240], ['Pacific/Norfolk', 660],
    ['Africa/Sao_Tome', 60], ['America/Sao_Paulo', -120], ['America/Cuiaba', -180], ['America/Whitehorse', -480]];
  for (const [z, stale] of pairs) {
    assert.equal(C.corrected(z, t, stale), REF[z][0], z);
    assert.equal(C.corrected(z, t, REF[z][0]), REF[z][0], z);
  }
  assert.equal(C.corrected('America/Havana', at('2028-01-01T05:00Z'), -300), -300);
  assert.equal(C.corrected('Africa/Casablanca', at('2027-07-01T00:00Z'), 60), 0);
  assert.equal(C.corrected('America/Scoresbysund', at('2027-03-29T00:00Z'), -60), -60);
  assert.equal(C.corrected('America/Vancouver', at('2028-03-02T00:00Z'), -480), -480);
  assert.equal(C.corrected('Pacific/Norfolk', at('2027-07-01T00:00Z'), 660), 660);
});
test('cities: unique keys, known zones, all names present', () => {
  assert.equal(new Set(CITIES.map(c => c.key)).size, CITIES.length);
  for (const c of CITIES) { assert.ok(C.knowsZone(c.zone), c.zone); assert.ok(REF[c.zone], c.zone); assert.ok(c.en && c.ru && c.vi && (c.key === 'baker' || /^[A-Z]{2}$/.test(c.cc)), c.key); }
});

const everyone = ['kiritimati', 'chatham', 'hanoi', 'hcmc', 'kathmandu', 'london', 'casablanca', 'newyork', 'winnipeg', 'vancouver', 'honolulu', 'baker'].map((place, i) => ({ name: 'P' + i, place }));
test('the whole night, second by second: each midnight fires once, in order, countdown never jumps', () => {
  const { floors } = C.schedule(everyone, 2027);
  assert.equal(floors.length, 9);   // Hanoi with Ho Chi Minh City, London with Casablanca, New York with Winnipeg
  const from = floors[0].at - HOUR, to = floors.at(-1).at + HOUR, fired = [];
  let last = from, lift = -2;
  for (let t = from; t <= to; t += SEC) {
    const { fresh, missed } = C.arrivals(floors, last, t); assert.equal(missed.length, 0);
    for (const f of fresh) { assert.equal(f.at, t); fired.push(f); }
    const s = C.status(floors, t), l = C.liftAt(floors, t);
    assert.equal(s.there, everyone.filter(p => C.wallTime(C.zoneOf(p.place), t) >= Date.UTC(2027, 0, 1)).length);
    if (s.next) assert.ok(s.left > 0);
    assert.ok(l >= lift); lift = l; last = t;
  }
  assert.deepEqual(fired, floors);
  assert.equal(C.status(floors, to).there, 12);
});
test('sleep and wake: old midnights are reported as missed, a recent one is still celebrated, a clock set back undoes them', () => {
  const { floors } = C.schedule(everyone, 2027);
  let r = C.arrivals(floors, floors[1].at, floors[4].at + 20 * SEC);
  assert.deepEqual(r.fresh, [floors[4]]); assert.deepEqual(r.missed, [floors[2], floors[3]]);
  r = C.arrivals(floors, floors[4].at, floors[1].at); assert.equal(r.fresh.length + r.missed.length, 0);
  assert.equal(C.status(floors, floors[1].at - 1).arrived, 1);
});
test('rollover', () => {
  assert.equal(C.targetYear(at('2026-12-24T00:00Z')), 2027);
  assert.equal(C.targetYear(at('2027-01-07T23:59:59Z')), 2027);
  assert.equal(C.targetYear(at('2027-01-08T00:00Z')), 2028);
  const f = C.schedule(everyone, C.targetYear(at('2027-01-08T00:00Z'))).floors;
  assert.equal(C.status(f, at('2027-01-08T00:00Z')).there, 0);
});
test('countdown text', () => {
  assert.deepEqual(C.split(1), { d: 0, h: 0, m: 0, s: 1 });
  assert.deepEqual(C.split(0), { d: 0, h: 0, m: 0, s: 0 });
  assert.deepEqual(C.split(86400000), { d: 1, h: 0, m: 0, s: 0 });
});
test('preview passes every midnight, forwards only, in under 45 s', () => {
  for (const n of [1, 4, 12]) {
    const { floors } = C.schedule(everyone.slice(0, n), 2027), p = C.previewClock(floors);
    let prev = 0, seen = 0;
    for (let s = 0; s <= p.length + 1; s += 1 / 60) { const v = p.at(s); assert.ok(v >= prev); if (prev) seen += C.arrivals(floors, prev, v).fresh.length; prev = v; }
    assert.equal(seen, floors.length); assert.ok(p.length < 45, String(p.length));
  }
});

test('links round trip in any script', () => {
  const people = [['Бабушка Лан', 'hanoi'], ['Bà Ngoại', 'hue'], ['سارة', 'amman'], ['👩‍👩‍👧 family', 'london'], ['<img src=x onerror=alert(1)>'.slice(0, 24), 'Asia/Kolkata'], ['"&\';#', 'baker']].map(([name, place]) => ({ name: name.normalize('NFC'), place }));
  assert.deepEqual(C.decode('#' + C.encode(people)).people, people);
  const twelve = Array.from({ length: 12 }, () => ({ name: 'Александра Петровна', place: 'petropavlovsk' }));
  assert.ok(C.encode(twelve).length < 1000, String(C.encode(twelve).length));
});
test('damaged, cut and hostile links never throw and never show wrong people', () => {
  const good = C.encode(everyone);
  assert.equal(C.decode(''), null); assert.equal(C.decode('#'), null);
  for (let n = 1; n < good.length; n++) assert.ok(C.decode(good.slice(0, n)).error, 'cut at ' + n);
  for (const s of ['1.', '1.AAAA', '2.abcdef', '%%%', '1.' + 'A'.repeat(90000), '__proto__', '<script>']) assert.ok(C.decode(s).error, s.slice(0, 20));
  assert.deepEqual(C.decode(good + '.').people, everyone);
  let seed = 7; const rnd = n => (seed = seed * 48271 % 2147483647) % n;
  for (let i = 0; i < 3000; i++) {
    const s = Array.from({ length: rnd(60) }, () => String.fromCharCode(rnd(3) ? 33 + rnd(90) : rnd(65536))).join('');
    C.decode(s); C.cleanName(s);
  }
});
test('names: control, direction and invisible characters, accents, length', () => {
  assert.equal(C.cleanName('a\u202Eb\u0000c\n d'), 'ab c d');
  assert.equal(C.cleanName('e' + '\u0317'.repeat(50)).length, 4);
  assert.equal(C.cleanName('\u200d\u3164 '), '');
  assert.equal([...C.cleanName('x'.repeat(500))].length, 40);
  assert.ok(C.cleanName('👨‍👩‍👧‍👦'.repeat(500)).length < 500);
});
test('places from links are looked up, not trusted', () => {
  for (const p of ['', 'x', 'Visit evil.example', '../..', 'a/b/c/d', 'constructor!']) assert.equal(C.zoneOf(p), null, p);
  const r = C.schedule([{ name: 'A', place: 'Mars/Base' }, { name: 'B', place: 'hanoi' }], 2027);
  assert.equal(r.lost.length, 1); assert.equal(r.floors.length, 1);
  assert.equal(C.schedule([{ name: 'A', place: 'constructor' }], 2027).lost.length, 1);
});
// typed text | the places offered first, in this order | + taken by Enter or Add, ? must be chosen, - nothing found
const QUERIES = `
USA|newyork losangeles chicago|?
us|newyork losangeles|?
America|newyork losangeles|?
United States|newyork losangeles|?
UK|london|+
u.k.|london|+
United Kingdom|london|+
Britain|london|+
England|london|+
Scotland|edinburgh|?
Georgia|tbilisi batumi atlanta southgeorgia|?
Russia|moscow petersburg|?
Canada|toronto vancouver|?
Australia|sydney melbourne|?
Brazil|saopaulo rio|?
Mexico|mexicocity|?
India|delhi|+
Indonesia|jakarta bali|?
China|beijing|+
Korea|seoul|+
Turkey|istanbul|+
UAE|dubai|+
Spain|madrid barcelona canary|?
Portugal|lisbon|?
New Zealand|auckland|?
Germany|berlin|+
Czech Republic|prague|+
Holland|amsterdam|+
Slovakia|bratislava|+
Ivory Coast|abidjan|+
Bosnia and Herzegovina|sarajevo|+
Alaska|anchorage|?
Hawaii|honolulu|?
Texas|houston dallas|?
Washington|washington seattle|?
San Jose|sanjose-cr sanjose-us|?
Victoria|victoria melbourne|?
nyc|newyork|+
Saigon|hcmc|+
vancou|vancouver|?
Lon|london|?
usan||-
qqqq||-
США|newyork losangeles|?
Америка|newyork losangeles|?
Соединённые Штаты|newyork losangeles|?
Англия|london|+
Великобритания|london|+
Аляска|anchorage|?
Россия|moscow petersburg|?
Канада|toronto vancouver|?
Грузия|tbilisi batumi|+
Джорджия|atlanta|?
Южная Корея|seoul|+
Корея|seoul|+
Белоруссия|minsk|+
Турция|istanbul|+
ОАЭ|dubai|+
Эмираты|dubai|+
Вьетнам|hanoi hcmc|+
Таиланд|bangkok|+
Казахстан|astana almaty|+
Киргизия|bishkek|+
Голландия|amsterdam|+
ЮАР|johannesburg|+
Черногория|podgorica|+
Питер|petersburg|+
Орёл||-
Мос|moscow|?
Mỹ|newyork losangeles|?
Hoa Kỳ|newyork losangeles|?
my|newyork|?
Anh|london|+
Vương quốc Anh|london|+
Nga|moscow|?
Úc|sydney melbourne|?
Đức|berlin|+
Pháp|paris|+
Nhật Bản|tokyo|+
Nhật|tokyo|+
Hàn Quốc|seoul|+
Trung Quốc|beijing|+
Đài Loan|taipei|+
Thái Lan|bangkok|+
Việt Nam|hanoi hcmc|+
Ấn Độ|delhi|+
Ý|rome|+
Hà Nội|hanoi|+
ha noi|hanoi|+
Đà Nẵng|danang|+
Huế|hue|+
Sài Gòn|hcmc|+
Bắc Kinh|beijing|+
Luân Đôn|london|+`.trim().split('\n').map(l => l.split('|'));
test(`search: ${QUERIES.length} typed queries in three languages`, () => {
  const index = C.buildIndex(Intl.supportedValuesOf('timeZone'));
  for (const [typed, want, sign] of QUERIES) {
    const r = C.search(index, typed, 2027), places = want ? want.split(' ') : [];
    assert.deepEqual(r.list.slice(0, places.length || 9).map(e => e.place), places, typed);
    assert.equal(r.sure ? '+' : r.list.length ? '?' : '-', sign, typed);
  }
});
test('search: only an exact name can be taken without a choice, whatever is typed', () => {
  const index = C.buildIndex(Intl.supportedValuesOf('timeZone')), letters = 'abcdefghijklmnopqrstuvwxyzабвгдежзиклмнопрстуфхцчшщыэюя';
  for (const a of letters) for (const b of letters) for (const q of [a, a + b]) {
    const r = C.search(index, q, 2027);
    if (r.sure) assert.ok([...r.list[0].words, ...r.list[0].countries].includes(q), q);
  }
});
test('search: no place is offered twice, and every country has a city', () => {
  const index = C.buildIndex([...Intl.supportedValuesOf('timeZone'), 'Asia/Ho_Chi_Minh', 'Asia/Kolkata']);
  for (const q of ['lord how', 'chatham', 'ho chi', 'saigon', 'kolkata', 'cordoba', 'petersburg']) { const l = C.search(index, q, 2027).list.map(e => e.zone + e.words[0]); assert.equal(new Set(l).size, l.length); assert.equal(l.length, 1, q + ' ' + l); }
  const have = new Set(CITIES.map(c => c.cc));
  for (const cc of 'AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS YE ZA ZM ZW'.split(' ')) assert.ok(have.has(cc), cc);
});
test('long names: counted, never cut below the limit', () => {
  const n = 'Bà ngoại Nguyễn Thị Ngọc Ánh Tuyết';
  assert.equal(C.cleanName(n), n.normalize('NFC')); assert.ok(C.nameLength(n) <= C.MAX_NAME); assert.equal(C.nameLength('x'.repeat(41)), 41);
  const big = Array.from({ length: 12 }, () => ({ name: '👨‍👩‍👧‍👦'.repeat(40), place: 'petropavlovsk' }));
  assert.equal(C.decode(C.encode(big)).people.length, 12);
});
test('all languages have the same texts', () => {
  for (const l of LANGS) { assert.deepEqual(Object.keys(T[l]), Object.keys(T.en)); assert.equal(T[l].sample.length, 8); for (const p of T[l].sample) assert.ok(C.zoneOf(p.place)); }
});
