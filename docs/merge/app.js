import { Scene } from "./scene.js";
import { NAMES } from "./ghosts.js";
import * as store from "./store.js";
import * as audio from "./sound.js";

const $ = (id) => document.getElementById(id);
const RADIUS = [0.40, 0.51, 0.64, 0.79, 0.96, 1.15, 1.37, 1.62, 1.90, 2.22];
const HOME = "https://kolesnikovvr.github.io/pocket-games/merge/";
const SAILING = 0, ARRIVED = 1;
const TICK = 1 / 60;

const canvas = $("scene");
const scene = new Scene(canvas);
scene.font = getComputedStyle(document.body).fontFamily;
const prefs = store.settings();
if (prefs.motion === null) prefs.motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;

let rules, seed = 0, day = 0, log = [], state, before = new Map();
let raw = 0, aim = 0, pressed = false, wish = 0, ended = 0, moved = false, tick = 0, shownCoins = 0, leanWas = 0, swayWas = 0;
let slot = "day", push = 0, dwell = 0, inside = false, cause = "", causeAt = -999, warned = new Map();
const BESIDE = 5.4; // past here a finger is beside the boat

// ---------- which crossing ----------
// Day 1 is 24 December 2026, by the player's own calendar.
function dayNumber() {
  const d = new Date();
  return Math.max(1, Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 24)) / 864e5) + 1);
}
const daySeed = (n) => (Math.imul(n, 0x9e3779b1) ^ 0x5eaf00d) >>> 0;
const freeSeed = () => Math.floor(Math.random() * 1e6);
function linkedSeed() {
  const m = /^#(\d{1,6})$/.exec(location.hash);
  return m ? Number(m[1]) : null;
}

function read() {
  const at = rules.view() >> 2, f = new Float32Array(rules.memory.buffer);
  const h = f.subarray(at, at + 32);
  const s = {
    tick, frame: h[0], coins: h[1], lost: h[2], dropped: h[3], chain: h[4], bestChain: h[5], biggest: h[6], end: h[7],
    wait: h[8], tip: h[9], lean: h[16], hold: h[17], reach: h[18], total: h[19], splashes: Array.from(h.subarray(20, 30)), breath: h[30], heave: h[31],
    ready: h[14] === 1, idle: h[15] === 1, bodies: [], touches: [], events: [],
  };
  let p = at + 32;
  for (let i = 0; i < h[11]; i++, p += 7) s.bodies.push({ id: f[p], kind: f[p + 1], x: f[p + 2], y: f[p + 3], r: f[p + 4], angle: f[p + 5], age: f[p + 6] });
  for (let i = 0; i < h[12]; i++, p += 3) s.touches.push({ i: f[p], x: f[p + 1], y: f[p + 2] });
  for (let i = 0; i < h[13]; i++, p += 6) s.events.push({ type: f[p], x: f[p + 1], y: f[p + 2], kind: f[p + 3], more: f[p + 4], pay: f[p + 5] });
  return s;
}

function begin(newSeed, newDay, newSlot) {
  seed = newSeed; day = newDay; slot = newSlot; log = []; raw = 0; aim = 0; push = 0; dwell = 0; causeAt = -999; warned.clear(); wish = 0; ended = 0; shownCoins = 0; leanWas = 0; swayWas = 0;
  before.clear();
  scene.clear();
  rules.start(seed);
  state = read();
  $("card").hidden = true;
  $("manual").hidden = true;
  $("today").setAttribute("aria-pressed", String(day > 0));
  $("free").setAttribute("aria-pressed", String(day === 0));
  label();
}

function resume(which) {
  const r = store.round(which);
  if (!r || (which === "day" && (r.day !== dayNumber() || r.seed !== daySeed(r.day)))) return false;
  begin(r.seed, which === "day" ? r.day : 0, which);
  let frame = 0;
  for (let i = 0; i < r.log.length; i += 2) {
    while (frame < r.log[i]) {
      const now = rules.step();
      if (now === frame) { store.forgetRound(which); return false; }
      frame = now;
    }
    const at = r.log[i + 1] >> 1;
    if (r.log[i + 1] & 1) rules.drop_at(at); else rules.aim(at);
    if (Math.abs(at) < 400) raw = aim = at / 64;
  }
  log = r.log;
  state = read();
  shownCoins = state.coins;
  if (state.end !== SAILING) { store.forgetRound(which); return false; }
  moved = true;
  label();
  return true;
}

function label() {
  $("where").textContent = `${day ? `Crossing ${day}` : `Free crossing #${seed}`}, ${state.dropped} of ${state.total} aboard`;
}

// ---------- playing ----------
function hold(x) {
  raw = Math.max(-state.reach, Math.min(state.reach, x));
  const at = Math.round(raw * 8) * 8;
  aim = at / 64;
}
function move() {
  if (state.end !== SAILING) return;
  const at = Math.round(aim * 64);
  if (Math.abs(at / 64 - state.hold) > 0.01) {
    rules.aim(at);
    log.push(state.frame, at * 2);
  }
}
function release() {
  const at = Math.round(aim * 64);
  const frame = state.frame;
  if (!rules.drop_at(at)) return false;
  log.push(frame, at * 2 + 1);
  moved = true;
  audio.letGo();
  scene.fresh = 0;
  store.keepRound(slot, { seed, day, log });
  return true;
}
// He leaps on the rim and the boat heaves over to that side.
function heave(side) {
  if (state.end !== SAILING || state.dropped >= state.total || state.heave) return;
  if (state.breath < 1) { audio.winded(); scene.gasp = 0.5; return; }
  const at = side * 512;
  rules.aim(at);
  log.push(state.frame, at * 2);
  store.keepRound(slot, { seed, day, log });
  audio.heave();
  scene.leap(side);
  causeAt = tick;
}

function advance() {
  tick++;
  before = new Map(state.bodies.map((b) => [b.id, b]));
  if (state.dropped < state.total) hold(raw);
  if (keys.size === 1) hold(raw + [...keys][0] * TICK * 7);
  if (push) { heave(push); push = 0; }
  // Sliding off the boat heaves it too, but only if the finger stays there.
  if (pressed && beside && inside && ++dwell === 14) heave(beside);
  move();
  if (wish > 0) {
    wish--;
    if (state.ready && release()) wish = 0;
  }
  rules.step();
  const was = state;
  state = read();
  for (const e of state.events) happen(e);
  watchRim();
  const sway = state.lean - leanWas;
  leanWas = state.lean;
  if (sway * swayWas < 0 && Math.abs(state.lean) > 0.16) audio.creak(Math.abs(state.lean));
  if (sway) swayWas = sway;
  if (was.dropped !== state.dropped || tick === 1) label();
  if (state.end !== SAILING && !ended) {
    ended = tick;
    audio.landfall(state.end === ARRIVED);
    finish();
  }
}

function happen(e) {
  if (e.type === 0) {
    audio.thud(e.kind, e.more);
    scene.poke(e.x, e.y, Math.min(5, e.more * 0.28));
  } else if (e.type === 1 || e.type === 3) {
    const chain = e.more, swept = e.type === 3;
    const bigger = Math.min(9, e.kind + 1);
    audio.boo(bigger, chain);
    if (swept) {
      audio.swept(chain);
      // Now the lesson about heaving has been learned.
      if (!prefs.heaved) { prefs.heaved = true; store.keepSettings(prefs); }
    }
    scene.puff(e.x, e.y, bigger, RADIUS[bigger], e.pay, chain, swept);
    scene.poke(e.x, e.y, 2 + bigger * 0.4);
    if (bigger >= 7 && scene.met !== bigger) { scene.met = bigger; say(`Now aboard: ${NAMES[bigger]}`); }
  } else {
    audio.splash(e.kind);
    scene.splash(e.x, e.kind);
    const toward = -state.lean * Math.sign(e.x);
    cause = tick - causeAt < 130 ? "heaved over!" : toward > 0.13 ? "slid off!" : "no room!";
    scene.say(e.x, cause);
    scene.scare = 1.2;
    if (navigator.vibrate && prefs.motion && navigator.userActivation?.hasBeenActive) navigator.vibrate(40);
    say(`${NAMES[e.kind]} fell in. ${Math.max(0, 3 - state.lost)} lifebelts left.`);
  }
}
// Who is about to go: past the last plank, on the outer half of the rim or beyond it.
function watchRim() {
  const s = Math.sin(state.lean), c = Math.cos(state.lean);
  for (const b of state.bodies) {
    const x = c * b.x + s * b.y, y = c * b.y - s * b.x;
    b.risk = b.age > 30 && Math.abs(x) > 4.45 && y > 5.3 ? Math.sign(x) : 0;
    if (!b.risk) continue;
    scene.danger[b.risk > 0 ? 1 : 0] = 0.5;
    if (tick - (warned.get(b.id) || -999) > 120) audio.warn();
    warned.set(b.id, tick);
  }
}
const say = (text) => { $("say").textContent = text; };

// ---------- the end of a crossing ----------
let shared = "";
const cap = (t) => t[0].toUpperCase() + t.slice(1);
function finish() {
  store.forgetRound(slot);
  const arrived = state.end === ARRIVED;
  const r = store.records();
  const fresh = state.coins > r.best;
  r.best = Math.max(r.best, state.coins);
  let line = r.best && !fresh ? `Your best: ${r.best.toLocaleString("en")}` : "Your best so far";
  let tries = 0;
  if (day) {
    if (r.day !== day) { r.day = day; r.tries = 0; r.first = state.coins; r.dayBest = 0; }
    tries = ++r.tries;
    r.dayBest = Math.max(r.dayBest, state.coins);
    line = tries === 1 ? "First try today" : `Try ${tries} today. First try: ${r.first.toLocaleString("en")}`;
  }
  store.keepRecords(r);
  const trail = state.splashes.map((n, i) => (i * 10 >= state.dropped ? "▪️" : n ? "💦" : "👻")).join("");
  const title = arrived ? (state.lost ? "The far bank, mostly dry" : "The far bank, everyone dry") : "Three overboard. We're going back.";
  $("card-title").textContent = title;
  $("card-coins").textContent = `${state.coins.toLocaleString("en")} coins`;
  $("card-trail").textContent = trail;
  $("card-facts").textContent = `Biggest: ${NAMES[state.biggest]}. Longest chain: ${state.bestChain}.${arrived ? ` Paid on arrival: ${state.tip.toLocaleString("en")}.` : ""}`;
  $("card-best").textContent = line;
  $("copy").textContent = "Copy result";
  $("other").textContent = day ? "Free crossing" : "New passengers";
  shared = [
    `Overboo, ${day ? `crossing ${day}` : `free crossing #${seed}`}`,
    `${state.coins.toLocaleString("en")} coins, ${arrived ? "reached the far bank" : `turned back at ${state.dropped} of ${state.total}`}`,
    trail,
    `Biggest: ${NAMES[state.biggest]}, longest chain ${state.bestChain}${tries ? `, try ${tries}` : ""}`,
    day ? HOME : `${HOME}#${seed}`,
  ].join("\n");
  say(`${title} ${state.coins} coins. ${cap(line)}.`);
  const mine = tick;
  setTimeout(() => { if (ended === mine) { $("card").hidden = false; $("copy").focus({ preventScroll: true }); } }, 1300);
}

$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(shared);
    $("copy").textContent = "Copied";
  } catch {
    $("manual").hidden = false;
    $("manual").value = shared;
    $("manual").focus();
    $("manual").select();
    $("copy").textContent = "Select and copy below";
  }
};

// ---------- hands ----------
const at = (e) => scene.worldX(e.clientX);
let beside = 0;
const side = (x) => (Math.abs(x) > BESIDE ? Math.sign(x) : 0);
canvas.addEventListener("pointerdown", (e) => {
  if (e.button || !e.isPrimary) return;
  audio.wake();
  canvas.focus({ preventScroll: true });
  try { canvas.setPointerCapture(e.pointerId); } catch { /* already gone */ }
  pressed = true;
  beside = side(at(e));
  inside = !beside;
  dwell = 0;
  if (beside) push = beside; // a tap beside the boat
  else hold(at(e));
});
canvas.addEventListener("pointermove", (e) => { 
  if (!e.isPrimary || !(pressed || e.pointerType === "mouse")) return;
  const now = side(at(e));
  if (now !== beside) dwell = 0;
  beside = now;
  if (!now) { inside = true; hold(at(e)); }
});
canvas.addEventListener("pointerup", (e) => {
  if (!pressed || !e.isPrimary) return;
  pressed = false;
  audio.wake();
  // Letting go beside the boat or over the buttons drops nobody.
  if (beside || e.clientY > innerHeight - 66) return;
  hold(at(e));
  wish = 30; // a tap slightly too early still counts
});
canvas.addEventListener("pointercancel", () => { pressed = false; });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

const keys = new Set();
addEventListener("keydown", (e) => {
  if (elsewhere) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const button = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement;
  const k = e.key.toLowerCase();
  if (e.repeat && (k === "q" || k === "e")) return;
  if (k === "q" || k === "e") { audio.wake(); push = k === "q" ? -1 : 1; }
  else if (k === "arrowleft" || k === "a") keys.add(-1);
  else if (k === "arrowright" || k === "d") keys.add(1);
  else if (k === "arrowdown" || (!button && (k === " " || k === "enter"))) { if (!e.repeat) { audio.wake(); wish = 30; } }
  else if (k === "r") { if (!e.repeat) $("restart").click(); }
  else if (k === "m") $("sound").click();
  else return;
  e.preventDefault();
});
addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (k === "arrowleft" || k === "a") keys.delete(-1);
  if (k === "arrowright" || k === "d") keys.delete(1);
});
addEventListener("blur", () => { keys.clear(); pressed = false; });
addEventListener("resize", () => scene.resize());

function show() {
  $("sound").textContent = prefs.sound ? "Sound on" : "Sound off";
  $("motion").textContent = prefs.motion ? "Motion on" : "Motion off";
  document.body.classList.toggle("calm", !prefs.motion);
  scene.motion = prefs.motion;
  audio.sound(prefs.sound);
}
$("sound").onclick = () => { prefs.sound = !prefs.sound; show(); audio.wake(); store.keepSettings(prefs); };
$("motion").onclick = () => { prefs.motion = !prefs.motion; show(); store.keepSettings(prefs); };
function fresh(s, d, where) {
  if (where !== "link" && location.hash) history.replaceState(null, "", location.pathname + location.search);
  store.forgetRound(where);
  begin(s, d, where);
  canvas.focus({ preventScroll: true });
}
// Ten ghosts in, a round is worth a second thought.
let asked = null;
function sure(button, act) {
  if (state.end !== SAILING || state.dropped < 10 || asked === button) { calm(); act(); return; }
  calm();
  asked = button;
  button.dataset.text = button.textContent;
  button.textContent = "Sure?";
  setTimeout(() => { if (asked === button) calm(); }, 2600);
}
function calm() {
  if (asked) asked.textContent = asked.dataset.text;
  asked = null;
}
const again = () => fresh(seed, day, slot);
const newFree = () => fresh(freeSeed(), 0, "free");
const leave = () => { calm(); if (location.hash) history.replaceState(null, "", location.pathname + location.search); };
$("restart").onclick = () => sure($("restart"), again);
$("again").onclick = again;
$("other").onclick = newFree;
// Going to the other crossing keeps this one where it is.
$("today").onclick = () => {
  if (slot === "day" && day === dayNumber() && state.end === SAILING) return;
  leave();
  if (!resume("day")) fresh(daySeed(dayNumber()), dayNumber(), "day");
};
$("free").onclick = () => {
  if (slot !== "free") { leave(); if (!resume("free")) newFree(); } else sure($("free"), newFree);
};
function openLink() {
  const s = linkedSeed();
  if (s === null) return false;
  const saved = store.round("link");
  if (!(saved && saved.seed === s && resume("link"))) fresh(s, 0, "link");
  return true;
}
addEventListener("hashchange", openLink);

// ---------- one tab at a time ----------
// The tab opened last plays and saves. An older one stops, so that it cannot save over it.
let elsewhere = false;
addEventListener("storage", (e) => {
  if (!store.isTabKey(e.key) || store.isMine() || elsewhere) return;
  elsewhere = true;
  audio.sound(false);
  $("moved").hidden = false;
  $("card").hidden = true;
  $("here").focus({ preventScroll: true });
});
$("here").onclick = () => location.reload();

// ---------- the clock ----------
let last = 0, left = 0;
function frame(now) {
  if (elsewhere) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  left = Math.min(left + dt, TICK * 5);
  while (left >= TICK) { left -= TICK; advance(); }
  draw(left / TICK, dt, now / 1000);
}

// Between two ticks everything is drawn part of the way, so fast screens stay smooth.
function draw(part, dt, time) {
  const mix = (a, b) => a + (b - a) * part;
  const bodies = state.bodies.map((b) => {
    const a = before.get(b.id);
    return a ? { ...b, x: mix(a.x, b.x), y: mix(a.y, b.y), r: mix(a.r, b.r), angle: mix(a.angle, b.angle) } : b;
  });
  const waiting = state.end === SAILING && state.dropped < state.total;
  const kind = waiting && state.wait < 20 ? rules.passenger(state.dropped) : null;
  const next = state.dropped + 1 < state.total && state.end === SAILING ? rules.passenger(state.dropped + 1) : null;
  scene.draw({ ...state, bodies, aim, kind, next, radius: kind === null ? 0 : RADIUS[kind], progress: state.dropped / state.total }, dt, time);
  if (!moved) hint(time);
  scene.teach = moved && !prefs.heaved && state.dropped >= 5;
  shownCoins += (state.coins - shownCoins) * Math.min(1, dt * 9);
  const c = String(Math.round(shownCoins));
  if ($("coins").textContent !== c) $("coins").textContent = c;
}

// Until the first drop, a finger shows how it is done.
function hint(time) {
  const { c, u } = scene;
  const t = prefs.motion ? (time * 0.45) % 1 : 0.3;
  const swing = t < 0.7 ? Math.sin((t / 0.7) * 6.283) * 2.4 : 0;
  const lift = t < 0.7 ? 0 : 0.5;
  const x = scene.X(swing), y = scene.Y(7 + lift);
  c.fillStyle = "#fff6e6cc";
  c.beginPath(); c.arc(x, y, u * (lift ? 0.45 : 0.62), 0, 7); c.fill();
  c.strokeStyle = "#43173d";
  c.lineWidth = u * 0.08;
  c.stroke();
  c.font = `700 ${Math.max(15, u * 0.55)}px ${scene.font}`;
  c.textAlign = "center";
  c.fillStyle = "#43173d";
  c.fillText("Slide to lean the boat.", scene.cx, scene.Y(9.1));
  c.fillText("Let go to drop.", scene.cx, scene.Y(8.35));
}

async function load() {
  store.signIn();
  const bytes = await (await fetch("overboo.wasm")).arrayBuffer();
  rules = (await WebAssembly.instantiate(bytes, {})).instance.exports;
  show();
  if (!openLink() && !resume("day")) begin(daySeed(dayNumber()), dayNumber(), "day");
  requestAnimationFrame(frame);
}
load().catch(() => {
  const p = document.createElement("p");
  p.className = "stuck";
  p.textContent = "The boat did not load. Check the connection and reload the page.";
  document.body.append(p);
});
