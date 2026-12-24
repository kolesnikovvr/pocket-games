import { INK, PINK, BUTTER, CHALK, NAMES, HOW, DEF, drawOrnament, ornament, clearSprites, prop, decor, DECOR, player as drawPlayer, neighbour, defence, chalk, textWidth } from './art.js';
import * as snd from './audio.js';
const { play } = snd;
const $ = id => document.getElementById(id);
const cv = $('c'), c = cv.getContext('2d', { alpha: false });
const URL_ = 'https://kolesnikovvr.github.io/pocket-games/sneak/', KEY = 'flamingo-grudge.';
const W = 29, H = 60, HOME = 45, G = 11, N = 24, VIEW = 320;
const WHO = ['Mr Snoozle', 'Mrs Waters', 'Brian', 'Biscuit', 'Pim', 'Pom', 'Professor Ohm', 'A lamp', 'A lamp', 'Madam Chair', 'The secretary'];
const YARD = [0, 1, 2, 2, 3, 3, 4, 4, 4, 5, 5], HEAR = [.8, 1, .6, 1.7, .5, 0, .7, 0, 0, .9, .9];
const SIGN = ['SNOOZLE', 'WATERS', 'BRIAN', 'PIM+POM', 'PROF. OHM', 'THE CHAIR'], ORIG = [[0, 32], [17, 32], [0, 19], [17, 19], [0, 6], [17, 6]];
const PADS = ['plinth', 'slippers', 'gloves', 'soles', '', '', '', '', '', 'bolts'];

// Storage may be blocked or full: the game goes on without it.
const store = { get(k) { try { return localStorage.getItem(KEY + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(KEY + k, v); } catch { /* fine */ } }, del(k) { try { localStorage.removeItem(KEY + k); } catch { /* fine */ } } };
let calm = store.get('calm') ? store.get('calm') === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches;
let sound = store.get('sound') !== '0'; snd.setOn(sound);

let ex, geo, v = new Float32Array(VIEW), p = new Float32Array(VIEW), map = new Uint8Array(W * H), mapKey = '';
let vw = 0, vh = 0, dpr = 1, S = 30, cam = { x: 14.5, y: 50, sx: 0, sy: 0 }, shake = 0, clock = 0;
let paused = false, yielded = false, started = false, moved = false, over = 0;
const tab = Math.random().toString(36).slice(2);

const mem = () => ex.memory.buffer;
const pull = () => { p.set(v); v.set(new Float32Array(mem(), ex.fg_view(), VIEW)); };
const at = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 11 : map[(y | 0) * W + (x | 0)];
const opaque = k => k === 1 || k === 2 || k === 7 || k === 8 || k === 11;
const objAt = i => [geo[i * 2], geo[i * 2 + 1]], plAt = i => [geo[48 + i * 2], geo[49 + i * 2]], spAt = i => [geo[72 + i * 2], geo[73 + i * 2]], padAt = i => [geo[84 + i * 2], geo[85 + i * 2]];
const cost = k => geo[104 + k], value = i => geo[109 + i], quirk = i => geo[133 + i], propAt = i => [geo[157 + i * 2], geo[158 + i * 2]];
const g = i => 32 + i * 12;
const money = n => n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 2 : 1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : Math.floor(n) + '';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, k) => a + (b - a) * k;

// Saving
function save() { if (!ex || yielded) return; const n = ex.fg_save(); store.set('save', new TextDecoder().decode(new Uint8Array(mem(), ex.fg_text_ptr(), n))); }
function load() {
  const s = store.get('save'); if (!s || s.length > 4000) return false;
  const b = new TextEncoder().encode(s), at = ex.fg_text(b.length); if (b.length > 4000) return false; new Uint8Array(mem(), at, b.length).set(b); return ex.fg_load() === 1;
}
function begin(fresh) {
  if (fresh || !load()) ex.fg_new((Math.random() * 2 ** 31) | 0);
  ex.fg_input(0, 0); ex.fg_events(); pull(); p.set(v); cam.x = v[0]; cam.y = v[1] - 1.5; bits.length = 0; flies.length = 0; prints.length = 0; why.fill(null); next = null; wishKey = ''; learned = true; tipN.fill(0); over = v[8] === 2 ? 1 : 0; mapKey = ''; moved = v[224] > 60 * 20; clearSprites(); refreshMap();
  if (over) showWon();
}

// The ground, drawn once per change of the street
const ground = document.createElement('canvas');
const rnd = (x, y, k = 0) => { let h = Math.imul(x * 374761 + y * 668265 + k * 9176, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) ^ h >>> 16) >>> 0) / 4294967296; };
function refreshMap() {
  const key = v[15] + '|' + v[17] + moved; const q = Math.min(48, Math.round(S * dpr));
  if (key + q === mapKey) return; mapKey = key + q; map.set(new Uint8Array(mem(), ex.fg_map(), W * H));
  ground.width = W * q; ground.height = H * q; const k = ground.getContext('2d', { alpha: false }); k.scale(q, q);
  k.fillStyle = '#4c9a63'; k.fillRect(0, 0, W, H);
  const LAWNS = [['#8fc866', '#85bf5e'], ['#78c48a', '#6dba80'], ['#a5c45f', '#9aba56'], ['#7cc7a4', '#70bc98'], ['#94bf7c', '#89b572'], ['#6fbd74', '#62b068']];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const m = map[y * W + x]; let yd = ORIG.findIndex(o => x >= o[0] && x < o[0] + 12 && y >= o[1] && y < o[1] + 13);
    if (m === 11) { k.fillStyle = (x + y) & 1 ? '#4c9a63' : '#47935d'; k.fillRect(x, y, 1.01, 1.01); continue; }
    if (m === 9 || (m === 8 && 0)) { k.fillStyle = '#e59ca0'; k.fillRect(x, y, 1.01, 1.01); continue; }
    if (yd < 0) { const s = (x + 40) % 2; k.fillStyle = s ? '#86cf78' : '#79c26f'; k.fillRect(x, y, 1.01, 1.01); }
    else { const L = LAWNS[yd]; const s = [x >> 1, y >> 1, (x + y) >> 1, (x >> 1) + (y >> 1), (x - y + 60) >> 1, x][yd] & 1; k.fillStyle = L[s]; k.fillRect(x, y, 1.01, 1.01); }
    if (m === 5) { k.fillStyle = '#e8d3ae'; k.fillRect(x, y, 1.01, 1.01); for (let i = 0; i < 9; i++) { k.fillStyle = i % 2 ? '#c9ad83' : '#fff3d8'; k.beginPath(); k.arc(x + .08 + rnd(x, y, i) * .84, y + .08 + rnd(y, x, i) * .84, .05 + rnd(x, i) * .04, 0, 7); k.fill(); } }
    else if (m !== 10 && rnd(x, y, 3) > .72) { const a = x + .3 + rnd(x, y, 4) * .4, b = y + .3 + rnd(x, y, 5) * .4; for (let i = 0; i < 5; i++) { k.fillStyle = ['#fff8ef', '#ff9dbf', '#ffe48a'][x * 7 + y & 1 ? 0 : (x + y) % 3]; k.beginPath(); k.arc(a + Math.cos(i * 1.257) * .085, b + Math.sin(i * 1.257) * .085, .062, 0, 7); k.fill(); } k.fillStyle = '#f0a52e'; k.beginPath(); k.arc(a, b, .05, 0, 7); k.fill(); }
  }
  // Paving joints
  k.strokeStyle = '#d4868d'; k.lineWidth = .045; k.beginPath();
  for (let y = 0; y < HOME; y++) for (let x = 9; x < 20; x++) if (at(x, y) === 9) { k.moveTo(x, y); k.lineTo(x + 1, y); const o = y & 1 ? .5 : 0; k.moveTo(x + o, y); k.lineTo(x + o, y + 1); } k.stroke();
  // Long late-afternoon shadows
  k.fillStyle = 'rgba(59,29,69,.2)';
  const tall = m => m === 1 || m === 2 || m === 7 || m === 8 || m === 6;
  k.beginPath(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const m = at(x, y); if (!tall(m)) continue; const z = m === 2 ? .75 : m === 6 ? .28 : .42; k.rect(x + z * .4, y + z * .25, 1, 1); k.rect(x + z, y + z * .65, 1, 1); } k.fill();
  // Ponds
  const blob = (m, fn) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === m) fn(x, y); };
  const same = (m, grow, col) => { k.fillStyle = col; blob(m, (x, y) => { const l = at(x - 1, y) === m, r = at(x + 1, y) === m, t = at(x, y - 1) === m, b = at(x, y + 1) === m; const R = .42, e = grow; k.beginPath(); k.roundRect(x - e, y - e, 1 + 2 * e, 1 + 2 * e, [l || t ? 0 : R, r || t ? 0 : R, r || b ? 0 : R, l || b ? 0 : R]); k.fill(); }); };
  same(3, .1, '#efe3d0'); same(3, -.03, '#5cc3dc'); blob(3, (x, y) => { if (at(x - 1, y) === 3) { k.fillStyle = '#5cc3dc'; k.fillRect(x - .1, y + .03, .2, .94); } if (at(x, y - 1) === 3) { k.fillStyle = '#5cc3dc'; k.fillRect(x + .03, y - .1, .94, .2); } if (rnd(x, y, 9) > .5) { k.strokeStyle = '#a9e6f0'; k.lineWidth = .06; k.lineCap = 'round'; k.beginPath(); k.moveTo(x + .2, y + .5); k.quadraticCurveTo(x + .4, y + .35, x + .6, y + .5); k.stroke(); } });
  // Hedges: a front face, then clipped tops
  const hedge = m => { const dark = m === 8 ? '#5d7a2e' : '#1f6650', top = m === 8 ? '#93b548' : '#2f8a63', hi = m === 8 ? '#b5d062' : '#47a878';
    blob(m, (x, y) => { k.fillStyle = dark; k.fillRect(x, y + .55, 1.01, .75); }); blob(m, (x, y) => { k.fillStyle = top; k.fillRect(x, y - .12, 1.01, 1.02); for (let i = 0; i < 2; i++) { k.beginPath(); k.arc(x + .25 + i * .5, y + .88, .25, 0, 7); k.fill(); } });
    blob(m, (x, y) => { for (let i = 0; i < 4; i++) { k.fillStyle = i % 2 ? hi : dark; k.globalAlpha = i % 2 ? .8 : .35; k.beginPath(); k.arc(x + rnd(x, y, i) * .9 + .05, y + rnd(y, x, i + 5) * .75, .07 + rnd(x, y, i + 9) * .06, 0, 7); k.fill(); } k.globalAlpha = 1; }); };
  hedge(1); hedge(8);
  // Bushes and trees
  blob(4, (x, y) => { k.fillStyle = 'rgba(59,29,69,.18)'; k.beginPath(); k.ellipse(x + .65, y + .75, .62, .4, 0, 0, 7); k.fill(); });
  // Trampoline and tables
  const lows = new Set(); blob(6, (x, y) => { if (lows.has(y * W + x)) return; let w = 1, h = 1; while (at(x + w, y) === 6) w++; while (at(x, y + h) === 6) h++; for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) lows.add((y + b) * W + x + a); k.strokeStyle = INK; k.lineWidth = .09; const tramp = y > 19 && y < 32 && x > 16;
    if (tramp) { k.fillStyle = '#3f7fd1'; k.beginPath(); k.ellipse(x + w / 2, y + h / 2, w / 2 + .02, h / 2, 0, 0, 7); k.fill(); k.stroke(); k.fillStyle = '#29344d'; k.beginPath(); k.ellipse(x + w / 2, y + h / 2, w / 2 - .25, h / 2 - .27, 0, 0, 7); k.fill(); }
    else { k.fillStyle = '#8a5a34'; k.beginPath(); k.roundRect(x + .05, y + .2, w - .1, h - .1, .12); k.fill(); k.stroke(); k.fillStyle = '#c98a52'; k.beginPath(); k.roundRect(x + .05, y + .02, w - .1, h - .25, .12); k.fill(); k.stroke(); if (y < 19) { for (const [a, b, q2, r2] of [[.5, .5, '#6cf0c2', .16], [1.2, .7, PINK, .12], [.7, 1.2, '#7fd0e8', .14]]) { k.fillStyle = q2; k.beginPath(); k.arc(x + a, y + b, r2, 0, 7); k.fill(); k.stroke(); } } else { k.fillStyle = '#fff'; k.beginPath(); k.arc(x + .5, y + .38, .17, 0, 7); k.fill(); k.stroke(); } } });
  // Houses: seen from above, roofs in each neighbour's taste
  const seen = new Set(), ROOF = { 0: ['#d9694e', '#b94e3b'], 1: ['#f2b84b', '#cf9230'], 2: ['#7c8bb5', '#5f6d97'], 3: ['#4fb3a6', '#38938a'], 4: ['#b48bd6', '#936ab8'], 5: ['#c2387a', '#9b275e'], 6: ['#6f4bb8', '#553697'] };
  blob(2, (x, y) => { if (seen.has(y * W + x)) return; let w = 1, h = 1; while (at(x + w, y) === 2) w++; while (at(x, y + h) === 2) h++; for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) seen.add((y + b) * W + x + a);
    const yd = ORIG.findIndex(o => x >= o[0] && x < o[0] + 12 && y >= o[1] && y < o[1] + 13), R = ROOF[yd < 0 ? 6 : yd]; k.lineWidth = .1; k.strokeStyle = INK; k.lineJoin = 'round';
    k.fillStyle = '#fff3e0'; k.beginPath(); k.rect(x + .1, y + h - 1.05, w - .2, 1.05); k.fill(); k.stroke(); if (yd >= 0) { k.fillStyle = INK; k.fillRect(x + w / 2 - .25, y + h - .7, .5, .7); }
    k.fillStyle = R[0]; k.beginPath(); k.rect(x, y - .15, w, h - .55); k.fill(); k.fillStyle = R[1]; k.fillRect(x, y - .15 + (h - .55) / 2, w, (h - .55) / 2); k.strokeStyle = 'rgba(59,29,69,.25)'; k.lineWidth = .05; k.beginPath(); for (let a = .5; a < w; a += .5) { k.moveTo(x + a, y - .15); k.lineTo(x + a, y + h - .7); } k.stroke(); k.strokeStyle = INK; k.lineWidth = .1; k.strokeRect(x, y - .15, w, h - .55); k.beginPath(); k.moveTo(x, y - .15 + (h - .55) / 2); k.lineTo(x + w, y - .15 + (h - .55) / 2); k.stroke(); k.fillStyle = '#b87a5a'; k.fillRect(x + w - .9, y - .35, .5, .55); k.strokeRect(x + w - .9, y - .35, .5, .55);
    if (yd < 0) { k.fillStyle = PINK; k.beginPath(); k.roundRect(x + w / 2 - .32, y + h - .95, .64, .95, .15); k.fill(); k.stroke(); } });
  // Names chalked in front of the gates, and the title on the way out of yours
  for (let i = 0; i < 6; i++) { if (i > v[15]) continue; k.save(); k.translate(ORIG[i][0] ? 16.45 : 12.55, ORIG[i][1] + (i & 1 ? 3.3 : 4)); chalk(k, SIGN[i], 0, 0, .36, CHALK, .2, ORIG[i][0] ? 'right' : 'left'); k.restore(); }
  if (moved) { chalk(k, 'FLAMINGO', 14.5, 42.1, .72); chalk(k, 'GRUDGE', 14.5, 43.2, .72); }
  // Hopscotch
  k.strokeStyle = 'rgba(255,248,239,.8)'; k.lineWidth = .06; for (const [a, b, n] of [[14, 29.8, '1'], [14, 28.8, '2'], [13.5, 27.8, '3'], [14.5, 27.8, '4'], [14, 26.8, '5']]) { k.strokeRect(a, b, 1, 1); chalk(k, n, a + .5, b + .28, .42); }
}

// Input: a thumb anywhere, or keys
const keys = new Set(); let stick = null, swallow = false, maybe = null, ix = 0, iy = 0, keyed = false;
const R = () => clamp(Math.min(vw, vh) * .14, 44, 62);
const busy = () => !$('pause').hidden || !$('won').hidden || !$('other').hidden || !$('fail').hidden;
function down(e) {
  snd.wake(); keyed = false; if (busy() || stick || !e.isPrimary && stick) return; if (e.button > 0) return;
  const b = e.target.closest && e.target.closest('button,a'); if (b) { maybe = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
  e.preventDefault(); cv.focus({ preventScroll: true }); stick = { id: e.pointerId, x: e.clientX, y: e.clientY, a: e.clientX, b: e.clientY };
}
function drag(e) {
  // A thumb that lands on a button and then slides was meant for walking.
  if (maybe && e.pointerId === maybe.id && !stick && Math.hypot(e.clientX - maybe.x, e.clientY - maybe.y) > 16) { stick = { id: maybe.id, x: maybe.x, y: maybe.y, a: 0, b: 0 }; swallow = true; maybe = null; }
  if (!stick || e.pointerId !== stick.id) return; if (e.pointerType === 'mouse' && e.buttons === 0) return up(e);
  stick.a = e.clientX; stick.b = e.clientY; const dx = stick.a - stick.x, dy = stick.b - stick.y, d = Math.hypot(dx, dy), m = R() * 1.2;
  if (d > m) { stick.x += dx * (1 - m / d); stick.y += dy * (1 - m / d); }
}
function up(e) { if (maybe && e.pointerId === maybe.id) maybe = null; if (stick && e.pointerId === stick.id) stick = null; }
const letGo = () => { stick = null; maybe = null; keys.clear(); };
addEventListener('pointerdown', down); addEventListener('pointermove', drag); addEventListener('pointerup', up); addEventListener('pointercancel', up);
addEventListener('click', e => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
addEventListener('pointerup', () => setTimeout(() => { swallow = false; }, 50));
cv.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('blur', () => { letGo(); if (started && !busy()) setPause(true); });
const DIR = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
addEventListener('keydown', e => {
  if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat && $('won').hidden && $('other').hidden && $('fail').hidden) { e.preventDefault(); setPause($('pause').hidden); } return; }
  if (busy() || e.ctrlKey || e.metaKey || e.altKey) return; snd.wake(); keyed = true;
  if (DIR[e.code]) { keys.add(e.code); e.preventDefault(); } else if (e.code.startsWith('Shift')) keys.add('S'); else if (/^Digit[1-5]$/.test(e.code) && !$('tray').hidden) build(+e.code[5] - 1);
});
addEventListener('keyup', e => { keys.delete(e.code); if (e.code.startsWith('Shift')) keys.delete('S'); });
function readInput() {
  let x = 0, y = 0;
  if (stick) { x = (stick.a - stick.x) / R(); y = (stick.b - stick.y) / R(); const d = Math.hypot(x, y); if (d < .12) x = y = 0; else if (d > 1) { x /= d; y /= d; } }
  else { for (const k of keys) if (DIR[k]) { x += DIR[k][0]; y += DIR[k][1]; } const d = Math.hypot(x, y); if (d) { const m = keys.has('S') ? .55 : 1; x = clamp(x, -1, 1); y = clamp(y, -1, 1); const q = Math.hypot(x, y); x *= m / q; y *= m / q; } }
  ix = Math.round(x * 100); iy = Math.round(y * 100); ex.fg_input(ix, iy);
}

// Little things in the air
const bits = [], flies = [], prints = [], why = Array(G).fill(null), pop = { p: 0, d: 0 }, seenBy = [];
const bit = (k, x, y, n, sp, o = {}) => { if (calm) n = Math.ceil(n / 4); for (let i = 0; i < n && bits.length < 260; i++) { const a = o.dir !== undefined ? o.dir + (Math.random() - .5) * 1.2 : Math.random() * 6.283, s = sp * (.4 + Math.random() * .8); bits.push({ k, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * .7, z: o.z || 0, vz: o.up ? o.up * (.6 + Math.random() * .7) : 0, t: 0, life: (o.life || .6) * (.7 + Math.random() * .6), col: o.col ? o.col[i % o.col.length] : CHALK, r: (o.r || .1) * (.6 + Math.random() * .8), a: Math.random() * 7 }); } };
const CONF = [PINK, BUTTER, '#7fd0e8', '#fff', '#b58cf0', '#7dcf6f'];
const floats = []; const float = (s, x, y, col = CHALK, h = .5) => floats.push({ s, x, y, t: 0, col, h });
const fly = (i, a, b, y, done) => flies.push({ i, x0: a, y0: b, x1: y[0], y1: y[1], t: 0, done });
let sayT = 0, next = null; const say = (s, t = 2.6, ring = false) => { $('say').textContent = s; $('say').classList.add('on'); $('say').classList.toggle('ring', ring); sayT = t; };
// Said when the one on show has been read.
const after = (s, t) => { if (sayT > 0) next = [s, t]; else say(s, t); };
const once = new Set(JSON.parse(safe(store.get('tips')) || '[]')); function safe(s) { try { const a = JSON.parse(s); return Array.isArray(a) ? s : null; } catch { return null; } }
const tip = (k, s, t = 4) => { if (once.has(k)) return false; once.add(k); store.set('tips', JSON.stringify([...once])); say(s, t); return true; };
const birds = [[13.2, 41], [15.6, 38.5], [13, 35], [16.2, 30.5], [13.4, 24], [15.9, 21], [13.2, 16], [15.5, 11], [13, 8], [16, 4]].map(([x, y]) => ({ hx: x, hy: y, x, y, vx: 0, vy: 0, z: 0, up: 0, t: Math.random() * 9 }));

const HOWTO = { 1: ['Stay out of the light.', 'Bushes hide you. So does a hedge.', 'Run past the flowerpots: they go over behind you.', 'Get out of the gate first and it shuts in their face.'], 2: ['A short drag tiptoes, and nobody hears it.', 'Gravel crunches. Tiptoe past ears.'], 3: ['The lamps swing on a rhythm.', 'Wait for the lamp to turn.'] };
const tipN = [0, 0, 0, 0];
function events() {
  const n = ex.fg_events(); if (!n) return; const e = new Int8Array(mem(), ex.fg_events_ptr(), n * 3).slice(); pull2();
  for (let i = 0; i < n; i++) on(e[i * 3], e[i * 3 + 1], e[i * 3 + 2]);
}
const pull2 = () => v.set(new Float32Array(mem(), ex.fg_view(), VIEW));
let cash = 0;
function on(k, a, b) {
  const x = v[0], y = v[1];
  switch (k) {
    case 1: play.take(a); carryPop = 1; bit('dust', x, y, 8, 2); if (HOW[a] !== 'light') tip('h' + HOW[a], { heavy: 'Oof, heavy.', jingles: 'It jingles! Tiptoe.', leaks: 'It leaks. They can follow the drips.', 'catches the wind': 'Careful, it catches the wind.', squeaks: 'It squeaks at every step!', slides: 'It is slippery. Brake early.', 'very wide': 'Too long for narrow gaps.', 'on wheels': 'It has wheels and opinions.', wide: 'Too wide for narrow gaps.', shines: 'It shines. Bushes will not hide you.', 'pulls back': 'It wants to go home.', wriggles: 'It is wriggling!' }[HOW[a]]); break;
    case 2: { const s = v[164 + a], q = plAt(s >= 0 && s < 20 ? s : 0); play.place(b, Math.min(4, v[31] % 10)); pop.p = 1; pop.i = a; bit('conf', q[0], q[1] - .5, b ? 26 : 12, 3, { up: 4, z: .8, life: 1, col: CONF }); shake = b ? .12 : .06; gain('', q[0], q[1] - 1.6); if (p[31] >= 1 && p[31] < 10) float('UNSEEN x' + (1 + .5 * p[31]).toFixed(1), q[0], q[1] - 2.3, BUTTER, .42); else if (p[31] >= 10) { float('SEEN x0.6', q[0], q[1] - 2.3, CHALK, .42); tip('seen', 'They saw you, so it brings less. Unseen trips bring more each time.', 3.6); } if (b) say(NAMES[a], 2); save(); break; }
    case 3: play.caught(); shake = .3; { const w = why[a] ? why[a].k : 1, k2 = HOWTO[w] ? w : 1, t = HOWTO[k2], s = t[tipN[k2]++ % t.length]; next = null; say(`${WHO[a]} ${w === 2 ? 'heard your steps' : w === 3 ? 'was called by a lamp' : 'saw you'}. ${keyed ? s.replace('A short drag', 'Holding Shift') : s}`, 4.5, w === 2); } bit('star', p[0], p[1], 10, 3, { up: 3, z: 1, col: [BUTTER, '#fff'] }); if (b >= 0) fly(b, p[0], p[1] - 1, objAt(b)); break;
    case 4: play.alert(b === 2); if (v[4] >= 0) tip('chase', 'Run! Corners slow them, flowerpots trip them, gates shut behind you.', 3.4); why[a] = { t: 1, k: b, x, y }; shake = Math.max(shake, .1); break;
    case 5: play.phew(); float('PHEW', x, y - 2, CHALK, .5); break;
    case 6: play.bell(); if (!tip('raid', `${WHO[a]} wants an ornament back. Bump into them to shoo them!`, 5)) say(`${WHO[a]} is on the way to your garden`, 2.2); break;
    case 7: play.grab(); break;
    case 8: play.lost(); say(`${WHO[a]} took back the ${NAMES[b]}, and the street laughed. Bump into them on the way next time`, 3.6); cash = ex.fg_money(); break;
    case 9: play.tag(); { const o = g(a); bit('star', v[o], v[o + 1], 9, 2.5, { up: 3, z: 1, col: [BUTTER, '#fff'] }); float('AHEM!', v[o], v[o + 1] - 2, CHALK, .5); if (b >= 0) { const s = v[164 + b]; if (s >= 0 && s < 20) fly(b, v[o], v[o + 1] - 1, plAt(s)); } save(); } break;
    case 10: play.buy(); { const q = padAt(a); bit('conf', q[0], q[1], 22, 3, { up: 5, life: 1, col: CONF }); if (b) say('Word got round: the next gate is open', 3.4); else say({ 0: 'One more plinth', 1: 'Quicker slippers', 2: 'Stronger gloves', 3: 'Softer soles', 9: '' }[a] ?? 'The gate is open', 1.8); if (!v[8]) save(); } break;
    case 11: play.defence(b); { const q = spAt(a); float(['SQUELCH!', 'SPLASH!', 'BONK!', 'HA HA!', 'HONK!'][b], q[0], q[1] - 1.8, CHALK, .5); if (b === 1) bit('drop', q[0], q[1], 40, 4, { up: 5, z: .4, life: .9, col: ['#a9e6f0', '#5cc3dc'] }); if (b === 4) bit('feather', q[0], q[1], 10, 2, { up: 3, z: .6, life: 1.1, col: ['#fff'] }); gain('', q[0], q[1] - 2.7); tip('laugh', 'The whole street saw that. Working defences bring pride.', 3); } break;
    case 12: { const q = objAt(a); fly(a, x, y - .6, q); float('RETURNED WITH A NOTE', x, y + .7, CHALK, .42); } break;
    case 13: play.bump(); shake = Math.max(shake, .12); bit('star', x, y, 4, 2, { up: 2, z: .6 }); break;
    case 14: play.gust(); break;
    case 15: play.tug(); float('!', x, y - 2.6, BUTTER, .5); break;
    case 16: play.buy(); say('It rolls! Steer round them. Up brakes.', 3.4); shake = .3; break;
    case 17: play.caught(); shake = .3; say(`${WHO[a]} stopped the Big Pink. The bolts are still out: try again`, 3.6); save(); break;
    case 18: play.win(); over = clock; for (let i = 0; i < 5; i++) bit('conf', x + (i - 2) * 1.5, y, 34, 5, { up: 9, life: 2.4, col: CONF }); say('The Big Pink is home!', 3); save(); break;
    case 19: play.buy(); { const q = spAt(a); bit('dust', q[0], q[1], 12, 2); save(); } break;
    case 20: play.hmm(); break;
    case 22: after(`${WHO[a]} is so pleased that it is time for tea. Go now!`, 4); break;
    case 23: play.bump(); float('CLACK!', ORIG[a][0] ? 17.5 : 11.5, ORIG[a][1] + 5, CHALK, .5); break;
    case 24: { const q = propAt(a); play.bump(); bit('dust', q[0], q[1], 9, 2.5); bit('leaf', q[0], q[1], 5, 2.5, { up: 3, z: .5, col: ['#e07a4a', '#58b878'] }); shake = .12; } break;
    case 25: play.tag(); { const o = g(a); bit('star', v[o], v[o + 1], 8, 2.5, { up: 3, z: 1, col: [BUTTER, '#fff'] }); float('OOF!', v[o], v[o + 1] - 2, BUTTER, .55); } break;
    case 29: play.tag(); { const o = g(a); bit('dust', v[o], v[o + 1], 8, 2.2); float('MISSED!', v[o], v[o + 1] - 1.8, BUTTER, .55); tip('miss', 'Slipped away! Nobody misses twice, so keep running.', 3); } break;
    case 26: play.hmm(); tip('wish', 'The street has a wish, top right. Grant it for a good reward.', 4); break;
    case 27: play.buy(); after(a <= 12 ? `Wish granted! A ${DECOR[(a - 1) % 4]} for your garden` : 'Wish granted! The street is delighted', 3); { const [q, r] = decorAt(Math.min(a, 12) - 1); bit('conf', q, r - .6, 24, 3, { up: 5, life: 1.2, col: CONF }); } save(); break;
    case 28: after(HABIT[a][b ? 0 : 1], 3.6); break;
    case 21: play.phew(); say(`${WHO[a]} went off with a piece of cardboard`, 3); break;
  }
}
const gain = (s, x, y) => { const m = ex.fg_money(), d = m - cash; if (d > .5) float('+' + money(d), x, y, BUTTER, .55); cash = m; };
let carryPop = 0;
const HABIT = [['Mr Snoozle has moved his chair', 'Mr Snoozle has put his chair back'], ['Mrs Waters now does her round the other way', 'Mrs Waters is back on her old round'], ['Brian and Biscuit have swapped sides', 'Brian and Biscuit are back in their old places'], ['The twins have started a new game', 'The twins are back at their old game'], ['Professor Ohm has turned the lamps', 'Professor Ohm has turned the lamps back'], ['Madam Chair has a new route', 'Madam Chair is back on her old route']];
const decorAt = i => [14.5 + (i % 2 ? 1 : -1) * [4, 6, 8][v[17]], 47.3 + (i >> 1) * 1.8];
// Mr Snoozle does not get up until you have tiptoed a little: the first trip is for learning it.
const learning = () => v[225] === 0 && v[16] === 0 && v[296] < 40;
let learned = true;
function lesson() {
  if (v[8] !== 0) return; const near = learning() && Math.hypot(v[0] - v[g(0)], v[1] - v[g(0) + 1]) < 6;
  if (near && v[6] > 0) { learned = false; say(keyed ? 'Shh! Hold Shift to tiptoe' : 'Shh! Drag only as far as the blue ring to tiptoe', .8, true); }
  else if (!learned && !learning()) { learned = true; say('That is it. Nobody hears a tiptoe', 2.4); }
}
let wishKey = '';
function wish() {
  const [k, a, done] = v.subarray(292, 295), key = v[8] === 0 && !tray.open ? `${k}|${a}|${done}` : '0'; if (key === wishKey) return; wishKey = key;
  const el = $('wish'), o = el.firstChild.getContext('2d'); el.hidden = !k || key === '0'; if (el.hidden) return;
  const kind = [...Array(N).keys()].find(i => quirk(i) === a && i / 4 < v[15]) ?? 0, how = ['heavy', 'on wheels'].includes(HOW[kind]) || HOW[kind].includes('wide') ? HOW[kind].replace('very ', '') : 'that ' + HOW[kind];
  el.lastChild.textContent = 'Wish: ' + ['', `something ${how}`, `two in a row from ${SHORT[a]}${done ? ' (1 done)' : ''}`, 'one brought without a sound', 'a visitor bumped away', 'one brought home after a chase', NAMES[a]][k];
  o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, 88, 88); if (k === 1 || k === 6) drawOrnament(o, k === 6 ? a : kind, 44, 80, 72); else if (k === 2 || k === 4) { o.translate(44, 84); o.scale(.76, .76); neighbour(o, k === 4 ? 0 : [0, 1, 2, 4, 6, 9][a], { dx: 0, dy: .5, t: 0, move: true, shut: false, mad: k === 4, clock: 0 }); } else { o.translate(44, 84); o.scale(.76, .76); drawPlayer(o, { dx: 0, dy: 1, t: 1, move: k === 5, carry: false, scared: k === 5 }); }
}
const SHORT = ['Mr Snoozle', 'Mrs Waters', 'Brian', 'the twins', 'Professor Ohm', 'Madam Chair'];

// Drawing
const X = x => x, person = (x, y, h, fn, sx = 1, sy = 1, rot = 0) => { c.save(); c.translate(x, y); c.scale(h / 100 * sx, h / 100 * sy); c.rotate(rot); fn(); c.restore(); };
const shadow = (x, y, r) => { c.fillStyle = 'rgba(59,29,69,.22)'; c.beginPath(); c.ellipse(x + r * .55, y + r * .12, r * 1.25, r * .5, .12, 0, 7); c.fill(); };
function orn(i, x, y, h, rot = 0, sx = 1, sy = 1) { const s = ornament(i, Math.max(16, h * S * dpr), i === 24 ? 0 : v[16]), k = h / Math.max(16, h * S * dpr); c.save(); c.translate(x, y); c.rotate(rot); c.scale(k * sx, k * sy); c.drawImage(s, -s.width / 2, -(s.height * 1.18 / 1.25)); c.restore(); }
const ray = (x, y, dx, dy, r) => { let d = .3; while (d < r && !opaque(at(x + dx * d, y + dy * d))) d += .14; return Math.min(d, r); };
function cone(i, x, y, dx, dy, r, half, col, a, dash) {
  const base = Math.atan2(dy, dx), n = 26; c.beginPath(); c.moveTo(x, y);
  for (let k = 0; k <= n; k++) { const q = base + half * (k / n * 2 - 1), ex_ = Math.cos(q), ey = Math.sin(q), d = ray(x, y, ex_, ey, r); c.lineTo(x + ex_ * d, y + ey * d); } c.closePath();
  if (dash) { c.setLineDash([.25, .22]); c.lineWidth = .07; c.strokeStyle = col; c.globalAlpha = a; c.stroke(); c.setLineDash([]); c.globalAlpha = 1; return; }
  c.fillStyle = col; c.globalAlpha = a; c.fill(); c.globalAlpha = Math.min(1, a * 1.7); c.lineWidth = .05; c.strokeStyle = col; c.stroke(); c.globalAlpha = 1;
}
let walkT = 0, lastStep = 0, tilt = 0, tiltV = 0, still = 0, drip = 0;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) ** 3;
function draw(k, dt) {
  const L = (i) => { const a = p[i], b = v[i]; return Math.abs(a - b) > 1.2 ? b : lerp(a, b, k); };
  const px = L(0), py = L(1), vx = v[2], vy = v[3], sp = Math.hypot(vx, vy), roll = v[8] === 1, carry = v[4];
  // Camera: a little ahead of where you are going
  const look = calm ? 0 : .32, viewW = vw / S, viewH = vh / S;
  let tx = px + vx * look, ty = roll || v[8] === 2 ? py + 3 : py + vy * look - (v[1] > 50 ? 1 : .4);
  tx = viewW >= W + 1 ? W / 2 : clamp(tx, viewW / 2 - 1.2, W - viewW / 2 + 1.2); ty = clamp(ty, viewH / 2 - 3.6, H - viewH / 2 + 1);
  const far = Math.hypot(tx - cam.x, ty - cam.y), f = 1 - Math.exp(-dt * (far > 9 ? 9 : roll ? 7 : 4.2)); cam.x += (tx - cam.x) * f; cam.y += (ty - cam.y) * f;
  shake = Math.max(0, shake - dt); const sh = calm ? 0 : shake * .5, cx = cam.x + Math.sin(clock * 71) * sh, cy = cam.y + Math.cos(clock * 83) * sh;
  const q = S * dpr; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#4c9a63'; c.fillRect(0, 0, cv.width, cv.height);
  const ox = cv.width / 2 - cx * q, oy = cv.height / 2 - cy * q; c.imageSmoothingEnabled = true; c.drawImage(ground, ox, oy, W * q, H * q); c.setTransform(q, 0, 0, q, ox, oy);
  const x0 = cx - viewW / 2 - 2, x1 = cx + viewW / 2 + 2, y0 = cy - viewH / 2 - 2, y1 = cy + viewH / 2 + 3, vis = (x, y) => x > x0 && x < x1 && y > y0 && y < y1;
  // Footprints and drips
  for (let i = prints.length - 1; i >= 0; i--) { const o = prints[i]; o.t += dt; if (o.t > 6) { prints.splice(i, 1); continue; } c.globalAlpha = (1 - o.t / 6) * .35; c.fillStyle = o.wet ? '#3f9fc4' : INK; c.beginPath(); c.ellipse(o.x, o.y, o.wet ? .16 : .1, o.wet ? .11 : .06, o.a, 0, 7); c.fill(); } c.globalAlpha = 1;
  // Pads
  if (!roll && v[8] === 0) for (let i = 0; i < 10; i++) { const left = v[188 + i * 2]; if (left < 0) continue; const [x, y] = padAt(i); if (!vis(x, y)) continue; const can = left <= ex.fg_money(), near = Math.hypot(px - x, py - y) < .8, r = .6 + (can && !calm ? Math.sin(clock * 5) * .04 : 0);
    c.fillStyle = can ? BUTTER : 'rgba(255,248,239,.4)'; c.strokeStyle = can ? INK : CHALK; c.lineWidth = .08; c.setLineDash(can ? [] : [.2, .16]); c.beginPath(); c.roundRect(x - r, y - r, 2 * r, 2 * r, .28); c.fill(); c.stroke(); c.setLineDash([]); const fr = v[189 + i * 2]; if (fr > 0) { c.save(); c.clip(); c.fillStyle = PINK; c.fillRect(x - r, y + r - 2 * r * fr, 2 * r, 2 * r * fr); c.restore(); }
    c.save(); c.translate(x, y + (i > 3 ? .02 : -.08)); padIcon(i); c.restore(); const t = money(Math.ceil(left)); chalk(c, t, x, y + .72, i > 3 ? .56 : .48, can ? BUTTER : CHALK, .19, 'center', INK); if (near && !can && carry < 0 && !once.has('poor')) tip('poor', 'Pride comes from showing ornaments. Fetch another.'); }
  // Defence spots
  const spots = v[28]; for (let i = 0; i < spots; i++) if (v[210 + i * 2] < 0) { const [x, y] = spAt(i); if (v[30] < 1) continue; c.strokeStyle = CHALK; c.lineWidth = .06; c.setLineDash([.14, .14]); c.globalAlpha = .75; c.beginPath(); c.arc(x, y, .42, 0, 7); c.stroke(); c.setLineDash([]); c.beginPath(); c.moveTo(x - .16, y); c.lineTo(x + .16, y); c.moveTo(x, y - .16); c.lineTo(x, y + .16); c.stroke(); c.globalAlpha = 1; }
  // What they can see
  if (!roll) for (let i = 0; i < G; i++) { const o = g(i); if (YARD[i] >= v[15] || !vis(L(o), L(o + 1))) continue; const x = L(o), y = L(o + 1), m = v[o + 4], sus = v[o + 6], r = v[o + 8], half = Math.acos(v[o + 9]);
    if (r > 0 && m !== 2 && m < 4) cone(i, x, y, v[o + 2], v[o + 3], r, half, sus > .35 ? PINK : v[o + 7] === 2 ? '#a5f0ff' : '#fff6b0', sus > .35 ? .5 : .42); else if (m === 0 && v[o + 5] > 0 && v[o + 5] < 50) cone(i, x, y, i === 5 ? 1 * -1 : v[o + 2], i === 5 ? -.25 : v[o + 3], [6, 0, 7, 0, 0, 7.5, 4.6][i] || 5, half, CHALK, .9 * (1 - v[o + 5] / 60), true); }
  // How far you can be heard
  if (v[6] > 0 && !roll) { let ear = 0; for (let i = 0; i < G; i++) { const o = g(i); if (YARD[i] < v[15] && v[o + 4] < 4 && Math.hypot(v[o] - px, v[o + 1] - py) < 11 && v[1] < HOME) { const yx = ORIG[YARD[i]]; if (px > yx[0] && px < yx[0] + 12 && py > yx[1] && py < yx[1] + 13) ear = Math.max(ear, HEAR[i]); } } if (ear) for (let j = 0; j < 2; j++) { const w = (clock * 1.6 + j / 2) % 1; c.globalAlpha = (1 - w) * .8; c.strokeStyle = CHALK; c.lineWidth = .08; c.beginPath(); c.arc(px, py, v[6] * ear * (.25 + .75 * w), 0, 7); c.stroke(); } c.globalAlpha = 1; }
  // Why you were noticed
  for (let i = 0; i < G; i++) { const w = why[i]; if (!w || w.t <= 0) continue; w.t -= dt * .8; if (w.t <= 0 || v[g(i) + 4] > 2) continue; const o = g(i); c.globalAlpha = Math.min(1, w.t * 2); c.strokeStyle = PINK; c.lineWidth = .14; if (w.k === 2) { for (let j = 1; j < 4; j++) { c.beginPath(); c.arc(w.x, w.y, j * .7 + (1 - w.t), 0, 7); c.stroke(); } } c.setLineDash([.3, .22]); c.beginPath(); c.moveTo(v[o], v[o + 1] - .8); c.lineTo(w.x, w.y - .5); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }

  // Things that stand up, from back to front
  const list = [], add = (y, fn) => list.push([y, fn]);
  for (let y = Math.max(0, y0 | 0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(W, x1); x++) { const m = map[y * W + x]; if (m === 4 || m === 7) add(y + .95, () => plant(x, y, m, px, py, sp)); }
  for (let i = 0; i < 9; i++) { if (i < 6 && i >= v[15]) continue; const [x, y] = propAt(i), t = v[276 + i]; if (vis(x, y)) add(y, () => { if (!t) shadow(x, y, .3); person(x, y, 1.15, () => prop(c, i, t > 0)); }); }
  for (let i = 0; i < Math.min(12, v[295]); i++) { const [x, y] = decorAt(i); if (vis(x, y)) add(y, () => person(x, y, 1.5, () => decor(c, i, calm ? .4 : clock * 1.5))); }
  for (let i = 0; i < v[15]; i++) if (v[286 + i] > 0) { const x = ORIG[i][0] ? 17.5 : 11.5, y = ORIG[i][1] + 5; add(y + 3, () => { c.fillStyle = CHALK; c.strokeStyle = INK; c.lineWidth = .07; for (let j = 0; j < 7; j++) { c.beginPath(); c.roundRect(x - .1, y + .05 + j * .43, .24, .4, .08); c.fill(); c.stroke(); } }); }
  const flying = i => flies.some(f => f.i === i);
  for (let i = 0; i < N; i++) { const [x, y] = objAt(i); if ((i / 4 | 0) >= v[15] || !vis(x, y)) continue; const here = v[164 + i] === -1 && !flying(i); add(y, () => { plinth(x, y, '#d9d0de'); if (here) { const b = calm ? 0 : Math.abs(Math.sin(clock * 2 + i)) * .05; orn(i, x, y - .2 - b, 1.25); } }); }
  for (let i = 0; i < v[11]; i++) { const [x, y] = plAt(i); if (!vis(x, y)) continue; let o = -1; for (let j = 0; j < N; j++) if (v[164 + j] === i) o = j; add(y, () => { plinth(x, y, '#fff3d0'); if (o >= 0 && !flying(o)) { const j = pop.p > 0 && pop.i === o ? 1 + Math.sin(pop.p * 9) * .25 * pop.p : 1; orn(o, x, y - .2, 1.3, 0, 2 - j, j); const fr = v[240 + o]; if (fr < .5) pigeon(x + .32, y - 1.32, clock + i, 1); else if (fr > .98 && ((clock * 1.3 + i * .37) % 2) < .9) { c.save(); c.translate(x + .55, y - 1.35 - ((clock * 1.3 + i * .37) % 2) * .3); star(.13, BUTTER); c.restore(); } } if (o >= 0 && v[21] > 0 && Math.hypot(px - x, py - y) < 1.2) { c.strokeStyle = PINK; c.lineWidth = .12; c.beginPath(); c.arc(x, y, .75, -1.57, -1.57 + v[21] / 25 * 6.28); c.stroke(); } }); }
  for (let i = 0; i < spots; i++) { const kd = v[210 + i * 2]; if (kd < 0) continue; const [x, y] = spAt(i), t = v[211 + i * 2]; let gx = x, gy = y, face = 1; if (kd === 4 && !t) for (let j = 0; j < G; j++) { const o = g(j); if (v[o + 4] >= 4 && v[o + 4] < 7 && j !== 2 && Math.hypot(v[o] - x, v[o + 1] - y) < 4.6) { gx = L(o) + .9; gy = L(o + 1) + .1; face = -1; } } add(kd === 0 ? y - 1 : gy, () => { if (kd !== 0) shadow(gx, gy, .3); person(gx, gy, kd === 0 ? 1.35 : 1.5, () => defence(c, kd, kd === 1 ? t < 460 && t === 0 : t === 0, clock * 60, face)); if (kd === 1 && t > 460) for (let a = 0; a < 6; a++) { const an = clock * 5 + a * 1.05, r = (clock * 3 + a * .3) % 1 * 2.5; c.fillStyle = '#a9e6f0'; c.beginPath(); c.arc(x + Math.cos(an) * r, y - .4 + Math.sin(an) * r * .6 - Math.sin(r / 2.5 * 3.1) * .7, .08, 0, 7); c.fill(); } }); }
  for (const b of birds) if (vis(b.x, b.y)) add(b.y, () => { if (!b.z) shadow(b.x, b.y, .16); pigeon(b.x, b.y - b.z, b.t, b.up ? 0 : 1, b.up, b.vx); });
  for (let i = 0; i < G; i++) { const o = g(i); if (YARD[i] >= v[15] && !(roll && [0, 1, 2, 4, 6, 9].includes(i))) continue; if (roll && ![0, 1, 2, 4, 6, 9].includes(i)) continue; const x = L(o), y = L(o + 1); if (!vis(x, y)) continue; add(y + (i === 4 ? .5 : 0), () => guard(i, o, x, y, roll)); }
  if (v[8] === 0 && v[4] !== 24) { const y = 2.9; if (y0 < 6) add(y, () => { shadow(14.5, y, 1.1); orn(24, 14.5, y, 4.1); }); }
  add(py, () => me(px, py, vx, vy, sp, carry, roll, dt));
  list.sort((a, b) => a[0] - b[0]); for (const it of list) it[1]();

  // Air
  for (let i = flies.length - 1; i >= 0; i--) { const o = flies[i]; o.t += dt * 1.5; if (o.t >= 1) { flies.splice(i, 1); continue; } const e = o.t, x = lerp(o.x0, o.x1, e), y = lerp(o.y0, o.y1 - .2, e) - Math.sin(e * Math.PI) * 3; orn(o.i, x, y, 1.25, calm ? 0 : e * 6.28); }
  for (let i = bits.length - 1; i >= 0; i--) { const o = bits[i]; o.t += dt; if (o.t > o.life) { bits.splice(i, 1); continue; } o.x += o.vx * dt; o.y += o.vy * dt; o.vz -= (o.k === 'conf' || o.k === 'feather' ? 7 : 14) * dt; o.z += o.vz * dt; if (o.z < 0) { o.z = 0; o.vz = 0; o.vx *= .8; o.vy *= .8; } const a = 1 - o.t / o.life; c.save(); c.translate(o.x, o.y - o.z); c.globalAlpha = Math.min(1, a * 2); if (o.k === 'star') star(o.r * 1.6, o.col); else if (o.k === 'conf') { c.rotate(o.a + o.t * 8); c.fillStyle = o.col; c.fillRect(-o.r, -o.r * .6, o.r * 2, o.r * 1.2); } else { c.fillStyle = o.col; c.globalAlpha *= o.k === 'dust' ? .7 : 1; c.beginPath(); c.arc(0, 0, o.r * (o.k === 'dust' ? 1 + o.t * 3 : 1), 0, 7); c.fill(); } c.restore(); }
  for (let i = floats.length - 1; i >= 0; i--) { const o = floats[i]; o.t += dt; if (o.t > 1.3) { floats.splice(i, 1); continue; } c.globalAlpha = Math.min(1, (1.3 - o.t) * 3); const h = o.h * (.6 + .4 * ease(o.t * 5)); chalk(c, o.s, clamp(o.x, x0 + 2.4 + textWidth(o.s, h) / 2, x1 - 2.4 - textWidth(o.s, h) / 2), o.y - ease(o.t) * .8, h, o.col, .2, 'center', INK); c.globalAlpha = 1; }
  hint(px, py, carry); c.setTransform(dpr, 0, 0, dpr, 0, 0); hud(px, py, cx, cy, dt);
}
function star(r, col) { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * .38 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.lineWidth = .035; c.stroke(); }
function plinth(x, y, col) { c.fillStyle = 'rgba(59,29,69,.2)'; c.beginPath(); c.ellipse(x + .35, y + .16, .62, .26, .1, 0, 7); c.fill(); c.strokeStyle = INK; c.lineWidth = .07; c.fillStyle = '#a899b5'; c.beginPath(); c.roundRect(x - .42, y - .2, .84, .48, .08); c.fill(); c.stroke(); c.fillStyle = col; c.beginPath(); c.ellipse(x, y - .2, .48, .2, 0, 0, 7); c.fill(); c.stroke(); }
function pigeon(x, y, t, perch, up, vx = 0) { c.save(); c.translate(x, y); if (vx < 0) c.scale(-1, 1); c.strokeStyle = INK; c.lineWidth = .045; const peck = perch && (t % 3) < .5 ? .08 : 0; c.fillStyle = '#8f9fc4'; if (up) { const w = Math.sin(clock * 40) * .3; c.beginPath(); c.ellipse(0, -.1 - w / 2, .13, .2 + Math.abs(w) / 2, 0, 0, 7); c.fill(); c.stroke(); } c.beginPath(); c.ellipse(0, -.14, .2, .13, -.2, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#5fae9b'; c.beginPath(); c.arc(.16 + peck, -.3 + peck * 2, .09, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#f0a52e'; c.beginPath(); c.moveTo(.24 + peck, -.32 + peck * 2); c.lineTo(.36 + peck, -.27 + peck * 2); c.lineTo(.23 + peck, -.25 + peck * 2); c.fill(); c.restore(); }
let rustled = 0;
function plant(x, y, m, px, py, sp) {
  const d = Math.hypot(px - x - .5, py - y - .5), inside = m === 4 && (px | 0) === x && (py | 0) === y; let w = Math.sin(clock * 1.3 + x) * .02; if (d < .9 && sp > .5) { w += Math.sin(clock * 26) * .06; if (inside && clock - rustled > .35) { rustled = clock; play.rustle(); bit('leaf', x + .5, y + .4, 3, 1.5, { up: 2, z: .5, col: ['#58b878', '#2f8a63'] }); } }
  if (m === 7) { c.fillStyle = '#8a5a34'; c.strokeStyle = INK; c.lineWidth = .08; c.fillRect(x + .32, y + .1, .36, .85); c.strokeRect(x + .32, y + .1, .36, .85); }
  c.save(); c.translate(x + .5 + w, y + (m === 7 ? -.4 : .5)); const k = m === 7 ? 1.7 : 1; c.scale(k, k); c.globalAlpha = inside ? .72 : 1; c.fillStyle = '#23755a'; c.strokeStyle = INK; c.lineWidth = .07 / k; c.beginPath(); for (let i = 0; i < 7; i++) { const a = i * .8976; c.moveTo(Math.cos(a) * .4 + .24, Math.sin(a) * .3); c.arc(Math.cos(a) * .4, Math.sin(a) * .3, .24, 0, 7); } c.stroke(); c.fill(); c.beginPath(); c.ellipse(0, 0, .48, .38, 0, 0, 7); c.fill(); c.fillStyle = '#49b07c'; for (const [a, b] of [[-.3, -.22], [.05, -.32], [.32, -.12], [-.1, 0], [.2, .16], [-.38, .1]]) { c.beginPath(); c.ellipse(a, b, .13, .08, a, 0, 7); c.fill(); } if ((x + y) % 2) { c.fillStyle = PINK; for (const [a, b] of [[-.15, -.15], [.3, .05], [-.28, .2]]) { c.beginPath(); c.arc(a, b, .07, 0, 7); c.fill(); } } c.restore();
}
const gw = new Float32Array(G);
function guard(i, o, x, y, roll) {
  const m = v[o + 4], sus = v[o + 6], move = v[o + 11] > 0 && m !== 5, eyeOpen = v[o + 7] > 0; if (move) gw[i] += Math.hypot(v[o] - p[o], v[o + 1] - p[o + 1]) * 5.4 + .03;
  let z = 0, sy = 1; if (i === 4 && !move && m < 2 && !roll) { const u = (clock * 60 % 58) / 58; z = calm ? .2 : Math.sin(u * Math.PI) * 1.1; sy = u < .1 ? .85 : 1; } if (m === 1) z += Math.sin(clamp((48 - v[o + 5]) / 22, 0, 1) * Math.PI) * .5;
  const trip = v[300 + i] > 40; if (trip) sy = .8;
  shadow(x, y, i === 7 || i === 8 ? .22 : .36); if (m === 7) { sy = .9; }
  const h = i === 3 ? 1.35 : i === 9 ? 1.75 : 1.62;
  person(x, y - z, h, () => neighbour(c, i, { dx: v[o + 2], dy: v[o + 3], t: gw[i], move, shut: i !== 2 && i !== 6 ? (!eyeOpen || v[264 + i] > 160) && m < 4 && !roll : m === 0 && !eyeOpen && !roll, mad: m === 1 || m === 2 || roll, dazed: m === 7 || trip, clock: clock * 60 }), 1, sy, trip ? 1.2 : m === 7 ? Math.sin(clock * 14) * .12 : 0);
  // What is on their mind
  const top = y - z - (i === 9 ? 2.2 : i === 3 ? .95 : 1.75);
  if (m === 6 && v[o + 10] >= 0 && v[o + 10] < 24) orn(v[o + 10], x, top + .2, 1.2, Math.sin(gw[i]) * .06);
  else if (m === 4 || m === 5) { bubble(x, top); const t = v[o + 10]; if (t >= 0 && t < 24) orn(t, x + .02, top - .22, .62); else chalk(c, '!', x, top - .75, .5, PINK, .22); }
  else if (m === 1 || (m === 2 && (clock * 3 % 1) < .7)) chalk(c, '!', x, top - .55, .7, PINK, .26, 'center', INK);
  else if (m === 7) for (let a = 0; a < 3; a++) { c.save(); c.translate(x + Math.cos(clock * 5 + a * 2.1) * .45, top + .12 + Math.sin(clock * 5 + a * 2.1) * .14); star(.13, BUTTER); c.restore(); }
  else if (sus > .05 && m !== 6) { const r = .26; c.fillStyle = INK; c.beginPath(); c.arc(x, top - .2, r + .07, 0, 7); c.fill(); c.fillStyle = PINK; c.beginPath(); c.moveTo(x, top - .2); c.arc(x, top - .2, r, -1.57, -1.57 + Math.min(1, sus) * 6.283); c.fill(); chalk(c, '?', x, top - .36, .32, CHALK, .22); }
  else if (v[264 + i] > 160 && i !== 7 && i !== 8) { bubble(x, top); c.save(); c.translate(x, top - .5); c.strokeStyle = INK; c.lineWidth = .07; c.fillStyle = PINK; c.beginPath(); c.arc(.24, 0, .1, 0, 7); c.stroke(); c.beginPath(); c.moveTo(-.24, -.14); c.lineTo(.2, -.14); c.quadraticCurveTo(.2, .24, -.02, .24); c.quadraticCurveTo(-.24, .24, -.24, -.14); c.fill(); c.stroke(); c.restore(); }
  else if (!eyeOpen && m === 0 && !roll && i !== 7 && i !== 8) { const left = v[o + 5]; if (i === 5) { bubble(x, top); chalk(c, String(Math.max(1, Math.ceil(left / 70))), x, top - .72, .5, INK, .2); } else if (i === 0 || i === 3) { const u = clock * .6; if (left > 45 || i === 3) for (let a = 0; a < 2; a++) { const w = (u + a / 2) % 1; c.globalAlpha = 1 - w; chalk(c, 'Z', x + .4 + w * .5, top - .1 - w * .8, .22 + w * .16, CHALK, .2, 'center', INK); } c.globalAlpha = 1; } }
}
function bubble(x, y) { c.fillStyle = CHALK; c.strokeStyle = INK; c.lineWidth = .07; c.beginPath(); c.roundRect(x - .5, y - .95, 1, .85, .25); c.fill(); c.stroke(); c.beginPath(); c.moveTo(x - .12, y - .12); c.lineTo(x, y + .06); c.lineTo(x + .12, y - .12); c.fill(); }
function me(x, y, vx, vy, sp, carry, roll, dt) {
  const move = sp > .3, quiet = move && v[6] === 0 && !roll; walkT += sp * dt * (quiet ? 3.6 : 3); still = move ? 0 : still + dt;
  const n = Math.floor(walkT / Math.PI); if (n !== lastStep && move && !roll) { lastStep = n; const gravel = at(x, y) === 5; play.step(gravel ? 'gravel' : '', !quiet); const an = Math.atan2(vy, vx), s = n % 2 ? .13 : -.13; prints.push({ x: x - Math.sin(an) * s, y: y + Math.cos(an) * s, a: an, t: 0 }); if (!quiet) bit('dust', x, y, 2, .8, { r: .08, life: .4 }); if (carry === 4) play.jingle(); else if (carry === 9) play.squeak(); else if (HOW[carry] === 'heavy' && !quiet) { play.thud(); shake = Math.max(shake, .05); } }
  if (HOW[carry] === 'leaks' && move) { drip += dt; if (drip > .16) { drip = 0; prints.push({ x: x + (Math.random() - .5) * .3, y: y + .1, a: 0, t: 0, wet: 1 }); if (Math.random() < .4) play.drip(); } }
  tiltV += (-tilt * 90 - tiltV * 7 - vx * 5.5) * dt; tilt = clamp(tilt + tiltV * dt, -.5, .5); carryPop = Math.max(0, carryPop - dt * 3);
  const stun = v[5] > 0, bob = move ? Math.abs(Math.sin(walkT)) * (quiet ? .03 : .11) : Math.sin(clock * 2.4) * .012, sq = quiet ? .9 : 1 + (move ? Math.cos(walkT * 2) * .045 : 0), dx = v[25], dy = v[26];
  if (roll || v[8] === 2) { shadow(x, y, 1); if (roll && sp > 1 && Math.random() < .5) bit('dust', x + (Math.random() - .5) * 1.4, y, 1, 1, { r: .12 }); person(x - .42, y - 1.95, 1.4, () => drawPlayer(c, { dx: 0, dy: 1, t: 0, move: false, carry: 0, scared: roll })); orn(24, x + .15, y + .1, 3.6, clamp(vx * .03, -.16, .16)); return; }
  if (v[7] > 0) c.globalAlpha = .8; shadow(x, y, .34); person(x, y - bob, 1.55, () => drawPlayer(c, { dx, dy, t: walkT, move, carry: carry >= 0, scared: v.slice(32, 32 + 132).some((q, i) => i % 12 === 4 && (q === 1 || q === 2)) }), 2 - sq, sq, stun ? Math.sin(clock * 16) * .1 : clamp(vx * .022, -.12, .12)); c.globalAlpha = 1;
  if (carry >= 0) { const s = 1 + Math.sin(carryPop * 9) * .3 * carryPop, wind = HOW[carry] === 'catches the wind' ? Math.sin(clock * 3) * .12 : HOW[carry] === 'wriggles' || HOW[carry] === 'pulls back' ? Math.sin(clock * 13) * .07 : 0; orn(carry, x + tilt * .3, y - bob - 1.24, 1.3, (calm ? 0 : -tilt * .55) + wind, 2 - s, s); if (HOW[carry] === 'shines') { c.save(); c.globalAlpha = .22; c.fillStyle = '#fff6b0'; c.beginPath(); c.arc(x, y - 1.8, 1.7 + Math.sin(clock * 6) * .1, 0, 7); c.fill(); c.restore(); } }
  if (stun) for (let a = 0; a < 3; a++) { c.save(); c.translate(x + Math.cos(clock * 5 + a * 2.1) * .5, y - 1.75 + Math.sin(clock * 5 + a * 2.1) * .16); star(.14, BUTTER); c.restore(); }
  // Gust: which way it blows, before it does
  if (HOW[carry] === 'catches the wind') { const t = v[24] % 210; if (t > 105) { const s = (v[24] / 210 | 0) % 2 ? -1 : 1; c.strokeStyle = CHALK; c.lineWidth = .08; c.lineCap = 'round'; for (let i = 0; i < 4; i++) { const u = (clock * 2.2 + i * .25) % 1; c.globalAlpha = Math.sin(u * 3.1) * .9; c.beginPath(); c.moveTo(x + s * (u * 3 - 2), y - 2.2 + i * .6); c.lineTo(x + s * (u * 3 - 1.2), y - 2.2 + i * .6); c.stroke(); } c.globalAlpha = 1; } }
}
function padIcon(i) {
  c.lineJoin = c.lineCap = 'round'; c.strokeStyle = INK; c.lineWidth = .075; const A = (d, f) => { const q = new Path2D(d); if (f) { c.fillStyle = f; c.fill(q); } c.stroke(q); };
  if (i === 0) { A('M-.28 .1H.28V.34H-.28Z', '#a899b5'); A('M-.34 .1A.34 .13 0 1 1 .34 .1A.34 .13 0 1 1 -.34 .1Z', '#fff3d0'); A('M0 -.34V-.12M-.11 -.23H.11'); }
  else if (i === 1) { A('M-.36 .2C-.4 -.1 -.2 -.18 -.05 -.12C.1 0 .36 0 .36 .2Z', PINK); A('M-.44 -.22H-.24M-.48 -.05H-.4'); }
  else if (i === 2) { A('M-.2 .34V.02L-.32 -.1L-.22 -.2L-.12 -.1V-.32H0V-.12V-.34H.12V-.1V-.28H.24V.12L.16 .34Z', '#7dcf6f'); }
  else if (i === 3) { A('M-.14 .34C-.3 .1 -.24 -.34 0 -.34C.24 -.34 .22 0 .12 .14C.12 .3 0 .4 -.14 .34Z', '#7fd0e8'); A('M-.04 -.16H.04M-.06 0H.04M-.08 .16H0'); }
  else if (i === 9) { A('M-.3 -.1L-.15 -.32H.15L.3 -.1L.15 .12H-.15Z', '#b9cbd8'); A('M-.1 -.1A.1 .1 0 1 1 .1 -.1A.1 .1 0 1 1 -.1 -.1Z', INK); A('M-.09 .12V.38H.09V.12'); }
  else { A('M-.32 -.3L.24 .22M-.32 .22L.24 -.3', null); A('M.34 .3A.12 .12 0 1 1 .1 .3A.12 .12 0 1 1 .34 .3Z', '#fff'); A('M-.18 .3A.12 .12 0 1 1 -.42 .3A.12 .12 0 1 1 -.18 .3Z', '#fff'); }
}
function hint(px, py, carry) {
  const k = v[20]; if (!k || v[8] !== 0) return; const x = v[18], y = v[19], d = Math.hypot(x - px, y - py), b = calm ? 0 : Math.abs(Math.sin(clock * 4)) * .25, col = k === 4 ? PINK : k === 3 || k === 5 ? BUTTER : CHALK; if (k === 5) tip('full', 'Nothing there beats what you show. Save up for this.', 4);
  // Through the gate first, not through the hedge.
  let gx = x, gy = y; const yardOf = (a, b) => ORIG.findIndex(o => a >= o[0] && a < o[0] + 12 && b >= o[1] && b < o[1] + 13), from = yardOf(px, py), to = yardOf(x, y), gate = i => [ORIG[i][0] ? 16.6 : 12.4, ORIG[i][1] + 6.5];
  if (from >= 0 && from !== to) [gx, gy] = gate(from); else if ((py > HOME + .5) !== (y > HOME + .5)) [gx, gy] = [14.5, py > HOME + .5 ? HOME - .5 : HOME + 1.2]; else if (to >= 0 && from !== to) [gx, gy] = gate(to);
  if (k !== 4 && d < 9) { const t = y - (k === 3 || k === 5 ? .95 : k === 2 ? .6 : 1.75) - b; c.beginPath(); c.moveTo(x - .3, t - .5); c.lineTo(x + .3, t - .5); c.lineTo(x, t); c.closePath(); c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = .09; c.lineJoin = 'round'; c.stroke(); c.fill(); }
  if (d > 3.2) { const a = Math.atan2(gy - py, gx - px), r = 1.55 + b * .5; c.save(); c.translate(px + Math.cos(a) * r, py - .5 + Math.sin(a) * r); c.rotate(a); c.strokeStyle = INK; c.lineWidth = .32; c.lineCap = c.lineJoin = 'round'; for (let i = 0; i < 2; i++) { c.beginPath(); c.moveTo(-.18, -.24); c.lineTo(.1, 0); c.lineTo(-.18, .24); c.stroke(); c.strokeStyle = col; c.lineWidth = .16; } c.restore(); }
}
let shown = 0, bump = 0;
function hud(px, py, cx, cy, dt) {
  const m = ex.fg_money(), top = 14 + inset, big = Math.min(30, vw * .075); if (m > shown + 1 && Math.floor(m) !== Math.floor(shown)) bump = Math.min(1, bump + (m - shown) / (m + 10)); shown += (m - shown) * Math.min(1, dt * 9); if (Math.abs(m - shown) < .6) shown = m; bump = Math.max(0, bump - dt * 3);
  if (v[23] || m > 1) { const h = big * (1 + bump * .2); chalk(c, money(shown), 16, top, h, BUTTER, .17, 'left', INK); const inc = ex.fg_income(); chalk(c, '+' + (inc < 10 ? inc.toFixed(1) : money(inc)) + '/S', 17, top + big + 14, 13, CHALK, .2, 'left', INK);
    const q = v[31] % 10, seen = v[31] >= 10; if (q > 0 || seen) { c.fillStyle = 'rgba(59,29,69,.62)'; c.beginPath(); c.roundRect(12, top + big + 32, q > 0 && !seen ? 134 : 82, 27, 13); c.fill(); }
    if (q > 0 || seen) for (let i = 0; i < 4; i++) { c.save(); c.translate(26 + i * 19, top + big + 45); c.rotate(-.35); c.globalAlpha = 1; c.beginPath(); c.ellipse(0, 0, 5.4, 9, 0, 0, 7); c.fillStyle = seen ? '#a899b5' : i < q ? PINK : 'rgba(255,248,239,.55)'; c.strokeStyle = INK; c.lineWidth = 2.6; c.fill(); c.stroke(); c.restore(); } if (q > 0 && !seen) chalk(c, 'x' + (1 + .5 * q).toFixed(1), 101, top + big + 38, 15, CHALK, .2, 'left', INK);
    if (v[16] > 0) chalk(c, 'SUMMER ' + (v[16] + 1), vw / 2, top + 2, 13, CHALK, .2, 'center', INK); }
  // Visitors outside the picture
  for (const i of [0, 1, 2, 4, 6, 9]) { const o = g(i), md = v[o + 4]; if (md < 4 || md > 6) continue; const sx = (v[o] - cx) * S + vw / 2, sy = (v[o + 1] - cy) * S + vh / 2; if (sx > 10 && sx < vw - 10 && sy > 30 && sy < vh) continue; const ax = clamp(sx, 38, vw - 38), ay = clamp(sy, 110, vh - 60); c.save(); c.translate(ax, ay); c.rotate(Math.atan2(sy - ay, sx - ax)); c.fillStyle = md === 6 ? PINK : BUTTER; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(36, 0); c.lineTo(20, -13); c.lineTo(20, 13); c.closePath(); c.fill(); c.stroke(); c.rotate(-Math.atan2(sy - ay, sx - ax)); c.beginPath(); c.arc(0, 0, 25, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(0, 0, 23, 0, 7); c.clip(); c.translate(0, 44); c.scale(.58, .58); neighbour(c, i, { dx: 0, dy: .5, t: 0, move: true, shut: false, mad: false, clock: 0 }); c.restore(); }
  // The thumb
  if (stick) { const r = R(); c.lineWidth = 3; c.strokeStyle = 'rgba(255,248,239,.65)'; c.beginPath(); c.arc(stick.x, stick.y, r, 0, 7); c.stroke(); c.setLineDash([4, 6]); c.beginPath(); c.arc(stick.x, stick.y, r * .58, 0, 7); c.stroke(); c.setLineDash([]); if (learning()) { c.strokeStyle = '#7fd0e8'; c.lineWidth = 5; c.beginPath(); c.arc(stick.x, stick.y, r * .58, 0, 7); c.stroke(); chalk(c, 'TIPTOE', stick.x, stick.y - r - 24, 14, '#a5f0ff', .2, 'center', INK); } const d = Math.hypot(ix, iy) / 100; c.fillStyle = d <= .58 ? 'rgba(127,208,232,.85)' : 'rgba(255,95,150,.85)'; c.strokeStyle = INK; c.beginPath(); c.arc(stick.x + ix / 100 * r, stick.y + iy / 100 * r, 19, 0, 7); c.fill(); c.stroke(); }
  if (!moved) { // First seconds: the title, and what a thumb does
    const h = Math.min(vw / 9.2, 62), w = textWidth('FLAMINGO', h); chalk(c, 'FLAMINGO', vw / 2, vh * .13, h, CHALK, .19, 'center', INK); chalk(c, 'GRUDGE', vw / 2, vh * .13 + h * 1.4, h, PINK, .19, 'center', INK);
    const t = calm ? .5 : (clock * .55) % 1, y = vh * .86, x = vw / 2; c.strokeStyle = CHALK; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 34, 0, 7); c.stroke(); const u = Math.min(1, t * 1.6); c.save(); c.translate(x, y - u * 30); c.globalAlpha = t > .85 ? (1 - t) / .15 : 1; c.fillStyle = PINK; c.strokeStyle = INK; c.beginPath(); c.arc(0, 0, 17, 0, 7); c.fill(); c.stroke(); c.restore(); chalk(c, 'DRAG TO WALK', x, y + 46, 15, CHALK, .2, 'center', INK);
  }
}

// Defence buttons appear when you stand on a spot
let trayKey = '';
function tray() {
  const el = $('tray'); let at_ = -1; if (v[8] === 0 && v[4] < 0 && v[1] > HOME && v[30] > 0) for (let i = 0; i < v[28]; i++) { const [x, y] = spAt(i); if (Math.hypot(v[0] - x, v[1] - y) < .8 && (Math.hypot(ix, iy) < 30 || trayKey.startsWith(i + '|'))) at_ = i; }
  const m = ex.fg_money(), key = at_ < 0 ? '' : at_ + '|' + v[210 + at_ * 2] + '|' + [0, 1, 2, 3, 4].map(k => +(m >= cost(k))).join(''); if (key === trayKey) return; trayKey = key; el.hidden = at_ < 0; tray.open = at_ >= 0; $('say').classList.toggle('up', at_ >= 0); if (at_ < 0) return;
  tip('def', 'Something for the visitors. They pass here on the way in and out.'); el.textContent = '';
  for (let k = 0; k < 5; k++) { const b = document.createElement('button'), q = document.createElement('canvas'), t = document.createElement('span'), d = document.createElement('b'); b.type = 'button'; q.width = 112; q.height = 96; const o = q.getContext('2d'); o.translate(56, 84); o.scale(.82, .82); defence(o, k, true, 0, 1); d.textContent = v[210 + at_ * 2] === k ? 'Here' : money(cost(k)); t.textContent = DEF[k]; b.setAttribute('aria-label', `${DEF[k]}, costs ${cost(k)}`); b.disabled = v[210 + at_ * 2] === k || m < cost(k); b.append(q, t, d); b.onclick = () => build(k); el.append(b); }
}
function build(k) { const i = parseInt(trayKey); if (i >= 0 && ex.fg_build(i, k)) { events(); trayKey = '?'; const w = ['Everyone but Mrs Waters gets stuck: she wears wellies', 'Soaks everyone but the Professor: he brings an umbrella', 'Bonks everyone but the twins: they hop over', 'Fools everyone but Madam Chair', 'Chases everyone but Brian: he smells of dog'][k]; say(w, 3.4); } cv.focus({ preventScroll: true }); }

// Birds mind their own business until you run
function flock(dt) { for (const b of birds) { b.t += dt; const d = Math.hypot(v[0] - b.x, v[1] - b.y); if (!b.up) { b.z = 0; if (d < 1.9 && v[6] > 0) { b.up = 1; b.vx = (b.x - v[0]) * 2 + (Math.random() - .5) * 3; b.vy = -3 - Math.random() * 2; play.coo(); bit('feather', b.x, b.y, 2, 1, { up: 2, z: .4, life: 1, col: ['#c9d3ec'] }); b.gone = 0; } } else { b.gone += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += 4 * dt; if (b.gone > 16 && Math.hypot(v[0] - b.hx, v[1] - b.hy) > 12) { b.up = 0; b.x = b.hx; b.y = b.hy; b.z = 0; } } } }

// Sheets
function setPause(on) { if (yielded) return; $('pause').hidden = !on; paused = on; letGo(); trayKey = '?'; if (on) { $('tray').hidden = true; save(); album(); snd.sleep(); $('resume').focus(); } else { snd.wake(); last = 0; cv.focus({ preventScroll: true }); } $('wipe').textContent = 'Start over'; }
function album() { const el = $('album'), seen = v[23]; $('count').textContent = `${bitCount(seen)} of 24`; if (!el.children.length) for (let i = 0; i < 24; i++) { const q = document.createElement('canvas'); q.width = q.height = 96; q.setAttribute('role', 'img'); el.append(q); } for (let i = 0; i < 24; i++) { const q = el.children[i], o = q.getContext('2d'), has = seen >> i & 1; o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, 96, 96); drawOrnament(o, i, 48, 84, 68); if (!has) { o.globalCompositeOperation = 'source-in'; o.fillStyle = '#b8d397'; o.fillRect(0, 0, 96, 96); } q.setAttribute('aria-label', has ? NAMES[i] : 'Not shown yet'); q.title = has ? `${NAMES[i]}: ${HOW[i]}` : ''; } }
const bitCount = n => { let k = 0; for (; n > 0; n = Math.floor(n / 2)) k += n % 2; return k; };
const span = t => { const m = Math.floor(t / 3600), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };
function resultText() { const by = [...v.slice(232, 238)], w = by.indexOf(Math.max(...by)), n = v[226]; const nem = SHORT[w]; return `Flamingo Grudge${v[16] ? `, summer ${v[16] + 1}` : ''}: my garden won after ${span(v[224])}. ${bitCount(v[23])} of 24 ornaments shown, ${v[229]} neighbours shooed. ${n ? `Caught ${n} time${n === 1 ? '' : 's'}, mostly by ${nem}, and won anyway.` : 'Never caught once.'} ${URL_}`; }
function showWon() { if (!$('won').hidden) return; const s = resultText(); $('result').textContent = s.replace(' ' + URL_, '').replace(/^Flamingo Grudge[^:]*: my/, 'Your'); $('manual').hidden = true; $('copy').textContent = 'Copy result'; const o = $('rosette').getContext('2d'); o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, 360, 280); o.translate(180, 125); o.strokeStyle = INK; o.lineWidth = 6; o.lineJoin = 'round'; for (const s2 of [-1, 1]) { o.beginPath(); o.moveTo(s2 * 10, 60); o.lineTo(s2 * 70, 140); o.lineTo(s2 * 38, 134); o.lineTo(s2 * 20, 152); o.lineTo(0, 70); o.closePath(); o.fillStyle = PINK; o.fill(); o.stroke(); } o.beginPath(); for (let i = 0; i < 48; i++) { const a = i / 48 * 6.283, r = i % 2 ? 96 : 110; o.lineTo(Math.cos(a) * r, Math.sin(a) * r); } o.closePath(); o.fillStyle = PINK; o.fill(); o.stroke(); o.beginPath(); o.arc(0, 0, 76, 0, 7); o.fillStyle = CHALK; o.fill(); o.stroke(); drawOrnament(o, 1, 0, 58, 112); $('won').hidden = false; letGo(); $('copy').focus(); }
$('menu').onclick = () => setPause(true); $('resume').onclick = () => setPause(false);
$('sound').onclick = () => { sound = !sound; snd.setOn(sound); store.set('sound', sound ? '1' : '0'); labels(); }; $('motion').onclick = () => { calm = !calm; store.set('calm', calm ? '1' : '0'); labels(); };
const labels = () => { $('sound').textContent = sound ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', sound); $('motion').textContent = calm ? 'Less motion on' : 'Less motion off'; $('motion').setAttribute('aria-pressed', calm); };
$('wipe').onclick = e => { if (e.target.textContent === 'Start over') { e.target.textContent = 'Press again to erase everything'; return; } store.del('tips'); once.clear(); begin(true); save(); setPause(false); };
$('copy').onclick = async () => { const s = resultText(); try { await navigator.clipboard.writeText(s); $('copy').textContent = 'Copied'; } catch { const m = $('manual'); m.hidden = false; m.value = s; m.focus(); m.select(); $('copy').textContent = 'Copy it from the box'; } };
$('again').onclick = () => { ex.fg_next(); $('won').hidden = true; over = 0; pull(); p.set(v); cash = ex.fg_money(); clearSprites(); save(); say(`Summer ${v[16] + 1}. Everything has been repainted`, 3); cv.focus({ preventScroll: true }); snd.wake(); };
$('here').onclick = () => { yielded = false; $('other').hidden = true; store.set('tab', tab); begin(false); last = 0; setPause(false); };
addEventListener('storage', e => { if (e.key === KEY + 'tab' && e.newValue && e.newValue !== tab && !yielded) { yielded = true; letGo(); snd.sleep(); $('pause').hidden = true; $('won').hidden = true; $('other').hidden = false; $('here').focus(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); if (started && !busy()) setPause(true); snd.sleep(); } }); addEventListener('pagehide', save);

let inset = 0;
function size() { dpr = Math.min(2, devicePixelRatio || 1); vw = innerWidth; vh = innerHeight; if (!vw || !vh) return; cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); S = clamp(Math.max(Math.min(vw / 12, vh / 15), Math.min(vw, vh) / 17), 16, 64); inset = parseFloat(getComputedStyle($('menu')).top) - 10 || 0; if (ex) refreshMap(); }
addEventListener('resize', size); addEventListener('orientationchange', size);

let last = 0, acc = 0, saveT = 0;
function frame(now) {
  requestAnimationFrame(frame); if (!vw) size(); if (!last) last = now; let dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now; if (paused || yielded || document.hidden) return;
  clock += dt; acc += dt * 60;
  while (acc >= 1) { acc -= 1; readInput(); cash = ex.fg_money(); ex.fg_step(1); pull(); events(); }
  if (!moved && Math.hypot(v[0] - 14.5, v[1] - 54) > 3) moved = true;
  refreshMap(); flock(dt); draw(acc, dt); tray(); if (pop.p > 0) pop.p = Math.max(0, pop.p - dt * 2);
  if (sayT > 0 && (sayT -= dt) <= 0) { $('say').classList.remove('on'); if (next) { say(...next); next = null; } }
  lesson(); wish();
  const chased = v.subarray(32, 164).some((q, i) => i % 12 === 4 && (q === 1 || q === 2)), yard = v[1] < HOME && (v[0] < 12 || v[0] > 17); snd.music(v[8] === 1 ? 3 : v[8] === 2 ? 0 : chased ? 2 : yard ? 1 : 0);
  if ((saveT += dt) > 5) { saveT = 0; save(); } if (v[8] === 2 && over && clock - over > 2.6 && $('won').hidden) showWon();
}
(async () => {
  size(); labels();
  try { const r = await fetch('game.wasm'); if (!r.ok) throw 0; const { instance } = await WebAssembly.instantiate(await r.arrayBuffer(), {}); ex = instance.exports; } catch { $('fail').hidden = false; return; }
  ex.fg_new(1); geo = new Float32Array(mem(), ex.fg_geo(), 180).slice(); size(); store.set('tab', tab); begin(false); started = true; cash = shown = ex.fg_money(); if (document.hidden) setPause(true); cv.focus({ preventScroll: true }); requestAnimationFrame(frame);
})();
