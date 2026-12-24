// Pure logic: no DOM, no clock of its own. Every function takes "now" as an argument.
import { BY_KEY, CITIES, COUNTRIES, RANK } from './cities.js';

export const MAX_PEOPLE = 12, MAX_NAME = 40;
const MIN = 60000, DAY = 86400000;

// ---------- time zones ----------
// Browsers often carry time zone data that is a year or more old. Each line: zones, what outdated data says
// around New Year, what is right, and options. A value is replaced only if the browser gives exactly the outdated one.
// Source: IANA tz database 2026f. The table retires itself on END: by then browsers should know better than this page.
const END = Date.UTC(2028, 2, 1), WINTER = 'winter';
const FIXES = [
  ['America/Vancouver Canada/Pacific', -480, -420],                                   // British Columbia, 2026
  ['America/Edmonton America/Yellowknife America/Inuvik Canada/Mountain', -420, -360], // Alberta, NWT, 2026
  ['America/Winnipeg America/Rainy_River Canada/Central', -360, -300],                 // Manitoba, 2026
  ['Africa/Casablanca Africa/El_Aaiun', 60, 0],                                        // Morocco, 2026
  ['America/Havana Cuba', -300, -240, Date.UTC(2027, 10, 7, 5)],                       // Cuba, 2026 to 2027
  ['Asia/Almaty Asia/Qostanay', 360, 300],                                             // Kazakhstan, 2024
  ['America/Godthab America/Nuuk', -180, -120], ['America/Scoresbysund', -60, -120, WINTER], // Greenland, 2023-24
  ['Antarctica/Vostok', 420, 300], ['Antarctica/Vostok', 360, 300], ['Antarctica/Casey', 660, 480],
  ['Asia/Amman Asia/Damascus', 120, 180], ['America/Chihuahua America/Ojinaga', -420, -360], // 2022
  ['Pacific/Fiji', 780, 720], ['Pacific/Apia', 840, 780], ['Africa/Juba', 180, 120],   // 2021-22
  ['America/Whitehorse America/Dawson Canada/Yukon', -480, -420],                      // Yukon, 2020
  ['Europe/Volgograd', 240, 180], ['Pacific/Norfolk', 660, 720, WINTER], ['Africa/Sao_Tome', 60, 0],
  ['America/Sao_Paulo', -120, -180], ['America/Campo_Grande America/Cuiaba', -180, -240], // 2019-20
];
const FIX = new Map();
for (const [zones, stale, right, option] of FIXES)
  for (const z of zones.split(' ')) FIX.set(z + stale, { right, winter: option === WINTER, until: typeof option === 'number' ? option : END });
const FIX_FROM = Date.UTC(2026, 10, 1, 12);

/** Minutes east of UTC after correcting outdated browser data. */
export function corrected(zone, t, minutes) {
  const f = FIX.get(zone + minutes);
  if (!f || t < FIX_FROM || t >= f.until) return minutes;
  const m = new Date(t).getUTCMonth();
  return !f.winter || m >= 10 || m <= 1 ? f.right : minutes;   // these two places do use the old value in summer
}

const formatters = new Map();
function formatter(zone) {
  if (!formatters.has(zone)) {
    let f = null;
    try {
      f = new Intl.DateTimeFormat('en-US', { timeZone: zone, calendar: 'gregory', numberingSystem: 'latn',
        hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    } catch { /* this browser does not know the zone */ }
    formatters.set(zone, f);
  }
  return formatters.get(zone);
}
export const knowsZone = zone => !!formatter(zone);

export function rawOffset(zone, t) {
  const p = {};
  for (const { type, value } of formatter(zone).formatToParts(t)) p[type] = +value;
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(t / 1000) * 1000) / MIN;
}
export const offsetAt = (zone, t) => corrected(zone, t, rawOffset(zone, t));
/** Local wall time, as a timestamp to be read with UTC getters. */
export const wallTime = (zone, t) => t + offsetAt(zone, t) * MIN;

const midnights = new Map();
/** The first instant at which the calendar in this zone shows the given year. */
export function newYear(zone, year) {
  const id = zone + ' ' + year;
  if (!midnights.has(id)) {
    const goal = Date.UTC(year, 0, 1);
    let lo = (goal - 2 * DAY) / 1000, hi = (goal + 2 * DAY) / 1000;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (wallTime(zone, mid * 1000) >= goal) hi = mid; else lo = mid;
    }
    midnights.set(id, hi * 1000);
  }
  return midnights.get(id);
}

/** The year being welcomed. The finished list stays up through 7 January, then the next year begins. */
export function targetYear(now) {
  const y = new Date(now).getUTCFullYear();
  return now < Date.UTC(y, 0, 8) ? y : y + 1;
}

// ---------- places ----------
export function zoneOf(place) {
  const c = BY_KEY.get(place);
  if (c) return c.zone;
  return /^[A-Za-z_]{2,20}(\/[A-Za-z0-9_+-]{1,30}){0,2}$/.test(place) ? place : null;
}

/** People grouped by moment: one floor of the house for each separate midnight. */
export function schedule(people, year) {
  const floors = new Map(), lost = [];
  people.forEach((p, i) => {
    const zone = zoneOf(p.place);
    if (!zone || !knowsZone(zone)) { lost.push({ ...p, i }); return; }
    const at = newYear(zone, year);
    if (!floors.has(at)) floors.set(at, { at, people: [] });
    floors.get(at).people.push({ ...p, i, zone });
  });
  return { floors: [...floors.values()].sort((a, b) => a.at - b.at), lost };
}

export function status(floors, now) {
  const arrived = floors.filter(f => now >= f.at).length;
  const count = fs => fs.reduce((n, f) => n + f.people.length, 0);
  const next = floors[arrived] || null;
  return { arrived, next, there: count(floors.slice(0, arrived)), total: count(floors), left: next ? next.at - now : 0 };
}

/** Where the lift is: 0 = first floor from the top, -1 = still on the roof. */
export function liftAt(floors, now) {
  if (!floors.length) return -1;
  const n = floors.filter(f => now >= f.at).length;
  if (n === floors.length) return n - 1;
  const from = n ? floors[n - 1].at : floors[0].at - DAY / 2;
  return n - 1 + Math.max(0, Math.min(1, (now - from) / (floors[n].at - from)));
}

/** Floors that lit up between two looks at the clock. Older than 90 s: the tab slept through them. */
export function arrivals(floors, before, now) {
  const fresh = [], missed = [];
  for (const f of floors) if (f.at > before && f.at <= now) (now - f.at <= 90000 ? fresh : missed).push(f);
  return { fresh, missed };
}

export function split(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
}

/** The preview: real seconds in, a made-up time of the night out. */
export function previewClock(floors) {
  const keys = [[0, floors[0].at - 45 * MIN]];
  const step = Math.max(1.1, Math.min(2, 16 / floors.length));
  let t = 0;
  for (const f of floors) {
    t += step; keys.push([t, f.at]);
    t += 1.3; keys.push([t, f.at + MIN]);
  }
  t += 2.5; keys.push([t, floors.at(-1).at + 2 * MIN]);
  return {
    length: t,
    at(sec) {
      if (sec >= t) return keys.at(-1)[1];
      const i = keys.findIndex(k => k[0] > sec);
      const [t0, v0] = keys[i - 1], [t1, v1] = keys[i];
      return v0 + (v1 - v0) * (sec - t0) / (t1 - t0);
    },
  };
}

// ---------- names and links ----------
/** Names come from strangers' links: no control or direction characters, no towers of accents, limited length. */
const graphemes = s => typeof Intl.Segmenter === 'function'
  ? [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s)].map(x => x.segment) : [...s];
const tidy = s => String(s).normalize('NFC')
    .replace(/[\p{Cc}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/(?![\u200c\u200d]|[\u{E0020}-\u{E007F}])\p{Cf}/gu, '')
    .replace(/(\p{M}{3})\p{M}+/gu, '$1')
    .replace(/\s+/g, ' ').trim();
/** Length as a person counts it, for the form: a longer name is refused there, never cut. */
export const nameLength = s => graphemes(tidy(s)).length;
export function cleanName(s) {
  s = graphemes(tidy(s)).slice(0, MAX_NAME).join('');
  s = [...s].slice(0, MAX_NAME * 4).join('').trim();
  return /[^\s\p{M}\p{Cf}\u115f\u1160\u3164\uffa0\u2800]/u.test(s) ? s : '';
}
export const cleanPeople = list => list.map(p => ({ name: cleanName(p.name), place: String(p.place) }))
  .filter(p => p.name && zoneOf(p.place)).slice(0, MAX_PEOPLE);

const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function check(text) {                       // catches links cut short by a messenger; it is not a signature
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  h ^= h >>> 15;
  return ALPHA[h & 63] + ALPHA[h >>> 6 & 63] + ALPHA[h >>> 12 & 63];
}
export function encode(people) {
  const raw = cleanPeople(people).map(p => p.place + '\t' + p.name).join('\n');
  const bytes = new TextEncoder().encode(raw);
  const body = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return '1.' + body + check(body);
}
/** null: nothing in the address. {error}: damaged. {people}: a list that is safe to show as text. */
export function decode(hash) {
  hash = String(hash).replace(/^#/, '');
  if (!hash) return null;
  const m = /^1\.([A-Za-z0-9_-]{4,12000})(?![A-Za-z0-9_-])/.exec(hash);
  if (!m) return { error: true };
  const body = m[1].slice(0, -3);
  if (check(body) !== m[1].slice(-3)) return { error: true };
  try {
    const bin = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
    const people = cleanPeople(raw.split('\n').slice(0, MAX_PEOPLE).map(l => {
      const tab = l.indexOf('\t');
      return { place: l.slice(0, Math.max(0, tab)), name: l.slice(tab + 1) };
    }));
    return people.length ? { people } : { error: true };
  } catch { return { error: true }; }
}

// ---------- search ----------
export const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/đ/g, 'd').replace(/ł/g, 'l').replace(/[ʻ’'.,()]/g, '').replace(/[-‐–—_/]/g, ' ').replace(/&| and /g, ' ').replace(/\s+/g, ' ').trim();

const LANGUAGES = ['en', 'ru', 'vi'];
function countryNames() {
  const makers = [];
  for (const l of LANGUAGES) try { makers.push(new Intl.DisplayNames([l], { type: 'region' })); } catch { /* older browser: the short list only */ }
  const cache = new Map();
  return cc => {
    if (!cc) return [];
    if (!cache.has(cc)) cache.set(cc, [...new Set([...makers.map(m => fold(m.of(cc).replace(/\(.*?\)/g, ''))), ...(COUNTRIES.get(cc) || []).map(fold)])]);
    return cache.get(cc);
  };
}
/** Everything that can be searched. zones: the browser's own list; those a built-in city already covers are left out. */
export function buildIndex(zones = []) {
  const names = countryNames(), list = CITIES.map((c, i) => ({
    place: c.key, zone: c.zone, cc: c.cc, order: RANK.has(c.key) ? RANK.get(c.key) : 100 + i,
    words: [...new Set([c.en, c.ru, c.vi, ...c.aliases].map(fold))], regions: c.regions.map(fold), countries: names(c.cc),
  }));
  const real = z => { try { return new Intl.DateTimeFormat('en', { timeZone: z }).resolvedOptions().timeZone; } catch { return z; } };
  const taken = new Set(list.flatMap(e => e.words));
  const covered = new Set(CITIES.flatMap(c => [c.zone, real(c.zone)]));
  for (const zone of zones) {
    const name = fold(zone.split('/').pop());
    if (/^(?!Etc|GMT|UTC)[A-Z].*\//.test(zone) && zoneOf(zone) && !taken.has(name) && !covered.has(zone) && !covered.has(real(zone)))
      list.push({ place: zone, zone, cc: '', order: 1000 + list.length, words: [name], regions: [], countries: [] });
  }
  return list;
}

/**
 * Best offers first. "sure" is the only case in which a place may be taken without a choice: the text is exactly the name
 * of a city or a country, and everything it can mean reaches midnight at the same moment.
 */
export function search(index, query, year, limit = 8) {
  const q = fold(query), none = { list: [], sure: false, country: false };
  if (!q) return none;
  const starts = ws => ws.some(w => w.startsWith(q)), inside = ws => ws.some(w => w.includes(' ' + q));
  const found = [];
  for (const e of index) {
    const score = e.countries.includes(q) ? 9 : e.words.includes(q) ? 8 : e.regions.includes(q) ? 7
      : starts(e.words) ? (e.cc ? 5 : 3) : starts(e.countries) ? 4 : starts(e.regions) ? 3 : inside(e.words) || inside(e.countries) || inside(e.regions) ? 2 : 0;
    if (score) found.push([score, e]);
  }
  if (!found.length) return none;
  found.sort((a, b) => b[0] - a[0] || a[1].order - b[1].order);
  const exact = found.filter(f => f[0] >= 7), known = exact.filter(f => knowsZone(f[1].zone));
  const sure = found[0][0] >= 8 && known.length > 0 && new Set(known.map(f => newYear(f[1].zone, year))).size === 1;
  // A country shows all its cities. What merely resembles the text comes after them, except for short forms like "UK".
  const shown = exact.length && q.length < 4 ? exact.length : Math.max(limit, exact.length);
  return { list: found.slice(0, shown).map(f => f[1]), sure, country: found[0][0] === 9 && !sure };
}
