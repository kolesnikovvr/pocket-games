import * as R from './rules.js';
import * as A from './art.js';
import * as snd from './sound.js';
import { KINDS, PLURAL, COLOURS, DOES, DAYS, WEATHER, HELPERS, DOUBLERS, FLAPPERS, icon, fmt, cap } from './text.js';

const $ = id => document.getElementById(id);
const canvas = $('yard'), c = canvas.getContext('2d'), panel = $('panel'), inside = $('inside');
const store = () => window.localStorage;
const save = R.readSave(store);
const OFF = 255, TWIN = 24, ODD = 3, LUCK = 31, RADIATOR = 19, DRAWER = 4, RUNNY = 8, BIG_BASKET = 21;
const slow = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => save.calm ?? slow.matches;

let fin = null; // the washing of a whole week leaving
let S, line = [], view = null, worths = [], sprites = [], box = {}, play = null;
let gone = [], flyers = [], bits = [], storm = 0, turn = 0, shake = 0, cursor = null, drag = null, note = '', helperShown = -1, shownScore = 0, wake = 1;

// ---- run -------------------------------------------------------------------
const run = () => save[save.now];
const me = `${Date.now()}.${Math.random()}`;
let elsewhere = false; // the game was opened in a newer tab
function keep() { if (!elsewhere && !R.isMine(store, me)) stepAside(); if (!elsewhere) R.writeSave(store, save); }
function stepAside() { elsewhere = true; open(''); }
function begin(which, seed, wind = 'fair') { save.now = which; save[which] = { seed, wind, log: [], over: false }; R.start(seed, wind); keep(); arrive(); }
function resume() { const r = run(); r.log = R.replay(r.seed, r.log, r.wind); arrive(); }
// The log keeps a copy: the line on the page goes on changing after the move.
function act(move) { const m = structuredClone(move), got = R.move(m); if (got !== null) { run().log.push(m); keep(); } return got; }

function arrive() {
  play = fin = drag = null; gone = []; flyers = []; helperShown = -1;
  if (panel.open) panel.close();
  S = R.state(); shownScore = S.score;
  freshLine(true);
  if (S.phase === 1) kitchen(); else if (S.phase > 1) ending();
}
function freshLine(all) {
  line = Array(S.pegs).fill(OFF); cursor = null; drag = null;
  sprites = S.hand.map((g, i) => (!all && sprites[i]) || { x: innerWidth + 60 + i * 30, y: box.basket ? box.basket.y : 500, size: 40, blow: .5, v: 0, wait: i * .035 });
  hud(); update();
  const f = S.day === 0 && !S.second && S.left === S.swaps;
  say(f ? 'Tap washing to hang it. The wind blows left to right.' : S.second ? `Second line. ${fmt(S.targets[S.day] - S.score)} still to go.` : `${DAYS[S.day]}: dry ${fmt(S.targets[S.day])} in two lines.`);
}
/** How often a helper counts, the copying neighbour included. */
function count(id) { let left = -1, n = 0; for (const h of S.helpers) { const is = h === TWIN ? left : h; if (is === id) n++; left = is; } return n; }
/** The line as it would be if the dragged garment were let go now. */
const shown = () => drag?.ghost ?? line;
/** Recounts everything that depends on what hangs where. */
function update() {
  S = R.state();
  while (line.length < S.pegs) line.push(OFF);
  line.length = S.pegs;
  worths = S.hand.map((_, i) => {
    const s = R.forecast([i]).steps, f = s.findIndex(x => x[0] === 3), before = s[f - 1][3];
    return { points: Math.round(s[f][2] / before), push: s[f][3] - before };
  });
  look();
}
function look() { const l = shown(); view = l.some(p => p !== OFF) ? R.forecast(l) : null; buttons(); wake = 1; }
const loose = () => S.hand.map((_, i) => i).filter(i => !line.includes(i));

// ---- words around the yard ---------------------------------------------------
function say(t) { note = t; $('note').textContent = t; }
function hud() {
  const [name, effect] = WEATHER[S.weather[S.day]];
  $('day').innerHTML = `<b>${DAYS[S.day]}, day ${S.day + 1} of 8</b><small>${effect ? `${name}: ${effect}` : `${R.WINDS[run().wind]}, ${name.toLowerCase()}`}</small>`;
  // An untouched random wash is the start screen: one tap picks the wind.
  const start = S.day === 0 && !run().log.length;
  $('sill').classList.toggle('winds', start);
  if (start) {
    $('sill').innerHTML = save.now === 'free'
      ? Object.entries(R.WINDS).map(([w, n]) => `<button type="button" data-wind="${w}" aria-pressed="${run().wind === w}"><b>${n}</b><small>last day ${w === 'gale' ? '50,000' : '14,000'}</small></button>`).join('')
      : `<p>${R.WINDS[run().wind]}${save.now === 'daily' ? ', the same for everyone today' : ', as shared'}</p>`;
    return;
  }
  $('sill').innerHTML = [0, 1, 2, 3, 4].map(i => i < S.helpers.length ? `<button type="button" data-i="${i}" aria-pressed="${helperShown === i}" aria-label="${HELPERS[S.helpers[i]][0]}. ${HELPERS[S.helpers[i]][1]}">${icon(S.helpers[i])}</button>` : '<i></i>').join('');
}
function buttons() {
  const need = S.targets[S.day] - S.score, enough = !!view && view.total >= need, b = $('blow');
  b.disabled = !view || !!play; b.classList.toggle('enough', enough);
  b.firstElementChild.innerHTML = view ? A.lettersSvg(fmt(view.total)) : A.lettersSvg('0');
  const luck = S.helpers.includes(LUCK) ? ' if no peg slips' : '';
  b.lastElementChild.textContent = !view ? 'Hang something first' : `Let it blow${luck}${enough ? ', enough today' : ''}`;
  b.setAttribute('aria-label', view ? `Let it blow for ${fmt(view.total)}${luck}, ${fmt(need)} needed` : 'Let it blow');
  $('swap').disabled = S.phase !== 0 || !S.left || !!play || !loose().length;
  $('swap').lastElementChild.textContent = S.left === 1 ? '1 swap left' : `${S.left} swaps left`;
}
$('sill').onclick = e => {
  const b = e.target.closest('button'); if (!b || play) return;
  if (b.dataset.wind) { snd.wake(); snd.clip(); save.wind = b.dataset.wind; begin('free', run().seed, save.wind); $('sill').querySelector(`[data-wind=${save.wind}]`)?.focus({ preventScroll: true }); return; }
  const i = +b.dataset.i;
  helperShown = helperShown === i ? -1 : i; hud();
  if (helperShown < 0) return say('');
  const [n, d] = HELPERS[S.helpers[i]];
  say(`${n}. ${d}`);
  // Order only matters to the neighbour who copies.
  if (S.helpers.includes(TWIN) && S.helpers.length > 1) for (const [d, mark, word] of [[-1, '\u2190', 'left'], [1, '\u2192', 'right']]) {
    if (!S.helpers[i + d] && S.helpers[i + d] !== 0) continue;
    const m = document.createElement('button'); m.type = 'button'; m.textContent = mark; m.setAttribute('aria-label', `Move ${n} ${word}`);
    m.onclick = () => { if (act(['shift', i, i + d])) { helperShown = i + d; S = R.state(); hud(); update(); $('sill').querySelector(`[data-i="${i + d}"]`).click(); $('sill').querySelector(`[data-i="${i + d}"]`).click(); } };
    $('note').append(m);
  }
};
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
function describe(i) {
  if (!save.dragged && line.filter(p => p !== OFF).length >= 2) return say('Drag washing along the line to change the order.');
  const [k, col] = S.hand[i], at = line.indexOf(i), before = at > 0 && line[at - 1] !== OFF ? S.hand[line[at - 1]] : null;
  const socks = 1 + 2 * count(DRAWER);
  const pushes = k === 0 ? `flaps ${times(socks)}, or ${times(socks + 1)} beside another sock.` : k === 4 && S.helpers.includes(RADIATOR) ? `then pushes the gust up by ${worths[i].push}.` : k === 1 || k === 3 ? `then pushes the gust up by ${worths[i].push}.` : DOES[k];
  say(before && before[1] === col && S.weather[S.day] !== 2 ? `Same colour as the one before: the gust goes up first.` : `${cap(COLOURS[col])} ${KINDS[k]}: worth ${worths[i].points}, ${pushes}`);
}

// ---- hanging -----------------------------------------------------------------
function hangOrDrop(i) {
  const at = line.indexOf(i);
  if (at >= 0) { line[at] = OFF; snd.clip(.7); }
  else {
    const free = line.indexOf(OFF);
    if (free < 0) return say('Every peg is taken. Tap washing on the line to take it down.');
    line[free] = i; snd.clip(1 + free * .08); sprites[i].v += 3;
  }
  update(); describe(i);
}
/** Where letting go at x, y would leave the line. Others make room while a peg is free. */
function aim(i, x, y) {
  const l = [...line], from = l.indexOf(i), b = box.scene, d = box.basket;
  if (from >= 0) l[from] = OFF;
  // The basket sits under the line, or beside it on a low wide screen.
  if (d.y > b.y + b.h / 2 ? y > b.y + b.h + 20 : x > d.x) return l;
  let to = 0; for (let k = 1; k < l.length; k++) if (Math.abs(pegX(k) - x) < Math.abs(pegX(to) - x)) to = k;
  if (l[to] !== OFF) {
    let free = from;
    if (free < 0) l.forEach((p, k) => { if (p === OFF && (free < 0 || Math.abs(k - to) < Math.abs(free - to))) free = k; });
    if (free >= 0) { l.splice(free, 1); l.splice(to, 0, OFF); }
  }
  l[to] = i;
  return l;
}
function hit(x, y) {
  for (let i = sprites.length - 1; i >= 0; i--) {
    const s = home(i), up = line.includes(i);
    if (up ? Math.abs(x - s.x) < s.pitch / 2 && y > s.y - 24 && y < s.y + s.size * 1.35 : x > s.cx && x < s.cx + s.cw && y > s.cy && y < s.cy + s.ch) return i;
  }
  return -1;
}
canvas.addEventListener('pointerdown', e => {
  snd.wake(); cursor = null; wake = 1;
  if (fin) { fin.t = 99; return; }
  if (play) { play.fast = true; return; }
  if (panel.open || S.phase !== 0) return;
  const i = hit(e.clientX, e.clientY);
  if (i < 0) return;
  drag = { i, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId };
  try { canvas.setPointerCapture(e.pointerId); } catch { /* old browser */ }
});
canvas.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) { canvas.style.cursor = !play && S && hit(e.clientX, e.clientY) >= 0 ? 'grab' : ''; return; }
  drag.x = e.clientX; drag.y = e.clientY; wake = 1;
  if (!drag.on && Math.hypot(drag.x - drag.x0, drag.y - drag.y0) > 9) { drag.on = true; describe(drag.i); if (!save.dragged) { save.dragged = true; keep(); } }
  if (drag.on) { const g = aim(drag.i, drag.x, drag.y); if (g.join() !== shown().join()) { drag.ghost = g; look(); } }
});
canvas.addEventListener('pointerup', e => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (d.on) { line = d.ghost ?? line; snd.clip(); update(); describe(d.i); } else hangOrDrop(d.i); });
canvas.addEventListener('pointercancel', () => { if (drag) { drag = null; update(); } });
// Without this Chrome may take a long drag for a fling and swallow the next tap.
canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
addEventListener('keydown', e => {
  if (e.key === 'Tab' || panel.open || !S || e.ctrlKey || e.metaKey || e.altKey) return;
  if (fin && (e.key === ' ' || e.key === 'Enter')) { fin.t = 99; return e.preventDefault(); }
  if (play) { if (e.key === ' ' || e.key === 'Enter') { play.fast = true; e.preventDefault(); } return; }
  if (S.phase !== 0) return;
  const n = '1234567890'.indexOf(e.key);
  if (n >= 0 && n < S.hand.length) { snd.wake(); return hangOrDrop(n); }
  if (e.key === 's') return $('swap').click();
  if (e.key === 'b') return $('blow').click();
  if (document.activeElement !== canvas && document.activeElement !== document.body) return;
  const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.key];
  if (d) {
    e.preventDefault(); snd.wake();
    const at = line.indexOf(cursor);
    if (e.shiftKey && at >= 0 && Math.abs(d) === 1 && line[at + d] !== undefined) { [line[at], line[at + d]] = [line[at + d], line[at]]; snd.clip(); update(); return describe(cursor); }
    const all = S.hand.length; cursor = cursor === null ? 0 : (cursor + d + all) % all; describe(cursor); $('live').textContent = note; wake = 1;
  } else if ((e.key === 'Enter' || e.key === ' ') && cursor !== null) { e.preventDefault(); snd.wake(); hangOrDrop(cursor); $('live').textContent = note; }
});

$('swap').onclick = () => {
  if (play || !S.left) return;
  snd.wake();
  const rest = loose();
  if (!act(['swap', line])) return;
  snd.shuffle();
  rest.forEach((i, k) => { gone.push({ ...sprites[i], g: S.hand[i], vx: -160 - k * 20, vy: 120, spin: -2, life: .5 }); sprites[i] = { x: innerWidth + 50 + k * 25, y: box.basket.y + 30, size: 40, blow: .6, v: 0, wait: k * .03 }; });
  update(); hud(); say(S.left ? 'Fresh washing. What hangs on the line stayed.' : 'That was the last swap for this line.');
};

// ---- the gust ----------------------------------------------------------------
$('blow').onclick = () => {
  if (play || !view || S.phase !== 0) return;
  if (drag) { drag = null; update(); if (!view) return; }
  snd.wake();
  const from = S.score, got = act(['blow', line]);
  if (!got) return;
  // The page keeps showing the line as it hung until the gust has passed.
  play = { steps: got.steps, i: -1, t: 0, wait: .25, gust: got.steps[0][3], gains: line.map(() => null), many: line.map(() => 0), at: null, from, flaps: 0, total: 0, passed: false, fast: false, next: R.state() };
  if (S.day === 7) { play.wait = .95; snd.roll(); }
  if (play.next.phase > 1) { run().over = true; keep(); }
  helperShown = -1; hud(); buttons(); say(S.day === 7 && (S.second || play.next.phase === 2) ? 'The last gust of the week.' : 'Tap to hurry the wind.');
};
function stepOn() {
  const p = play; p.i++;
  if (p.i >= p.steps.length) return endBlow();
  const [kind, peg, gain, gust, total, who] = p.steps[p.i], was = p.gust;
  const pace = Math.max(.085, .42 * .93 ** p.i) * (S.day === 7 ? 1.25 : 1);
  p.wait = kind === 0 ? .3 : kind === 3 ? pace : pace * .75;
  p.gust = gust; p.at = peg; p.total = total;
  for (let i = 0, w = who; w >= 1; i++, w = Math.floor(w / 2)) if (w % 2 >= 1) nudge(i);
  if (kind === 3) {
    const s = sprites[line[peg]];
    s.v += 5 + Math.min(6, Math.log10(gust + 1) * 2);
    p.many[peg]++; p.gains[peg] = (p.gains[peg] ?? 0) + gain; p.pop = 1; p.gain = gain;
    snd.flap(p.flaps++);
    if (!calm()) { shake = Math.min(9, 1 + Math.log10(gain + 1) * 1.1); suds(s.x, s.y + s.size * .6, Math.min(12, 3 + p.flaps / 2)); }
    const need = S.targets[S.day];
    if (!p.passed && p.from + total >= need) { p.passed = true; p.star = 1; snd.pass(); if (!calm()) suds(innerWidth / 2, box.tally.y + 30, 30); }
  } else if (gust > was) snd.push(p.i);
  if (gust !== was) p.swell = 1;
  snd.wind(Math.min(1, .15 + Math.log10(gust + 1) / 4));
  if (!calm()) [10, 40, 150, 600, 2500].forEach((v, k) => { if (was < v && gust >= v) fly(k, -60, box.scene.y + 20 + Math.random() * box.scene.h * .5); });
}
const fly = (k, x, y) => flyers.push({ k, x, y, s: [16, 26, 40, 60, 64][k], v: 330 + k * 40, spin: [5, 3, 2, 1.2, 1.6][k], t: 0 });
/** Helpers hop when they had a hand in it. The neighbour hops with the one it copies. */
function nudge(id) {
  S.helpers.forEach((h, i) => {
    let real = h; for (let k = i; real === TWIN && k > 0;) real = S.helpers[--k];
    if (real !== id) return;
    $('sill').children[i]?.animate?.(calm() ? [{ background: '#ffd42e' }, { background: '#ffd42e00' }] : [{ transform: 'none' }, { transform: 'translateY(-9px) rotate(-8deg) scale(1.15)' }, { transform: 'none' }], { duration: 240, easing: 'ease-out' });
  });
}
function endBlow() {
  const p = play;
  if (!p.done) {
    p.done = true; p.wait = p.fast ? .7 : 1.4; snd.wind(0);
    save.best = Math.max(save.best, p.total);
    if (p.next.phase === 2) save.wins++;
    keep();
    if (p.next.phase === 3) snd.fail();
    say(p.next.phase === 0 ? `${fmt(p.next.targets[p.next.day] - p.next.score)} still to dry.` : p.next.phase === 3 ? `${R.percent(p.next.score, S.targets[S.day])}% dry.` : p.next.picks === 3 ? 'Dry with one line.' : 'Dry.');
    $('live').textContent = `The line dried ${fmt(p.total)}. ${note}`;
    return;
  }
  line.forEach((h, k) => { if (h !== OFF) gone.push({ ...sprites[h], g: S.hand[h], vx: 420 + k * 30, vy: -90 - k * 20, spin: 3, life: 1 }); });
  const stay = loose().map(i => sprites[i]);
  play = null; S = p.next; shownScore = S.score;
  if (S.phase === 0) { sprites = stay; freshLine(false); }
  else { sprites = []; line = []; view = null; S.phase === 1 ? kitchen() : S.phase === 2 ? finale() : ending(); }
}
/** The week is dry: everything in the basket sails off, and so does the neighbourhood. */
function finale() {
  hud(); buttons(); say(''); snd.win();
  $('live').textContent = 'All dry. Eight days of washing.';
  fin = { t: 0, long: calm() ? 2 : 5.2 };
  if (calm()) return;
  S.basket.forEach((g, i) => gone.push({ g, x: -50 - i * 62, y: H * (.2 + .62 * ((i * 7 % 11) / 10)), size: 50 + i % 3 * 12, blow: .75, vx: 430 + i % 4 * 45, vy: 0, spin: .5 + i % 3 * .6, life: 9, sail: i }));
  for (let k = 0; k < 5; k++) fly(k, -150 - k * 330, H * (.18 + .13 * k));
}
function suds(x, y, n) { for (let i = 0; i < n && bits.length < 160; i++) { const a = Math.random() * 6.3, v = 40 + Math.random() * 190; bits.push({ x, y, vx: Math.cos(a) * v + 90, vy: Math.sin(a) * v - 60, r: 2 + Math.random() * 6, life: .5 + Math.random() * .5 }); } }

// ---- panels ------------------------------------------------------------------
function open(html) {
  inside.innerHTML = elsewhere ? `${title('Open elsewhere')}<p>This game is open in a newer tab. Your wash is safe there.</p><button type="button" class="go" id="here">Reload and play here</button>` : html;
  if (elsewhere) $('here').onclick = () => location.reload();
  if (!panel.open) panel.showModal(); inside.scrollTop = panel.scrollTop = 0; }
const title = t => `<h2 aria-label="${t}">${A.lettersSvg(t.toUpperCase())}</h2>`;
panel.addEventListener('cancel', e => { if (elsewhere || S.phase !== 0) e.preventDefault(); });
// Chrome closes a dialog on the second Esc or Back whatever the page says; the screen then comes back.
panel.addEventListener('close', () => { if (elsewhere) { if (!panel.open) open(''); } else if (S && !panel.open && !fin && S.phase !== 0) S.phase === 1 ? kitchen() : ending(); else wake = 1; });
const corner = () => { inside.insertAdjacentHTML('afterbegin', `<div class="corner"><button type="button" class="round sound"></button><button type="button" class="round" aria-label="Menu">${$('menu').innerHTML}</button></div>`); const [s, m] = inside.querySelectorAll('.corner button'); s.onclick = () => $('sound').click(); m.onclick = menu; soundIcon(); };
const offerText = ([k, a, b]) => k === 0 ? HELPERS[a] : [
  k === 1 ? [`Two more ${COLOURS[b]} ${PLURAL[a]}`, 'Go into the basket.'] :
  k === 2 ? [`Give away the ${PLURAL[a]}`, `All ${S.basket.filter(g => g[0] === a).length} leave the basket for good.`] :
  k === 3 ? [`Dye the ${PLURAL[a]} ${COLOURS[b]}`, 'All of them, for good.'] :
  k === 4 ? [`Mend the ${PLURAL[a]}`, 'Each is worth 8 more, for good.'] :
  k === 5 ? ['One more swap', 'On every line, for good.'] : ['A windier corner', 'The gust starts 2 stronger, for good.']][0];

function kitchen() {
  if (elsewhere) return open('');
  hud(); buttons(); say('');
  const next = S.day + 1, [wn, we] = WEATHER[S.weather[next]], chosen = new Map(), last = R.couldHave().got;
  const total = S.basket.length, tries = S.offers.map((_, i) => R.whatIf(i)), was = (tries.find(Boolean) ?? [last])[0];
  open(`${title(S.picks === 3 ? 'Take three' : 'Take two')}
    <p>${S.picks === 3 ? 'Dry with one line, so one extra. ' : ''}${DAYS[next]} needs ${fmt(S.targets[next])}${we ? `. ${wn}: ${we}.` : '.'}</p>
    <p class="last">Your last line made ${fmt(was)}. ${S.helpers.length > 4 ? 'With each, for the helper you miss least:' : 'With each of these:'}</p>
    ${S.offers.map((o, i) => { const [n, d] = offerText(o); return `<button type="button" class="offer" data-i="${i}" aria-pressed="false">${o[0] === 0 ? icon(o[1]) : '<canvas width="96" height="96"></canvas>'}<span><b>${n}</b>${d}</span><em></em></button>`; }).join('')}
    <div class="slots"${S.helpers.length ? '' : ' hidden'}>${[0, 1, 2, 3, 4].map(i => i < S.helpers.length ? `<button type="button" data-s="${i}" aria-pressed="false" aria-label="${HELPERS[S.helpers[i]][0]}">${icon(S.helpers[i])}</button>` : '<i></i>').join('')}</div>
    <p id="ask" aria-live="polite"></p>
    <button type="button" class="go"></button>
    <details><summary>In the basket: ${total}</summary><table><tr><td></td>${COLOURS.map(n => `<th scope="col">${n}</th>`).join('')}</tr>${KINDS.map((_, k) => `<tr><th scope="row">${cap(PLURAL[k])}</th>${COLOURS.map((_, q) => `<td>${S.basket.filter(g => g[0] === k && g[1] === q).length || '\u00b7'}</td>`).join('')}</tr>`).join('')}</table></details>`);
  inside.querySelectorAll('.offer canvas').forEach(cv => {
    const [k, a, b] = S.offers[+cv.parentNode.dataset.i], q = cv.getContext('2d');
    if (k === 1) { A.garment(q, a, b, 34, 12, 54, .15, 1); A.garment(q, a, b, 62, 24, 54, .15, 2); }
    if (k === 2) { q.globalAlpha = .35; A.garment(q, a, 0, 46, 12, 62); q.globalAlpha = 1; q.strokeStyle = '#e8323a'; q.lineWidth = 9; q.lineCap = 'round'; q.beginPath(); q.moveTo(18, 78); q.lineTo(78, 18); q.stroke(); }
    if (k === 3) A.garment(q, a, b, 48, 12, 66);
    if (k === 4) { A.garment(q, a, 0, 40, 10, 58); A.letters(q, '+8', 66, 58, 28, '#ffd42e'); }
    if (k === 5) { A.garment(q, 0, 1, 36, 10, 44); A.letters(q, '+1', 64, 56, 30, '#ffd42e'); }
    if (k === 6) { A.garment(q, 4, 3, 26, 14, 48, .9, 1); A.letters(q, '+2', 60, 58, 30, '#ffd42e'); }
  });
  corner();
  // What each offer alone would have done to the line just blown, hung the same way.
  const compare = () => inside.querySelectorAll('.offer').forEach((b, i) => {
    const [k, a] = S.offers[i], t = R.whatIf(i, chosen.get(i) ?? OFF), e = b.querySelector('em');
    e.className = t && t[1] > t[0] ? 'up' : t && t[1] < t[0] ? 'down' : '';
    e.innerHTML = t && t[1] !== t[0] ? `${A.lettersSvg(fmt(t[1]))}<i class="away">on your last line</i>` : t ? 'no change' : k === 5 || (k === 0 && a === BIG_BASKET) ? 'more choice' : 'later days';
  });
  const go = inside.querySelector('.go'), ask = $('ask'), slots = inside.querySelector('.slots');
  const helpersIn = () => [...chosen.keys()].filter(i => S.offers[i][0] === 0);
  const show = () => {
    const over = Math.max(0, S.helpers.length + helpersIn().length - 5), out = [...chosen.values()].filter(v => v !== null).length;
    inside.querySelectorAll('.offer').forEach((b, i) => { b.setAttribute('aria-pressed', chosen.has(i)); b.disabled = !chosen.has(i) && chosen.size >= S.picks; });
    slots.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', [...chosen.values()].includes(+b.dataset.s)));
    slots.classList.toggle('ask', over > out);
    if (over > out) ask.textContent = 'The sill holds five. Tap the helper that leaves.';
    else if (!ask.dataset.told) ask.textContent = '';
    delete ask.dataset.told;
    compare();
    go.disabled = over > out; go.classList.toggle('none', !chosen.size);
    go.textContent = chosen.size ? `Take ${chosen.size === 1 ? 'it' : 'them'} and start ${DAYS[next]}` : `Take nothing and start ${DAYS[next]}`;
    return over > out;
  };
  inside.querySelectorAll('.offer').forEach((b, i) => { b.onclick = () => { chosen.has(i) ? chosen.delete(i) : chosen.set(i, null); if (S.helpers.length + helpersIn().length <= 5) for (const k of chosen.keys()) chosen.set(k, null); snd.clip(); show(); }; });
  slots.querySelectorAll('button').forEach(b => { b.onclick = () => {
    const s = +b.dataset.s, had = [...chosen].find(([, v]) => v === s);
    if (had) chosen.set(had[0], null);
    else {
      const over = S.helpers.length + helpersIn().length - 5, out = [...chosen.values()].filter(v => v !== null).length;
      const open = helpersIn().find(i => chosen.get(i) === null);
      if (over > out && open !== undefined) chosen.set(open, s);
      else { ask.dataset.told = 1; ask.textContent = `${HELPERS[S.helpers[s]][0]}. ${HELPERS[S.helpers[s]][1]}`; }
    }
    show();
  }; });
  go.onclick = () => {
    // Free places on the sill fill first; the rest replace the helpers that leave.
    const order = [...chosen].sort((a, b) => (a[1] !== null) - (b[1] !== null));
    for (const [i, s] of order) act(['pick', i, s ?? OFF]);
    if (chosen.size) snd.take();
    act(['leave']); arrive();
  };
  show();
}

const page = () => location.origin === 'null' || location.protocol === 'file:' ? 'https://kolesnikovvr.github.io/pocket-games/combo/' : location.origin + location.pathname;
async function copy(text, b) {
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; }
  catch { const t = document.createElement('textarea'); t.value = text; t.readOnly = true; t.setAttribute('aria-label', 'Result to copy'); b.replaceWith(t); t.focus(); t.select(); }
}
const fresh = () => (Math.floor(Math.random() * 0xfffffff0) + 1) >>> 0;
/** One thing to try next time, from what this run left undone. */
function advice(could, saves) {
  if (saves) return 'Try more orders before you blow. Drag washing along the line and watch the number on the button.';
  if (could.left) return `You still had ${could.left === 1 ? 'a swap' : could.left + ' swaps'} on that line. Keep the best garments up and swap the rest.`;
  const real = S.helpers.filter(h => h !== TWIN);
  if (S.helpers.length < Math.min(5, S.day)) return 'Take more helpers in the kitchen. A full sill matters more than a perfect order.';
  if (!real.some(h => DOUBLERS.includes(h))) return 'Nothing on your sill multiplied the gust. Look for a helper that doubles it.';
  if (!real.some(h => FLAPPERS.includes(h))) return 'Nothing on your sill made washing flap more often. Extra flaps feed every other helper.';
  return 'Mend or dye the kind of garment your helpers like best, and give away one they ignore.';
}
function ending() {
  if (elsewhere) return open('');
  hud(); buttons(); say(''); run().over = true; keep();
  const won = S.phase === 2, dry = S.scores.length - (won ? 0 : 1), could = won ? null : R.couldHave(), today = R.dayNumber();
  const target = S.targets[S.day], better = could && could.total > could.got, saves = better && S.score - could.got + could.total >= target;
  open(`${title(won ? 'All dry' : `${R.percent(S.score, target)}% dry`)}
    <p>${won ? 'Eight days of washing, not one wet sock.' : `${DAYS[S.day]} made ${fmt(S.score)} of ${fmt(target)}.`}</p>
    <div class="week" role="img" aria-label="${dry} of 8 days dry">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<i class="${i < dry ? 'dry' : ''}"></i>`).join('')}</div>
    <p>Strongest gust \u00d7${fmt(S.gale)}. ${won ? R.LEFT : R.carried(S.gale)}<br>Best line ${fmt(S.best)}${save.best > S.best ? `, your record ${fmt(save.best)}` : ', your record'}.</p>
    ${better ? `<p>${saves ? 'This order would have dried the day' : 'A better order for your last line'}: ${fmt(could.total)} instead of ${fmt(could.got)}.</p><canvas id="order" width="680" height="150" role="img" aria-label="${could.line.map(g => COLOURS[g[1]] + ' ' + KINDS[g[0]]).join(', ')}"></canvas>` : ''}
    ${won ? '' : `<p class="try"><b>Next time</b> ${advice(could, saves)}</p>`}
    <button type="button" class="go" id="copy">Copy result</button>
    <button type="button" class="plain" id="again">Hang a new wash</button>
    ${save.now === 'daily' && S.seed === today ? '<p>The next daily wash comes at midnight.</p>' : '<button type="button" class="plain" id="daily">Today\'s wash</button>'}`);
  corner();
  if ($('order')) {
    const q = $('order').getContext('2d'), step = Math.min(112, 680 / could.line.length);
    q.strokeStyle = A.INK; q.lineWidth = 5; q.beginPath(); q.moveTo(0, 18); q.lineTo(680, 18); q.stroke();
    could.line.forEach(([k, col], i) => { const x = 340 + (i - (could.line.length - 1) / 2) * step; A.garment(q, k, col, x, 18, Math.min(100, step * .92), .08, i); A.peg(q, x, 18, 18); });
  }
  $('copy').onclick = e => copy(R.resultText(S, fmt, page(), run().wind), e.target);
  $('again').onclick = () => begin('free', fresh(), save.wind);
  if ($('daily')) $('daily').onclick = toDaily;
}
function toDaily() { const t = R.dayNumber(); putLate(t); save.now = 'daily'; if (save.daily?.seed === t) { keep(); resume(); } else begin('daily', t); }

/** Yesterday's unfinished daily moves aside and keeps its date. */
function putLate(today) { const d = save.daily; if (d && d.seed !== today && !d.over && d.log.length) { save.late = d; save.daily = null; return true; } return false; }
$('menu').onclick = menu;
function menu() {
  if (play || fin) return;
  snd.wake();
  const left = S.phase === 0;
  open(`${title('Gale force laundry')}
    <ul class="rules">
      <li>The wind runs along the line from left to right. Each garment flaps and scores its points times the gust.</li>
      <li>Shirts and sheets make the gust stronger, towels slow it. So the order matters.</li>
      <li>The same colour as the one before: gust +1. A sock beside a sock flaps twice.</li>
      <li>You get two lines a day. Manage with one and the kitchen gives you an extra.</li>
    </ul>
    <label class="tick"><input type="checkbox" id="calm"${calm() ? ' checked' : ''}> Less movement</label>
    <button type="button" class="go" id="back">${left ? 'Back to the line' : 'Back'}</button>
    <button type="button" class="plain" id="daily">Today's wash${save.now === 'daily' && S.seed === R.dayNumber() ? ' (this one)' : ''}</button>
    ${save.late && !save.late.over && save.now !== 'late' ? `<button type="button" class="plain" id="late">Finish the wash of ${R.dateOf(save.late.seed) ?? save.late.seed}</button>` : ''}
    ${save.free && !save.free.over && save.now !== 'free' ? '<button type="button" class="plain" id="mine">Your random wash</button>' : ''}
    <button type="button" class="plain" id="again">New random wash</button>
    <p class="fine">${save.best ? `Best line so far: ${fmt(save.best)}. ` : ''}Made by AI agents (Claude). Free software under AGPL-3.0. <a href="https://github.com/kolesnikovvr/pocket-games" target="_blank" rel="noopener">Source</a>. Nothing leaves your device.</p>`);
  $('calm').onchange = e => { save.calm = e.target.checked; keep(); };
  $('back').onclick = () => left ? panel.close() : S.phase === 1 ? kitchen() : ending();
  $('daily').onclick = toDaily;
  if ($('late')) $('late').onclick = () => { putLate(R.dayNumber()); save.now = 'late'; keep(); resume(); };
  if ($('mine')) $('mine').onclick = () => { save.now = 'free'; keep(); resume(); };
  $('again').onclick = e => { if (save.free && !save.free.over && save.free.log.length && !e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'This ends your random wash. Start a new one?'; return; } begin('free', fresh(), save.wind); };
}
function soundIcon() {
  for (const b of [$('sound'), ...inside.querySelectorAll('.sound')]) { b.setAttribute('aria-label', save.mute ? 'Turn sound on' : 'Turn sound off'); b.innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.500v5h4l5 4v-13l-5 4z"/><path d="${save.mute ? 'M17 9.500l5 5M22 9.500l-5 5' : 'M16.500 9q2 3 0 6M19.500 6.500q4 5.500 0 11'}"/></svg>`; }
}
$('sound').onclick = () => { save.mute = !save.mute; snd.mute(save.mute); keep(); soundIcon(); };

// ---- picture -----------------------------------------------------------------
let W = 0, H = 0;
function measure() {
  const d = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  canvas.width = W * d; canvas.height = H * d; c.setTransform(d, 0, 0, d, 0, 0);
  for (const k of ['tally', 'scene', 'basket']) { const r = $(k).getBoundingClientRect(); box[k] = { x: r.x, y: r.y, w: r.width, h: r.height }; }
  wake = 1;
  if (S) draw(0); // a resize empties the canvas
}
const pitch = () => Math.min(box.scene.w / line.length, 104);
const pegX = k => box.scene.x + box.scene.w / 2 + (k - (line.length - 1) / 2) * pitch();
const ropeY = x => box.scene.y + 40 + 9 * (1 - ((x - W / 2) / (W / 2)) ** 2);
/** Where a garment belongs now: its peg or its place in the basket. */
function home(i) {
  const at = shown().indexOf(i);
  if (at >= 0) { const x = pegX(at), p = pitch(); return { x, y: ropeY(x), size: Math.min(p * .98, (box.scene.h - 78) / A.TALL), pitch: p }; }
  const b = box.basket, n = S.hand.length, cols = Math.ceil(Math.max(n, 8) / 2), cw = b.w / cols, ch = b.h / 2;
  const cx = b.x + (i % cols) * cw, cy = b.y + Math.floor(i / cols) * ch, size = Math.min(cw * .6, (ch - 24) / A.TALL);
  return { x: cx + cw * .42, y: cy + 3, size, cx, cy, cw, ch };
}
const words = (t, x, y, px, most) => { c.font = `600 ${px}px "Trebuchet MS", "Gill Sans", "Gill Sans MT", "Fira Sans", Ubuntu, Roboto, sans-serif`; c.textAlign = 'center'; c.fillStyle = A.INK; c.fillText(t, x, y, most); };

/** Runny red shows on what it has dyed. */
function stained(i) {
  if (!count(RUNNY)) return false;
  const l = shown(), at = l.indexOf(i), red = l.findIndex(p => p !== OFF && S.hand[p][1] === 1);
  return red >= 0 && at > red && S.hand[i][1] !== 1;
}
function tag(i) {
  const k = S.hand[i][0], p = worths[i].push;
  if (k === 0 && count(ODD)) return 'alone: gust \u00d72';
  if (p > 0) return `gust +${p}`;
  return k === 0 ? `pair: ${2 + 2 * count(DRAWER)} flaps` : k === 4 ? 'gust \u22121' : '';
}

let last = 0, clock = 0, idle = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || !S) { last = now; return; }
  const busy = play || fin || drag || gone.length || bits.length || flyers.length || wake > 0;
  // At rest the washing only sways: a third of the frames will do.
  if (!busy && ++idle % 3) return;
  if (panel.open && !busy) { last = now; return; }
  const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt; wake = Math.max(0, wake - dt);
  if (play) { play.wait -= dt * (play.fast ? 4 : 1); if (play.wait <= 0) stepOn(); }
  draw(dt);
  if (fin && (fin.t += dt) > fin.long) { fin = null; gone = []; flyers = []; ending(); }
}
const finaleSize = () => ({ r: Math.min(W * .48, 260), y: H * .42, pop: calm() ? 1 : Math.min(1, fin.t * 3) * (1 + Math.max(0, .5 - fin.t) * .6) });
function draw(dt) {
  const quiet = calm(), gust = fin && !quiet ? 400 : play && !play.done ? play.gust : 1;
  storm += (Math.min(1, Math.log10(gust) / 3) - storm) * Math.min(1, dt * 4);
  if (!quiet) turn += dt * (.015 + storm * .5);
  shake = Math.max(0, shake - dt * 30);
  c.save();
  A.sky(c, W, H, W * .5, box.scene.y + box.scene.h * .45, turn, storm);
  if (shake) c.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);

  for (const f of flyers) { f.t += dt; f.x += f.v * dt; A.flyer(c, f.k, f.x, f.y + Math.sin(f.t * 4) * 16, f.s, f.t * f.spin); }
  flyers = flyers.filter(f => f.x < W + 90);

  // Score against the target.
  const b = box.tally, target = S.targets[S.day], want = play ? play.from + play.total : S.score;
  shownScore += (want - shownScore) * Math.min(1, dt * 14); if (Math.abs(want - shownScore) < Math.max(1, want * 2e-3)) shownScore = want;
  const score = fmt(Math.round(shownScore)), goal = fmt(target);
  if (play?.star) { play.star = Math.max(0, play.star - dt * .8); if (!quiet) A.burst(c, b.x + b.w * .28, b.y + 22, 60 + play.star * 50, 14, clock, '#ffd42e', A.INK); }
  A.letters(c, score, b.x + 4, b.y + 3, 32, want >= target ? '#ffd42e' : '#fff', A.INK, 0, b.w * .62);
  A.letters(c, goal, b.x + b.w - 2, b.y + 12, 20, '#fff', A.INK, 1, b.w * .3);
  c.fillStyle = '#06323a'; c.beginPath(); c.roundRect(b.x, b.y + 42, b.w, 7, 4); c.fill();
  const part = Math.min(1, shownScore / target);
  if (part > 0) { c.fillStyle = part >= 1 ? '#ffd42e' : '#fff'; c.beginPath(); c.roundRect(b.x + 1.5, b.y + 43.5, Math.max(4, (b.w - 3) * part), 4, 2); c.fill(); }
  // What the hanging line would add.
  if (view && !play && part < 1) { const e = Math.min(1, (S.score + view.total) / target); c.fillStyle = '#ffd42e'; c.beginPath(); c.roundRect(b.x + 1.5 + (b.w - 3) * part, b.y + 43.5, (b.w - 3) * (e - part), 4, 2); c.fill(); }

  if (line.length) {
    c.strokeStyle = A.INK; c.lineWidth = 3; c.beginPath();
    for (let x = 0; x <= W; x += 12) c.lineTo(x, ropeY(x)); c.stroke();
    // Gust before every garment, and what it brings: from the forecast, or as it happens.
    const start = [], sum = [], many = play ? play.many : [];
    if (view && !play) view.steps.forEach((s, i) => { if (s[0] === 3) { start[s[1]] ??= view.steps[i - 1][3]; sum[s[1]] = (sum[s[1]] ?? 0) + s[2]; many[s[1]] = (many[s[1]] ?? 0) + 1; } });
    const size = Math.min(pitch() * .98, (box.scene.h - 78) / A.TALL);
    shown().forEach((h, k) => {
      const x = pegX(k), y = ropeY(x);
      if (drag?.on && drag.i === h) { c.fillStyle = '#ffffff80'; c.strokeStyle = A.INK; c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath(); c.roundRect(x - pitch() * .46, y - 4, pitch() * .92, size * A.TALL + 8, 10); c.fill(); c.stroke(); c.setLineDash([]); }
      if (h === OFF) { c.globalAlpha = .55; A.peg(c, x, y, 13); c.globalAlpha = 1; return; }
      if (start[k]) A.letters(c, '\u00d7' + fmt(start[k]), x, y - 33, 16, '#fff', A.INK, .5, pitch() * .8);
      const v = play ? play.gains[k] : sum[k];
      if (v != null) A.letters(c, fmt(v), x, y + size * A.TALL + 14, 17, '#ffd42e', A.INK, .5, pitch() * .86);
      if (many[k] > 1) words(`${many[k]} flaps`, x, y + size * A.TALL + 46, 12.5, pitch() - 4);
    });
  }
  const gale = play && !play.done ? .18 + storm * .55 : 0;
  const one = i => {
    const s = sprites[i], h = home(i), up = shown().includes(i), dragged = drag?.on && drag.i === i;
    if (s.wait > 0) { s.wait -= dt; return; }
    const tx = dragged ? drag.x : h.x, ty = dragged ? drag.y - h.size * .4 : h.y, f = Math.min(1, dt * (dragged ? 30 : 15));
    const vx = tx - s.x;
    s.x += vx * f; s.y += (ty - s.y) * f; s.size += (h.size - s.size) * f;
    const rest = up ? gale : 0;
    s.v += ((rest - s.blow) * 90 - s.v * 9) * dt; s.blow += s.v * dt + (quiet ? 0 : vx * dt * -.02);
    s.blow = Math.max(-.5, Math.min(1.25, s.blow));
    if (cursor === i && document.activeElement !== $('blow')) { c.fillStyle = '#ffffff99'; c.beginPath(); c.roundRect(s.x - s.size * .6, s.y - 8, s.size * 1.2, s.size * 1.35 + 8, 12); c.fill(); }
    A.garment(c, S.hand[i][0], S.hand[i][1], s.x, s.y, s.size, s.blow + (quiet || !up ? 0 : Math.sin(clock * 1.6 + s.x * .02) * .03), quiet ? 0 : clock * (up ? 3 + storm * 14 : 1.2) + i, 0, stained(i));
    if (up && !dragged) { for (const o of S.hand[i][0] === 3 ? [-.36, .36] : [0]) A.peg(c, s.x + o * s.size, s.y, 13); }
    else if (!dragged && Math.abs(vx) < 40) {
      A.letters(c, fmt(worths[i].points), h.cx + h.cw * .84, h.cy + 8, 19, '#fff', A.INK, .5, h.cw * .34);
      words(tag(i), h.cx + h.cw / 2, h.cy + h.ch - 6, 12.5, h.cw - 4);
    }
  };
  if (sprites.length === S.hand.length) { sprites.forEach((_, i) => { if (!(drag?.on && drag.i === i)) one(i); }); if (drag?.on) one(drag.i); }

  if (fin && !quiet) { const { r, y, pop } = finaleSize(); A.burst(c, W / 2, y, r * pop * (1 + Math.sin(clock * 7) * .03), 20, clock * .4, '#ffd42e', A.INK); }
  for (const g of gone) { g.life -= dt; if (g.sail !== undefined) g.vy = Math.sin(clock * 3 + g.sail) * 90; else g.vx += 500 * dt * Math.sign(g.vx); g.x += g.vx * dt; g.y += g.vy * dt; g.a = (g.a ?? 0) + g.spin * dt; c.globalAlpha = Math.max(0, Math.min(1, g.life * 3)); A.garment(c, g.g[0], g.g[1], g.x, g.y, g.size, g.blow, clock * 9, quiet ? 0 : g.a); }
  c.globalAlpha = 1; gone = gone.filter(g => g.life > 0 && g.x < W + 120);
  c.lineWidth = 1.5; c.strokeStyle = A.INK; c.fillStyle = '#fff';
  for (const p of bits) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; c.globalAlpha = Math.max(0, Math.min(1, p.life * 3)); c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); c.stroke(); }
  c.globalAlpha = 1; bits = bits.filter(p => p.life > 0);

  if (play && play.i >= 0) {
    const s = box.scene, low = s.y + s.h;
    play.pop = Math.max(0, (play.pop ?? 0) - dt * 5); play.swell = Math.max(0, (play.swell ?? 0) - dt * 4);
    if (play.done) {
      const r = Math.min(W * .47, s.h * .68, 215);
      if (!quiet) A.burst(c, W / 2, s.y + s.h * .55, r, 18, clock * .3, '#e8323a', A.INK);
      A.letters(c, '+' + fmt(play.total), W / 2, s.y + s.h * .55 - 27, 54, '#fff', A.INK, .5, r * 1.5);
    } else {
      const x = Math.max(60, Math.min(W - 60, pegX(play.at))), z = 22 + Math.min(12, Math.log10(play.gust) * 5) + (quiet ? 0 : play.swell * 6);
      A.letters(c, '\u00d7' + fmt(play.gust), x, s.y + 33 - z, z, '#fff', A.INK, .5, W * .5);
      if (play.gain) A.letters(c, '+' + fmt(play.gain), W / 2, low - 36 - (quiet ? 0 : play.pop * 6), 30 + (quiet ? 0 : play.pop * 7), '#ffd42e', A.INK, .5, W * .8);
    }
  }
  if (fin) {
    const { r, y, pop } = finaleSize();
    A.letters(c, 'ALL DRY', W / 2, y - 62 * pop, 62 * pop, '#fff', A.INK, .5, r * 1.55);
    A.letters(c, '\u00d7' + fmt(S.gale), W / 2, y + 16, 40, '#e8323a', '#fff', .5, r * 1.3);
    words('strongest gust', W / 2, y + 76, 15, r);
  }
  c.restore();
}

// ---- start -------------------------------------------------------------------
/** A shared wash has its own place in the save, and the address forgets it once it is open. */
function openLink() {
  const wash = R.washFrom(location.hash);
  if (!wash) return false;
  const { seed, wind } = wash;
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* sandboxed frame */ }
  if (seed === R.dayNumber() && wind === 'fair') toDaily();
  else if (save.link?.seed === seed && save.link.wind === wind) { save.now = 'link'; resume(); }
  else begin('link', seed, wind);
  return true;
}
addEventListener('storage', e => { if (e.key === R.TAB && !elsewhere && !R.isMine(store, me)) stepAside(); });
addEventListener('hashchange', () => { if (S) openLink(); });
addEventListener('resize', measure);
document.addEventListener('visibilitychange', () => snd.rest(document.hidden));
soundIcon(); if (save.mute) snd.mute(true);
try {
  const res = await fetch('gale.wasm');
  await R.load(await res.arrayBuffer());
  measure();
  const today = R.dayNumber();
  R.signIn(store, me);
  if (openLink()) { /* a shared wash */ }
  else if (save.now === 'daily' && putLate(today)) { save.now = 'late'; keep(); resume(); }
  else if (save.now !== 'daily' && run()) resume();
  else if (save.daily?.seed === today) { save.now = 'daily'; resume(); }
  else begin('daily', today);
  measure();
  requestAnimationFrame(frame);
} catch (e) {
  $('note').textContent = 'The game could not load. Reload the page to try again.';
  console.error(e);
}
