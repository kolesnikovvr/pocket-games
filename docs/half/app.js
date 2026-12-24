import { engine } from './engine.js';
import { T, lang, langIndex } from './words.js';
import * as store from './store.js';
import * as snd from './sound.js';
import { DEPTH, ALONG, LIP, TINT, place, strokes, desk, whole } from './draw.js';

const HOME = 'https://kolesnikovvr.github.io/pocket-games/half/', SECONDS = 25;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const icon = (id, label) => { $(id).setAttribute('aria-label', label); $(id).title = label; };
const set = store.settings();
const still = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => set.calm || still.matches;
const ratio = () => Math.min(devicePixelRatio || 1, 2);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

let E, small;                 // the engine, and a second one for the drawer's little pictures
let S;                        // the sheet on the desk: i id, k kind, p phase, m my half, l seconds left, c drawing, f where it came from
let half = 0, tall = false;   // of the sheet on the desk
let tool = 'pen', stroke, morph, started = false, late = false, locked = false, revealing = false, show = 0;
let k = 1, box = { left: 0, top: 0 };

// ---- sheets ----------------------------------------------------------------------------------------------
const today = () => { const d = new Date(); return Math.max(0, Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 1)) / 864e5)); };
const clearHash = () => { if (location.hash) try { history.replaceState(null, '', location.pathname + location.search); } catch { /* sandboxed frame */ } };
const blankSheet = (k, f = '') => { store.forget(); S = { i: store.fresh(), k, p: 'draw', m: E.mine, l: SECONDS, c: '', f }; };
let warned = false;
function keep() {
  if (S.p === 'draw' && !E.count && !S.t) return;
  S.c = E.draft(); S.m = E.mine;
  if (!store.save(S) && !warned) { warned = true; toast(T.noStore, 5000); }
}
function take(e) {
  if (!E.resume(e.c, e.m)) return false;
  S = { ...e };
  return true;
}
const startDaily = (again) => {
  const d = today(), old = !again && store.sheets().find((e) => e.k === 'house' && e.f === 'day' + d);
  clearHash();
  if (old && take(old)) return enter();
  E.house(d); blankSheet('house', 'day' + d); enter();
};
const startFriend = () => { clearHash(); E.blank(set.seed, set.n++); store.keep(set); blankSheet('start'); enter(); };
function startAnother() {
  clearHash();
  // not the creature or the joke of the last few sheets
  const past = set.recent.split('|').filter(Boolean), said = () => [E.subject(), E.doing(0), E.doing(1)];
  if (S?.k === 'house') past.push(...said());
  for (let i = 0; i < 60; i++) { E.house(100000 + Math.floor(Math.random() * 4e9)); if (!said().some((t) => past.includes(t))) break; }
  set.recent = [...past, ...said()].slice(-12).join('|'); store.keep(set);
  blankSheet('house'); enter();
}
const passOver = () => { E.pass(); blankSheet('pair'); enter(); };
function drawAgain() {
  // the finished sheet stays in the drawer, this is a new one
  const { k, f } = S;
  E.clear(); blankSheet(k, f); enter();
}
function openLink() {
  let code = location.hash.slice(1);
  try { code = decodeURIComponent(code); } catch { /* keep as it is */ }
  code = (code.match(/^[A-Za-z0-9]+/) || [''])[0];
  if (location.hash.length < 2) return false;
  const now = store.current(), old = now && now.f === code ? now : store.sheets().find((e) => e.f === code);
  if (old && take(old)) { enter(); return true; }
  const kind = code.length <= 3000 ? E.open(code) : 0;
  if (!kind) return false;
  const code2 = kind === 1 && E.draft(), own = code2 && store.sheets().find((e) => e.k === 'start' && e.p === 'folded' && e.c === code2);
  if (own && take(own)) { enter(); toast(T.own, 6000); return true; }
  blankSheet(kind === 1 ? 'answer' : 'seen', code);
  if (kind === 2) { S.p = 'closed'; keep(); }
  enter();
  return true;
}
function begin() {
  if (openLink()) return;
  const broken = location.hash.length > 1;
  const now = !broken && store.current();
  if (now && take(now)) return enter();
  const d = 'day' + today();
  if (store.sheets().some((e) => e.f === d && e.p === 'show')) startFriend(); else startDaily();
  if (broken) toast(T.broken, 7000);
}

// ---- layout ----------------------------------------------------------------------------------------------
function enter(animate) {
  show++; stroke = morph = undefined; started = late = locked = false;
  half = E.mine; tall = E.tall;
  const p = S.p;
  revealing = p === 'show' && !!animate && !calm();
  $('toast').hidden = true;
  document.body.dataset.phase = p;
  delete document.body.dataset.late;
  document.documentElement.style.setProperty('--tint', TINT[half]);
  $('ask').hidden = $('tray').hidden = p !== 'draw';
  $('panel').hidden = p === 'draw';
  $('draw').hidden = p === 'closed' || p === 'show';
  $('whole').hidden = !$('draw').hidden;
  $('who').textContent = E.subject();
  const chip = el('b', 'p' + half, (T.whole || T.parts)[(tall ? 2 : 0) + half]);
  $('task').replaceChildren(T.draw[0], chip, `${T.draw[1]}${E.doing(half)}.`);
  $('hint').textContent = p !== 'draw' || E.count ? '' : (S.k !== 'start' && !shows(1 - half) ? T.hintBlind : { house: T.hintHouse, answer: T.hintAnswer, pair: T.hintPass, start: T.hintStart }[S.k]) + (set.noClock ? '' : ' ' + T.starts);
  $('dot').hidden = !store.sheets().some((e) => e.p === 'draw' && e.i !== S.i);
  pickTool('pen');
  clockFace();
  panel(animate);
  size();
  if (p === 'folded' && animate && !calm()) $('draw').animate([{ transform: `perspective(900px) ${tall ? 'rotateX' : 'rotateY'}(${half ? 1 : -1}10deg) scale(.86)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'ease-out' });
  if (p === 'show') reveal(animate);
}
/** Is anything of this half visible in the strip at the fold? */
const shows = (h) => E.lines(h).some((s) => { for (let i = 0; i < s.p.length; i += 3) if (s.p[i] < LIP) return true; return false; });
function size() {
  if (!S) return;
  const st = $('stage').getBoundingClientRect(), r = ratio(), w = st.width - 24, h = st.height - 14;
  if (w < 40 || h < 40) return;
  const open = S.p === 'closed' || S.p === 'show';
  const W = open ? (tall ? ALONG : DEPTH * 2) : tall ? ALONG : DEPTH + LIP, H = open ? (tall ? DEPTH * 2 : ALONG) : tall ? DEPTH + LIP : ALONG;
  k = Math.min(w / W, h / H, 0.9);
  const cw = W * k, ch = H * k, e = open ? $('whole') : $('draw');
  Object.assign(e.style, { width: cw + 'px', height: ch + 'px', left: (st.width - cw) / 2 + 'px', top: (st.height - ch) / 2 + 'px' });
  box = { left: (st.width - cw) / 2, top: (st.height - ch) / 2, W, H };
  const fit = (c, a, b) => { c.width = Math.round(a * r); c.height = Math.round(b * r); };
  Object.assign($('hint').style, { left: (st.width - cw) / 2 + 'px', width: cw + 'px', top: (st.height - ch) / 2 + 'px', height: ch + 'px' });
  if (!open) { fit($('sheet'), cw, ch); fit($('live'), cw, ch); paint(); return; }
  fit($('alive'), cw, ch);
  // the half that lies on top until it is unfolded: the one the viewer has not seen
  const top = S.k === 'seen' ? 1 - E.first : E.first, D = DEPTH * k;
  for (const [name, h] of [['still', 1 - top], ['flap', top]]) {
    const st = $(name).style;
    Object.assign(st, { left: tall ? 0 : h * D + 'px', top: tall ? h * D + 'px' : 0, width: tall ? cw + 'px' : D + 'px', height: tall ? D + 'px' : ch + 'px' });
    const c = $(name + 'Ink'); fit(c, tall ? cw : D, tall ? D : ch);
    strokes(c.getContext('2d'), E.lines(h), place(h, tall, h ? 0 : DEPTH), k * r, TINT[h]);
  }
  $('flap').style.transformOrigin = tall ? (top ? '50% 0' : '50% 100%') : top ? '0 50%' : '100% 50%';
  $('flapBack').style.transform = tall ? 'rotateX(180deg)' : 'rotateY(180deg)';
  $('flapBack').replaceChildren(el('b', '', E.subject()), '?');
  // until the flap has turned, any new layout keeps the sheet shut
  const shut = S.p === 'closed' || revealing;
  $('flap').style.transform = turn(shut ? 180 : 0, top);
  $('whole').style.transform = shut ? shift(top) : '';
  $('alive').hidden = shut;
  if (!shut && live) live.paint();
}
const turn = (a, top) => (tall ? `rotateX(${top ? a : -a}deg)` : `rotateY(${top ? -a : a}deg)`);
const shift = (top) => { const q = (top ? 1 : -1) * DEPTH * k / 2; return tall ? `translateY(${q}px)` : `translateX(${q}px)`; };
function paint() {
  const c = $('sheet').getContext('2d'), kk = k * ratio();
  if (S.p === 'folded') desk(c, kk, 1 - half, tall, [], E.lines(half));
  else desk(c, kk, half, tall, E.lines(half), E.lines(1 - half));
  $('undo').disabled = !E.count;
}

// ---- drawing ---------------------------------------------------------------------------------------------
const live2d = () => { const c = $('live').getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); return c; };
const wipe = () => { const c = live2d(); c.clearRect(0, 0, c.canvas.width, c.canvas.height); };
function toSheet(ev) {
  const st = $('stage').getBoundingClientRect(), x = (ev.clientX - st.left - box.left) / k, y = (ev.clientY - st.top - box.top) / k;
  const u = tall ? y : x;
  return [half === 0 ? DEPTH - u : u - LIP, tall ? x : y];
}
const inside = ([d, s]) => d >= 0 && d <= DEPTH && s >= 0 && s <= ALONG;
function down(pt) {
  if (S.p !== 'draw' || locked || stroke) return;
  settle();
  $('hint').textContent = ''; if ($('idea')) $('idea').style.visibility = 'hidden';
  stroke = { raw: [pt], crayon: tool === 'crayon', t: performance.now() };
  if (!started) { started = true; if (!set.noClock) run(); }
}
function move(pt) {
  if (!stroke) return;
  const a = stroke.raw[stroke.raw.length - 1], l = Math.hypot(pt[0] - a[0], pt[1] - a[1]), now = performance.now();
  if (l < 0.8) return;
  stroke.raw.push(pt);
  snd.rub(inside(pt) ? l / Math.max(8, now - stroke.t) / 2 : 0, stroke.crayon);
  stroke.t = now;
  const c = live2d(), kk = k * ratio(), at = place(half, tall, half ? LIP : DEPTH);
  c.save(); c.beginPath();
  const lip = LIP * kk, W = c.canvas.width, H = c.canvas.height;
  tall ? c.rect(0, half ? lip : 0, W, H - lip) : c.rect(half ? lip : 0, 0, W - lip, H); c.clip();
  c.lineCap = c.lineJoin = 'round'; c.lineWidth = (stroke.crayon ? 46 : 10) * kk; c.strokeStyle = stroke.crayon ? TINT[half] : '#211a4d';
  const [p, q] = [at(...a), at(...pt)];
  c.beginPath(); c.moveTo(p[0] * kk, p[1] * kk); c.lineTo(q[0] * kk, q[1] * kk); c.stroke(); c.restore();
}
function up() {
  if (!stroke) return;
  const s = stroke; stroke = undefined;
  snd.rest();
  const before = E.count, n = E.add(s.raw, s.crayon);
  if (!n) { wipe(); if (s.raw.some(inside)) toast(T.full, 3500); else if (!before) unstart(); return; }
  keep();
  const line = E.lines(half).at(-1);
  if (n > 1 || calm() || s.raw.length < 4 || s.crayon) { wipe(); paint(); return; }
  // the shaky line settles into the tidy one
  morph = { from: s.raw, to: line, t: performance.now() };
  $('undo').disabled = false;
  requestAnimationFrame(settling);
}
/** Nothing on the paper yet: the clock waits again. */
function unstart() { started = false; if ($('idea')) $('idea').style.visibility = ''; S.l = SECONDS; clockFace(); }
const along = (p, n) => {
  const acc = [0]; for (let i = 1; i < p.length; i++) acc.push(acc[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const out = []; let j = 1;
  for (let i = 0; i < n; i++) { const w = acc.at(-1) * i / (n - 1); while (j < p.length - 1 && acc[j] < w) j++; const t = Math.min(1, Math.max(0, (w - acc[j - 1]) / (acc[j] - acc[j - 1] || 1))); out.push([p[j - 1][0] + (p[j][0] - p[j - 1][0]) * t, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * t]); }
  return out;
};
function settling(now) {
  if (!morph) return;
  const t = Math.min(1, (now - morph.t) / 170), e = 1 - (1 - t) ** 3;
  if (t >= 1) return settle();
  const p = morph.to.p, n = p.length / 3;
  morph.a ||= along(morph.from, n);
  const q = new Float32Array(p.length);
  for (let i = 0; i < n; i++) { q[i * 3] = morph.a[i][0] + (p[i * 3] - morph.a[i][0]) * e; q[i * 3 + 1] = morph.a[i][1] + (p[i * 3 + 1] - morph.a[i][1]) * e; q[i * 3 + 2] = p[i * 3 + 2]; }
  wipe();
  strokes(live2d(), [{ crayon: false, p: q }], place(half, tall, half ? LIP : DEPTH), k * ratio(), TINT[half]);
  requestAnimationFrame(settling);
}
function settle() { if (morph) { morph = undefined; wipe(); paint(); } }

const stage = $('stage');
let finger;
stage.addEventListener('pointerdown', (ev) => {
  snd.wake();
  if (S.p === 'show') { live?.poke(ev); return; }
  if (S.p !== 'draw' || finger !== undefined || ev.button > 0) return;
  ev.preventDefault();
  finger = ev.pointerId;
  try { stage.setPointerCapture(finger); } catch { /* already gone */ }
  $('nib')?.remove(); nib = undefined;
  down(toSheet(ev));
});
stage.addEventListener('pointermove', (ev) => {
  if (ev.pointerId !== finger) return;
  const all = ev.getCoalescedEvents?.() || [];
  (all.length ? all : [ev]).forEach((e) => move(toSheet(e)));
});
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(n, (ev) => { if (ev.pointerId === finger) { finger = undefined; up(); } });
stage.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
stage.addEventListener('contextmenu', (e) => e.preventDefault());

// keyboard pen
let nib;
function showNib() {
  let n = $('nib');
  if (!n) { n = el('i'); n.id = 'nib'; $('draw').append(n); }
  const [x, y] = place(half, tall, half ? LIP : DEPTH)(...nib);
  Object.assign(n.style, { position: 'absolute', left: x * k - 8 + 'px', top: y * k - 8 + 'px', width: '16px', height: '16px', borderRadius: '50%', border: '3px solid #211a4d', background: stroke ? '#211a4d' : '#fff' });
}
document.addEventListener('keydown', (ev) => {
  if ($('box').open || (ev.target !== stage && ev.target !== document.body)) return;
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
  if (S.p === 'show' && ev.key === ' ') { snd.wake(); live?.poke(); return ev.preventDefault(); }
  if (S.p !== 'draw' || locked || finger !== undefined || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (step) {
    const n = ev.shiftKey ? 5 : 16, [x, y] = step;
    nib ||= [200, ALONG / 2];
    const u = tall ? y : x, v = tall ? x : y;
    nib = [Math.min(DEPTH, Math.max(0, nib[0] + (half ? u : -u) * n)), Math.min(ALONG, Math.max(0, nib[1] + v * n))];
    move(nib); showNib(); ev.preventDefault();
  } else if (ev.key === ' ') {
    snd.wake(); nib ||= [200, ALONG / 2];
    if (!ev.repeat) stroke ? up() : down(nib);
    showNib(); ev.preventDefault();
  } else if (ev.key.toLowerCase() === 'z') undo();
  else if (ev.key === 'Enter') { finish(); ev.preventDefault(); }
});

function pickTool(t) { tool = t; $('pen').setAttribute('aria-pressed', t === 'pen'); $('crayon').setAttribute('aria-pressed', t === 'crayon'); }
function undo() {
  if (S.p !== 'draw' || locked) return;
  if (stroke) { stroke = undefined; finger = undefined; snd.rest(); wipe(); return; }
  settle();
  if (E.undo()) { keep(); paint(); }
}

// ---- the clock -------------------------------------------------------------------------------------------
function clockFace() {
  $('clock').style.visibility = set.noClock ? 'hidden' : '';
  $('pencil').firstElementChild.style.transform = `scaleX(${Math.max(0.02, S.l / SECONDS)})`;
  $('secs').textContent = Math.ceil(S.l);
}
function run() {
  const my = show; let last = performance.now(), sec = Math.ceil(S.l);
  const beat = (now) => {
    if (my !== show || locked || !started || set.noClock) return;
    const dt = Math.min(0.25, (now - last) / 1000); last = now;
    if (!$('box').open) S.l = Math.max(0, S.l - dt);
    clockFace();
    const s = Math.ceil(S.l);
    if (s <= 5 && s < sec && s > 0) { snd.tick(s); document.body.dataset.late = ''; }
    sec = s;
    if (S.l <= 0) {
      up(); finger = undefined;
      if (!E.count) { delete document.body.dataset.late; return unstart(); }
      locked = true; delete document.body.dataset.late; snd.bell(); toast(T.up, 900);
      setTimeout(() => { if (my === show) { locked = false; finish(); } }, 900);
      return;
    }
    requestAnimationFrame(beat);
  };
  requestAnimationFrame(beat);
}
function finish() {
  if (S.p !== 'draw' || locked) return;
  up(); finger = undefined; settle();
  if (!E.count) return toast(T.empty, 2200);
  S.p = S.k === 'start' ? 'folded' : 'show';
  keep(); snd.rustle(); enter(true);
}

// ---- after drawing ---------------------------------------------------------------------------------------
const result = (h) => { const p = T.parts[(tall ? 2 : 0) + h]; return [T.result[0], el('b', 'p' + h, T.result[0] ? p : p[0].toUpperCase() + p.slice(1)), `${T.result[1]}${E.doing(h)}.`]; };
function panel(animate) {
  const say = $('say'), acts = $('acts'), p = S.p;
  say.replaceChildren(); acts.replaceChildren(); $('private').textContent = '';
  if (p === 'draw') return idea();
  const act = (label, run, main) => { const b = el('button', 'act' + (main ? ' main' : ''), label); b.type = 'button'; b.onclick = () => { snd.wake(); run(b); }; acts.append(b); return b; };
  const lost = (l) => { if (l) say.append(el('span', '', l === 1 ? T.lossDetail : T.lossLines)); };
  if (p === 'folded') {
    const { code, loss } = E.link(false);
    say.textContent = shows(half) ? T.folded : T.noEnds; lost(loss);
    if (canShare) { act(T.send, (b) => send(T.shareHalf, code, b), true); act(T.copy, (b) => copy(code, b)); } else act(T.copy, (b) => copy(code, b), true); act(T.pass, passOver); act(T.again, drawAgain); act(T.idea, startFriend);
    $('private').textContent = T.privacy;
  } else if (p === 'closed') {
    say.textContent = T.closed;
    act(T.unfold, () => { S.p = 'show'; keep(); enter(true); }, true);
  } else {
    const { code, loss } = E.link(true), wait = animate && !calm();
    const name = el('strong', '', E.subject()); say.append(name);
    for (const h of [0, 1]) { const s = el('span', wait ? 'wait' : ''); s.append(...result(h)); say.append(s); }
    const n = E.loose().length; say.append(el('span', wait ? 'wait' : '', `${T.plasters(n)} ${T.poke}`)); lost(loss);
    const share = (b) => (canShare ? send(T.shareWhole, code, b) : copy(code, b));
    if (S.k === 'answer') act(canShare ? T.back : T.copyBack, share, true); else { act(T.newOne, startFriend, true); act(canShare ? T.sendPic : T.copy, share); }
    act(T.save, saveImage);
    if (S.k === 'answer') act(T.newOne, startFriend);
    if (S.k === 'house') act(T.another, startAnother);
    else if (S.k !== 'seen') act(T.again, drawAgain);
    $('private').textContent = T.privacy;
  }
}
/** Before the first line: another idea, or from the game's half to a sheet for two. */
function idea() {
  $('idea')?.remove();
  if (E.count || (S.k !== 'start' && S.k !== 'house')) return;
  const b = el('button', 'act', S.k === 'start' ? T.idea : T.newOne); b.type = 'button'; b.id = 'idea'; b.onclick = () => { leaveSheet(); startFriend(); };
  $('ask').append(b);
}
// on a phone the system's own menu, elsewhere a copied link
const canShare = !!navigator.share && matchMedia('(pointer: coarse)').matches;
const address = (code) => {
  let framed = true; try { framed = window.top !== window.self; } catch { /* other origin: framed */ }
  return (framed || !/^https?:$/.test(location.protocol) ? HOME : location.origin + location.pathname) + '#' + code;
};
async function send(text, code, b) {
  try { await navigator.share({ text, url: address(code) }); return; } catch (e) { if (e.name === 'AbortError') return; }
  copy(code, b);
}
async function copy(code, b) {
  const url = address(code), old = b.textContent;
  try { await navigator.clipboard.writeText(url); b.textContent = T.copied; setTimeout(() => { b.textContent = old; }, 1800); } catch {
    dialog((d) => { const t = el('textarea'); t.readOnly = true; t.value = url; d.append(el('p', '', T.noCopy), t); setTimeout(() => t.select(), 50); });
  }
}
let toasting;
function toast(text, ms) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toasting); toasting = setTimeout(() => { t.hidden = true; }, ms); }

// ---- the unfolding ---------------------------------------------------------------------------------------
let live;
function hashOf(list) { let h = 7; for (const s of list) for (let i = 0; i < s.p.length; i += 9) h = (h * 31 + Math.round(s.p[i] + s.p[i + 1] * 3)) >>> 0; return h; }
function creature(my) {
  const halves = [E.lines(0), E.lines(1)], loose = E.loose(), voices = halves.map(hashOf);
  const W = box.W, H = box.H;
  let frame = 1, dance = -1, pokes = [], raf = 0, timer = 0, quiet = 0, last = 0;
  const me = {
    n: loose.length, z: 1, loose, voices,
    paint(now = performance.now()) {
      const c = $('alive').getContext('2d'), kk = k * ratio(), moving = dance >= 0 || pokes.length;
      c.setTransform(1, 0, 0, 1, 0, 0);
      const t = dance >= 0 ? (now - dance) / 1000 : 9, D = t < 2.6 ? Math.min(1, t * 5) * Math.min(1, (2.6 - t) * 2) : 0;
      const hits = pokes.map((p) => ({ ...p, a: (now - p.t) / 1000 }));
      const bend = !moving ? undefined : (x, y) => {
        const lift = 0.35 + 0.65 * (1 - y / H), side = tall ? y / H : x / W;
        let dx = D * 20 * Math.sin(t * 9 + y * 0.005), dy = -D * 62 * lift * Math.abs(Math.sin(t * 7 + side * 1.7));
        for (const p of hits) { const w = Math.exp(-3.2 * p.a) * Math.sin(17 * p.a) * Math.exp(-(((x - p.x) ** 2 + (y - p.y) ** 2) / 260000)); dx += (x - p.x) * 0.45 * w; dy += (y - p.y) * 0.3 * w - 90 * w; }
        return [x + dx, y + dy];
      };
      whole(c, kk, tall, halves, loose, { n: me.n, last: me.z, bend, frame: calm() ? 0 : frame });
    },
    loop() {
      if (raf || my !== show) return;
      const beat = (now) => {
        raf = 0;
        if (my !== show || document.hidden) return;
        if (now - last > 130) { frame = frame % 4 + 1; last = now; }
        pokes = pokes.filter((p) => now - p.t < 1600);
        if (dance >= 0 && now - dance > 2600) dance = -1;
        me.paint(now);
        if (dance >= 0 || pokes.length) raf = requestAnimationFrame(beat); else me.idle();
      };
      raf = requestAnimationFrame(beat);
    },
    /** Between pokes the lines only breathe, seven times a second, and stop after a while. */
    idle() {
      clearTimeout(timer);
      if (calm() || my !== show || document.hidden || ++quiet > 130) return;
      timer = setTimeout(() => { if (raf || my !== show) return; frame = frame % 4 + 1; me.paint(); me.idle(); }, 150);
    },
    dance() { quiet = 0; if (!calm()) { dance = performance.now(); me.loop(); } },
    poke(ev) {
      if (locked) return;
      let x = W / 2, y = H / 2;
      if (ev) { const r = $('alive').getBoundingClientRect(); x = (ev.clientX - r.left) / k; y = (ev.clientY - r.top) / k; if (x < 0 || y < 0 || x > W || y > H) return; }
      quiet = 0;
      snd.voice(...voices, (tall ? y : x) > DEPTH ? 1 : 0);
      if (!calm()) { pokes.push({ x, y, t: performance.now() }); if (pokes.length > 4) pokes.shift(); me.loop(); }
    },
  };
  return me;
}
async function reveal(animate) {
  const my = show, lines = [...$('say').querySelectorAll('.wait')];
  live = creature(my);
  if (!animate || calm()) { live.paint(); live.idle(); if (animate) { snd.rustle(); snd.tada(); } return; }
  locked = true;
  const top = S.k === 'seen' ? 1 - E.first : E.first, w = $('whole'), f = $('flap'), alive = $('alive'), at = shift(top);
  const dead = () => my !== show;
  live.n = 0; alive.hidden = true;
  f.style.transform = turn(180, top); w.style.transform = at;
  snd.roll(0.75);
  await w.animate([0, 2, -2, 3, -3, 4, -4, 5, -5, 0].map((a) => ({ transform: `${at} rotate(${a / 2}deg)` })), { duration: 750 }).finished.catch(() => {});
  if (dead()) return;
  snd.rustle();
  const o = { duration: 850, easing: 'cubic-bezier(.5, 0, .25, 1)', fill: 'forwards' };
  const a = [f.animate([{ transform: turn(180, top) }, { transform: turn(0, top) }], o), w.animate([{ transform: at }, { transform: 'none' }], o)];
  await Promise.all(a.map((x) => x.finished)).catch(() => {});
  f.style.transform = turn(0, top); w.style.transform = ''; a.forEach((x) => x.cancel());
  if (dead()) return;
  revealing = false; size();
  await pause(350);
  for (let i = 1; i <= live.loose.length && !dead(); i++) {
    live.n = i; if (i < 12) snd.plaster(i);
    for (const z of [1.7, 1.25, 0.9, 1]) { live.z = z; live.paint(); await pause(i < 7 ? 34 : 14); if (dead()) return; }
    await pause(i < 7 ? 90 : 20);
  }
  if (dead()) return;
  locked = false; live.dance(); snd.tada();
  await pause(420);
  if (!dead()) snd.voice(...live.voices);
  for (const l of lines) { if (dead()) return; l.className = 'pop'; await pause(520); }
}

// ---- picture file ----------------------------------------------------------------------------------------
function picture() {
  const c = el('canvas'), W = tall ? 1080 : 1200, m = 48, sw = W - m * 2, kk = sw / box.W, sh = box.H * kk;
  const g = c.getContext('2d'), font = (n, w = 800) => { g.font = `${w} ${n}px "Avenir Next", "Trebuchet MS", "Segoe UI", Roboto, system-ui, sans-serif`; };
  const wrap = (t, w) => { const out = ['']; for (const x of t.split(' ')) { const n = (out.at(-1) + ' ' + x).trim(); if (g.measureText(n).width > w && out.at(-1)) out.push(x); else out[out.length - 1] = n; } return out; };
  font(32, 500);
  const body = [0, 1].flatMap((h) => wrap(result(h).map((x) => x.textContent ?? x).join(''), sw));
  c.width = W; c.height = Math.ceil(m + sh + 84 + body.length * 42 + 84);
  g.fillStyle = '#b9a8e4'; g.fillRect(0, 0, W, c.height);
  g.fillStyle = '#a08cd4'; g.fillRect(m, m + 8, sw, sh);
  g.save(); g.translate(m, m); g.beginPath(); g.rect(0, 0, sw, sh); g.clip(); whole(g, kk, tall, [E.lines(0), E.lines(1)], E.loose()); g.restore();
  g.fillStyle = '#211a4d'; font(48); let y = m + sh + 66; g.fillText(E.subject(), m, y, sw);
  font(32, 500); for (const l of body) g.fillText(l, m, y += 42);
  mark(g, m, y + 34, 0.52);
  font(24, 500); g.textAlign = 'right'; g.fillText(HOME.replace(/^https:..|.$/g, ''), W - m, y + 66);
  return c;
}
function mark(g, x, y, z) {
  const p = new Path2D($('mark').getAttribute('d'));
  for (const low of [0, 1]) {
    g.save(); g.translate(x + low * 4 * z, y); g.scale(z, z); g.beginPath(); g.rect(-20, low ? 30 : -20, 660, low ? 60 : 50); g.clip();
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#211a4d'; g.lineWidth = 12; g.stroke(p);
    if (low) { g.strokeStyle = '#b9a8e4'; g.lineWidth = 5; g.stroke(p); }
    g.restore();
  }
}
function saveImage() {
  picture().toBlob((b) => {
    if (!b) return;
    const url = URL.createObjectURL(b), a = el('a'); a.href = url; a.download = 'your-half-please.png'; a.click();
    dialog((d, foot) => {
      const i = el('img'); i.src = url; i.alt = E.subject(); d.append(i, el('p', '', T.hold));
      let f; try { f = new File([b], 'your-half-please.png', { type: 'image/png' }); } catch { return; }
      if (navigator.canShare?.({ files: [f] })) foot.append(button(T.shareImg, () => navigator.share({ files: [f] }).catch(() => {})));
    }, () => setTimeout(() => URL.revokeObjectURL(url), 60000));
  }, 'image/png');
}

// ---- drawer and menu -------------------------------------------------------------------------------------
const button = (t, f, main) => { const b = el('button', 'act' + (main ? ' main' : ''), t); b.type = 'button'; b.onclick = () => f(b); return b; };
let onClose;
function dialog(fill, closed) {
  if ($('box').open) $('box').close();
  const d = $('boxIn'), foot = el('div', 'acts'); d.replaceChildren(); fill(d, foot);
  foot.append(button(T.close, () => $('box').close())); d.append(foot);
  onClose = closed; $('box').showModal(); $('box').scrollTop = 0;
}
$('box').addEventListener('close', () => { onClose?.(); onClose = undefined; });
$('box').addEventListener('click', (e) => { if (e.target === $('box')) { const r = $('box').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('box').close(); } });
const leaveSheet = () => { if (S.p === 'draw') { up(); finger = undefined; keep(); } };
async function openDrawer() {
  leaveSheet();
  small ||= await engine(langIndex);
  dialog((d) => {
    const list = store.sheets().filter((e) => small.resume(e.c, e.m));
    d.append(el('h2', '', T.drawer), el('p', '', list.length ? T.drawerSay : T.drawerNone));
    const pile = el('div', 'pile'); d.append(pile);
    for (const e of list) {
      small.resume(e.c, e.m);
      const card = el('div', 'card'), go = el('button'), c = el('canvas'), t = small.tall, open = e.p === 'show', z = 0.2;
      go.type = 'button'; go.className = '';
      c.width = c.height = Math.round(1024 * z * 1.5);
      const g = c.getContext('2d');
      if (open) { const W = t ? 1024 : 1536, H = t ? 1536 : 1024; g.translate((1536 - W) / 2 * z, (1536 - H) / 2 * z); whole(g, z, t, [small.lines(0), small.lines(1)], small.loose()); }
      else {
        // a hidden half stays hidden here too
        const mine = e.p === 'closed' ? [] : small.lines(e.m), W = t ? ALONG : DEPTH, H = t ? DEPTH : ALONG, q = z * 1.4;
        g.translate((c.width - W * q) / 2, (c.height - H * q) / 2); g.fillStyle = '#fdfdff'; g.fillRect(0, 0, W * q, H * q);
        g.beginPath(); g.rect(0, 0, W * q, H * q); g.clip(); strokes(g, mine, place(e.m, t, e.m ? 0 : DEPTH), q, TINT[e.m]);
      }
      go.append(c, small.subject(), el('small', '', e.p === 'show' ? T.finished : e.p === 'draw' ? T.unfinished : T.waiting));
      go.onclick = () => { $('box').close(); clearHash(); const now = store.sheets().find((x) => x.i === e.i) || e; if (take(now)) { keep(); enter(); } };
      const bin = el('button', 'bin', '×'); bin.type = 'button'; bin.setAttribute('aria-label', T.remove);
      bin.onclick = () => { store.remove(e.i); const back = button(T.putBack, () => { store.restore(e); card.replaceChildren(go, bin); }); card.replaceChildren(el('p', '', T.removed), back); back.focus(); };
      card.append(go, bin); pile.append(card);
    }
  });
}
function openMenu() {
  const go = (f) => () => { $('box').close(); leaveSheet(); f(); };
  dialog((d) => {
    const a = el('div', 'acts'), check = (t, key, f) => { const l = el('label'), i = el('input'); i.type = 'checkbox'; i.checked = set[key]; i.onchange = () => { set[key] = i.checked; store.keep(set); f?.(); }; l.append(i, t); return l; };
    a.append(button(T.newOne, go(startFriend), true), button(T.today, go(() => startDaily())), button(T.another, go(startAnother)));
    d.append(el('p', '', T.about), a, check(T.noClock, 'noClock', () => { clockFace(); if (!set.noClock && started && !locked && S.p === 'draw') run(); }), check(T.calm, 'calm'), el('p', '', T.privacy), el('p', '', T.keys));
  });
}
function sound() { $('sound').setAttribute('aria-pressed', set.sound); snd.setSound(set.sound); }

// ---- start -----------------------------------------------------------------------------------------------
document.documentElement.lang = lang;
for (const t of ['pen', 'crayon', 'undo']) $(t).lastElementChild.textContent = T[t];
$('done').textContent = T.done; $('made').textContent = T.made; $('source').textContent = T.source;
icon('drawer', T.drawer); icon('sound', T.sound); icon('more', T.more); stage.setAttribute('aria-label', T.stage);
$('pen').onclick = () => pickTool('pen'); $('crayon').onclick = () => pickTool('crayon');
$('undo').onclick = undo; $('done').onclick = () => { snd.wake(); finish(); };
$('drawer').onclick = openDrawer; $('more').onclick = openMenu;
$('sound').onclick = () => { set.sound = !set.sound; store.keep(set); snd.wake(); sound(); };
sound();
new ResizeObserver(() => size()).observe(stage);
addEventListener('hashchange', () => { leaveSheet(); if (location.hash.length > 1 && !openLink()) { toast(T.broken, 7000); clearHash(); } });
addEventListener('pagehide', () => { if (S) leaveSheet(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S) leaveSheet(); snd.rest(); } else if (S?.p === 'show') live?.loop(); });
document.addEventListener('gesturestart', (e) => e.preventDefault());

engine(langIndex).then((e) => { E = e; begin(); }).catch(() => { document.body.dataset.phase = 'draw'; toast('The game did not load. Reload the page.', 1e6); });
