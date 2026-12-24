import { open } from './core.js';
import { flat, ring } from './fold.js';
import { parseList, repair, valid, daysIn, LIMIT, NAME } from './dates.js';
const $ = id => document.getElementById(id), KEY = 'pocket2027.v1';
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const us = /^(en-(US|CA)|es-(MX|US|CO|CL)|fr-CA|fil)/i.test(navigator.language);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const lang = (navigator.language || 'en').slice(0, 2).toLowerCase();
const S = { paper: us ? 'letter' : 'a4', week: us || /^pt-BR/i.test(navigator.language) ? 'sunday' : 'monday', leap: 'feb', cover: 0, lang: ['ru', 'vi', 'uk', 'es', 'de', 'fr', 'pt'].includes(lang) ? lang : 'en', title: '', from: '', entries: [] };
try { Object.assign(S, repair(JSON.parse(localStorage.getItem(KEY)))); } catch { /* blocked or damaged: start fresh */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* blocked */ } };

// --- Drawing
let core, view = 0, pages = [], timer = 0, turn = 0;
const urls = new WeakMap();
async function show(img, svg) { // swaps without a blank frame
  const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), old = urls.get(img);
  urls.set(img, u);
  try { const t = new Image(); t.src = u; await t.decode(); } catch { /* shown anyway */ }
  if (urls.get(img) !== u) return URL.revokeObjectURL(u);
  img.src = u;
  if (old) setTimeout(() => URL.revokeObjectURL(old), 1500);
}
const names = ['Cover', 'January to April', 'May to August', 'September to December', 'Last page'];
function book() {
  if (!core) return;
  const b = $('book'); b.dataset.open = view;
  if (view > 0) { show($('left'), pages[view * 2]); $('left').alt = view === 4 ? 'Last page' : 'Left page, ' + names[view]; }
  if (view < 4) { show($('right'), pages[view * 2 + 1]); $('right').alt = view ? 'Right page, ' + names[view] : 'Cover'; }
  $('where').textContent = names[view]; $('prev').disabled = view === 0; $('next').disabled = view === 4;
}
function draw() {
  if (!core) return;
  const thumbs = document.querySelectorAll('.covers img');
  for (const k of [0, 1, 2]) if (k !== S.cover) { core.set({ ...S, cover: k }); show(thumbs[k], core.page(1)); }
  const r = core.set(S);
  pages = [, ...Array.from({ length: 8 }, (_, i) => core.page(i + 1))];
  show(thumbs[S.cover], pages[1]); show($('sheet'), core.sheet());
  book();
  if (panels.length) dress();
  const w = [];
  if (r.missing) w.push(`These characters are not in the fonts and print as a box: ${[...r.missing].join(' ')}`);
  if (r.dropped.length) w.push(`${r.dropped.length} ${r.dropped.length > 1 ? 'dates do' : 'date does'} not fit on the sheet and will not be printed, starting with ${S.entries[r.dropped[0]].name}. Remove some, or shorten the names.`);
  for (const [k, n, where] of [['title', 60, 'on the cover'], ['from', 120, 'on the last page']]) {
    const l = [...S[k].normalize('NFC').replace(/\s+/g, ' ').trim()].length;
    if (l > n) w.push(`The words ${where} have ${l} characters. Only the first ${n} are printed; ${l - n} are left out.`);
  }
  $('warn').textContent = w.join(' ');
  $('moved').textContent = r.moved ? `${r.moved} ${r.moved > 1 ? 'dates are' : 'date is'} listed on the last page, because the month is full.` : '';
}
const soon = () => { keep(); clearTimeout(timer); timer = setTimeout(draw, 120); };
$('prev').onclick = () => { view = Math.max(0, view - 1); book(); };
$('next').onclick = () => { view = Math.min(4, view + 1); book(); };
$('book').onclick = e => { if (view && e.target.id === 'left' && view < 4) view--; else view = view === 4 ? 0 : view + 1; book(); };

// --- Dates
const note = (t, bad) => { $('msg').textContent = t; $('msg').classList.toggle('bad', !!bad); };
$('month').append(new Option('Month', ''), ...MON.map((m, i) => new Option(m, i + 1)));
function list() {
  S.entries.sort((a, b) => a.m - b.m || a.d - b.d);
  $('list').replaceChildren(...S.entries.map((e, i) => {
    const li = document.createElement('li'), d = document.createElement('b'), n = document.createElement('span'), x = document.createElement('button');
    d.textContent = `${e.d} ${MON[e.m - 1].slice(0, 3)}`;
    n.className = 'who'; n.textContent = e.name + (e.y && e.y < 2027 ? `, ${2027 - e.y} ${e.kind === 'b' ? '' : 'years '}in 2027` : '');
    x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', `Remove ${e.name}`);
    x.onclick = () => { S.entries.splice(i, 1); note(''); list(); soon(); ($('list').querySelectorAll('button')[Math.min(i, S.entries.length - 1)] || $('name')).focus(); };
    li.append(d, n, x); return li;
  }));
  $('clear').hidden = !S.entries.length; $('example').hidden = !!S.entries.length;
  $('leapbox').hidden = !S.entries.some(e => e.d === 29 && e.m === 2);
}
function put(list_) { const room = LIMIT - S.entries.length; S.entries.push(...list_.slice(0, room)); list(); soon(); return Math.min(room, list_.length); }
$('form').onsubmit = ev => {
  ev.preventDefault();
  const e = { kind: document.querySelector('[name=kind]:checked').value, name: $('name').value.normalize('NFC').replace(/\s+/g, ' ').trim(), d: +$('day').value, m: +$('month').value, y: +$('year').value.trim() || 0 };
  const no = (id, t) => { note(t, true); $(id).focus(); };
  if (!e.name) return no('name', 'Write a name first.');
  if ([...e.name].length > NAME) return no('name', `This name has ${[...e.name].length} characters. ${NAME} is the most that can be printed.`);
  if (!e.m) return no('month', 'Choose the month.');
  if (!Number.isInteger(e.d) || e.d < 1 || e.d > daysIn(e.m)) return no('day', `${MON[e.m - 1]} has days 1 to ${daysIn(e.m)}.`);
  if ($('year').value.trim() && !(Number.isInteger(e.y) && e.y >= 1000 && e.y <= 2027)) return no('year', 'Write the year with four digits, up to 2027, or leave it empty.');
  if (!valid(e)) return no('year', `There was no 29 February in ${e.y}.`);
  if (!put([e])) return note('400 dates is the most one sheet can take.', true);
  note(`Added: ${e.name}, ${e.d} ${MON[e.m - 1]}.`);
  $('name').value = $('day').value = $('year').value = $('month').value = ''; $('name').focus();
};
// A pasted list is read, shown with the months in words, and only then added.
const words = e => `${e.d} ${MON[e.m - 1]}${e.y ? ' ' + e.y : ''}`, many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
let read = [];
function review() {
  const order = document.querySelector('[name=order]:checked')?.value;
  read = parseList($('paste').value, order);
  const ask = parseList($('paste').value).find(r => r.ask), good = read.filter(r => r.entry), bad = read.filter(r => r.why), wait = read.filter(r => r.ask).length;
  $('review').hidden = !read.length;
  if (!read.length) return note('Paste some lines first.', true);
  $('order').hidden = !ask;
  if (ask) {
    $('orderq').textContent = `Your list has “${ask.line.slice(0, 60)}”. Which date is it?`;
    document.querySelectorAll('#order span').forEach((t, i) => { t.textContent = valid(ask.ask[i]) ? words(ask.ask[i]) : i ? 'Month first' : 'Day first'; });
  }
  $('found').textContent = good.length || !wait ? `${many(good.length, 'date', 'dates')} read.` + (good.length ? ' Check them:' : '') : '';
  $('rows').replaceChildren(...good.map(r => {
    const li = document.createElement('li'), d = document.createElement('b'), n = document.createElement('span');
    d.textContent = words(r.entry); n.className = 'who'; n.textContent = r.entry.name;
    const say = [r.short && `Year written as ${r.short}.`, r.cut && `This name has ${r.cut} characters; the first ${NAME} will be printed.`].filter(Boolean).join(' ');
    if (say) { const t = document.createElement('small'); t.textContent = ' ' + say; n.append(t); }
    li.append(d, n); return li;
  }));
  $('problems').replaceChildren();
  if (bad.length) {
    const p = document.createElement('p'), u = document.createElement('ul');
    p.textContent = `${many(bad.length, 'line', 'lines')} not read. They stay in the box so that you can correct them:`;
    u.append(...bad.map(r => { const li = document.createElement('li'); li.textContent = `“${r.line.slice(0, 60)}”: ${r.why}`; return li; }));
    $('problems').append(p, u);
  }
  const room = LIMIT - S.entries.length, over = good.length - room;
  if (over > 0) { const p = document.createElement('p'); p.className = 'warn'; p.textContent = `One calendar takes ${LIMIT} dates. The last ${many(over, 'date', 'dates')} of this list will not be added and will stay in the box.`; $('problems').append(p); }
  $('take').disabled = wait > 0 || !good.length || room <= 0; $('pastekind').hidden = !good.length;
  $('take').textContent = wait ? 'Answer the question above first' : `Add ${many(Math.min(good.length, Math.max(room, 0)), 'date', 'dates')}`;
}
$('read').onclick = () => { document.getElementsByName('order').forEach(r => { r.checked = false; }); note(''); review(); if (read.length) $('review').focus({ preventScroll: true }); };
$('paste').oninput = () => { $('review').hidden = true; };
document.getElementsByName('order').forEach(r => { r.onchange = review; });
$('take').onclick = () => {
  const kind = document.querySelector('[name=pkind]:checked').value, room = LIMIT - S.entries.length, good = read.filter(r => r.entry), now = good.slice(0, room), left = read.filter(r => !now.includes(r));
  put(now.map(r => ({ ...r.entry, kind })));
  $('paste').value = left.map(r => r.line).join('\n'); $('review').hidden = true;
  note(`Added ${many(now.length, 'date', 'dates')}.` + (left.length ? ` ${many(left.length, 'line is', 'lines are')} still in the box and not on the calendar.` : ''), left.length);
};
$('example').onclick = () => { put([['b', 14, 3, 1986, 'Anna'], ['b', 29, 2, 1992, 'Nguyễn Thị Phượng'], ['other', 12, 6, 2015, 'Wedding day'], ['b', 1, 1, 2001, 'Mia'], ['b', 7, 8, 1990, 'Дмитро'], ['b', 23, 10, 2019, 'Leo'], ['b', 23, 10, 2021, 'Zoë'], ['b', 30, 11, 1950, 'Grandma Ruth'], ['other', 2, 9, 0, 'School starts'], ['b', 18, 5, 1979, 'Uncle Paul'], ['b', 4, 4, 1988, 'Кира'], ['b', 19, 7, 1994, 'Sam'], ['b', 9, 12, 1961, 'Dad']].map(([kind, d, m, y, name]) => ({ kind, d, m, y, name }))); note('Example dates added. Remove all to start your own.'); };
let gone = null;
$('clear').onclick = () => { gone = S.entries; S.entries = []; list(); soon(); note('All dates removed. '); const b = document.createElement('button'); b.type = 'button'; b.className = 'link'; b.textContent = 'Undo'; b.onclick = () => { S.entries = gone; list(); soon(); note(''); }; $('msg').append(b); };

// --- Settings
const hints = ['Each segment is a month, clockwise from January at the top. Each pip is one of your dates, up to five in a month.', 'Twelve houses, a window for every day. Your days have the light on.', 'Knitted, with your words on a sewn-in label. Uses the most ink.'];
const css = () => { for (const k of ['a4', 'letter']) $('css-' + k).media = S.paper === k ? 'print' : 'not all'; $('coverhint').textContent = hints[S.cover]; };
for (const k of ['paper', 'week', 'leap', 'cover']) for (const r of document.getElementsByName(k)) {
  r.checked = String(S[k]) === r.value;
  r.onchange = () => { S[k] = k === 'cover' ? +r.value : r.value; css(); if (k === 'cover') view = 0; soon(); };
}
for (const k of ['title', 'from', 'lang']) { $(k).value = S[k]; $(k).oninput = () => { S[k] = $(k).value; if (k !== 'lang') view = k === 'title' ? 0 : 4; soon(); }; }
for (const [ev, on] of [['focus', true], ['blur', false]]) $('title').addEventListener(ev, () => { $('view').classList.toggle('out', on); if (on) { view = 0; book(); } });
$('save').onclick = () => {
  if (!core) return; clearTimeout(timer); draw();
  const u = URL.createObjectURL(new Blob([core.pdf()], { type: 'application/pdf' })), a = document.createElement('a');
  a.href = u; a.download = `pocket-2027-${S.paper}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
};
$('print').onclick = async () => { if (!core) return; clearTimeout(timer); draw(); await new Promise(r => setTimeout(r, 250)); try { await $('sheet').decode(); } catch { /* printed anyway */ } print(); };

// --- Folding guide
const cam = $('cam'), time = $('time'), panels = [];
let playing = false, last = 0, seen = false;
for (let i = 0; i < 8; i++) {
  const p = document.createElement('div'), img = new Image(), back = document.createElement('i'), dim = document.createElement('b');
  img.alt = ''; p.className = 'panel'; p.append(img, back, dim); cam.append(p); panels.push({ p, img, back, dim });
}
const knife = document.createElement('div'); knife.className = 'knife';
knife.innerHTML = '<svg viewBox="0 0 40 40" fill="none" stroke="#17263f" stroke-width="2.6" stroke-linecap="round"><path fill="#dfe6ee" stroke-width="1.2" d="M20 20L2 13q-2 3 2 5zM20 20L2 27q-2-3 2-5z"/><circle cx="29" cy="12" r="5.500" stroke="#d2331f"/><circle cx="29" cy="28" r="5.500" stroke="#d2331f"/><path stroke="#d2331f" d="M19 20l6-4M19 20l6 4"/></svg>';
cam.append(knife);
function dress() { panels.forEach((q, i) => show(q.img, pages[i + 1])); pose(); }
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const span = (t, a, b) => ease((t - a) / (b - a));
function pose() {
  const T = +time.value / 100, n = Math.min(5, Math.floor(T)), t = T >= 6 ? 1 : T - n;
  const [w, h] = S.paper === 'a4' ? [74.25, 105] : [69.85, 107.95];
  let P, cx = 0, cy = 0, tilt = -14, spin = 0, cut = 0, zoom = 1;
  if (n === 0) { P = flat(w, h, { L: 180 * (span(t, .1, .5) - span(t, .6, .95)) }); tilt = -26; }
  else if (n === 1) { const C = span(t, .03, .3), Q = span(t, .35, .6) - span(t, .7, .95); P = flat(w, h, { C: 180 * C, Q: 180 * Q }); cx = w * C; spin = 24 * C * (1 - span(t, .8, 1)); tilt = mix(-26, -10, C); }
  else if (n === 2) { P = flat(w, h, { C: 180 }); cx = w; tilt = -10; cut = span(t, .1, .85); zoom = 1 + .15 * span(t, 0, .2); }
  else if (n === 3) { const C = 1 - span(t, 0, .4), L = span(t, .5, .95); P = flat(w, h, C > 0 ? { C: 180 * C } : { L: 180 * L }); cx = w * C; cy = h / 2 * L; tilt = mix(-10, -34, span(t, .3, .9)); zoom = mix(1.15, 1, span(t, 0, .3)); }
  else if (n === 4) { const a = span(t, .05, .95); P = ring(w, h, { open: 90 * a }); cy = h / 2; tilt = mix(-34, -46, a); spin = 16 * a; zoom = 1 + .1 * a; }
  else { const a = span(t, .05, .8); P = ring(w, h, { open: 90, shut: a }); cy = h / 2; tilt = mix(-46, -8, a); spin = mix(16, 0, a) - 20 * span(t, .85, 1); zoom = mix(1.1, 1.75, a); }
  const box = $('scene'), k = Math.min(box.clientWidth / (4 * w + 36), box.clientHeight / (2 * h + 40)) * zoom;
  cam.style.transform = `rotateX(${tilt}deg) rotateY(${spin}deg) translate3d(${-cx * k}px,${-cy * k}px,0)`;
  P.forEach((p, i) => {
    const q = panels[i], [a, b, o] = [p.x, p.y, p.o], z = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    q.p.style.width = w * k + 'px'; q.p.style.height = h * k + 'px';
    q.p.style.transform = `matrix3d(${[...a, 0, ...b, 0, ...z, 0, o[0] * k, o[1] * k, o[2] * k, 1].map(v => v.toFixed(5)).join()})`;
    q.img.style.transform = 'translateZ(.8px)'; q.dim.style.transform = 'translateZ(1px)';
    q.back.style.transform = `translateX(${w * k}px) rotateY(180deg)`;
    q.dim.style.opacity = Math.min(.3, Math.abs(z[0]) * .3).toFixed(2);
  });
  knife.style.display = cut > 0 && cut < 1 || n === 2 && cut ? '' : 'none';
  knife.style.width = w * k * cut + 'px'; knife.style.transform = 'translate3d(0,0,3px)';
  document.querySelectorAll('#steps button').forEach((b, i) => i === n ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
}
function tick(now) {
  if (!playing || !seen) { turn = 0; return; }
  const dt = Math.min(60, now - last); last = now;
  step += dt * .024;
  if (step >= 600) { step = 600; stop(); }
  time.value = step; pose();
  turn = requestAnimationFrame(tick);
}
let step = 0;
const go = () => { playing = true; $('play').textContent = 'Pause'; if (!turn && seen) { last = performance.now(); turn = requestAnimationFrame(tick); } };
const stop = () => { playing = false; $('play').textContent = 'Play'; };
$('play').onclick = () => { if (playing) return stop(); if (step >= 600) step = 0; go(); };
time.oninput = () => { stop(); step = +time.value; pose(); };
document.querySelectorAll('#steps button').forEach((b, i) => b.onclick = () => { step = i * 100 + (still.matches ? [45, 60, 85, 90, 60, 99][i] : 0); time.value = step; pose(); if (!still.matches) go(); });
new IntersectionObserver(e => { seen = e[0].isIntersecting; if (seen && playing) go(); }).observe($('scene'));
addEventListener('resize', pose);

list(); css();
(async () => {
  try {
    const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.arrayBuffer(); };
    const [wasm, ...fonts] = await Promise.all(['pocket.wasm', 'fonts/pocket-sans.ttf', 'fonts/pocket-sans-bold.ttf', 'fonts/pocket-serif.ttf'].map(get));
    core = await open(wasm, fonts); draw();
  } catch { $('warn').textContent = 'The calendar could not be loaded. Check the connection and reload the page.'; $('save').disabled = $('print').disabled = true; }
})();
