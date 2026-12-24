// node tests/dates.mjs - pasted lines with what they must become. The table is written by hand, not produced by the parser.
import assert from 'node:assert/strict';
import { parseLine, parseList, repair } from '../docs/dates.js';
// line | expected. "d m y name" is a date (y 0: no year), "ask d m" needs an answer (day-first reading), "no" must be refused.
const T = `
2003.04.05 Anna | 5 4 2003 Anna
2013/03/05 Bob | 5 3 2013 Bob
2013-03-05 Bob | 5 3 2013 Bob
2005/05/12 Anna | 12 5 2005 Anna
2010.10.12 Anna | 12 10 2010 Anna
Bob 2013/3/5 | 5 3 2013 Bob
1986-03-14T00:00:00Z Anna | 14 3 1986 Anna
2003. 4. 5. Anna | 5 4 2003 Anna
03.04.86 Cid | 3 4 1986 Cid
3/25/90 Dee | 25 3 1990 Dee
25/3/90 Dee | 25 3 1990 Dee
14 Mar 86 Anna | 14 3 1986 Anna
14 March 05 Anna | 14 3 2005 Anna
14 March '86 Anna | 14 3 1986 Anna
14.03.05 Anna | 14 3 2005 Anna
14.03.27 Anna | 14 3 2027 Anna
14.03.28 Anna | 14 3 1928 Anna
86-03-14 Anna | 14 3 1986 Anna
14 Mar 1986 Anna | 14 3 1986 Anna
14 March 1986, Anna | 14 3 1986 Anna
14th of March, 1986 Anna | 14 3 1986 Anna
March 14th, 1986: Anna May | 14 3 1986 Anna May
Mar 14 Anna | 14 3 0 Anna
14-Mar-1986 Anna | 14 3 1986 Anna
14/Mar/86 Anna | 14 3 1986 Anna
Mark, 3 June | 3 6 0 Mark
Mary 12 May | 12 5 0 Mary
June Carter 23 June 1929 | 23 6 1929 June Carter
Anna May 14 March 1986 | 14 3 1986 Anna May
Sept. 9 Lee | 9 9 0 Lee
14.03 Anna | 14 3 0 Anna
14.03. Anna | 14 3 0 Anna
14.03.1986 Anna | 14 3 1986 Anna
14. 3. 1986 Anna | 14 3 1986 Anna
14. 3. Anna | 14 3 0 Anna
14-03-1986 Anna | 14 3 1986 Anna
Anna-14.03.1986 | 14 3 1986 Anna
Anna (14.03.1986) | 14 3 1986 Anna
Anna;14.03.1986; | 14 3 1986 Anna
"Anna","1986-03-14" | 14 3 1986 Anna
Анна, 14.03.1986 | 14 3 1986 Анна
1. 14.03 Anna | 14 3 0 Anna
2) 14.03.1986 Anna | 14 3 1986 Anna
12. 5 June Eve | 5 6 0 Eve
- 14.03 Anna | 14 3 0 Anna
5/5 Eve | 5 5 0 Eve
25/3 Bob | 25 3 0 Bob
14 марта 1986 Анна | 14 3 1986 Анна
14 марта 1986 г. Анна | 14 3 1986 Анна
Мама 3 мая | 3 5 0 Мама
Май Иванов 8 августа 1990 | 8 8 1990 Май Иванов
1 января Дед Мороз | 1 1 0 Дед Мороз
7 нояб. 2001 Оля | 7 11 2001 Оля
Папа, 23-го февраля 1961 года | 23 2 1961 Папа
14 березня 1986 Оксана | 14 3 1986 Оксана
24 серпня 1991 р. Тарас | 24 8 1991 Тарас
30 листопада Андрій | 30 11 0 Андрій
2 лютого Іван | 2 2 0 Іван
14. März 1986 Jörg | 14 3 1986 Jörg
Jörg, 1. Mai 1970 | 1 5 1970 Jörg
3. Okt. 1990 Uwe | 3 10 1990 Uwe
31 Dez Silvia | 31 12 0 Silvia
14 de marzo de 1986 Lucía | 14 3 1986 Lucía
Lucía 2 de enero | 2 1 0 Lucía
9 dic 1975 Paco | 9 12 1975 Paco
14 mars Zoé | 14 3 0 Zoé
1er août 1999 Luc | 1 8 1999 Luc
1 aout 1999 Luc | 1 8 1999 Luc
Léa, 6 févr. 2010 | 6 2 2010 Léa
14 de março de 1986 João | 14 3 1986 João
1º de maio Rita | 1 5 0 Rita
7 set 1980 Rui | 7 9 1980 Rui
14 tháng 3 Mai | 14 3 0 Mai
Ngày 14 tháng 3 năm 1986 Mai | 14 3 1986 Mai
Lan 2 tháng 12 năm 2001 | 2 12 2001 Lan
Lan 5 tháng Mười Hai 1999 | 5 12 1999 Lan
Lan 5 tháng năm 1999 | 5 5 1999 Lan
29.02.2000 Leo | 29 2 2000 Leo
29 February Leo | 29 2 0 Leo
Nguyễn Thị Mai - 29 February 2000 | 29 2 2000 Nguyễn Thị Mai
Anna 14 March 40 years | 14 3 0 Anna 40 years
03/04 Tim | ask 3 4
03/04/1990 Tim | ask 3 4
3/4/90 Tim | ask 3 4
03-04-1990 Tim | ask 3 4
April 12 May | no
Room 12.05 party 3 June | no
12.05 or 13.05 Kim | no
2003.04.05.06 Anna | no
2003.25.04 Anna | no
2003-04 Anna | no
31.04 Bob | no
29.02.2023 Bob | no
14 Mar 2028 Bob | no
1.1.2030 Bob | no
14.03.198 Bob | no
14.03.19866 Bob | no
99/99 Bob | no
1. March 5 Anna | no
14 Mar 1986 | no
March 1986 Anna | no
3 Marble St | no
Tel 555-0142 | no
Bob | no
14 | no`.trim().split('\n');
const errors = [];
for (const row of T) {
  const [line, want] = row.split(' | '), r = parseLine(line);
  const got = r.ask ? `ask ${r.ask[0].d} ${r.ask[0].m}` : r.why ? 'no' : `${r.entry.d} ${r.entry.m} ${r.entry.y} ${r.entry.name}`;
  if (got !== want) errors.push(`${line}\n   want ${want}\n   got  ${got} ${r.why || ''}`);
}
assert.ok(T.length >= 80); assert.equal(errors.length, 0, '\n' + errors.join('\n'));
const e = parseLine('03/04/1990 Tim', 'month').entry; assert.deepEqual([e.d, e.m, e.y], [4, 3, 1990]);
const f = parseLine('03/04/1990 Tim', 'day').entry; assert.deepEqual([f.d, f.m, f.y], [3, 4, 1990]);
assert.equal(parseLine('25/3 Bob', 'month').entry.d, 25);
assert.equal(parseLine('14 Mar 2028 Bob').why, 'the year is after 2027');
assert.equal(parseLine('14.03.86 Bob').short, '86');
{ const r = parseLine('14.03 ' + 'x'.repeat(130)); assert.deepEqual([r.cut, r.entry.name.length], [130, 100]); }
assert.equal(parseList('14.03 A\n\r\n03/04 B\nC').length, 3);
// Every month name the calendar prints, and the form the language uses inside a date.
for (const l of ['en', 'ru', 'vi', 'uk', 'es', 'de', 'fr', 'pt']) for (let m = 0; m < 12; m++) for (const o of [{ month: 'long' }, { day: 'numeric', month: 'long' }, { day: 'numeric', month: 'long', year: 'numeric' }, { day: 'numeric', month: 'short', year: 'numeric' }]) {
  const d = new Date(Date.UTC(1986, m, 17)), t = new Intl.DateTimeFormat(l, { ...o, timeZone: 'UTC' }).format(d), r = parseLine(o.day ? `${t} Kim` : `17 ${t} Kim`);
  assert.deepEqual([r.entry?.d, r.entry?.m, r.entry?.y, r.entry?.name], [17, m + 1, o.year ? 1986 : 0, 'Kim'], `${l}: ${t} ${r.why}`);
}
for (const v of [null, 5, 'x', [], { entries: 'no' }, { entries: [null, 1, { name: 3 }, { name: 'a', d: 31, m: 2 }, { name: 'a', d: '1', m: 1 }] }]) assert.deepEqual(repair(v), { entries: [] });
assert.deepEqual(repair({ paper: 'a9', cover: 7, lang: '__proto__', title: 'x'.repeat(999), entries: [{ name: 'a', d: 29, m: 2, y: 2000, kind: 'zz' }] }), { title: 'x'.repeat(500), entries: [{ kind: 'b', d: 29, m: 2, y: 2000, name: 'a' }] });
console.log(`dates: ${T.length} pasted lines, month names of eight languages and damaged storage pass`);
