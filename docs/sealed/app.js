import * as E from './engine.js';
import { WORDS } from './words.js';
import { wax } from './wax.js';

const $ = id => document.getElementById(id);
const LINK_MAX = 1900, NEW_YEAR = 1830297600; // 2028-01-01T00:00:00Z
const STORE = 'pocket-games.sealed.lang', DRAFT = 'pocket-games.sealed.draft';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(r => setTimeout(r, calm.matches ? 0 : ms));

let lang = 'en', W;
let started = false;      // the Rust part is running
let round = 0;            // what a new letter is sealed to
let letter = null;        // { code, round, kind, from, at, fresh } of the envelope on screen
let opened = null;        // { text, day, intact } after the seal is broken
let trouble = null;       // which fault the "broken" screen shows
let answer = null, asking = false, wantEarly = false, visit = 0;

try { lang = localStorage.getItem(STORE) || ''; } catch { lang = ''; }
if (!WORDS[lang]) lang = /^ru\b/i.test(navigator.language) ? 'ru' : 'en';

// Text from a link is only ever put on the page as text. This also drops characters that could reorder what is around it.
const clean = s => s.replace(/[\p{Cc}\p{Zl}\p{Zp}\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]/gu, ' ').replace(/\s+/g, ' ').trim();
const link = code => location.origin + location.pathname.replace(/index\.html$/, '') + '#' + code;
const date = (t, o) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ru', o).format(t);
const own = t => date(t, { dateStyle: 'long', timeStyle: 'short' });
const utc = t => date(t, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }) + ' UTC';
const utcDay = t => date(t, { dateStyle: 'long', timeZone: 'UTC' }).replace(/\s*г\.$/, '').replace(/ /g, '\u00a0');
const count = (n, forms) => n.toLocaleString(lang) + ' ' + (lang === 'en' ? forms[n === 1 ? 0 : 1] : forms[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2]);
const set = (id, s) => { if ($(id).textContent !== s) $(id).textContent = s; };

/* ---------- writing ---------- */
const draft = () => ({ round, kind: +document.querySelector('[name=kind]:checked').value, from: clean($('from').value), text: $('text').value });
let spare = 0; // characters of the link still free
function weigh() {
  if (!started) return;
  const d = draft(), budget = LINK_MAX - link('').length, chars = [...d.text].length;
  const none = E.measure({ ...d, text: '' });
  // Very long pastes are not packed on every key press.
  const used = chars > 20000 ? none + chars : E.measure(d);
  spare = budget - used;
  // How much one more character costs, from this letter itself, starting with a guess for the language.
  const guess = lang === 'ru' ? 1.15 : .8, each = Math.max(.25, ((used - none) * .75 + guess * 150) / (chars + 150));
  const n = Math.max(1, Math.round(Math.abs(spare) * .75 / each));
  const round10 = n > 50 ? Math.round(n / 10) * 10 : n;
  $('room').className = spare < 0 ? 'over' : '';
  set('room', (spare < 0 ? W.over : W.room)(count(round10, W.ch)));
}
// The draft lives in this tab's sessionStorage until it is sealed.
let kept = true;
function keep() {
  const d = { kind: draft().kind, from: $('from').value, text: $('text').value };
  try { if (d.text || d.from) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); kept = true; }
  catch { kept = false; try { sessionStorage.removeItem(DRAFT); } catch { } }
  set('kept', kept ? W.draft : W.noDraft);
}
function recall() {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT));
    if (!d) return;
    $('text').value = String(d.text ?? ''); $('from').value = String(d.from ?? '').slice(0, 40);
    const k = document.querySelector(`[name=kind][value="${+d.kind}"]`); if (k) k.checked = true;
  } catch { }
}
function complain(s) { $('trouble').hidden = !s; set('trouble', s || ''); if (s) $('trouble').scrollIntoView({ block: 'nearest' }); }
function question() { set('question', W.q[draft().kind]); }

let sealing = false;
async function submit(e) {
  e.preventDefault();
  if (sealing) return;
  if (!started) return complain(W.nowasm);
  const d = draft();
  weigh();
  if (!d.text.trim()) { complain(W.empty); return $('text').focus(); }
  if (spare < 0) { complain($('room').textContent); return $('text').focus(); }
  sealing = true;
  try {
    const code = await E.seal(d), seen = await E.look(code);
    if (link(code).length > LINK_MAX || seen.round !== round || seen.from !== d.from) throw Error('check');
    letter = { code, ...seen, at: E.timeOf(seen.round), fresh: true };
  } catch { sealing = false; return complain(W.failed); }
  // The address now holds the sealed letter, so a reload cannot lose it. The text goes, with the field's undo history.
  history.replaceState(null, '', '#' + letter.code);
  const old = $('text'), blank = old.cloneNode(false);
  old.value = ''; blank.value = ''; old.replaceWith(blank); listen();
  $('from').value = ''; keep(); complain('');
  sealing = false; opened = null; answer = null; wantEarly = false;
  const mine = ++visit;
  $('sealed').classList.add('busy');
  pose(0); show('sealed'); scrollTo(0, 0);
  $('stage').offsetWidth;
  await wait(350); if (mine !== visit) return; pose(1);
  await wait(750); if (mine !== visit) return; pose(2);
  await wait(700); if (mine !== visit) return; pose(3);
  await wait(230); if (mine !== visit) return;
  if (!calm.matches) try { navigator.vibrate?.(18); } catch { }
  await wait(250); if (mine !== visit) return;
  $('sealed').classList.remove('busy');
}

/* ---------- the envelope ---------- */
function pose(n, broken) { $('stage').dataset.step = n; $('stage').classList.toggle('broken', !!broken); }
function show(id) {
  for (const m of document.querySelectorAll('main')) m.hidden = m.id !== id;
  paint();
}
function dressEnvelope() {
  const seal = wax(letter.code);
  for (const half of $('stamp').children) if (half.dataset.of !== letter.code) { half.innerHTML = seal; half.dataset.of = letter.code; }
  set('to', W.to[letter.kind] ?? W.to[4]);
  const from = clean(letter.from);
  set('by', from ? W.by(from) : '');
  $('by').className = from.length > 22 ? 'long' : '';
}
function tick() {
  if ($('sealed').hidden || !letter) return;
  const ms = letter.at - Date.now(), due = ms <= 0;
  set('headline', due ? W.due : letter.fresh ? W.sealedNow : W.title(utcDay(letter.at)));
  set('when', due ? W.dueNote : W.when(utc(letter.at), own(letter.at)));
  if (!due) {
    const s = Math.ceil(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
    const two = n => String(n).padStart(2, '0');
    set('left', W.left(d ? count(d, W.d) + ' ' + count(h, W.h) : h ? count(h, W.h) + ' ' + count(m, W.m) : `${two(m)}:${two(s % 60)}`));
  }
  $('left').hidden = due;
  set('advice', due ? '' : letter.fresh ? W.fresh : W.reader);
  $('opening').hidden = !due && !wantEarly;
  $('early').hidden = due || wantEarly;
  set('break', asking ? W.asking : due ? W.break : W.tryBtn);
  $('break').disabled = asking;
  $('answer').hidden = !answer;
  set('answer', !answer ? '' : (answer === 'early' ? due ? W.earlyDue : W.early(own(letter.at)) : answer === 'damaged' ? W.damagedOpen : W[answer])
    + (due && /^(early|refused|offline)$/.test(answer) ? '\n\n' + W.rescue(letter.round) : ''));
  $('share').hidden = !navigator.share;
  $('copy').className = navigator.share || due ? '' : 'big';
  $('share').className = due ? '' : 'big';
}
async function breakSeal() {
  if (asking || !letter) return;
  const mine = visit;
  asking = true; answer = null; tick();
  let got = null, fault = null;
  try { got = await E.fetchAndOpen(letter.code, letter.round); } catch (e) { fault = e.fault || 'offline'; }
  if (mine !== visit) return;
  asking = false;
  if (fault) { answer = fault; return tick(); }
  $('sealed').classList.add('busy');
  $('stage').scrollIntoView({ block: 'nearest' });
  if (!calm.matches) try { navigator.vibrate?.([12, 40, 20]); } catch { }
  pose(3, true);
  await wait(750); if (mine !== visit) return; pose(1, true);
  await wait(700); if (mine !== visit) return; pose(0, true);
  await wait(850); if (mine !== visit) return;
  opened = got;
  $('sealed').classList.remove('busy');
  show('read'); scrollTo(0, 0); $('dear').focus({ preventScroll: true });
}

/* ---------- keeping the link ---------- */
function save(name, type, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
async function copyLink() {
  const it = link(letter.code);
  try { await navigator.clipboard.writeText(it); set('copy', W.copied); setTimeout(() => set('copy', W.copy), 2500); }
  catch { $('manual').hidden = false; $('address').value = it; $('address').focus(); $('address').select(); }
}
// iCalendar lines hold at most 75 bytes; longer ones continue after a line break and a space.
function fold(line) {
  const size = s => new TextEncoder().encode(s).length;
  let out = '', cur = '';
  for (const ch of line) { if (size(cur + ch) > 73) { out += cur + '\r\n '; cur = ''; } cur += ch; }
  return out + cur;
}
function reminder() {
  const stamp = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), esc = s => s.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  const it = link(letter.code);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Do not open till 2028//EN', 'BEGIN:VEVENT', `UID:${letter.code.slice(-41, -1)}@sealed.pocket-games`, 'DTSTAMP:' + stamp(Date.now()),
    'DTSTART:' + stamp(letter.at), 'DTEND:' + stamp(letter.at + 9e5), 'SUMMARY:' + esc(W.event), 'DESCRIPTION:' + esc(W.eventText + '\n' + it), 'URL:' + it,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0S', 'DESCRIPTION:' + esc(W.event), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

/* ---------- words and routes ---------- */
function paint() {
  W = WORDS[lang];
  document.documentElement.lang = lang;
  document.title = W.name;
  for (const e of document.querySelectorAll('[data-t]')) { const s = W[e.dataset.t]; if (e.textContent !== s) e.textContent = s; }
  set('lang', W.other); $('lang').lang = lang === 'en' ? 'ru' : 'en';
  $('from').placeholder = W.optional;
  $('about').replaceChildren(...W.about.map(s => { const p = document.createElement('p'); p.textContent = s; return p; }));
  question(); weigh(); keep();
  if (letter) dressEnvelope();
  tick();
  if (opened) {
    set('dear', W.dear[letter.kind] ?? W.dear[4]); set('written', W.written(date(opened.day * 864e5, { dateStyle: 'long', timeZone: 'UTC' })));
    set('letter', opened.text || W.blank); set('signed', clean(letter.from)); $('changed').hidden = opened.intact;
  } else for (const id of ['letter', 'signed']) set(id, '');
  if (trouble) { set('wrong', W[trouble + 'H']); set('why', W[trouble === 'nowasm' ? 'nowasmRead' : trouble]); $('mend').hidden = $('retry').hidden = trouble === 'nowasm'; }
}
async function route() {
  const mine = ++visit;
  const code = (/^#([\w-]*)/.exec(location.hash) || [, ''])[1];
  asking = false; answer = null; wantEarly = false; opened = null; trouble = null; $('manual').hidden = $('still').hidden = true;
  $('sealed').classList.remove('busy');
  if (location.hash.length < 2) { letter = null; return show('write'); }
  let fault = started ? null : 'nowasm', seen;
  if (!fault) try { seen = await E.look(code); } catch (e) { fault = e.fault === 'version' ? 'version' : e.fault === 'damaged' ? 'damaged' : 'cut'; }
  if (mine !== visit) return;
  if (fault) { letter = null; trouble = fault; return show('broken'); }
  letter = { code, ...seen, at: E.timeOf(seen.round), fresh: false };
  pose(3); show('sealed');
}
// Finds the letter in anything that was pasted: a link, a message around it, a link broken into lines, the saved file.
async function find(text) {
  const tried = new Set(); let newer = null;
  const whole = async code => {
    if (tried.has(code)) return false;
    tried.add(code);
    try { await E.look(code); return true; } catch (e) { if (e.fault === 'version') newer ??= code; return false; }
  };
  const starts = [...text.matchAll(/#(?=[1-9])|(?<![\w-])(?=[1-9][\w-]{50})/g)].slice(0, 40).map(m => m.index + m[0].length);
  for (const at of starts) { const code = /^[\w-]+/.exec(text.slice(at))[0]; if (await whole(code)) return code; }
  // Words after a broken link stick to it once the gaps are gone, so every place where it could end is tried.
  for (const at of starts.slice(0, 8)) {
    const run = /^[\w-]*/.exec(text.slice(at, at + 8000).replace(/[\s>|]+/g, ''))[0].slice(0, 4000);
    if (run[0] === '1') for (let i = run.indexOf('E', 200); i > 0; i = run.indexOf('E', i + 1)) if (await whole(run.slice(0, i + 1))) return run.slice(0, i + 1);
  }
  return newer;
}
async function mend() {
  const mine = visit, code = await find($('pasted').value);
  if (mine !== visit) return;
  $('still').hidden = !!code;
  if (!code) return $('pasted').focus();
  $('pasted').value = '';
  if ('#' + code === location.hash) route(); else location.hash = code;
}
function listen() { $('text').addEventListener('input', () => { complain(''); weigh(); keep(); }); }

recall();
listen();
$('form').addEventListener('submit', submit);
$('from').addEventListener('input', () => { weigh(); keep(); });
for (const k of document.querySelectorAll('[name=kind]')) k.addEventListener('change', () => { question(); weigh(); keep(); });
$('lang').onclick = () => { lang = lang === 'en' ? 'ru' : 'en'; try { localStorage.setItem(STORE, lang); } catch { } paint(); };
$('break').onclick = breakSeal;
$('try').onclick = () => { wantEarly = true; tick(); $('break').focus(); };
$('copy').onclick = copyLink;
$('share').onclick = async () => { try { await navigator.share({ title: W.name, url: link(letter.code) }); } catch (e) { if (e.name !== 'AbortError') copyLink(); } };
$('file').onclick = async () => save(W.fileName, 'text/plain;charset=utf-8', '\ufeff' + W.fileText(utc(letter.at), link(letter.code), await E.ageFile(letter.code), letter.round, E.CHAIN).replace(/\n/g, '\r\n'));
$('ics').onclick = () => save('open-in-2028.ics', 'text/calendar;charset=utf-8', reminder());
$('keep').onclick = () => save(W.textName, 'text/plain;charset=utf-8', '\ufeff' + [$('dear').textContent, $('written').textContent, '', opened.text, '', clean(letter.from)].join('\n').replace(/\r?\n/g, '\r\n'));
$('retry').onclick = mend;
for (const a of document.querySelectorAll('#home,.again')) a.onclick = e => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  if (location.hash) { history.pushState(null, '', location.pathname + location.search); route(); }
  scrollTo(0, 0); $('text').focus({ preventScroll: true });
};
addEventListener('hashchange', route);
addEventListener('popstate', () => { if (!sealing && (letter?.code ?? '') !== location.hash.slice(1)) route(); });
// Where the draft cannot be kept, ask before it is lost.
addEventListener('beforeunload', e => { if (!kept && $('text').value.trim()) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', tick);
setInterval(tick, 1000);

W = WORDS[lang];
for (const b of document.querySelectorAll('.blob')) b.innerHTML = wax('Do not open', true);
paint();
try {
  await E.ready(); started = true;
  round = E.roundFor(NEW_YEAR);
  // For tests on this computer only: ?opens=<unix seconds> seals to another moment.
  const test = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && +new URLSearchParams(location.search).get('opens');
  if (test) round = E.roundFor(test);
} catch { }
await route();
if (!started) complain(W.nowasm);
document.documentElement.dataset.ready = started;
