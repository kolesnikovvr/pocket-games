import { host } from './host.js';
import { sound } from './sound.js';
import { load, save, merge } from './store.js';
import { inspector, inspectorBody, creatureEyes, lettering, EYES, PLUM } from './art.js';

const $ = (id) => document.getElementById(id);
const URL_ = 'https://kolesnikovvr.github.io/pocket-games/hide/';
const NAMES = ['Miss Tint', 'Mr Plumb', 'Dame Selvage', 'All three'];
const SEES = ['Blurry eyes. Right colours in the right areas, details can wait.', 'Lines and shapes. He forgives a wrong shade.', 'Only your edge. Your middle can wait.', 'Colour, pattern and edge alike.'];
const ROOMS = [
  ['The hallway', ''], ['Wide stripes', 'The stripes go on behind me.'], ['Ribbon', 'The ruler draws straight lines.'], ['Spots', 'One tap, one dot.'],
  ['Bathroom', 'Mind the gaps between tiles.'], ['Floorboards', 'I fit a plank lying down.'], ['Diamonds', 'The ruler works at any angle.'], ['Lamplight', 'Light comes in rings.'],
  ['The library', 'Posters are a quick job.'], ['Brick', 'Dunk first, then mortar lines.'], ['Fish scales', 'Half dots, row by row.'], ['Tartan', 'Colours change where bands cross.'],
  ['Zigzag', 'Three colours, one rhythm.'], ['Afternoon', 'Sun changes both stripes.'], ['Daisies', 'The fuse will blow. Look first.'], ['The quilt', 'All equally bright. Trust the hue.'],
  ['Climbing leaves', 'Leaves at the edge must meet the wall.'], ['Landscapes', 'Half in a frame, half out? Brave.'], ['Arches', 'She is at the door. Stay there!'], ['The pantry', 'Pick what you can pass for.'],
  ['Terrazzo', 'Chips of the right size will do.'], ['Pinboard', 'The fuse again. Pick colours early.'], ['Stained glass', 'Lead lines last.'], ['The gallery', 'Everyone has come to look.'],
];
const TIPS = [
  ['Your colours are off. Pick again where the heat is.', 'The pattern stops at you. Carry its lines straight through.', 'Your outline shows. Match whatever touches your edge.'],
  ['Colours were a little off.', 'A few shapes sat in the wrong place.', 'Mostly your edges gave it away.'],
];
const store = load();
/** another tab may have got further meanwhile */
const keep = () => { merge(store, load()); save(store); };
addEventListener('storage', () => { merge(store, load()); if (phase === 'title') labels(); });
let W; // wasm exports
const stage = $('stage'), view = $('view'), ctx = view.getContext('2d');
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let wallC = mk(720, 900), skinC, edgeC, heatC, BW, BH;
let phase = 'title', id = 18, info = {}, daily = false, day = 0;
let vw = 0, vh = 0, dpr = 1, wide = false, dirty = true, paused = false;
const cam = { x: 400, y: 225, z: 1 }, aim = { x: 400, y: 225, z: 1 };
let color = 0, radius = 8, ruler = false, pots = [], left = 0, started = false, dark = 0, shown = 1;
let act = null, cursor = null, eyesOpen = 1, look = [0, 0], squash = 0, bits = [], fails = 0, tries = 0, step = 0;
let level = 0, extra = 0, warned = 0, touchy = false, told = false, poster = false;
let scan = null, last = null, clock = 0, picks = 0;
const calmQ = matchMedia('(prefers-reduced-motion:reduce)');
const calm = () => (store.calm === null ? calmQ.matches : store.calm);
const css = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const light = (c) => ((c >> 16 & 255) * 0.3 + (c >> 8 & 255) * 0.59 + (c & 255) * 0.11) / 255;

function today() { const d = new Date(); return Math.max(1, Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 24)) / 864e5) + 1); }
function readInfo() {
  const f = (k) => W.info(k);
  info = { time: f(0), pass: f(1), eyes: f(2), flags: f(3), x: f(4), y: f(5), pose: f(6), l: f(7), t: f(8), r: f(9), b: f(10), here: f(11), eased: 0 };
  // each failure brings more time and a milder look, never on the daily wall
  if (level && !daily) { info.eased = Math.min(level, 3); info.pass = Math.max(f(12), info.pass - 0.04 * info.eased); info.time = Math.round(info.time * (1 + 0.2 * info.eased)); info.here = Math.round(info.here * (1 + 0.2 * info.eased)); }
  poster = info.here < info.time;
}
function drawWall() {
  const w = wide ? 2200 : 720; if (wallC.width !== w) wallC = mk(w, 900);
  wallC.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(W.memory.buffer, W.wall_ptr(), w * 1800 * 2), w, 900), 0, 0); dirty = true;
}
let stale = false; // strokes arrive faster than frames
function drawSkin(outline) {
  if (!outline) { stale = dirty = true; return; }
  upload();
  const e = edgeC.getContext('2d'); e.globalCompositeOperation = 'source-over'; e.clearRect(0, 0, BW * 2, BH * 2);
  for (let i = 0; i < 16; i++) e.drawImage(skinC, Math.cos(i * 0.3927) * 2.6, Math.sin(i * 0.3927) * 2.6);
  e.globalCompositeOperation = 'source-in'; e.fillStyle = '#fff'; e.fillRect(0, 0, BW * 2, BH * 2);
  e.globalCompositeOperation = 'destination-out'; e.drawImage(skinC, 0, 0);
}
function upload() {
  stale = false; const n = BW * BH * 16;
  skinC.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(W.memory.buffer, W.skin_ptr(), n), BW * 2, BH * 2), 0, 0); dirty = true;
}
function setPhase(p) { phase = p; document.body.dataset.phase = p; act = null; $('tray').inert = p === 'title' || p === 'result'; dirty = true; aimCam(); }
function resize() {
  vw = stage.clientWidth; vh = stage.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
  if (!vw || !vh) return;
  view.width = Math.round(vw * dpr); view.height = Math.round(vh * dpr);
  const w = vw / ((vh - 26) / 450) > 361;
  if (W && w !== wide) { wide = w; W.view(+w); drawWall(); }
  aimCam(); Object.assign(cam, aim); dirty = true;
}
function aimCam() {
  const full = wide ? Math.max((vh - 26) / 450, vw / 1100) : vw / 360;
  let z = full, x = 400, y = vh / 2 / full;
  if (phase === 'paint' || phase === 'result') {
    let w = vw, h = vh, dx = 0, dy = 0;
    if (phase === 'result') {
      const r = $('result'); // measured without its entrance
      if (r.offsetHeight >= vh) { w = innerWidth - r.offsetWidth; dx = (vw - w) / 2; } else { h = Math.max(120, innerHeight - r.offsetHeight); dy = (vh - h) / 2; }
    }
    const top = phase === 'paint' && w < 600 ? 62 : 10; h -= top; dy -= top / 2;
    z = Math.max(phase === 'paint' ? full : 0.5, Math.min(w / (info.r - info.l + 62), h / (info.b - info.t + 30), 4.2));
    x = info.x + (info.l + info.r) / 2 + dx / z; y = info.y + (info.t + info.b) / 2 + dy / z;
  }
  // never look past the end of the wall if there is wall enough
  if (phase !== 'title') { const [a, b] = wide ? [-150, 950] : [220, 580], m = vw / 2 / z; if (b - a > 2 * m) x = clamp(x, a + m, b - m); }
  Object.assign(aim, { x, y, z });
}

// ---------- rooms ----------
function open(i, isDaily) {
  if (isDaily || daily || i !== id) level = 0; // failures count for one room only
  daily = !!isDaily; id = i; $('result').hidden = false; $('rooms').hidden = true;
  if (isDaily) { day = today(); if (!store.day || store.day.n !== day) { store.day = { n: day, best: 0, tries: 0, grid: '' }; keep(); } }
  W.open(isDaily ? 1000 + day : i, +wide); readInfo(); drawWall(); drawSkin(true);
  pots = []; dark = 0; shown = 1; started = false; left = info.here; told = false; bits = []; last = null; picks = 0; step = i === 0 && !isDaily ? 1 : 0;
  color = 0; ruler = false; radius = 8; scan = null; cursor = null; eyesOpen = 1; fall = null;
  $('bRuler').setAttribute('aria-pressed', 'false'); drawPots(); drawTools(); face();
  $('roomName').textContent = isDaily ? `Wall no. ${day}` : `${i + 1}. ${ROOMS[i][0]}`;
  document.body.classList.remove('late', 'quiet');
  host.start();
  if (step) { setPhase('paint'); say('Touch the wall to pick up its colour.'); } else {
    setPhase('place'); drawPoses();
    $('roomName').textContent = info.eased ? 'You get more time' : NAMES[info.eyes];
    say(info.eased ? `${info.time} s now, and ${Math.round(info.pass * 100)}% is enough.` : SEES[info.eyes]);
    $('bStick').textContent = info.flags & 1 ? 'Paint' : 'Paint here';
    if (info.eyes < 3) sound.hum(info.eyes, true);
  }
}
const say = (t) => { $('hint').textContent = t; document.body.classList.remove('quiet'); };
function face(m = 1) { const c = $('face').getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 112, 112); c.translate(56, 62); c.scale(0.86, 0.86); inspector(c, info.eyes % 3, m, 0, 0.3); }
function drawPoses() {
  const box = $('poses'); box.textContent = '';
  for (let p = 0; p < 4; p++) {
    const b = document.createElement('button'), c = mk(BW, BH); b.setAttribute('aria-label', ['Stand', 'Loaf', 'Star', 'Stretch'][p]);
    W.pose(p); const s = mk(BW * 2, BH * 2);
    s.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(W.memory.buffer, W.skin_ptr(), BW * BH * 16).slice(), BW * 2, BH * 2), 0, 0);
    const g = c.getContext('2d'); g.drawImage(s, 0, 0, BW, BH); g.globalCompositeOperation = 'source-in'; g.fillStyle = PLUM; g.fillRect(0, 0, BW, BH); g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#fff'; for (const q of [-1, 1]) { g.beginPath(); g.arc(80 + EYES[p][0] + q * EYES[p][2], 92 + EYES[p][1], 7, 0, 7); g.fill(); }
    b.append(c); b.onclick = () => { sound.tap(); pose(p); }; box.append(b);
  }
  pose(info.pose, true);
}
function pose(p, quiet) {
  const { x, y } = info; W.pose(p); W.place(x, y); readInfo(); drawSkin(true); if (!quiet) squash = 1;
  [...$('poses').children].forEach((b, i) => b.setAttribute('aria-pressed', i === p));
}
function stick() {
  if (paused || phase !== 'place') return; sound.puff(500, 0.2, 0.6); squash = 1; setPhase('paint');
  $('roomName').textContent = daily ? `Wall no. ${day}` : `${id + 1}. ${ROOMS[id][0]}`; left = info.here;
  say(daily ? 'Your clock starts when you touch.' : ROOMS[id][1] || 'Your clock starts when you touch.');
}
function drawPots(fresh) {
  const box = $('pots'); box.textContent = '';
  for (let i = 0; i < 7; i++) {
    const c = pots[i];
    if (c === undefined) { const s = document.createElement('span'); s.className = 'none'; box.append(s); continue; }
    const b = document.createElement('button'); b.style.background = css(c); b.setAttribute('aria-label', 'Colour ' + (i + 1));
    if (picks && c === color) b.className = 'sel' + (fresh === c ? ' new' : '');
    b.onclick = () => { color = c; sound.pick(light(c)); drawPots(); drawTools(); }; box.append(b);
  }
}
function drawTools() {
  document.querySelectorAll('[data-r]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.r === radius));
  $('tools').style.setProperty('--brush', picks ? css(color) : '#fff'); $('bDunk').disabled = !picks; $('bDunk').style.color = '';
}

// ---------- painting: touch the wall to pick, touch yourself to paint ----------
const unit = (e) => { const r = view.getBoundingClientRect(); return [(e.clientX - r.left - vw / 2) / cam.z + cam.x, (e.clientY - r.top - vh / 2) / cam.z + cam.y]; };
function begin(p) {
  if (phase === 'place') {
    if (info.flags & 1) { squash = 0.6; return; }
    const inside = W.on_body(p[0], p[1]); act = { k: 'move', dx: inside ? info.x - p[0] : 0, dy: inside ? info.y - p[1] : 0 }; move(p); sound.tap();
  } else if (phase === 'paint') {
    if (!started) { started = true; document.body.classList.toggle('quiet', !step); }
    if (picks && W.on_body(p[0], p[1])) startStroke(p);
    else if (!W.on_body(p[0], p[1])) { act = { k: 'pick', p, p0: p }; pick(p); }
    else { squash = 0.8; say('First pick a colour off the wall.'); told = true; }
  } else if (phase === 'scan' && scan) scan.fast = 3.2;
}
function startStroke(p) {
  W.save(); act = { k: 'draw', p, a: p, v: 0, t: performance.now(), n: 0 }; if (!ruler) dab(p, p); sound.tap();
}
function dab(a, b) {
  const n = W.seg(a[0], a[1], b[0], b[1], radius, color, 0); act.n += n; drawSkin();
  if (n && !calm() && Math.random() < 0.35) bits.push({ x: b[0], y: b[1], vx: (Math.random() - 0.5) * 50, vy: -30 - Math.random() * 40, r: 0.8 + Math.random() * radius * 0.14, c: css(color), t: 0.5 });
}
/** where a drag from the wall first meets the creature */
function meets(a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
  for (let i = 1; i <= n; i++) { const q = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; if (W.on_body(q[0], q[1])) return q; }
  return null;
}
function pick(p) {
  if (shown < 0.5) { act.c = null; return; }
  const c = W.pick(p[0], p[1]) >>> 0; if (act.c !== c) { act.c = c; sound.pick(light(c)); }
  act.p = p; dirty = true;
}
function move(p) {
  cursor = p; look = [clamp((p[0] - info.x) / 60, -1, 1), clamp((p[1] - info.y + 35) / 60, -1, 1)]; dirty = true;
  if (!act) return;
  if (act.k === 'move') { document.body.classList.add('quiet'); shift(p[0] + act.dx, p[1] + act.dy); } else if (act.k === 'pick') {
    const hit = meets(act.p, p);
    if (!hit) { pick(p); return; }
    // the hand has come in from the wall: paint. With no colour yet, carry in the one it touched last
    if (!picks) { if (act.c === null || act.c === undefined) return; hold(act.c); }
    startStroke(act.p0); move(hit); move(p);
  } else if (act.k === 'draw') {
    const now = performance.now(), d = Math.hypot(p[0] - act.p[0], p[1] - act.p[1]);
    act.v = act.v * 0.6 + 0.4 * d * cam.z / Math.max(0.004, (now - act.t) / 1000); act.t = now;
    if (ruler) { act.b = snap(act.a, p); W.rewind(); act.n = W.seg(act.a[0], act.a[1], act.b[0], act.b[1], radius, color, 1); drawSkin(); } else dab(act.p, p);
    act.p = p; sound.brush(act.v, radius);
  }
}
function shift(x, y) {
  W.place(x, y); info.x = W.info(4); info.y = W.info(5);
  const t = Math.round(W.info(11) * (1 + 0.2 * info.eased)), was = poster; info.here = t; poster = t < info.time; if (poster !== was) sound.tone(poster ? 700 : 480, 0.08, 0.15, 'triangle');
}
function snap(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 3) return b;
  if (Math.abs(dy) < l * 0.12) return [b[0], a[1]]; if (Math.abs(dx) < l * 0.12) return [a[0], b[1]]; return b;
}
function end() {
  if (!act) return; const a = act; act = null; dirty = true; sound.brush(0, radius);
  if (a.k === 'draw') {
    if (ruler && !a.b) { a.n = W.seg(a.a[0], a.a[1], a.a[0], a.a[1], radius, color, 0); drawSkin(); }
    if (!a.n) { W.undo(); say('No change: that part has this colour already.'); told = true; } else if (told) { told = false; document.body.classList.add('quiet'); }
    if (a.n && step && step < 3) { step = 3; say('Lovely. Fill me in, then press Freeze.'); }
    return;
  }
  if (a.k !== 'pick') { if (a.k === 'move') { document.body.classList.remove('quiet'); if (warned < 2) { warned++; say('Remember what is behind me!'); } } return; }
  if (a.c === null || a.c === undefined) { say('Too dark to pick. Use your pots.'); return; }
  const had = picks; hold(a.c); if (step === 1) { step = 2; say('Now rub it on me.'); } else if (had && Math.hypot(a.p[0] - a.p0[0], a.p[1] - a.p0[1]) * cam.z > 60) { say('Picked a new colour. Painting starts when you touch me.'); told = true; }
}
function hold(c) {
  color = c; picks++; pots = pots.filter((q) => q !== c); pots.unshift(c); pots.length = Math.min(7, pots.length); drawPots(c); drawTools();
}
function undo() { if (!paused && phase === 'paint' && !act && W.undo()) { drawSkin(); sound.tone(500, 0.09, 0.15, 'triangle', 340); } }
function dunk() {
  if (paused || phase !== 'paint' || !picks || act) return; W.fill(color); drawSkin(); squash = 1.4; sound.dunk(); started = true;
  if (!calm()) for (let i = 0; i < 26; i++) bits.push({ x: info.x + (Math.random() - 0.5) * (info.r - info.l), y: info.y + info.t + Math.random() * 40, vx: (Math.random() - 0.5) * 190, vy: -60 - Math.random() * 120, r: 1 + Math.random() * 3, c: css(color), t: 0.9 });
  if (step === 2) { step = 3; say('One coat done. Now the rest of the wall.'); }
}
function setRadius(r) { radius = r; drawTools(); sound.tap(); }
function setRuler() { ruler = !ruler; $('bRuler').setAttribute('aria-pressed', ruler); sound.tap(); }

let down = null;
view.addEventListener('pointerdown', (e) => { sound.wake(); if (down !== null || paused || e.button) return; e.preventDefault(); down = e.pointerId; try { view.setPointerCapture(down); } catch {} begin(unit(e));touchy = e.pointerType !== 'mouse'; });
view.addEventListener('pointermove', (e) => {
  if (down !== null && e.pointerId !== down) return;
  const l = down !== null && e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of l.length ? l : [e]) move(unit(q));
});
for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, (e) => { if (e.pointerId === down) { down = null; end(); } });
view.addEventListener('contextmenu', (e) => e.preventDefault());
view.addEventListener('pointerleave', () => { if (down === null) { cursor = null; dirty = true; } });
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) { if (e.key === 'z') { undo(); e.preventDefault(); } return; }
  const k = e.key; if (k === 'Escape' && !['title', 'result'].includes(phase)) { pause(!paused); return; }
  if (paused || !$('rooms').hidden) return;
  const onButton = document.activeElement?.tagName === 'BUTTON';
  if (k.startsWith('Arrow') && ['place', 'paint'].includes(phase)) { keys.add(k); cursor ??= [info.x, info.y]; dirty = true; e.preventDefault(); return; }
  if (k === ' ' && !onButton && !e.repeat && ['paint', 'scan'].includes(phase)) { sound.wake(); cursor ??= [info.x, info.y]; begin(cursor); e.preventDefault(); return; }
  if (e.repeat) return;
  if (phase === 'place') { if ('1234'.includes(k)) pose(+k - 1); if (k === 'Enter' && !onButton) stick(); } else if (phase === 'paint') {
    if ('123'.includes(k)) setRadius([3.5, 8, 16][k - 1]); if (k === 'r') setRuler(); if (k === 'd') dunk(); if (k === 'z') undo(); if (k === 'Enter' && !onButton) freeze();
  }
});
addEventListener('keyup', (e) => { keys.delete(e.key); if (e.key === ' ' && act && down === null) end(); });

// ---------- the inspection ----------
const LENS = 44;
let fall = null;
function freeze() {
  if (paused || phase !== 'paint') return; if (act) end();
  sound.freeze(); sound.brush(0, 8); down = null; tries++; $('scanText').textContent = 'Hold still'; $('meter').firstChild.style.transform = 'scaleX(0)';
  setPhase('scan'); drawSkin(); scan = null; draw();
  // the sums run while the room goes quiet and nothing moves
  weighing = true;
}
let weighing = false;
function weigh() {
  if (phase !== 'scan' || scan) { weighing = false; return; }
  const t0 = performance.now(); let done = 0;
  while (!done && performance.now() - t0 < 5) done = W.judge_step();
  if (!done) return;
  weighing = false; const total = W.total(), n = BW * BH;
  last = { total, pass: total >= info.pass, parts: [0, 1, 2].map((k) => W.part(k)), heat: new Float32Array(W.memory.buffer, W.heat_ptr(), n).slice(), share: new Float32Array(W.memory.buffer, W.share_ptr(), n).slice() };
  dark = 0; plan(total);
}
function plan(total) {
  const n = BW * BH;
  const cells = []; for (let q = 0; q < n; q++) if (last.share[q] > 0) cells.push([info.x - BW / 2 + q % BW + 0.5, info.y - BH / 2 + (q / BW | 0) + 0.5, last.share[q]]);
  // worst patch: where a second look goes
  let worst = [info.x, info.y], wv = -1;
  for (let y = info.t + 20; y < info.b - 15; y += 12) for (let x = info.l + 15; x < info.r - 10; x += 12) {
    let v = 0; for (let j = -20; j < 22; j += 4) for (let i = -20; i < 22; i += 4) v += last.share[(y + BH / 2 + j | 0) * BW + (x + BW / 2 + i | 0)] || 0; if (v > wv) { wv = v; worst = [info.x + x, info.y + y]; }
  }
  const lim = 1 - info.pass, load = (1 - total) / lim, close = load > 0.55 && load < 1.45;
  const side = info.x > 400 ? -1 : 1, X = (v) => 400 + side * v;
  // each leg: x, y, seconds to get there, seconds to stay
  const legs = [[X(150), 110, 0.95, 0.25], [X(120), 330, 0.65, 0.15]];
  const at = (x, y) => [info.x + x, info.y + y], body = [];
  if (info.eyes === 2) { // Dame Selvage walks round the outline
    for (let i = 0; i <= 10; i++) {
      const a = side > 0 ? i * 0.628 : Math.PI - i * 0.628; let q = 100; while (q > 8 && !W.on_body(info.x + Math.cos(a) * q, info.y + Math.sin(a) * q)) q -= 2;
      body.push([...at(Math.cos(a) * q, Math.sin(a) * q), i ? 0.42 : 0.7, 0.06]);
    }
  } else if (info.eyes === 0) { // Miss Tint stops at patches
    const w = info.r - info.l, h = info.b - info.t;
    for (const [u, v] of w > h ? [[0.85, 0.5], [0.5, 0.35], [0.15, 0.5], [0.5, 0.7]] : [[0.5, 0.15], [0.3, 0.42], [0.7, 0.62], [0.45, 0.86]]) body.push([...at(info.l + w * (side > 0 ? u : 1 - u), info.t + h * v), body.length ? 0.4 : 0.7, 0.75]);
  } else { // Mr Plumb reads line by line
    const rows = Math.max(2, Math.ceil((info.b - info.t) / 62)); let s = side;
    for (let i = 0; i < rows; i++) { const y = info.t + (info.b - info.t) * (i + 0.5) / rows; body.push([...at(s > 0 ? info.r + 4 : info.l - 4, y), i ? 0.3 : 0.7, 0.05], [...at(s > 0 ? info.l - 4 : info.r + 4, y), 0.95, 0.08]); s = -s; }
  }
  legs.push(...body); const lastBody = legs.length;
  const away = [clamp(info.x - side * 150, 235, 565), 150, 0.7, 0.75];
  legs.push(away); if (close) legs.push([worst[0], worst[1], 0.28, 1.25]);
  legs.push([X(-90), 240, 0.8, 0.5]);
  scan = { cells, legs, i: 0, t: 0, from: [X(330), 260], at: [X(330), 260], base: X(300), side, lastBody, reach: 80, sum: 0, lim, keep: close ? 0.7 : 1, second: close ? legs.length - 2 : -1, fast: tries > 1 ? 1.5 : 1, beat: 0, mood: 0, done: 0, hits: new Uint8Array(cells.length) };
}
function runScan(dt) {
  const s = scan; dirty = true;
  if (s.done) { s.done += dt; if (s.done > s.stop) verdict(); return; }
  const g = dt * s.fast, l = s.legs[s.i], pt = s.t; s.t += g;
  const k = clamp(s.t / l[2], 0, 1), e = k * k * (3 - 2 * k);
  s.at = [s.from[0] + (l[0] - s.from[0]) * e, s.from[1] + (l[1] - s.from[1]) * e + Math.sin(clock * 2.3) * 2];
  s.base += (s.at[0] + 90 * s.side - s.base) * Math.min(1, g * 3);
  // keeps the head clear of the creature, so that you see what the glass sees
  const clear = Math.hypot(info.x - s.at[0], info.y - s.at[1]) < 150 ? clamp(((s.side > 0 ? info.r : -info.l) + 34) + (info.x - s.at[0]) * s.side, 72, 190) : 80;
  s.reach += (clear - s.reach) * Math.min(1, g * 6);
  if ((pt / 0.32 | 0) !== (s.t / 0.32 | 0) && k < 1 && s.i < 2) sound.step();
  for (let i = 0; i < s.cells.length; i++) {
    const c = s.cells[i], dx = c[0] - s.at[0], dy = c[1] - s.at[1];
    if (!s.hits[i] && dx * dx + dy * dy < 1500) { s.hits[i] = 1; s.sum += c[2] * s.keep; }
  }
  if (s.i >= s.lastBody) for (let i = (clock * 1000 | 0) % 3; i < s.cells.length; i += 3) if (!s.hits[i]) { s.hits[i] = 1; s.sum += s.cells[i][2] * s.keep; }
  if (s.i === s.second) { const all = 1 - last.total; s.sum = Math.min(all, s.sum + all * (1 - s.keep) * g / 1.1); }
  const m = s.sum / s.lim, close = Math.hypot(info.x - s.at[0], info.y - s.at[1]) < 100;
  s.mood = close || s.i === s.second ? 1 : 0; s.m = m;
  $('meter').firstChild.style.transform = `scaleX(${Math.min(1, m)})`; $('meter').firstChild.style.backgroundSize = `${100 / Math.max(0.02, Math.min(1, m))}% 100%`;
  $('scanText').textContent = s.i === s.second ? 'Wait a moment…' : close ? 'Hold still' : 'Suspicion';
  s.beat -= g; if (s.beat < 0 && close) { sound.heart(Math.min(1, m)); s.beat = 0.95 - 0.5 * Math.min(1, m); }
  if (m >= 1) { finish(false); return; }
  if (s.t > l[2] + l[3]) {
    if (s.i === s.legs.length - 1) for (let i = 0; i < s.cells.length; i++) if (!s.hits[i]) { s.hits[i] = 1; s.sum += s.cells[i][2] * s.keep; }
    if (s.i === s.legs.length - 1 && !last.pass) { finish(false); return; }
    s.i++; s.t = 0; s.from = [l[0], l[1]]; if (s.i === s.second) sound.hum(info.eyes % 3, true);
    if (s.i >= s.legs.length) finish(last.pass);
  }
}
function finish(ok) {
  const s = scan; s.done = 0.001; s.ok = ok; s.stop = (ok ? 1.3 : 2) / Math.sqrt(s.fast);
  s.mood = ok ? -1 : 2; $('scanText').textContent = ok ? 'Nobody here.' : 'There you are!';
  if (ok) { sound.hum(info.eyes % 3, false); sound.win(stars(last.total)); host.happy(); if (!calm()) confetti(); } else { sound.caught(); sound.peel(); fall = { t: 0 }; navigator.vibrate?.(60); }
}
function confetti() { const c = pots.length ? pots : [0xffd25e]; for (let i = 0; i < 34; i++) bits.push({ x: info.x, y: info.y - 20, vx: (Math.random() - 0.5) * 260, vy: -80 - Math.random() * 190, r: 1.5 + Math.random() * 3, c: css(c[i % c.length]), t: 1.3 }); }
const stars = (v) => (v < info.pass ? 0 : poster ? 1 : 1 + (v >= info.pass + (1 - info.pass) * 0.35) + (v >= info.pass + (1 - info.pass) * 0.65));
const FLOWER = '<svg viewBox="0 0 24 24" width="24" height="24" stroke="none"><g fill="FF"><circle cx="12" cy="6" r="4.500"/><circle cx="17.700" cy="10.200" r="4.500"/><circle cx="15.500" cy="16.900" r="4.500"/><circle cx="8.500" cy="16.900" r="4.500"/><circle cx="6.300" cy="10.200" r="4.500"/></g><circle cx="12" cy="12" r="3" fill="#ffd25e"/></svg>';
let show = 1;
function verdict() {
  if (stale) upload();
  scan = null; fall = null; eyesOpen = 1; host.stop();
  const v = last.total, ok = last.pass, n = stars(v), pc = Math.floor(v * 100);
  fails = ok ? 0 : fails + 1; if (!daily) level = ok ? 0 : level + 1;
  $('rTitle').innerHTML = `${ok ? ['', 'Nobody saw a thing', 'Practically plaster', 'You are the wall'][n] : 'Found you'} ${ok ? [1, 2, 3].map((i) => FLOWER.replace('FF', i <= n ? '#f2545b' : '#bcd3a0')).join('') : ''}`;
  $('rPct').innerHTML = `${pc}%<small>wall, needs ${Math.round(info.pass * 100)}%</small>`;
  const care = info.eyes; $('rBars').innerHTML = ['Colour', 'Pattern', 'Outline'].map((t, i) => `<span class="${care === i || care === 3 ? 'care' : ''}">${t}</span><i><b></b></i>`).join('');
  $('rBars').querySelectorAll('b').forEach((b, i) => { b.style.width = Math.round(last.parts[i] * 100) + '%'; });
  const w = [[0.8, 0.1, 0.1], [0.1, 0.8, 0.1], [0.08, 0.12, 0.8], [0.34, 0.34, 0.32]][info.eyes];
  const loss = last.parts.map((p, i) => (1 - p) * w[i]), worst = loss.indexOf(Math.max(...loss));
  $('rTip').textContent = v > 0.95 ? 'There is almost nothing to see.' : TIPS[ok ? 1 : 0][worst];
  if (ok && poster) $('rTip').textContent = 'A poster is worth one flower. Three grow on the open wall.';
  const grid = heatGrid();
  if (daily) {
    const d = store.day; d.tries++; if (v > d.best) { d.best = v; d.grid = grid; }
    $('rTip').textContent += ` Best today: ${Math.floor(d.best * 100)}%.`;
  } else {
    if (ok) { if (!(store.best[id] >= v)) { store.best[id] = v; store.pics[id] = thumb(); } store.flowers[id] = Math.max(store.flowers[id] || 0, n); store.reach = Math.max(store.reach, Math.min(24, id + 1)); }
  }
  keep();
  $('bCopy').hidden = !daily; $('bCopy').textContent = 'Copy result'; $('bPic').hidden = !ok && !daily;
  const next = !daily && (ok || fails >= 3 || store.reach > id);
  $('bNext').hidden = !next; $('bNext').textContent = ok ? (id === 23 ? "Today's wall" : 'Next room') : 'Skip room'; $('bAgain').className = next && ok ? '' : 'go'; $('bNext').className = ok ? 'go' : ''; $('bAgain').textContent = ok || daily ? 'Try again' : `Try again, ${Math.round(W.info(0) * (1 + 0.2 * Math.min(level, 3)))} s`;
  const h = heatC.getContext('2d'), im = h.createImageData(BW, BH);
  for (let q = 0; q < BW * BH; q++) {
    if (!last.share[q] && !W.on_body(info.x - BW / 2 + q % BW + 0.5, info.y - BH / 2 + (q / BW | 0) + 0.5)) continue;
    const t = clamp(last.heat[q] * 1.15, 0, 1), a = t < 0.5 ? [[123, 182, 98], [255, 210, 94], t * 2] : [[255, 210, 94], [232, 40, 60], t * 2 - 1];
    for (let k = 0; k < 3; k++) im.data[q * 4 + k] = a[0][k] + (a[1][k] - a[0][k]) * a[2]; im.data[q * 4 + 3] = 120 + 125 * t;
  }
  h.putImageData(im, 0, 0);
  setShow(1); setPhase('result');
}
function setShow(v) { show = v; dirty = true; document.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.v === v)); }
function heatGrid() {
  let out = ''; const w = info.r - info.l, h = info.b - info.t, nx = w > h ? 6 : 5, ny = Math.round(nx * h / w * 0.95);
  for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) {
    let s = 0, n = 0, all = 0;
    for (let y = 0; y < h / ny; y += 2) for (let x = 0; x < w / nx; x += 2) { const q = Math.floor(info.t + BH / 2 + j * h / ny + y) * BW + Math.floor(info.l + BW / 2 + i * w / nx + x); all++; if (W.on_body(info.x - BW / 2 + q % BW + 0.5, info.y - BH / 2 + (q / BW | 0) + 0.5)) { n++; s += last.heat[q]; } }
    out += n < all * 0.4 ? '⬜' : s / n < 0.2 ? '🟩' : s / n < 0.5 ? '🟨' : '🟥';
  } out += '\n'; }
  return out.trimEnd();
}
function picture(c, w, h) { c.imageSmoothingQuality = 'high'; c.drawImage(wallC, wide ? 740 : 0, 0, 720, 900, 0, 0, w, h); const z = w / 360; c.drawImage(skinC, (info.x - 220 - BW / 2) * z, (info.y - BH / 2) * z, BW * z, BH * z); }
function thumb() { const c = mk(96, 120); picture(c.getContext('2d'), 96, 120); return c.toDataURL('image/jpeg', 0.6); }
function savePicture() {
  const c = mk(720, 1000), g = c.getContext('2d'); picture(g, 720, 900); g.fillStyle = PLUM; g.fillRect(0, 900, 720, 100); g.fillStyle = '#ffd25e'; g.font = '800 38px "Trebuchet MS",system-ui,sans-serif'; g.fillText('Can you find me?', 28, 963);
  g.font = '600 19px "Trebuchet MS",system-ui,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText('Act Like Wallpaper', 692, 960);
  c.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'can-you-find-me.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3); });
}
function shareText() { const d = store.day; return `Act Like Wallpaper, wall no. ${d.n}\n${Math.floor(d.best * 100)}% wall for ${NAMES[info.eyes]}, ${d.tries} ${d.tries === 1 ? 'try' : 'tries'}\n${d.grid}\n${URL_}`; }
async function copy() {
  const t = shareText(); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch {} a.remove(); }
  $('bCopy').textContent = ok ? 'Copied' : 'Copy failed';
}

// ---------- drawing ----------
function body(alpha, sx, sy) {
  ctx.save(); ctx.translate(info.x, info.y + info.b); ctx.scale(sx, sy); ctx.translate(0, -info.b); ctx.globalAlpha = alpha;
  ctx.drawImage(skinC, -BW / 2, -BH / 2, BW, BH); ctx.restore();
}
function scene(lit) { ctx.drawImage(wallC, wide ? -150 : 220, 0, wide ? 1100 : 360, 450); if (lit !== 0 && phase !== 'title') body(1, 1, 1); }
function draw() {
  const z = cam.z * dpr; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = PLUM; ctx.fillRect(0, 0, view.width, view.height);
  ctx.setTransform(z, 0, 0, z, view.width / 2 - cam.x * z, view.height / 2 - cam.y * z); ctx.imageSmoothingEnabled = true;
  ctx.fillStyle = '#e8dce6'; ctx.fillRect(-150, -300, 1100, 300); ctx.fillStyle = '#fffdf8'; ctx.fillRect(-150, -9, 1100, 9); ctx.fillRect(-150, 450, 1100, 12); ctx.fillStyle = '#6b3a58'; ctx.fillRect(-150, 462, 1100, 200);
  ctx.drawImage(wallC, wide ? -150 : 220, 0, wide ? 1100 : 360, 450);
  if (phase === 'title') { const b = Math.sin(clock * 0.9) > -0.55 && (clock * 0.7 % 2.3) > 0.12; ctx.save(); ctx.translate(wide ? 504 : 400, titleY()); ctx.scale(1.25, 1.25); creatureEyes(ctx, 0, { open: b ? 1 : 0, lx: Math.sin(clock * 0.8), ly: 0.2 }); ctx.restore(); return; }
  const wob = calm() ? 0 : squash * Math.sin(squash * 14) * 0.09, sx = 1 + wob, sy = 1 - wob;
  if (dark > 0) { ctx.fillStyle = `rgba(22,8,24,${dark * 0.97})`; ctx.fillRect(-150, 0, 1100, 662); }
  if (phase === 'place') { body(0.55, sx, sy); ctx.drawImage(edgeC, info.x - BW / 2, info.y - BH / 2, BW, BH); eyes(sx, sy, { open: 1, lx: Math.sin(clock), ly: 0 }); badge(); }
  if (phase === 'paint') {
    body(1, sx, sy); ctx.globalAlpha = act?.k === 'draw' ? 0.35 : 0.8; ctx.drawImage(edgeC, info.x - BW / 2, info.y - BH / 2, BW, BH); ctx.globalAlpha = 1;
    const e = EYES[info.pose], shut = act?.k === 'draw' && Math.hypot(act.p[0] - info.x - e[0], act.p[1] - info.y - e[1]) < 20 + radius;
    ctx.globalAlpha = shut ? 0.6 : 1; eyes(sx, sy, { open: shut ? 0 : clock % 3.4 < 0.12 ? 0 : 0.95, lx: look[0], ly: look[1] }); ctx.globalAlpha = 1;
    if (cursor && !act && picks && W.on_body(cursor[0], cursor[1])) ring(cursor, radius);
    if (keys.size || (cursor && down === null && !W.on_body(cursor[0], cursor[1]))) ring(cursor, 3);
  }
  if (phase === 'scan') drawScan();
  if (phase === 'result') {
    ctx.fillStyle = '#2a0f28'; ctx.globalAlpha = show === 1 ? 0.45 : 0; ctx.fillRect(-150, 0, 1100, 662); ctx.globalAlpha = 1;
    if (show !== 2) body(1, 1, 1);
    if (show === 1) ctx.drawImage(heatC, info.x - BW / 2, info.y - BH / 2, BW, BH);
    ctx.globalAlpha = show === 1 ? 1 : 0.55; ctx.drawImage(edgeC, info.x - BW / 2, info.y - BH / 2, BW, BH); ctx.globalAlpha = 1;
    if (show === 1) eyes(1, 1, { open: last.pass ? 1 : 0.7, lx: Math.sin(clock), ly: 0 });
  }
  for (const b of bits) { ctx.fillStyle = b.c; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); }
  if (act?.k === 'pick') loupe();
  if (act?.k === 'draw' && touchy && radius < 16) glass(z);
}
const titleY = () => (wide ? 271 : 333);
function eyes(sx, sy, o) { ctx.save(); ctx.translate(info.x, info.y + info.b); ctx.scale(sx, sy); ctx.translate(0, -info.b); creatureEyes(ctx, info.pose, o); ctx.restore(); }
function ring(p, r) { ctx.lineWidth = 2.6 / cam.z; ctx.strokeStyle = PLUM; ctx.beginPath(); ctx.arc(p[0], p[1], r + 1 / cam.z, 0, 7); ctx.stroke(); ctx.lineWidth = 1.4 / cam.z; ctx.strokeStyle = '#fff'; ctx.stroke(); }
function loupe() { // the colour under the finger, shown where the finger is not
  const r = 31 / cam.z, up = (act.p[1] - cam.y) * cam.z + vh / 2 > 110 ? -1 : 1, x = act.p[0], y = act.p[1] + up * 66 / cam.z;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r + 5 / cam.z, 0, 7); ctx.moveTo(x - r * 0.6, y - up * r * 0.8); ctx.lineTo(x, act.p[1] + up * 11 / cam.z); ctx.lineTo(x + r * 0.6, y - up * r * 0.8); ctx.fill();
  ctx.fillStyle = act.c === null || act.c === undefined ? PLUM : css(act.c); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ring(act.p, 4 / cam.z);
}
function badge() { // how long he takes to get here
  const t = poster ? `Poster: ${info.here} s` : `${info.here} s`, y = info.y + info.b + 17 < 446 ? info.y + info.b + 17 : info.y + info.t - 17, h = 11;
  ctx.font = '800 14px "Arial Rounded MT Bold","Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const w = ctx.measureText(t).width / 2 + 10;
  ctx.fillStyle = poster ? '#f2545b' : PLUM; ctx.beginPath(); ctx.roundRect(info.x - w, y - h, w * 2, h * 2, h); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(t, info.x, y + 0.5); ctx.textBaseline = 'alphabetic';
}
function glass(z) { // the brush, shown clear of the finger
  const R = 47 / cam.z, sx = (act.p[0] - cam.x) * cam.z + vw / 2, sy = (act.p[1] - cam.y) * cam.z + vh / 2, up = sy > 128;
  const dx = up ? 0 : (sx > vw / 2 ? -1 : 1) * 92, dy = up ? -84 : 18, X = clamp(sx + dx, 54, vw - 54), Y = sy + dy;
  const x = (X - vw / 2) / cam.z + cam.x, y = (Y - vh / 2) / cam.z + cam.y;
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.clip();
  ctx.translate(x, y); ctx.scale(1.25, 1.25); ctx.translate(-act.p[0], -act.p[1]);
  ctx.drawImage(wallC, wide ? -150 : 220, 0, wide ? 1100 : 360, 450); if (dark > 0) { ctx.fillStyle = `rgba(22,8,24,${dark * 0.97})`; ctx.fillRect(-150, 0, 1100, 662); }
  body(1, 1, 1); ctx.globalAlpha = 0.45; ctx.drawImage(edgeC, info.x - BW / 2, info.y - BH / 2, BW, BH); ctx.globalAlpha = 1; ring(act.p, radius); ctx.restore();
  ctx.lineWidth = 6 / cam.z; ctx.strokeStyle = PLUM; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.stroke(); ctx.lineWidth = 3 / cam.z; ctx.strokeStyle = '#fff'; ctx.stroke();
}
function drawScan() {
  if (!scan) { body(1, 1, 1); eyes(1, 1, { open: 0 }); return; }
  const s = scan, [x, y] = s.at, c = { open: 0, lx: 0, ly: 0 };
  if (!fall) body(1, 1, 1);
  const far = Math.hypot(x - info.x, y - info.y); const peek = !s.done && far > 135 && s.i > 0;
  if (!fall && s.done) c.open = clamp(s.done * 2 - 0.6, 0, 1); 
  const night = s.done ? Math.max(0.12, 0.55 - s.done) : Math.min(0.55, clock - (s.t0 ??= clock));
  ctx.fillStyle = `rgba(26,8,34,${night})`; ctx.fillRect(-150, 0, 1100, 662);
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, LENS, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.scale(1.1, 1.1); ctx.translate(-x, -y); scene(fall ? 0 : 1); if (!fall && !peek) eyes(1, 1, c); ctx.restore();
  const g = ctx.createRadialGradient(x, y, LENS * 0.6, x, y, LENS * 1.9); g.addColorStop(0, 'rgba(255,236,170,.16)'); g.addColorStop(1, 'rgba(255,236,170,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, LENS * 1.9, 0, 7); ctx.fill();
  if (!fall) eyes(1, 1, peek ? { open: 0.6, lx: clamp((x - info.x) / 90, -1, 1), ly: clamp((y - info.y) / 90, -1, 1) } : c);
  ctx.lineWidth = 9; ctx.strokeStyle = PLUM; ctx.beginPath(); ctx.arc(x, y, LENS + 2, 0, 7); ctx.stroke(); ctx.lineWidth = 4.5; ctx.strokeStyle = '#ffd25e'; ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff88'; ctx.beginPath(); ctx.arc(x, y, LENS - 7, 3.5, 4.4); ctx.stroke();
  const n = info.eyes === 3 ? [1, 2, 0] : [info.eyes];
  ctx.save(); if (s.side < 0) { ctx.translate(2 * x, 0); ctx.scale(-1, 1); }
  n.forEach((k, i) => {
    // drawn as if coming from the right, then mirrored if needed
    const o = n.length - 1 - i, hx = x + s.reach + o * 32, hy = Math.min(400, y + 28 + o * 46);
    if (o === 0) inspectorBody(ctx, k, { x: x + (s.base - x) * s.side + 15, y: 470 }, { x: hx, y: hy }, { x, y }, LENS, s.mood, clock);
    else { ctx.save(); ctx.translate(hx, hy); ctx.scale(0.5, 0.5); inspector(ctx, k, s.mood, -0.7, -0.5, clock); ctx.restore(); }
  });
  ctx.restore();
  if (fall) { // peels off the wall and drops
    const t = fall.t, up = t < 0.45, ground = 455 - info.y - info.b; let dy = up ? -Math.sin(t / 0.45 * Math.PI) * 26 : Math.min(ground, (t - 0.45) ** 2 * 900), rot = up ? 0 : clamp((t - 0.45) * 1.6, 0, 1.45) * (info.x > 400 ? -1 : 1);
    if (calm()) { dy = 0; rot = 0; }
    ctx.save(); ctx.translate(info.x, info.y + dy + (dy >= ground ? Math.min(30, (info.b - 34)) : 0)); ctx.rotate(rot); const q = up ? 1 + Math.sin(t * 40) * 0.04 : 1; ctx.scale(q, 2 - q);
    ctx.drawImage(edgeC, -BW / 2, -BH / 2, BW, BH); ctx.drawImage(skinC, -BW / 2, -BH / 2, BW, BH); creatureEyes(ctx, info.pose, { open: 1, fear: 1, lx: up ? 0.6 : 0, ly: up ? -0.4 : 0 }); ctx.restore();
    if (t < 1) { ctx.font = '800 62px "Arial Rounded MT Bold","Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.strokeStyle = PLUM; const yy = Math.max(60, info.y + info.t - 14); ctx.strokeText('!', info.x, yy); ctx.fillStyle = '#ffd25e'; ctx.fillText('!', info.x, yy); }
  }
}

// ---------- the clock ----------
let prev = 0, blink = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now; if (paused || document.hidden || !W || !$('rooms').hidden) return;
  clock += dt;
  if (phase === 'paint' && started && !step) {
    const was = left; left -= dt; $('clock').firstChild.style.transform = `scaleX(${clamp(left / info.here, 0, 1)})`;
    if (left < 10) { document.body.classList.add('late'); if (Math.ceil(left) !== Math.ceil(was)) { $('count').textContent = Math.max(0, Math.ceil(left)); sound.tick(left < 3); } }
    if (info.flags & 2 && was >= info.here / 2 && left < info.here / 2) { sound.fuse(); say('Fuse! Paint from memory.'); }
    if (left <= 0) { freeze(); return; }
  } else if (phase === 'paint') $('clock').firstChild.style.transform = 'scaleX(1)';
  const night = phase === 'paint' && info.flags & 2 && left < info.here / 2 ? 1 : 0;
  if (dark !== night && phase !== 'scan') { dark = calm() ? night : clamp(dark + (night - dark) * dt * 9 + (night ? 0.005 : -0.005), 0, 1); dirty = true; } shown = 1 - dark;
  if (keys.size && cursor) {
    const v = (phase === 'place' ? 160 : 70) * dt, k = (n) => (keys.has('Arrow' + n) ? v : 0), dx = k('Right') - k('Left'), dy = k('Down') - k('Up');
    if (phase === 'place') { if (!(info.flags & 1)) { shift(info.x + Math.sign(dx) * Math.max(1, Math.abs(dx)), info.y + Math.sign(dy) * Math.max(1, Math.abs(dy))); dirty = true; } } else move([cursor[0] + dx, cursor[1] + dy]);
  }
  const f = calm() ? 1 : Math.min(1, dt * 9), dz = Math.abs(aim.z - cam.z) + (Math.abs(aim.x - cam.x) + Math.abs(aim.y - cam.y)) * 0.01;
  if (dz > 0.002) { for (const k of ['x', 'y', 'z']) cam[k] += (aim[k] - cam[k]) * f; dirty = true; }
  if (squash > 0) { squash = Math.max(0, squash - dt * 2.4); dirty = true; }
  if (bits.length) { for (const b of bits) { b.t -= dt; b.vy += 420 * dt; b.x += b.vx * dt; b.y += b.vy * dt; } bits = bits.filter((b) => b.t > 0); dirty = true; }
  if (fall) { const t = fall.t; fall.t += dt; if (t < 1.05 && fall.t >= 1.05) sound.puff(300, 0.25, 0.9); }
  if (act?.k === 'draw') { act.v *= 0.9; if (act.v < 4) sound.brush(0, radius); }
  if (weighing) weigh(); else if (phase === 'scan' && scan) runScan(dt);
  if ((blink += dt) > (phase === 'title' || phase === 'place' ? 0.03 : 0.1)) { blink = 0; dirty = true; }
  if (stale) upload();
  if (dirty) { dirty = false; draw(); }
}

// ---------- buttons ----------
function pause(v) {
  if (phase === 'title' || phase === 'result') v = false; if (v === paused) return; paused = v; $('game').inert = v; $('pause').hidden = !v; keys.clear(); down = null; if (v) { if (act) end(); host.stop(); } else host.start(); sound.hold(v); prev = performance.now(); if (v) $('bResume').focus();
}
function home() { host.stop(); paused = false; $('game').inert = false; $('pause').hidden = true; sound.hold(false); $('rooms').hidden = true; id = 18; daily = false; W.open(18, +wide); readInfo(); drawWall(); scan = fall = null; bits = []; dark = 0; document.body.classList.remove('late'); setPhase('title'); Object.assign(cam, aim); labels(); }
function labels() { $('bPlay').textContent = store.reach && store.reach < 24 ? `Play room ${store.reach + 1}` : 'Play'; $('bCalm').textContent = `Less motion: ${calm() ? 'on' : 'off'}`; $('bCalm').setAttribute('aria-pressed', calm()); document.body.classList.toggle('calm', calm()); const off = document.querySelector('.off'), on = document.querySelector('.on'); off.style.display = store.mute ? '' : 'none'; on.style.display = store.mute ? 'none' : ''; $('bMute').setAttribute('aria-pressed', store.mute); }
function rooms() {
  const g = $('grid'); g.textContent = '';
  ROOMS.forEach(([n], i) => {
    const b = document.createElement('button'), can = i <= store.reach, v = store.best[i]; let s;
    if (store.pics[i]) { s = new Image(); s.src = store.pics[i]; s.alt = ''; } else { s = document.createElement('div'); s.textContent = i + 1; } s.className = 'sw';
    const t = document.createElement('span'); t.textContent = can ? n : 'Not yet'; if (v) { const f = document.createElement('em'); f.setAttribute('aria-label', `${store.flowers[i] || 1} of 3 flowers`); f.innerHTML = [1, 2, 3].map((q) => FLOWER.replace('FF', q <= (store.flowers[i] || 1) ? '#f2545b' : '#bcd3a0')).join(''); t.append(f); } b.append(s, t); b.disabled = !can; b.onclick = () => { fails = 0; open(i); }; g.append(b);
  });
  $('rooms').hidden = false; $('bBack').focus();
}
function wire() {
  const on = (i, f) => $(i).addEventListener('click', () => { sound.wake(); f(); });
  on('bPlay', () => { sound.tap(); fails = 0; open(store.reach < 24 ? store.reach : 0); }); on('bDaily', () => { sound.tap(); open(0, true); }); on('bRooms', rooms); on('bBack', () => { $('rooms').hidden = true; });
  on('bStick', stick); on('bRuler', setRuler); on('bDunk', dunk); on('bUndo', undo); on('bDone', freeze);
  document.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => setRadius(+b.dataset.r)));
  document.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { sound.tap(); setShow(+b.dataset.v); }));
  on('bAgain', () => open(id, daily)); on('bNext', () => { if (id === 23) { open(0, true); return; } fails = 0; store.reach = Math.max(store.reach, id + 1); keep(); open(id + 1); });
  on('bCopy', copy); on('bPic', savePicture); on('bMenu', () => (phase === 'result' ? home() : pause(true))); on('bResume', () => pause(false)); on('bRestart', () => { pause(false); open(id, daily); }); on('bQuit', home);
  on('bMute', () => { store.mute = !store.mute; sound.mute(store.mute); keep(); labels(); }); on('bCalm', () => { store.calm = !calm(); keep(); labels(); });
  $('tray').addEventListener('pointerdown', () => { if (phase === 'scan' && scan) scan.fast = 3.2; });
  if (host.links === false) document.body.classList.add('nolinks');
  host.listen({ pause: () => pause(true), resume: () => pause(false), mute: (v) => sound.mute(v || store.mute) });
  addEventListener('resize', resize); new ResizeObserver(resize).observe(stage);
}
const logo = () => lettering($('logo'), [['ACT LIKE', 6, 1.2], ['WALL', 112, 1.75], ['PAPER', 240, 1.5]]);

(async () => {
  try {
    const r = await fetch('wall.wasm'); if (!r.ok) throw 0; W = (await WebAssembly.instantiate(await r.arrayBuffer(), {})).instance.exports;
    BW = W.body_w(); BH = W.body_h(); skinC = mk(BW * 2, BH * 2); edgeC = mk(BW * 2, BH * 2); heatC = mk(BW, BH);
    sound.mute(store.mute); logo(); wire(); wide = false; W.open(18, 0); readInfo(); drawWall(); resize(); home(); host.ready(); requestAnimationFrame(frame);
  } catch (e) { console.error(e); $('fail').hidden = false; }
})();

/** for the test scripts */
export const state = () => ({ W, cam, info, vw, vh, last, left, phase, scan, store });
