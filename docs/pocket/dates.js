// Reading dates that people paste. A line is refused, or the person is asked, before anything is guessed.
export const LIMIT = 400, NAME = 100;
const plain = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
export const daysIn = (m, y) => new Date(Date.UTC(y || 2024, m, 0)).getUTCDate();
export const valid = e => e.m >= 1 && e.m <= 12 && e.d >= 1 && e.d <= daysIn(e.m, e.y) && (!e.y || (e.y >= 1000 && e.y <= 2027));

// Month words of the eight calendar languages: names, the forms used inside a date, and usual short forms.
const WORDS = [
  'january jan январь января янв січень січня січ enero ene januar jänner jän janvier janv janeiro',
  'february feb февраль февраля февр фев лютий лютого лют febrero februar février févr fév fevereiro fev',
  'march mar март марта мар березень березня бер marzo märz mär mrz mars março',
  'april apr апрель апреля апр квітень квітня квіт кві abril abr avril avr',
  'may май мая травень травня трав тра mayo mai maio',
  'june jun июнь июня июн червень червня черв чер junio juni juin junho',
  'july jul июль июля июл липень липня лип julio juli juillet juil julho',
  'august aug август августа авг серпень серпня серп сер agosto ago août',
  'september sept sep сентябрь сентября сент сен вересень вересня вер septiembre setiembre set septembre setembro',
  'october oct октябрь октября окт жовтень жовтня жовт жов octubre oktober okt octobre outubro out',
  'november nov ноябрь ноября нояб ноя листопад листопада лист лис noviembre novembre novembro',
  'december dec декабрь декабря дек грудень грудня груд гру diciembre dic dezember dez décembre déc dezembro',
];
const MONTH = new Map();
WORDS.forEach((l, i) => l.split(' ').forEach(w => MONTH.set(plain(w), i + 1)));
['1|một|giêng', '2|hai', '3|ba', '4|tư|bốn', '5|năm', '6|sáu', '7|bảy|bẩy', '8|tám', '9|chín', '10|mười', '11|mười một', '12|mười hai|chạp'].forEach((l, i) => l.split('|').forEach(w => {
  for (const t of ['tháng', 'thg', 'th']) { MONTH.set(plain(t + ' ' + w), i + 1); if (i < 9 && +w) MONTH.set(plain(`${t} 0${w}`), i + 1); }
}));
const spell = w => w.replace(/\d$/, '$&(?!\\d)').replace(/\./g, '\\.').replace(/ /g, '\\s*');
const all = [...new Set([...WORDS.join(' ').split(' '), ...[...MONTH.keys()].filter(k => k.startsWith('th')),
  ...'một giêng hai ba tư bốn năm sáu bảy bẩy tám chín mười chạp'.split(' ').concat('mười một', 'mười hai').map(w => 'tháng ' + w), ...Array.from({ length: 12 }, (_, i) => 'tháng ' + (i + 1)), ...Array.from({ length: 9 }, (_, i) => 'tháng 0' + (i + 1))].flatMap(w => [w, plain(w)]))]
  .sort((a, b) => b.length - a.length).map(spell).join('|');
const M = `(?<m>${all})(?![\\p{L}\\p{M}])\\.?`, L = '(?<![\\p{L}\\p{M}\\d])';
const SUF = '(?:\\s?(?:st|nd|rd|th|er|º|°|-?го|-?е)(?![\\p{L}]))?\\.?';
const YEAR = `(?:\\s*[,./-]?\\s*(?:(?:del?|năm|of)\\s+)?(?<y>\\d{4}|['’]?\\d{2})(?![\\d]|[./:-]\\d|\\s*(?:years|yrs|лет|років|años|anos|ans|jahre|tuổi)(?!\\p{L}))(?:\\s*(?:года|год|г|року|рік|р)(?!\\p{L})\\.?)?)?`;
const DAYFIRST = new RegExp(`(?<!\\d[./-]?)(?:(?<![\\p{L}\\p{M}])(?:ngày|the|den|le|el)\\s+)?(?<d>\\d{1,2})${SUF}[\\s./-]*(?:(?:de|of)\\s+)?${M}${YEAR}`, 'giu');
const MONTHFIRST = new RegExp(`${L}${M}[\\s./-]*(?<d>\\d{1,2})(?!\\d|[./:-]\\d)${SUF}${YEAR}`, 'giu');
// Three numbers or two, with the same mark between them; a space is allowed only after a dot, as in 14. 3. 1986.
const NUMBERS = /(?<!\d[./-]?)(?<a>\d+)(?<s>[./-])(?:(?<=\.)\s)?(?<b>\d{1,2})(?:\k<s>(?:(?<=\.)\s)?(?<c>\d+)(?!\d|[./-]\d)|(?!\d|[./-]\d))(?:T[\d:.]+Z?|\.(?=\s|$))?/g;

const century = s => { const y = +s.replace(/\D/g, ''); return s.replace(/\D/g, '').length === 4 ? y : y > 27 ? 1900 + y : 2000 + y; };
const no = why => ({ why });
function numeric({ a, b, c, s }) {
  const A = +a, B = +b, C = +c;
  if (a.length === 4) return c === undefined ? no('the day is missing') : c.length > 2 ? no('the numbers do not make a date') : { y: A, m: B, d: C };
  if (a.length > 2 || (c !== undefined && c.length !== 4 && c.length !== 2)) return no('the numbers do not make a date');
  if (c?.length === 2 && (A > 31 || A === 0)) return { y: century(a), m: B, d: C, short: a };
  const y = c === undefined ? 0 : century(c), short = c?.length === 2 ? c : undefined;
  if (A > 12 && B > 12) return no('there is no such date');
  if (B > 12) return { d: B, m: A, y, short };
  if (A > 12 || A === B || s === '.') return { d: A, m: B, y, short };
  return { d: A, m: B, y, short, either: true };
}
const bad = e => e.y > 2027 ? 'the year is after 2027' : e.y && e.y < 1000 ? 'the year is too early' : e.d === 29 && e.m === 2 ? `there was no 29 February in ${e.y}` : 'there is no such date';

/** Returns { entry, short?, cut? }, { why }, or { ask: [day first, month first] } while `order` is not known. */
export function parseLine(line, order) {
  let s = line.normalize('NFC').replace(/["“”„«»\s]+/g, ' ').trim().replace(/^[-–—•*]\s+/, '');
  s = s.replace(/^\d{1,3}\)\s*(?=\S)/, '').replace(/^\d{1,3}\.\s+(?=\d+[./-]\d|\d{1,2}\s*\p{L})/u, m => /^\d{1,3}\.\s+\d+\.\s/.test(s) ? m : '');
  const found = [];
  const add = (m, e) => found.push({ e, from: m.index, to: m.index + m[0].length });
  for (const m of s.matchAll(NUMBERS)) add(m, numeric(m.groups));
  for (const re of [DAYFIRST, MONTHFIRST]) for (const m of s.matchAll(re)) {
    const g = m.groups, y = g.y ? century(g.y) : 0;
    add(m, { d: +g.d, m: MONTH.get(plain(g.m).replace(/\s+/g, ' ').replace(/^(thang|thg|th)(?=\d)/, '$1 ')), y, short: g.y && g.y.length !== 4 ? g.y : undefined, word: true });
  }
  // "14 Mar 86" and "14 March 05": what follows the month is the year of the first reading, not a second day.
  const real = found.filter(f => !(f.e.word && (f.e.d > 31 || found.some(g => g !== f && g.e.word && g.e.short && g.to === f.to && g.from < f.from))));
  if (!real.length) return no(/\d/.test(s) ? 'no full date found' : 'no date found');
  let hit = real[0];
  if (real.length > 1) { // "Anna May 14 March 1986": one reading has the full year, and the readings share the day
    const full = real.filter(f => f.e.y && !f.e.short), rest = real.filter(f => f !== full[0]);
    if (full.length !== 1 || rest.some(f => f.to <= full[0].from || f.from >= full[0].to)) return no('it can be read as two dates');
    hit = full[0];
  }
  const e = hit.e;
  if (e.why) return no(e.why);
  const name = (s.slice(0, hit.from) + ' ' + s.slice(hit.to)).replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/^[\s,;:|–—-]+|[\s,;:|–—-]+$/g, '').replace(/\s+/g, ' ').trim();
  if (!name) return no('the name is missing');
  const letters = [...name], cut = letters.length > NAME ? letters.length : 0;
  const make = (d, m) => ({ kind: 'b', d, m, y: e.y, name: letters.slice(0, NAME).join('').trim() });
  if (e.either) {
    const both = [make(e.d, e.m), make(e.m, e.d)];
    if (!both.some(valid)) return no(bad(both[0]));
    if (!order) return { ask: both };
    if (order === 'month') [e.d, e.m] = [e.m, e.d];
  }
  if (!valid(e)) return no(bad(e));
  return { entry: make(e.d, e.m), ...(e.short && { short: e.short }), ...(cut && { cut }) };
}
export const parseList = (text, order) => text.split(/\r?\n/).filter(l => l.trim()).map(line => ({ line: line.trim(), ...parseLine(line, order) }));

/** Anything read back from storage is checked as if a stranger had written it. */
export function repair(v) {
  const o = v && typeof v === 'object' ? v : {}, pick = (x, a) => a.includes(x) ? x : undefined;
  const str = (x, n) => typeof x === 'string' ? [...x].slice(0, n).join('') : undefined;
  const out = {
    paper: pick(o.paper, ['a4', 'letter']), week: pick(o.week, ['monday', 'sunday']), leap: pick(o.leap, ['feb', 'mar']), cover: pick(o.cover, [0, 1, 2]),
    lang: pick(o.lang, ['en', 'ru', 'vi', 'uk', 'es', 'de', 'fr', 'pt']), title: str(o.title, 500), from: str(o.from, 500),
    entries: (Array.isArray(o.entries) ? o.entries : []).slice(0, LIMIT).filter(e => e && typeof e.name === 'string' && e.name.trim() && [e.d, e.m].every(Number.isInteger) && (!e.y || Number.isInteger(e.y)) && valid(e))
      .map(e => ({ kind: e.kind === 'other' ? 'other' : 'b', d: e.d, m: e.m, y: e.y || 0, name: str(e.name, NAME) })),
  };
  for (const k in out) if (out[k] === undefined) delete out[k];
  return out;
}
