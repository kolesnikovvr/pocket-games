import wasmText from './wasm.js';
import { makeRenderer } from './render.js';
import { makeSound } from './sound.js';
import { points, graphemes } from './text.js';
import { T, lang } from './words.js';

const $ = (id) => document.getElementById(id);
const HOME = 'https://kolesnikovvr.github.io/pocket-games/fireworks/';
const HUES = ['#ffb43c', '#dfe9ff', '#ff4438', '#4be86a', '#5b7dff', '#a964ff', '#ff6fa8', '#4fd0bd'];
const kept = new Map(); // stands in when storage is blocked
const store = {
  get(k) { try { return kept.get(k) ?? localStorage.getItem('skyful.' + k); } catch { return null; } },
  set(k, v) { kept.set(k, v); try { localStorage.setItem('skyful.' + k, v); } catch { /* private window */ } },
};

const bin = atob(wasmText); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
const W = (await WebAssembly.instantiate(bytes)).instance.exports;
const mem = (at, n) => new Uint8Array(W.memory.buffer, at, n);
const give = (s) => { const b = new TextEncoder().encode(String(s).slice(0, 4000)); mem(W.io_ptr(), b.length).set(b); return b.length; };
const take = (n) => new TextDecoder().decode(mem(W.io_ptr(), n).slice());
const say = (which, s) => { const n = give(s.normalize('NFC')); W.set_text(which, n); };
const MSG = 0, FROM = 1;
const words = (which) => take(W.get_text(which));

const canvas = $('sky'), sound = makeSound(), draw = makeRenderer(canvas);
let mode = 'load', calm = store.get('calm') ? store.get('calm') === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches;
let muted = store.get('mute') === '1', shell = 0, color = 0, taps = [], lastTap = null, tapped = false, seed = (Math.random() * 256) | 0;
let wrote = false, hor = .4, aspect = .7, level = 0, running = false, preview = false, gift = false, count = null, nextIdle = 2.8, ringAt = null, cursor = [0, .6], stillAt = 0;
const LEVELS = [[1, 1], [.8, .85], [.62, .65], [.48, .45]];
sound.mute(muted);

// ---- picture ----
function layout() {
  const w = innerWidth || 375, h = innerHeight || 667;
  let k = Math.min(devicePixelRatio || 1, 2) * LEVELS[level][0]; k = Math.min(k, Math.sqrt(2.4e6 / (w * h)));
  draw.size(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
  const dock = $('dock').offsetHeight; document.documentElement.style.setProperty('--dock', dock + 'px');
  layout.hor = mode === 'compose' || mode === 'load' ? Math.min(.62, (dock + Math.min(46, h * .07)) / h) : .2;
  sizeFuse();
}
function setView() { aspect = innerWidth / (innerHeight * (1 - hor)); W.view(aspect, LEVELS[level][1], calm ? 1 : 0); }
const buf = new Float32Array(3000 * 5); let inSky = null;
function setText(s, opt) {
  inSky = [s, opt];
  // the message is laid out for the sky as it will be, not for a half-open panel
  const a = innerWidth / (innerHeight * (1 - layout.hor)); const n = points(s, a, buf, opt);
  new Float32Array(W.memory.buffer, W.io_ptr(), n * 5).set(buf.subarray(0, n * 5)); W.text(n, points.gap || .005); return n;
}
let last = 0, owed = 0, slow = 0, seen = 0, clockTime = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let ms = now - last; last = now; if (ms > 250 || ms <= 0) { ms = 16.7; slow = seen = 0; }
  slow += ms; if (++seen === 50) { if (slow / seen > 23 && level < LEVELS.length - 1) { level++; layout(); } slow = seen = 0; }
  if (Math.abs(ms - 16.67) < 3) ms = 16.6667;
  owed += ms / 1000; let steps = 0; while (owed > .0166 && steps < 4) { W.step(); owed -= 1 / 60; steps++; hear(); } if (steps === 4) owed = 0;
  clockTime += ms / 1000;
  const d = layout.hor - hor; if (Math.abs(d) > .0005) { hor += d * Math.min(1, ms / 260); setView(); } else if (d) { hor = layout.hor; setView(); }
  think(now, ms / 1000); paint(steps);
}
function paint(steps) {
  const n = W.draw(), pn = W.puff_count();
  draw.draw({ aspect, horizon: hor, time: calm ? clockTime * .4 : clockTime, steps }, mem(W.verts(), n * 16), n, mem(W.puffs(), pn * 20), pn, new Float32Array(W.memory.buffer, W.light(), 5));
}
function hear() {
  const n = W.sound_count(); if (!n) return;
  const s = new Float32Array(W.memory.buffer, W.sounds(), n * 5), half = Math.min(aspect / 2, .95) * .9;
  if (mode !== 'compose' || tapped) for (let i = 0; i < n; i++) sound.hear(s[i * 5], s[i * 5 + 1], s[i * 5 + 2], s[i * 5 + 3], s[i * 5 + 4], half, mode === 'compose' && !running);
  W.sounds_heard();
}

// ---- what happens when ----
function think(now, dt) {
  if (running && W.phase() === 3) finish();
  if (mode === 'compose') {
    drawFuse(now);
    if (!tapped && !W.event_count() && (nextIdle -= dt) < 0) { // a few shells by themselves until the first tap
      nextIdle = 1.1 + Math.random() * 1.2; W.tap((Math.random() * 8) | 0, (Math.random() * 8) | 0, (Math.random() - .5) * Math.min(aspect, 1.6) * .8, .45 + Math.random() * .42, (Math.random() * 1e6) | 0);
    }
  } else if (mode === 'show') document.body.classList.toggle('still', now - stillAt > 2500);
  else if (mode === 'card' && count) countdown(dt);
}
function setMode(m) { mode = m; document.body.dataset.mode = m; $('card').hidden = m !== 'card'; if (m !== 'compose') $('sight').hidden = true; stillAt = performance.now(); layout(); }
function begin() { setText(words(MSG)); W.start(); running = true; }
function halt(wipe) { W.halt(wipe ? 1 : 0); running = false; }

function show() { // full screen, as the receiver sees it
  count = null; for (const d of document.querySelectorAll('dialog[open]')) d.close();
  W.let_go(); W.step(); setMode('show'); hint(''); begin();
}
function finish() {
  running = false; if (mode === 'compose') { buttons(); return; }
  const msg = words(MSG), from = words(FROM);
  const acts = preview ? [[T.back, compose, 'main'], [T.again, show, 'quiet']] : [[T.yours, fresh, 'main'], [T.again, show, 'quiet']];
  card({ top: gift && from ? from : '', title: msg || T.end, acts });
}
function card({ top = '', title = '', note = '', acts = [], clock = false, flash = false }) {
  $('cardFlash').hidden = !flash;
  $('cardTop').textContent = top; $('cardTitle').textContent = title; $('cardNote').textContent = note; $('cardClock').hidden = !clock;
  $('cardActs').replaceChildren(...acts.map(([label, run, cls]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = cls; b.onclick = () => { sound.unlock(); run(); }; return b; }));
  setMode('card'); $('cardActs').firstChild?.focus({ preventScroll: true, focusVisible: false });
}
function countdown(dt) {
  const left = count.at - Date.now(), s = Math.ceil(left / 1000);
  if (left <= 0) { show(); return; }
  if (s !== count.said) {
    count.said = s; const p = (n) => String(n).padStart(2, '0'); const d = Math.floor(s / 86400);
    $('cardClock').textContent = (d ? T.days(d) : '') + `${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
    if (s <= 10) { $('card').hidden = true; setText(String(s), { limit: .5, mid: .6 }); W.write_now(.72); sound.tick(s <= 3); }
  }
  if (s > 12 && (count.idle -= dt) < 0) { count.idle = 5 + Math.random() * 5; W.tap((Math.random() * 3) | 0, (Math.random() * 3) | 0, (Math.random() - .5) * aspect * .8, .5 + Math.random() * .4, (Math.random() * 1e6) | 0); }
}

// ---- opening a link ----
function arrive() {
  halt(true); count = null; gift = preview = false; tapped = false;
  const code = location.hash.slice(1), bad = code ? W.decode(give(code.slice(0, 2000))) : 1;
  if (bad === 1) return compose(true);
  if (bad) { W.new_show(3, seed); say(MSG, ''); say(FROM, ''); W.set_year(0); return card({ title: '', flash: true, note: bad === 3 ? T.newer : T.damaged, acts: [[T.watch, show, 'main'], [T.yours, fresh, 'quiet']] }); }
  gift = true; const title = T.gift(words(FROM)), y = W.year(), at = y ? new Date(y, 0, 1).getTime() : 0;
  if (at > Date.now()) {
    count = { at, said: null, idle: 1 };
    const wait = () => { $('cardActs').firstChild.remove(); $('cardNote').textContent = T.waiting; try { navigator.wakeLock?.request('screen').catch(() => {}); } catch { /* not allowed here */ } };
    card({ top: title, title: T.till, clock: true, flash: true, acts: [[T.wait, wait, 'main'], [T.now, show, 'quiet']] });
  } else card({ title, note: T.loud, flash: true, acts: [[T.light, show, 'main fuse']] });
  // the sender's name waits in the sky
  if (words(FROM) && !count) { hor = layout.hor; setView(); setText(words(FROM), { limit: .22, tall: .3, mid: .68 }); W.write_now(1e9); }
}
function fresh() { history.replaceState(null, '', location.pathname + location.search); arrive(); }

// ---- composing ----
function compose(first) {
  halt(true); preview = gift = false; count = null; taps = []; lastTap = null;
  const draft = store.get('draft');
  if (!draft || W.decode(give(draft))) { W.new_show(0, seed); say(MSG, ''); say(FROM, ''); W.set_year(0); }
  setMode('compose'); buttons();
  if (W.event_count()) { tapped = true; hint(''); } else { hint(T.hint); if (first === true) { hor = layout.hor; setView(); setText('Skyful', { mid: .66, limit: .24, most: 1500 }); W.write_now(2.1); nextIdle = 2.9; } }
}
const save = () => store.set('draft', code());
const code = () => take(W.encode());
let hintOff; function hint(s, ms) { $('hint').textContent = s; clearTimeout(hintOff); if (ms) hintOff = setTimeout(() => { $('hint').textContent = ''; }, ms); }
function buttons() {
  const n = W.event_count(); $('play').textContent = running ? T.stop : T.play; $('play').disabled = !n; $('undo').disabled = !n || W.kind() !== 0;
}
function fire(px, py) {
  if (mode !== 'compose') return;
  sound.unlock(); const now = performance.now();
  if (W.kind() !== 0) { halt(false); W.new_show(0, seed); taps = []; lastTap = null; hint(T.own, 2500); }
  const S = innerHeight * (1 - hor), x = (px - innerWidth / 2) / S, y = Math.max(.24, 1 - py / S);
  if (!tapped) { tapped = true; W.let_go(); hint(T.hint2, 3500); }
  const n = W.event_count(); let t = 0;
  if (running) t = Math.max(0, Math.round(W.clock() * 25));
  else if (n) t = Math.round(W.length() * 25) + (lastTap == null ? 25 : Math.max(0, Math.min(63, Math.round((now - lastTap) / 40))));
  W.tap(shell, color, x, y, (seed * 256 + n + 1) | 0);
  if (t > 25 * 60 || !W.keep(t, shell, color, x, y)) { hint(T.full, 4000); return; }
  const e = eventAt(x, y); if (e) taps.push(e); lastTap = now; save(); buttons();
}
const events = () => { const n = W.event_count(), a = new Uint16Array(W.memory.buffer, W.events(), n * 5).slice(); return Array.from({ length: n }, (_, i) => a.slice(i * 5, i * 5 + 5)); };
const same = (e, k) => e[1] === k[1] && e[2] === k[2] && e[3] === k[3] && e[4] === k[4];
function eventAt() { // the newest one with this shell and colour that is not in `taps` yet
  const all = events(); if (!running) return all[all.length - 1];
  const now = W.clock() * 25; return all.filter((e) => e[1] === shell && e[2] === color).sort((a, b) => Math.abs(a[0] - now) - Math.abs(b[0] - now))[0];
}
function undo() {
  const all = events(), k = taps.pop(); let i = all.length - 1; if (k) { const f = all.findLastIndex ? all.findLastIndex((e) => same(e, k)) : i; if (f >= 0) i = f; }
  W.drop_at(i); if (!W.event_count()) { lastTap = null; if (running) halt(false); hint(T.hint, 3000); } save(); buttons();
}

// ---- the cord: a twist of tissue paper that burns as the show runs ----
const fuse = $('fuse'), fg = fuse.getContext('2d'); let fw = 0, sparks = [];
function sizeFuse() { const w = $('dock').querySelector('.cord').clientWidth, h = $('dock').querySelector('.cord').clientHeight, k = Math.min(devicePixelRatio || 1, 2); if (!w || (fw === w && fuse.height === h * k)) return; fw = w; fuse.width = w * k; fuse.height = h * k; fg.setTransform(k, 0, 0, k, 0, 0); }
function drawFuse(now) {
  if (!fg || !fw) return; const h = fuse.height / (fuse.width / fw), mid = h * .52, all = events(), len = W.length(), n = all.length;
  const wait = n && lastTap != null && !running ? Math.min(2.52, (now - lastTap) / 1000) : 0;
  const total = Math.max(12, (len + 2.6) * 1.12), X = (t) => 10 + (fw - 20) * t / total;
  const head = running ? Math.max(0, W.clock()) : len + wait, burnt = running ? X(Math.min(head, total)) : n ? X(head) : 10;
  fg.clearRect(0, 0, fw, h); fg.lineCap = 'round';
  const wob = (x) => mid + Math.sin(x * .035) * 2.4 + Math.sin(x * .011 + 1) * 2;
  const cols = ['#f56a9b', '#f8ca52', '#4fd0bd', '#8f7bea'];
  fg.lineWidth = 3.4;
  for (let x = 10, i = 0; x < fw - 10; x += 5, i++) { // done part is ash, the rest is paper
    fg.strokeStyle = x < burnt ? (n ? '#41588a' : cols[i & 3]) : cols[i & 3]; fg.globalAlpha = x < burnt ? .8 : running || !n ? 1 : .55;
    fg.beginPath(); fg.moveTo(x, wob(x) + 3); fg.lineTo(x + 4, wob(x) - 3); fg.stroke();
  }
  fg.globalAlpha = 1;
  for (const e of all) { const x = X(e[0] / 25), y = wob(x), r = 3 + e[4] / 63 * 3, lit = running && Math.abs(head - e[0] / 25) < .16;
    fg.fillStyle = '#081433'; fg.beginPath(); fg.arc(x, y, r + 1.6, 0, 7); fg.fill(); fg.fillStyle = HUES[e[2]]; fg.beginPath(); fg.arc(x, y, r * (lit ? 1.6 : 1), 0, 7); fg.fill(); }
  if ((n && lastTap != null) || running) {
    const x = Math.min(burnt, fw - 8), y = wob(x), live = running || wait < 2.5;
    if (live && !calm) sparks.push({ x, y, a: Math.random() * 6.3, v: 12 + Math.random() * 26, t: now });
    sparks = sparks.filter((s) => now - s.t < 330); fg.strokeStyle = '#ffd98a'; fg.lineWidth = 1.2;
    for (const s of sparks) { const u = (now - s.t) / 330, d = s.v * u; fg.globalAlpha = 1 - u; fg.beginPath(); fg.moveTo(s.x + Math.cos(s.a) * d, s.y + Math.sin(s.a) * d); fg.lineTo(s.x + Math.cos(s.a) * d * .6, s.y + Math.sin(s.a) * d * .6); fg.stroke(); }
    fg.globalAlpha = 1; fg.fillStyle = live ? '#fff4d6' : '#ff9a4d'; fg.beginPath(); fg.arc(x, y, live ? 4.4 : 3.2 + Math.sin(now / 260) * .7, 0, 7); fg.fill();
  }
}

// ---- pickers ----
const NS = 'http://www.w3.org/2000/svg';
function icon(k) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '-17 -17 34 34'); s.setAttribute('aria-hidden', 'true');
  const add = (tag, o) => { const e = document.createElementNS(NS, tag); for (const n in o) e.setAttribute(n, o[n]); s.append(e); };
  const dot = (x, y, r) => add('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r, fill: 'currentColor' });
  const line = (d, w = 1.6) => add('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': w, 'stroke-linecap': 'round' });
  const ray = (n, a, b, w, off = 0) => { let d = ''; for (let i = 0; i < n; i++) { const t = (i + off) / n * Math.PI * 2; d += `M${(Math.cos(t) * a).toFixed(1)} ${(Math.sin(t) * a).toFixed(1)}L${(Math.cos(t) * b).toFixed(1)} ${(Math.sin(t) * b).toFixed(1)}`; } line(d, w); };
  const ringOf = (n, r, q, off = 0) => { for (let i = 0; i < n; i++) { const t = (i + off) / n * Math.PI * 2; dot(Math.cos(t) * r, Math.sin(t) * r, q); } };
  if (k === 0) { ringOf(12, 13, 1.5); ringOf(8, 7.5, 1.3, .5); dot(0, 0, 1.5); }
  if (k === 1) { ray(14, 4, 14.5, 1.4); }
  if (k === 2) { let d = ''; for (const x of [-13, -8.5, -3.5, 3.5, 8.5, 13]) d += `M0 -9Q${x} ${-15 + Math.abs(x) * .4} ${x} ${14 - Math.abs(x) * .35}`; line(d, 1.4); }
  if (k === 3) { let d = ''; for (const [x, y] of [[-14, -1], [-10, -10], [0, -14], [10, -10], [14, -1], [6, 11], [-6, 11]]) d += `M0 0Q${x * .6} ${y * .9 - 4} ${x} ${y}`; line(d, 2.8); }
  if (k === 4) { add('ellipse', { rx: 15, ry: 5.5, transform: 'rotate(-24)', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-dasharray': '.1 3.2', 'stroke-linecap': 'round' }); ringOf(6, 4.4, 1.3); dot(0, 0, 1.4); }
  if (k === 5) for (const [x, y, r] of [[-9, -7, 3.6], [6, -10, 3], [10, 3, 3.8], [-3, 3, 3.2], [-10, 9, 2.8], [4, 12, 3]]) line(`M${x - r} ${y}h${2 * r}M${x} ${y - r}v${2 * r}M${x - r * .6} ${y - r * .6}l${r * 1.2} ${r * 1.2}M${x + r * .6} ${y - r * .6}l${-r * 1.2} ${r * 1.2}`, 1);
  if (k === 6) { ray(4, 1, 8, 1.8, .5); for (const [x, y] of [[8, 8], [-8, 8], [8, -8], [-8, -8]]) line(`M${x - 5} ${y}h10M${x} ${y - 5}v10`, 1.5); }
  if (k === 7) for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; dot(Math.sin(a) ** 3 * 14, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * .86 - 1, 1.5); }
  return s;
}
function pick(s, c) {
  shell = s; color = c; [...$('shells').children].forEach((b, i) => b.setAttribute('aria-pressed', i === s)); [...$('colors').children].forEach((b, i) => b.setAttribute('aria-pressed', i === c));
  $('shells').style.setProperty('--pick', HUES[c]);
}
T.shell.forEach((name, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'shell'; b.title = name; b.setAttribute('aria-label', name); b.append(icon(i)); b.onclick = () => pick(i, color); $('shells').append(b); });
T.color.forEach((name, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'color'; b.title = name; b.setAttribute('aria-label', name); const d = document.createElement('i'); d.style.setProperty('--c', HUES[i]); b.append(d); b.onclick = () => pick(shell, i); $('colors').append(b); });
T.names.forEach((name, i) => { const b = document.createElement('button'), t = document.createElement('b'), s = document.createElement('span'); b.type = 'button'; b.style.setProperty('--c', ['#f8ca52', '#f56a9b', '#4fd0bd'][i]); t.textContent = name; s.textContent = T.about3[i]; b.append(t, s);
  b.onclick = () => { sound.unlock(); tapped = true; halt(false); W.new_show(i + 1, (Math.random() * 256) | 0); $('readyBox').close(); hint(''); save(); begin(); buttons(); }; $('readyList').append(b); });

// ---- sending ----
const base = () => (window.top !== window || !/^https?:$/.test(location.protocol) ? HOME : location.origin + location.pathname);
const nextYear = () => new Date().getFullYear() + 1;
const greeting = () => [10, 11, 0].includes(new Date().getMonth()) ? T.msgHint : T.anyDay;
// The limits of src/codec.rs, shown as one number: characters, or more for scripts that take more room.
const LIMIT = { msg: [40, 140], from: [24, 63] }, was = { msg: '', from: '' }, utf8 = new TextEncoder();
const used = (id, s) => { const [n, b] = LIMIT[id], t = s.normalize('NFC'); return Math.max([...t].length, Math.ceil(utf8.encode(t).length / b * n)); };
function room(id, refused = false) {
  const n = used(id, $(id).value), top = LIMIT[id][0], o = $(id + 'Room'); was[id] = $(id).value;
  o.textContent = (refused ? T.noRoom + ' ' : '') + `${n} / ${top}`; o.className = refused || n >= top ? 'full' : '';
}
function fit(id) { // what does not fit is refused at the caret, whole characters at a time; the rest of the text stays
  const f = $(id), v = f.value; if (used(id, v) <= LIMIT[id][0]) return room(id);
  const at = f.selectionStart ?? v.length, head = graphemes(v.slice(0, at)), tail = v.slice(at);
  while (head.length && used(id, head.join('') + tail) > LIMIT[id][0]) head.pop();
  const s = head.join(''); if (used(id, s + tail) > LIMIT[id][0]) f.value = was[id]; else { f.value = s + tail; f.setSelectionRange(s.length, s.length); }
  room(id, true);
}
function relink() {
  say(MSG, $('msg').value); say(FROM, $('from').value); W.set_year($('midnight').checked ? nextYear() : 0);
  $('link').value = base() + '#' + code(); $('copy').textContent = T.copy; save();
}
function openSend() {
  if (!W.event_count()) { hint(T.nosend, 4000); return; }
  if (running) { halt(false); buttons(); }
  $('msg').value = words(MSG) || (wrote ? '' : greeting()); $('from').value = words(FROM); $('midRow').hidden = new Date().getMonth() < 10; $('midnight').checked = !$('midRow').hidden && W.year() > 0;
  room('msg'); room('from'); $('share').hidden = !navigator.share; relink(); $('sendBox').showModal();
}
async function copy() {
  relink(); try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = T.copied; } catch { $('link').focus(); $('link').select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* by hand then */ } $('copy').textContent = ok ? T.copied : T.byHand; }
}

// ---- wiring ----
document.documentElement.lang = lang;
for (const e of document.querySelectorAll('[data-t]')) e.textContent = T[e.dataset.t];
canvas.setAttribute('aria-label', T.sky); $('fuse').setAttribute('aria-label', T.fuse); $('shells').setAttribute('aria-label', T.shells); $('colors').setAttribute('aria-label', T.colors);
$('undo').textContent = T.undo; $('ready').textContent = T.ready; $('write').textContent = T.send; $('msg').placeholder = T.msgHint; $('from').placeholder = T.fromHint;
for (const [id, t] of [['sound', T.sound], ['calm', T.calm], ['info', T.about], ['leave', T.close]]) { $(id).title = t; $(id).setAttribute('aria-label', t); }
const flags = () => { $('sound').setAttribute('aria-pressed', !muted); $('calm').setAttribute('aria-pressed', calm); $('cardCalm').setAttribute('aria-checked', calm); };
$('sound').onclick = () => { muted = !muted; store.set('mute', muted ? '1' : '0'); sound.unlock(); sound.mute(muted); flags(); };
$('cardCalm').onclick = $('calm').onclick = () => { calm = !calm; store.set('calm', calm ? '1' : '0'); setView(); flags(); };
$('info').onclick = () => $('aboutBox').showModal();
$('leave').onclick = () => { halt(true); finish(); };
$('play').onclick = () => { sound.unlock(); if (running) halt(true); else { hint(''); W.halt(1); begin(); } buttons(); };
$('undo').onclick = undo; $('ready').onclick = () => $('readyBox').showModal(); $('write').onclick = openSend;
$('fresh').onclick = () => { halt(true); W.new_show(0, seed); taps = []; lastTap = null; save(); buttons(); $('readyBox').close(); hint(T.hint, 4000); };
$('msg').addEventListener('input', () => { wrote = true; });
for (const id of ['msg', 'from']) { $(id).addEventListener('input', (e) => { if (!e.isComposing) fit(id); relink(); }); $(id).addEventListener('compositionend', () => { fit(id); relink(); }); }
$('midnight').addEventListener('input', relink);
for (const id of ['msg', 'from']) { $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $(id).blur(); } }); $(id).addEventListener('change', () => { $(id).value = words(id === 'msg' ? MSG : FROM); room(id); }); }
$('link').onfocus = () => $('link').select(); $('copy').onclick = copy;
$('share').onclick = () => { relink(); navigator.share({ url: $('link').value }).catch(() => {}); };
$('preview').onclick = () => { sound.unlock(); relink(); preview = true; show(); };
canvas.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); canvas.focus({ preventScroll: true }); $('sight').hidden = true; stillAt = performance.now();
  if (mode === 'compose') fire(e.clientX, e.clientY); else if (mode === 'card' && gift && !count && $('cardActs').children.length === 1) { sound.unlock(); show(); } else sound.unlock(); });
canvas.addEventListener('pointermove', () => { stillAt = performance.now(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (mode === 'show' && e.key === 'Escape') { $('leave').click(); return; }
  if (mode !== 'compose') return;
  if (/^[1-8]$/.test(e.key)) { pick(+e.key - 1, color); return; }
  if (e.target !== canvas && e.target !== document.body) return;
  const d = { ArrowLeft: [-.04, 0], ArrowRight: [.04, 0], ArrowUp: [0, .04], ArrowDown: [0, -.04] }[e.key], S = innerHeight * (1 - hor);
  if (d) { cursor = [Math.max(-aspect * .45, Math.min(aspect * .45, cursor[0] + d[0])), Math.max(.24, Math.min(.92, cursor[1] + d[1]))]; e.preventDefault(); }
  if (d || e.key === ' ') { const x = innerWidth / 2 + cursor[0] * S, y = S * (1 - cursor[1]); $('sight').hidden = false; $('sight').style.left = x + 'px'; $('sight').style.top = y + 'px'; if (e.key === ' ' && !e.repeat) { e.preventDefault(); fire(x, y); } }
  if (e.key === 'Backspace' && W.event_count() && W.kind() === 0) undo();
});
addEventListener('resize', () => { layout(); hor = layout.hor; setView(); if (inSky) { setText(...inSky); W.refit(); } });
addEventListener('hashchange', arrive);
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.rest(); else { last = performance.now(); if (sound.ready) sound.unlock(); } });

pick(0, 0); flags(); layout(); hor = layout.hor; setView(); arrive(); requestAnimationFrame(frame);
