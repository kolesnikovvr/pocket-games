// node tests/check.mjs - reads the finished PDF back with its own small parser and folds it on paper made of numbers.
import assert from 'node:assert/strict';
import { core, sample } from './load.mjs';
import { flat, ring, at, JOINS, SPOT } from '../docs/fold.js';
const c = await core();
let checks = 0; const ok = (a, m) => { checks++; assert.ok(a, m); };

// --- PDF reader: texts with their place on the sheet in mm, and whether they stand on their head.
function read(pdf) {
  const s = Buffer.from(pdf).toString('latin1');
  const start = +s.match(/startxref\n(\d+)/)[1];
  ok(s.startsWith('xref', start), 'xref place');
  const rows = s.slice(start).match(/\d{10} \d{5} [nf] /g).slice(1);
  rows.forEach((r, i) => ok(s.startsWith(`${i + 1} 0 obj`, +r.slice(0, 10)), 'object ' + (i + 1)));
  const obj = n => { const a = s.indexOf(`\n${n} 0 obj\n`); return s.slice(a, s.indexOf('\nendobj', a)); };
  const stream = n => { const o = obj(n), a = o.indexOf('stream\n') + 7, l = +o.match(/\/Length (\d+)>>/)[1]; ok(o.slice(a + l) === '\nendstream', 'length'); return o.slice(a, a + l); };
  const page = obj(3), box = page.match(/MediaBox\[0 0 ([\d.]+) ([\d.]+)/).slice(1).map(Number);
  const maps = {}, widths = {};
  for (const [, f, n] of page.matchAll(/\/F(\d) (\d+) 0 R/g)) {
    const o = obj(+n);
    maps[f] = Object.fromEntries([...stream(+o.match(/ToUnicode (\d+)/)[1]).matchAll(/<(\w{4})> <(\w{4})>/g)].filter(m => m[1] !== '0000' || m[2] !== 'ffff').map(m => [m[1], String.fromCharCode(parseInt(m[2], 16))]));
    const d = obj(+o.match(/DescendantFonts\[(\d+)/)[1]);
    widths[f] = d.match(/W\[0\[([^\]]+)/)[1].split(' ').map(Number);
    ok(/FontFile2/.test(obj(+d.match(/FontDescriptor (\d+)/)[1])), 'font inside');
  }
  let m = [1, 0, 0]; const out = [];
  for (const l of stream(4).split('\n')) {
    let q;
    if ((q = l.match(/^q (-?1) 0 0 -?1 (\S+) (\S+) cm$/))) m = q.slice(1).map(Number);
    else if (l === 'Q') m = [1, 0, 0];
    else if ((q = l.match(/^BT \/F(\d) (\S+) Tf (\S+ \S+ \S+) rg 1 0 0 -1 (\S+) (\S+) Tm <(\w+)> Tj ET$/))) {
      const g = q[6].match(/.{4}/g), size = +q[2], w = g.reduce((a, x) => a + widths[q[1]][parseInt(x, 16)], 0) * size / 1000;
      const X = +q[4] + w / 2, Y = +q[5];
      out.push({ s: g.map(x => maps[q[1]][x] ?? '\ufffd').join(''), x: m[1] + m[0] * X, y: m[2] + m[0] * Y, w, up: m[0] === 1, size, white: q[3] === '1 1 1' });
    }
  }
  return { box, out, bytes: pdf.length };
}
const MM = 25.4 / 72;
// Turns sheet places into (page, place on the page) without asking the program: only from the paper size.
function onPages(r) {
  const W = r.box[0] * MM / 4, H = r.box[1] * MM / 2, pages = Array.from({ length: 9 }, () => []);
  for (const t of r.out) {
    const col = Math.floor(t.x / W), row = t.y > H ? 1 : 0, p = 1 + SPOT.findIndex(q => q[0] === col && q[1] === row);
    ok(t.up === (row === 1), 'the right way up for its row');
    const half = t.w / 2, u = row ? t.x - col * W : (col + 1) * W - t.x, v = row ? t.y - H : H - t.y;
    ok(u - half > 5 && u + half < W - 5 && v < H - 6.5 && v > 5, `inside the margins: ${t.s} ${u - half} ${u + half} ${v}`);
    pages[p].push({ ...t, x: u, y: v });
  }
  return { W, H, pages };
}
// --- 1. Every date of 2027 against Node's own calendar, on both papers and both week starts.
const NAMES = Object.fromEntries(['en', 'ru', 'vi', 'uk', 'es', 'de', 'fr'].map(l => [l, Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(l, { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2027, m, 1)))]));
for (const paper of ['a4', 'letter']) for (const week of ['monday', 'sunday']) {
  const rep = c.set({ ...sample, paper, week, entries: [] });
  assert.deepEqual(rep, { bad: [], moved: 0, dropped: [], missing: '' });
  const r = read(c.pdf());
  const want = paper === 'a4' ? [297, 210] : [279.4, 215.9];
  r.box.forEach((b, i) => ok(Math.abs(b * MM - want[i]) < 0.01, 'paper size'));
  const { W, H, pages } = onPages(r);
  let dates = 0;
  for (let m = 0; m < 12; m++) {
    const all = pages[2 + (m >> 1)], heads = all.filter(t => NAMES.en.includes(t.s));
    assert.equal(heads.length, 2); assert.equal(heads[m % 2].s, NAMES.en[m]);
    const y0 = heads[m % 2].y, y1 = m % 2 ? H : heads[1].y - 3;
    const mine = all.filter(t => t.y > y0 + 1 && t.y < y1);
    const wd = mine.filter(t => /^[A-Z][a-z]$/.test(t.s)); assert.equal(wd.length, 7);
    const nums = mine.filter(t => /^\d+$/.test(t.s));
    const n = new Date(Date.UTC(2027, m + 1, 0)).getUTCDate();
    assert.equal(nums.length, n);
    let line = -1, lastY = 0;
    nums.forEach((t, i) => {
      assert.equal(+t.s, i + 1);
      const day = new Date(Date.UTC(2027, m, i + 1)).getUTCDay();
      const over = wd.reduce((a, b) => Math.abs(b.x - t.x) < Math.abs(a.x - t.x) ? b : a);
      ok(Math.abs(over.x - t.x) < 0.05, 'under its weekday');
      assert.equal(over.s, ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][day]);
      if (i === 0 || day === (week === 'monday' ? 1 : 0)) { line++; ok(t.y > lastY + 3, 'a new line for a new week'); } else ok(Math.abs(t.y - lastY) < 1e-6, 'same week, same line');
      lastY = t.y; dates++;
    });
    assert.equal(wd[0].s, week === 'monday' ? 'Mo' : 'Su');
  }
  assert.equal(dates, 365);
}
console.log('dates: 365 x 2 papers x 2 week starts agree with Node');
for (const lang of Object.keys(NAMES)) {
  c.set({ ...sample, lang, entries: [] });
  const t = read(c.pdf()).out.map(x => x.s.toLowerCase());
  NAMES[lang].forEach(n => ok(t.includes(n.toLowerCase()), `${lang}: ${n}`));
}
// --- 2. Names, ages, 29 February.
const find = (o, s) => { c.set(o); return read(c.pdf()).out.filter(t => t.s.includes(s)); };
{
  c.set(sample); const all = read(c.pdf()); const txt = all.out.map(t => t.s).join('\n');
  for (const s of ['Анна Щербакова\u00a0(41)', 'Nguyễn Thị Phượng\u00a0(35,\u00a029\u00a0Feb)', 'Wedding day\u00a0(12) · Zoë', 'Đặng Quốc Hưng\u00a0(26)', 'Їжак Ґалаґан\u00a0(37)']) ok(txt.includes(s), s);
  const { pages } = onPages(all);
  ok(pages[2].some(t => t.s === '28' && t.white), 'disc on 28 Feb');
  c.set({ ...sample, leap: 'mar' }); const q = onPages(read(c.pdf())).pages;
  ok(q[3].some(t => t.s === '1' && t.white) && q[3].some(t => t.s.startsWith('Nguyễn')), 'moved to 1 March');
  const d = 'Phượng'.normalize('NFD'); ok(find({ ...sample, entries: [{ d: 1, m: 1, name: d }] }, 'Phượng').length, 'decomposed input is composed');
  const e = (d, m, y) => ({ kind: 'b', d, m, y, name: 'x' });
  assert.deepEqual(c.set({ ...sample, entries: [e(29, 2, 2023), e(29, 2, 2024), e(29, 2, ''), e(31, 4, ''), e(0, 1, ''), e(1, 13, ''), e(1, 1, 2028), e(31, 12, 2027), e(29, 2, 1900)] }).bad, [0, 3, 4, 5, 6, 8]);
  assert.equal(c.set({ ...sample, entries: [{ d: 1, m: 1, name: 'Li 李 Ana 🎂' }] }).missing, '🎂李'.split('').length ? [...'李🎂'].sort().join('') : '');
}
// --- 3. Crowds: nothing disappears without being reported.
for (const paper of ['a4', 'letter']) for (const n of [1, 5, 12, 25, 60, 200, 600]) for (const cover of [0, 1, 2]) {
  const entries = Array.from({ length: n }, (_, i) => ({ kind: i % 3 ? 'b' : 'other', d: 15, m: 5, y: 1960 + i % 60, name: `Guest${String(i).padStart(3, '0')} ${'Longname'.repeat(i % 4)}`.trim() }));
  const rep = c.set({ ...sample, paper, cover, entries });
  const r = read(c.pdf()); onPages(r);
  const text = r.out.map(t => t.s).join(' ');
  const seen = entries.map((e, i) => i).filter(i => text.includes('Guest' + String(i).padStart(3, '0')));
  assert.deepEqual(seen, entries.map((e, i) => i).filter(i => !rep.dropped.includes(i)));
  if (cover === 0) console.log(`${paper}: ${n} on one day: ${n - rep.moved - rep.dropped.length} under the month, ${rep.moved} on the last page, ${rep.dropped.length} reported as left out`);
}
// Long words: every letter is on the sheet, on every cover.
for (const cover of [0, 1, 2]) for (const [title, from] of [['W'.repeat(60), 'Щ'.repeat(120)], ['MARGARET AND WILLIAM AND JOSEPHINE AND THE WHOLE LOUD GANG', 'WITH ALL OUR LOVE FROM GRANDMA MARGARET, GRANDPA WILLIAM, AUNT JOSEPHINE AND THE WHOLE GANG']]) {
  c.set({ ...sample, cover, title, from, entries: [] }); const r = read(c.pdf()), p = onPages(r).pages, bare = s => s.replace(/ /g, '');
  ok(bare(p[1].map(t => t.s).join('')).includes(bare(title.slice(0, 60))), 'cover words'); ok(bare(p[8].map(t => t.s).join('')).includes(bare(from.slice(0, 120))), 'last page words');
}
// The last page names the month in words, in every calendar language.
for (const [lang, want] of Object.entries({ en: '5 Jan', ru: '5 янв', vi: '5 thg 1', uk: '5 січ', es: '5 ene', de: '5. Jan', fr: '5 janv', pt: '5 jan' })) {
  const rep = c.set({ ...sample, lang, entries: Array.from({ length: 30 }, (_, i) => ({ d: 5 + (i > 20), m: 1, name: 'Guest number ' + i })) });
  ok(rep.moved > 5, 'overflow'); const p = onPages(read(c.pdf())).pages[8]; ok(p.some(t => t.s.replace(/\u00a0/g, ' ') === want), want); ok(!p.some(t => /\d\.\d/.test(t.s)), 'no numbers for months');
}
assert.equal(c.set({ ...sample, title: 'Ѡ' }).missing, 'Ѡ');
c.set({ ...sample, title: 'W'.repeat(60), from: 'W'.repeat(120), entries: [{ d: 3, m: 5, name: 'W'.repeat(100) }, { d: 3, m: 8, name: 'Щ'.repeat(100) }] }); onPages(read(c.pdf()));
{ // a full year of ordinary dates
  const entries = Array.from({ length: 60 }, (_, i) => ({ d: 1 + i * 7 % 28, m: 1 + i % 12, y: 1950 + i, name: 'Alexandra Petersen' }));
  const rep = c.set({ ...sample, entries }); assert.deepEqual([rep.moved, rep.dropped.length], [0, 0]);
}
assert.deepEqual(c.pdf(), c.pdf());
// --- 4. Virtual folding. Paper may bend only at its folds and never stretch.
const near = (a, b, m, e = 1e-9) => { checks++; const d = Math.hypot(...a.map((x, i) => x - b[i])); assert.ok(d < e, `${m}: ${d}`); };
for (const [w, h] of [[74.25, 105], [69.85, 107.95]]) {
  const edge = (P, [k, a, b], skip) => {
    if (skip) return;
    if (k === 'top') { near(at(P[a - 1], 0, 0), at(P[b - 1], w, 0), `top ${a}-${b}`); near(at(P[a - 1], w, 0), at(P[b - 1], 0, 0), `top ${a}-${b}`); }
    else { near(at(P[a - 1], w, 0), at(P[b - 1], 0, 0), `side ${a}-${b}`); near(at(P[a - 1], w, h), at(P[b - 1], 0, h), `side ${a}-${b}`); }
  };
  const poses = [];
  for (let a = 0; a <= 180; a += 5) { poses.push([`L${a}`, flat(w, h, { L: a })], [`C${a}`, flat(w, h, { C: a })], [`Q${a}`, flat(w, h, { C: 180, Q: a })]); }
  for (let a = 0; a <= 90; a += 5) poses.push([`open${a}`, ring(w, h, { open: a })]);
  for (let a = 1; a <= 20; a++) poses.push([`shut${a}`, ring(w, h, { shut: a / 20 })]);
  for (const [, P] of poses) JOINS.forEach(j => edge(P, j));
  for (const P of poses.filter(p => /^[LCQ]/.test(p[0])).map(p => p[1])) for (const [a, b] of [[3, 8], [4, 7]]) near(at(P[a - 1], 0, 0), at(P[b - 1], w, 0), 'the slit is closed until the ends are pushed');
  flat(w, h, { L: 180 }).forEach((p, i) => { const q = ring(w, h, { open: 0 })[i]; near(at(p, 0, 0), at(q, 0, 0), 'step join'); near(at(p, w, h), at(q, w, h), 'step join'); });
  ring(w, h, { open: 90 }).forEach((p, i) => { const q = ring(w, h, { shut: 1e-9 })[i]; near(at(p, w, h), at(q, w, h), 'step join', 1e-4); });
  // The finished booklet: same rectangle, upright, 1 in front and 8 at the back, odd pages facing the reader.
  const B = ring(w, h, { shut: 1 }), base = at(B[0], 0, 0);
  B.forEach((p, i) => {
    const odd = i % 2 === 0, l = at(p, odd ? 0 : w, 0);
    near(l, base, 'spine', 1e-6); near(p.y, [0, 1, 0], 'upright');
    ok(Math.abs(p.x[0] - (odd ? 1 : -1)) < 1e-3, 'faces ' + (odd ? 'the reader' : 'away'));
    const z = q => at(B[q], w / 2, h / 2)[2];
    if (i) ok(z(i) <= z(i - 1) + 1e-9, `page ${i + 1} is behind page ${i}`);
  });
  // The printed sheet and the folded sheet use the same places and turns.
  flat(w, h, {}).forEach((p, i) => { const [col, row] = SPOT[i]; near(at(p, w / 2, h / 2), [(col - 1.5) * w, (row - 0.5) * h, 0], 'place'); ok(p.x[0] === (row ? 1 : -1), 'turn'); });
}
console.log('folding: all edges stay joined through every step; pages end 1 to 8, upright, spine on the left');
console.log(checks + ' checks passed');
