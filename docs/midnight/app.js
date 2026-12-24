import { CITIES, BY_KEY } from './cities.js';
import { T, LANGS } from './i18n.js';
import * as C from './core.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const PREFIX = 'midnightrollcall.';
const load = k => { try { return localStorage.getItem(PREFIX + k); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(PREFIX + k, v); } catch { /* storage is blocked: the choice lasts until reload */ } };

const here = (() => { try { return new Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } })();
let lang = load('lang');
if (!LANGS.includes(lang)) lang = LANGS.find(l => (navigator.language || '').toLowerCase().startsWith(l)) || 'en';
let sound = load('sound') !== 'off';
const calmMedia = matchMedia('(prefers-reduced-motion: reduce)');
let calm = load('calm') === null ? calmMedia.matches : load('calm') === '1';

let people = [], own = false, broken = false, edited = false;      // own: the list came from the address, not from the example
let year = 0, floors = [], lost = [], rows = [];
let preview = null, lastNow = null, party = null, timer = 0, frame = 0;

// ---------- words and dates ----------
const t = () => T[lang];
const locale = () => lang === 'en' ? (/^en/i.test(navigator.language || '') ? navigator.language : 'en-GB') : lang;
let dates = {}, listFormat = null, countries = null;
function resetFormats() {
  const f = o => new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', calendar: 'gregory', ...o });
  dates = { full: f({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), time: f({ hour: 'numeric', minute: '2-digit' }), day: f({ weekday: 'short' }) };
  try { listFormat = new Intl.ListFormat(lang, { type: 'conjunction' }); } catch { listFormat = null; }
  try { countries = new Intl.DisplayNames([lang], { type: 'region' }); } catch { countries = null; }
}
const country = cc => { try { return countries ? countries.of(cc) : ''; } catch { return ''; } };
function placeName(place) {
  const c = BY_KEY.get(place);
  return c ? c[lang] : C.knowsZone(place) ? place.split('/').pop().replace(/_/g, ' ') : '?';
}
const withPlace = p => `${p.name} · ${placeName(p.place)}`;
const pair = p => `${p.name} (${placeName(p.place)})`;
const listPlaces = ps => ps.length === 1 ? withPlace(ps[0]) : listNames(ps, pair);
function listNames(ps, f = p => p.name) {
  const names = ps.slice(0, 3).map(f);
  if (ps.length > 3) names.push(t().more(ps.length - 3));
  return listFormat ? listFormat.format(names) : names.join(', ');
}

// ---------- the house ----------
const NS = 'http://www.w3.org/2000/svg';
const hash = s => { let h = 7; for (const c of s) h = Math.imul(h, 31) + c.codePointAt(0) >>> 0; return h; };
const HAIR = ['M19 29q-1-14 11-14t11 14q-4-7-11-7t-11 7z', 'M18 40q-3-25 12-25t12 25q-3-4-3-13-9 0-13-5-3 5-5 6 0 8-3 12z', 'M20 26q0-10 10-10t10 10q-10-5-20 0zM25 15a5 5 0 1 1 10 0z', 'M18 30q-3-6 2-9 1-6 7-5 5-4 9 1 6 0 5 6 4 4 0 7-3-7-11-7t-12 7z'];
function figure(name) {
  const h = hash(name), s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 60 66');
  const cloth = ['#2f7a72', '#d1495b', '#3a57c4', '#8a4fb0', '#e07b39'][h % 5], skin = ['#f3c9a5', '#c98f62', '#8a5a3c', '#e6b088'][(h >>> 4) % 4], hair = ['#3b2a2a', '#7a4a24', '#d8d3da', '#1f1c2b', '#c4632c'][(h >>> 8) % 5];
  const path = (d, fill, cls, stroke) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', fill); if (stroke) { p.setAttribute('stroke', stroke); p.setAttribute('stroke-width', cls === 'smile' ? 1.8 : 7); p.setAttribute('stroke-linecap', 'round'); } if (cls) p.setAttribute('class', cls); s.append(p); };
  path('M17 52Q10 42 9 31M43 52Q50 42 51 31', 'none', 'up', cloth);
  path('M15 68V54q0-13 15-13t15 13v14z', cloth);
  path('M30 18a10 11 0 1 1 0 22 10 11 0 1 1 0-22z', skin);
  path(HAIR[(h >>> 12) % 4], hair);
  path('M26 29h.1M34 29h.1', 'none', 'smile', '#3b2a2a');
  path('M26 33.5q4 4 8 0', 'none', 'smile', '#3b2a2a');
  return s;
}
function buildHouse() {
  year = preview ? preview.year : C.targetYear(Date.now());
  ({ floors, lost } = C.schedule(people, year));
  rows = [];
  $('floors').replaceChildren(...floors.map(f => {
    const li = el('li', 'floor'), row = el('div', 'row');
    const time = el('time', '', dates.full.format(C.wallTime(here, f.at)));
    time.dateTime = new Date(f.at).toISOString();
    const clocks = f.people.map(p => {
      const flat = el('div', 'flat'), win = el('span', 'win'), clock = el('span', 'clock'), who = el('span', 'who', p.name);
      who.dir = 'auto'; win.append(figure(p.name));
      const words = el('div'); words.append(who, el('span', 'where', placeName(p.place)), clock);
      flat.append(win, words);
      if (f.people.length === 1) flat.classList.add('solo');
      row.append(flat);
      return { clock, zone: p.zone, win };
    });
    for (let n = f.people.length === 1 ? 2 : f.people.length; n % 3; n++) { const s = el('div', 'shut'); s.setAttribute('aria-hidden', 'true'); row.append(s); }
    li.append(time, row);
    rows.push({ li, clocks, f });
    return li;
  }));
  $('lost').hidden = !lost.length || !floors.length;      // with nobody else to show, the plate says it
  $('lost').textContent = lost.length ? `${t().lost}: ${lost.map(p => p.name).join(', ')}` : '';
  $('sign').replaceChildren(...String(year).split('').map(c => el('span', '', c)));
  $('lift').textContent = year;
  document.body.classList.add('quick');
}
function setText(node, s) { if (node.textContent !== s) node.textContent = s; }

function paint(now) {
  const s = C.status(floors, now), all = !s.next && floors.length > 0;
  rows.forEach((r, i) => {
    r.li.classList.toggle('in', i < s.arrived);
    r.li.classList.toggle('soon', i === s.arrived);
    for (const c of r.clocks) { const w = C.wallTime(c.zone, now); setText(c.clock, `${dates.day.format(w)} ${dates.time.format(w)}`); }
  });
  $('sign').classList.toggle('on', all);
  $('plate').classList.toggle('party', !!party);
  setText($('label'), party ? party.label : all ? t().last : s.next ? t().next(year) : t().lost);
  const last = floors.at(-1);
  setText($('names'), party ? party.text : s.next ? listPlaces(s.next.people) : last ? listPlaces(last.people) : listNames(lost));
  if (s.next) {
    const { d, h, m, s: sec } = C.split(s.left), two = n => String(n).padStart(2, '0');
    const clock = `${two(h)}:${two(m)}:${two(sec)}`;
    if (d) { const [a, b, c] = $('count').childNodes.length === 3 ? $('count').childNodes : (() => { const p = [document.createTextNode(''), el('small'), document.createTextNode('')]; $('count').replaceChildren(...p); return p; })(); setText(a, String(d)); setText(b, t().day); setText(c, clock); }
    else setText($('count'), clock);
  } else setText($('count'), last ? String(year) : '');
  setText($('tally'), !floors.length ? '' : all ? t().everyone(year) : s.there ? t().there(s.there, s.total, year) : t().nobody(year));
  const lift = C.liftAt(floors, now), k = Math.floor(lift);
  const y = i => i < 0 ? -52 : rows[i].li.offsetTop + 34;
  $('lift').style.transform = `translateY(${Math.round(y(k) + (k + 1 < rows.length ? (y(k + 1) - y(k)) * (lift - k) : 0))}px)`;
}

// ---------- time ----------
function tick() {
  clearTimeout(timer); cancelAnimationFrame(frame);
  let now = Date.now();
  if (preview) {
    const sec = (performance.now() - preview.start) / 1000;
    if (sec >= preview.clock.length) return stopPreview();
    now = preview.clock.at(sec);
  } else if (C.targetYear(now) !== year) { buildHouse(); lastNow = null; }
  if (lastNow !== null && now < lastNow - 1000) party = null;  // the clock was set back
  if (lastNow === null) lastNow = now - 60000;                 // opening the page within a minute of a midnight still counts
  const { fresh, missed } = C.arrivals(floors, lastNow, now);
  lastNow = now;
  if (party && performance.now() > party.until) party = null;
  if (missed.length) say(t().away(listNames(missed.flatMap(f => f.people))), '', 15000);
  if (fresh.length) {
    const names = listNames(fresh.flatMap(f => f.people));
    say(t().happy(names), missed.length ? t().away(listNames(missed.flatMap(f => f.people))) : '', preview ? 1300 : 12000);
  }
  paint(now);
  if (fresh.length) celebrate(fresh);
  if (preview) frame = requestAnimationFrame(tick);
  else {
    timer = setTimeout(tick, 1000 - Date.now() % 1000 + 5);
    requestAnimationFrame(() => document.body.classList.remove('quick'));
  }
}
function say(text, label, ms) { party = { text, label, until: performance.now() + ms }; $('live').textContent = text; }

function startPreview() {
  if (!floors.length) return;
  unlock();
  // After the night is over the preview shows the year just welcomed.
  preview = { year, clock: C.previewClock(floors), start: performance.now() };
  party = null; lastNow = floors[0].at - 45 * 60000;
  document.body.classList.add('quick', 'previewing');
  labels(); tick();
}
function stopPreview() {
  if (!preview) return;
  preview = null; party = null; lastNow = Date.now();
  sparks = []; document.body.classList.remove('previewing');
  buildHouse(); labels(); tick();
}
const wake = () => { if (!document.hidden) tick(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && preview) stopPreview(); else wake(); });
for (const e of ['pageshow', 'focus', 'resize']) addEventListener(e, wake);

// ---------- celebration ----------
let sparks = [], drawing = false, drawn = 0;
const canvas = $('sparks'), ctx = canvas.getContext('2d');
function celebrate(fresh) {
  const lit = rows.filter(r => fresh.includes(r.f));
  chime(rows.indexOf(lit[0]));
  if (preview && !calm) lit[0].li.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (calm) return;
  for (const r of lit) {
    r.li.classList.remove('just'); void r.li.offsetWidth; r.li.classList.add('just');
    setTimeout(() => r.li.classList.remove('just'), 2000);
  }
  const boxes = [...lit.flatMap(r => r.clocks.map(c => c.win.getBoundingClientRect())), $('plate').getBoundingClientRect()];
  const n = Math.min(46, Math.floor(200 / boxes.length));
  for (const b of boxes) for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - .5) * 2.4, v = 160 + Math.random() * 330;
    sparks.push({ x: b.left + b.width * (.3 + Math.random() * .4), y: b.top + b.height * .4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 + Math.random() * 1.1, r: 2 + Math.random() * 3.5, spin: Math.random() * 6, c: ['#ffd566', '#fff', '#ff8fa3', '#8fd6c9', '#c3cdff'][i % 5] });
  }
  if (!drawing) { drawing = true; drawn = performance.now(); requestAnimationFrame(draw); }
}
function draw(time) {
  const dpr = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const dt = Math.max(0, Math.min(.05, (time - drawn) / 1000)); drawn = time;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  sparks = sparks.filter(p => (p.life -= dt) > 0 && p.y < h + 20);
  const drag = Math.exp(-1.6 * dt);
  for (const p of sparks) {
    p.vx *= drag; p.vy = p.vy * drag + 420 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.c;
    const wide = p.r * (.35 + Math.abs(Math.sin(p.spin + p.life * 9)));
    ctx.fillRect(p.x - wide, p.y - p.r, wide * 2, p.r * 2);
  }
  ctx.globalAlpha = 1;
  if (sparks.length) requestAnimationFrame(draw); else { drawing = false; ctx.clearRect(0, 0, w, h); }
}
let audio = null;
function unlock() {
  if (!sound) return;
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume().catch(() => {}); } catch { audio = null; }
}
function chime(i) {
  if (!sound || !audio || audio.state !== 'running') return;
  const base = 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][i % 12] / 12);
  [[0, 1], [.16, 1.5]].forEach(([wait, up]) => [[1, .16, 1.9], [2.01, .07, 1.1], [2.98, .035, .6], [5.4, .015, .25]].forEach(([mult, vol, len]) => {
    const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + wait;
    o.frequency.value = Math.min(7000, base * up * mult);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + len);
    o.connect(g).connect(audio.destination); o.start(at); o.stop(at + len + .02);
  }));
}
for (const e of ['pointerdown', 'keydown']) addEventListener(e, unlock, { passive: true });

// ---------- address ----------
function readAddress() {
  const got = C.decode(location.hash);
  edited = false; broken = !!got?.error; own = !!got?.people;
  people = own ? got.people : t().sample;
}
function writeAddress() {
  const hash = own ? '#' + C.encode(people) : '';
  try { history.replaceState(null, '', location.pathname + location.search + hash); } catch { try { location.hash = hash; } catch { /* sandboxed frame */ } }
}
function shareUrl() {
  const base = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : 'https://kolesnikovvr.github.io/pocket-games/midnight/';
  return base + '#' + C.encode(people);
}
function show() {
  if (preview) stopPreview();
  if (!own) people = t().sample;
  party = null; lastNow = null; $('manual').hidden = true;
  buildHouse(); labels(); tick();
}
addEventListener('hashchange', () => { if ($('editor').open) $('editor').close(); readAddress(); show(); });

function labels() {
  document.documentElement.lang = lang;
  for (const n of document.querySelectorAll('[data-t]')) n.textContent = t()[n.dataset.t];
  document.title = t().title;
  $('main').textContent = own ? t().copy : t().add;
  $('edit').hidden = !own; $('share').hidden = !own || !navigator.share;
  $('watch').hidden = !floors.length; $('watch').textContent = preview ? t().stop : t().watch;
  $('previewing').hidden = !preview;
  $('notice').hidden = own && !edited || !!preview; $('notice').textContent = own ? t().keep : broken ? t().broken : t().example;
  $('sound').setAttribute('aria-pressed', sound); $('sound').setAttribute('aria-label', t().sound);
  $('lang').setAttribute('aria-label', t().language); $('lang').value = lang;
  $('motion').checked = calm; document.body.classList.toggle('calm', calm);
  $('name').placeholder = t().namePh; $('place').placeholder = t().placePh;
}
$('lang').onchange = e => { lang = e.target.value; save('lang', lang); resetFormats(); show(); };
$('sound').onclick = () => { sound = !sound; save('sound', sound ? 'on' : 'off'); unlock(); if (!sound && audio) { audio.close().catch(() => {}); audio = null; } labels(); };
$('motion').onchange = e => { calm = e.target.checked; save('calm', calm ? '1' : '0'); labels(); };
$('watch').onclick = () => preview ? stopPreview() : startPreview();
$('edit').onclick = () => openEditor();
$('main').onclick = async () => {
  if (!own) return openEditor();
  const url = shareUrl();
  try {
    await navigator.clipboard.writeText(url);
    $('main').textContent = t().copied; $('live').textContent = t().copied;
    setTimeout(labels, 2000);
  } catch { $('manual').hidden = false; $('address').value = url; $('address').focus(); $('address').select(); }
};
$('share').onclick = () => navigator.share({ title: t().title, url: shareUrl() }).catch(() => {});

// ---------- editor ----------
let index = null, options = [], active = -1, editing = -1, chosen = null;
function places() {
  if (!index) { let zones = []; try { zones = Intl.supportedValuesOf('timeZone'); } catch { /* older browser: the built-in list only */ } index = C.buildIndex(zones); }
  return index;
}
const find = () => C.search(places(), $('place').value, C.targetYear(Date.now()));
function fullPlace(place) {
  const name = placeName(place), land = country(BY_KEY.get(place)?.cc);
  return land && !C.fold(land).includes(C.fold(name)) ? `${name}, ${land}` : name;
}
function offsetText(zone) {
  const m = C.offsetAt(zone, C.newYear(zone, C.targetYear(Date.now()))), a = Math.abs(m);
  return 'UTC' + (m < 0 ? '−' : '+') + Math.floor(a / 60) + (a % 60 ? ':' + String(a % 60).padStart(2, '0') : '');
}
function drawOptions() {
  $('options').hidden = !options.length; $('place').setAttribute('aria-expanded', !!options.length);
  if (options.length) $('place').setAttribute('aria-activedescendant', 'o' + active); else $('place').removeAttribute('aria-activedescendant');
  $('options').replaceChildren(...options.map((o, i) => {
    const li = el('li');
    li.id = 'o' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', i === active);
    li.append(el('span', '', fullPlace(o.place)), el('small', '', offsetText(o.zone)));
    li.onpointerdown = li.onmousedown = e => e.preventDefault();
    li.onclick = () => choose(o);
    return li;
  }));
  $('options').children[active]?.scrollIntoView({ block: 'nearest' });
}
function choose(o) { chosen = o.place; $('place').value = placeName(o.place); options = []; active = -1; $('error').textContent = ''; drawOptions(); }
function suggest() {
  chosen = null; active = -1;
  const typed = $('place').value.trim();
  if (typed) options = find().list;
  else { const mine = places().find(e => e.zone === here) || (C.zoneOf(here) ? { place: here, zone: here } : null); options = mine ? [mine] : []; }
  $('error').textContent = typed.length > 1 && !options.length ? t().needPlace : '';
  drawOptions();
}
$('place').oninput = suggest;
$('place').onfocus = () => { if (!chosen) suggest(); };
$('place').onblur = () => { options = []; drawOptions(); };
$('place').onkeydown = e => {
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length) {
    active = e.key === 'ArrowDown' ? (active + 1) % options.length : active <= 0 ? options.length - 1 : active - 1;
    drawOptions(); e.preventDefault();
  } else if (e.key === 'Enter' && !e.isComposing) {
    e.preventDefault();
    if (active >= 0) choose(options[active]); else add();
  } else if (e.key === 'Escape' && options.length) { options = []; active = -1; drawOptions(); e.preventDefault(); e.stopPropagation(); }
};
function countName() {
  const n = C.nameLength($('name').value);
  $('length').textContent = `${n}/${C.MAX_NAME}`; $('length').classList.toggle('over', n > C.MAX_NAME);
  return n;
}
$('name').oninput = () => { countName(); $('error').textContent = ''; };
$('name').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if ($('place').value.trim()) add(); else $('place').focus(); } };
function refuse(field, text) { $(field).focus(); $('error').textContent = text; return false; }
function commit() {
  const name = C.cleanName($('name').value);
  if (!name) return refuse('name', t().needName);
  if (countName() > C.MAX_NAME) return refuse('name', t().longName(C.MAX_NAME));
  let place = chosen;
  if (!place) {                                  // only an exact and unambiguous name is taken without a choice
    const got = find();
    if (!got.sure) {
      const typed = $('place').value.trim();
      $('place').focus(); suggest();
      return refuse('place', !typed ? t().emptyPlace : !got.list.length ? t().needPlace : got.country ? t().pickCity : t().pickPlace);
    }
    place = got.list[0].place;
  }
  const list = own ? [...people] : [];
  if (editing < 0 && list.length >= C.MAX_PEOPLE) { $('error').textContent = t().full; return false; }
  if (editing < 0) list.push({ name, place }); else list[editing] = { name, place };
  update(list); clearForm();
  return true;
}
const add = () => { if (commit()) $('name').focus(); };
function update(list) { people = list; own = edited = list.length > 0; broken = false; writeAddress(); drawPeople(); show(); }
function clearForm() { editing = -1; chosen = null; options = []; active = -1; $('name').value = $('place').value = $('error').textContent = ''; countName(); drawOptions(); $('add').textContent = t().addOne; }
function drawPeople() {
  $('people').replaceChildren(...(own ? people : []).map((p, i) => {
    const li = el('li'), pick = el('button', 'pick'), x = el('button', '', t().remove), name = el('b', '', p.name);
    pick.type = x.type = 'button'; name.dir = 'auto';
    pick.append(name, ' · ' + fullPlace(p.place)); pick.setAttribute('aria-label', `${t().edit}: ${withPlace(p)}`); x.setAttribute('aria-label', `${t().remove}: ${p.name}`);
    pick.onclick = () => { editing = i; $('name').value = p.name; $('place').value = placeName(p.place); chosen = p.place; countName(); $('add').textContent = t().save; $('error').textContent = ''; $('name').focus(); };
    x.onclick = () => { clearForm(); update(people.filter((_, j) => j !== i)); };
    li.append(pick, x);
    return li;
  }));
}
function openEditor() {
  if (preview) stopPreview();
  clearForm(); drawPeople();
  if ($('editor').showModal) $('editor').showModal(); else $('editor').setAttribute('open', '');
  $('name').focus();
}
function closeEditor() {
  if (($('name').value.trim() || $('place').value.trim() || editing >= 0) && !commit()) return;     // do not lose what is half typed
  if ($('editor').close) $('editor').close(); else $('editor').removeAttribute('open');
  scrollTo(0, 0);
}
$('add').onclick = add;                          // not a form submit: sandboxed frames block those
$('done').onclick = closeEditor;

resetFormats(); readAddress(); show();
