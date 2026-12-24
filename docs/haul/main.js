import { Scene, signIcon, SIGN_INK } from "./scene.js";
import { INK, creature, beetle, egg, part, ell, poly, line, curve } from "./creatures.js";
import { KINDS, PLACES, LENGTHS, LINES, YARD_HELP, CAUSES, WOOL } from "./words.js";
import * as sound from "./sound.js";

const $ = (id) => document.getElementById(id);
const PRE = "formerly-dung/";
const URL_HERE = "https://kolesnikovvr.github.io/pocket-games/haul/";
const DT = 1 / 120;
const PLACE_INK = ["#9FE3D0", "#A5CDF7", "#FFC49A", "#FFC9DD", "#C6B2F4", "#FFD55A", "#F2616A"];

// ---------- storage: blocked or damaged storage must never stop the game ----------
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(PRE + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(PRE + k, JSON.stringify(v)); } catch { /* the game goes on without saving */ } },
};
const kept = store.get("settings");
const settings = {
  muted: kept?.muted === true,
  calm: typeof kept?.calm === "boolean" ? kept.calm : matchMedia("(prefers-reduced-motion: reduce)").matches,
};
const keepSettings = () => store.set("settings", settings);

const w = await fetch("haul.wasm").then((r) => r.arrayBuffer()).then((b) => WebAssembly.instantiate(b)).then((r) => r.instance.exports)
  .catch((e) => { $("late").classList.add("now"); throw e; });
// The call comes first: it may grow the memory, and that detaches every older view of it.
const words = (at, n) => new Uint32Array(w.memory.buffer, at, n);
const floats = (at, n) => new Float32Array(w.memory.buffer, at, n);
let stored = "";
function readSave() {
  const d = store.get("save"), n = w.save_size(); stored = JSON.stringify(d);
  const ok = Array.isArray(d) && d.length <= 200;
  if (ok) words(w.save_buffer(), n).set(d.slice(0, n).map((x) => (Number.isFinite(x) && x >= 0 ? x : 0)));
  w.load(ok ? Math.min(n, d.length) : 0, (Math.random() * 2 ** 32) >>> 0);
}
readSave();
const save = () => { w.save(); const a = [...words(w.save_buffer(), w.save_size())]; stored = JSON.stringify(a); store.set("save", a); };
/** Another tab may have played on. Take what it saved before changing anything. */
function sync() {
  const now = store.get("save");
  if (!Array.isArray(now) || JSON.stringify(now) === stored) return false;
  readSave(); return true;
}
function meta() {
  const m = [...words(w.meta(), 97)];
  return { crumbs: m[0], kit: m.slice(1, 6), price: m.slice(6, 11), got: m.slice(11, 35), open: m.slice(35, 42), found: m[42], ended: !!m[43], hauls: m[44], breaks: m[45], best: m[46], day: m[47], dayBest: m[48], odds: (r) => m.slice(49 + r * 4, 53 + r * 4), opens: m.slice(73, 80), pay: m.slice(80, 87), yard: m.slice(87, 90), lost: m.slice(90, 97) };
}
const today = () => Math.floor(Date.now() / 86400000);

// ---------- state ----------
const scene = new Scene($("stage"));
scene.calm = settings.calm;
let mode = "yard"; // yard, haul, hatch, broken, over
let place = 0, endless = 0, kind = 0, land = null, crumbList = [], v = null;
let pull = 0, keys = { l: false, r: false }, face = 1, fails = 0, daily = false, paused = false, usesKeys = false;
const known = store.get("lessons");
const blank = () => ({ dug: 0, hopped: false, skips: 0 });
const lessons = Object.assign(blank(), { dug: known?.dug === 1 ? 1 : 0, hopped: known?.hopped === true, skips: known?.skips > 2 ? 3 : 0 });
const keepLessons = () => store.set("lessons", { dug: lessons.dug >= 0.35 ? 1 : 0, hopped: lessons.hopped, skips: lessons.skips });
let teaching = 0, skipHint = 0, ring = 0, startX = 0;
let acc = 0, last = 0, clock = 0, slow = 1, hatch = null, runaway = null, folk = [], lastStep = 0, strainAt = 0, digAt = 0, firstEver = false, crumbsBefore = 0;

function look(alpha) {
  const a = floats(w.view(alpha), 49);
  if (a[2] > 0.6) face = 1; else if (a[2] < -0.6 && pull < 0) face = -1;
  return {
    bx: a[0], by: a[1], bvx: a[2], bvy: a[3], ground: a[4] > 0, flat: a[5], grit: a[6], ex: a[7], ey: a[8], ea: a[9], evx: a[10], evy: a[11], hp: a[12], tension: a[13], rope: a[14],
    moth: a[15], cousin: a[16] > 0, airbag: a[17] > 0, mower: a[18], state: a[19], time: a[20], wind: a[21], warm: a[22], tell: a[23], home: a[24], hx: a[25], hy: a[26],
    shape: { r: a[27], long: a[28], boxy: a[29], lop: a[30], lift: a[31] }, kit: [a[32], a[33], a[34], a[35], a[36]], footX: a[37], footY: a[38], footR: a[39], crumbs: a[40], wet: a[41] > 0, slope: a[42], eggGround: a[43] > 0,
    chain: a[45], landing: a[46], wool: a[47], tough: a[48],
    face, dig: pull < 0 && a[2] > 0.5 && a[4] > 0,
  };
}
function readLand() {
  const n = w.land_len(), [ph, pm, pr, pw] = [w.land_h(), w.land_mat(), w.land_region(), w.land_water()], b = w.memory.buffer;
  land = { h: new Float32Array(b, ph, n).slice(), mat: new Uint8Array(b, pm, n).slice(), region: new Uint8Array(b, pr, n).slice(), water: new Float32Array(b, pw, n).slice() };
  scene.land = land;
  readCrumbs();
}
function readCrumbs() {
  const n = w.crumb_len(), a = floats(w.crumbs(), n * 4);
  crumbList = Array.from({ length: n }, (_, i) => ({ x: a[i * 4], y: a[i * 4 + 1], kind: a[i * 4 + 2], taken: a[i * 4 + 3] > 0 }));
}

function begin(p, seed = 0) {
  sync(); place = p; endless = seed; daily = seed > 0 && seed < 100000; paused = false; teaching = skipHint = ring = 0;
  if (seed) w.start_endless(seed); else w.start(p);
  kind = seed ? 0 : w.waiting();
  crumbsBefore = meta().crumbs;
  mode = "haul"; pull = 0; press = null; face = 1; acc = 0; slow = 1; hatch = runaway = null;
  scene.bits = []; scene.words = []; scene.ropeSag = 0;
  $("card").hidden = true; $("yard").hidden = true; $("bar").hidden = false; $("leave").hidden = false; $("again").hidden = false; $("road").hidden = seed > 0;
  document.body.className = seed ? "hauling running" : "hauling";
  readLand();
  folk = meta().got.flatMap((n, i) => (n ? [i] : [])).slice(-9);
  v = look(1); startX = v.ex;
  aim(1, true);
  scene.cam.base = scene.cam.y;
  scene.tint(scene.region(v.ex), 1);
  showPurse(crumbsBefore);
  document.activeElement?.blur?.();
  if (v.wool > 0) say(`${["", "Two", "Three", "Four", "Five"][v.wool]} lost here. Wool on: ${WOOL[v.wool + 1]} times tougher`);
  if (seed) say(daily ? "Today’s road. The mower is awake." : "The mower is awake.");
}
function say(text) { const s = $("say"); s.textContent = text; s.classList.remove("on"); void s.offsetWidth; s.classList.add("on"); }
function showPurse(n) { $("crumbs").textContent = n; }

// ---------- camera ----------
function unit() {
  const r = v?.shape.r ?? 0.8;
  return Math.min(scene.w / (10.6 + r * 1.8), scene.h / 12.5);
}
function aim(dt, snap = false) {
  const c = scene.cam, want = unit() * (settings.calm ? 1 : 1 - Math.min(0.14, Math.max(0, v.evx - 6) * 0.022));
  c.s += (want - c.s) * (snap ? 1 : Math.min(1, dt * 1.8));
  const mid = endless ? v.ex * 0.5 + v.bx * 0.5 - 1.5 : v.ex * 0.45 + v.bx * 0.55;
  const spanX = scene.w / c.s, spanY = scene.h / c.s;
  let lead = Math.max(-1, Math.min(2.2, v.evx * 0.25));
  if (mode === "hatch") lead = 2.4;
  let x = mid + lead - spanX * (scene.w > 700 ? 0.38 : 0.42);
  x = Math.max(x, Math.max(v.ex, v.bx) - spanX * 0.86);
  if (scene.w <= 700) x = Math.min(x, Math.min(v.ex, v.bx) - 0.8);
  const y = Math.max((v.ey + v.by) / 2, scene.ground(v.bx) * 0.7 + scene.ground(v.ex) * 0.3) + spanY * (scene.w > 700 ? 0.56 : 0.64);
  const k = snap ? 1 : Math.min(1, dt * 6);
  c.x += (x - c.x) * k; c.y += (y - c.y) * (snap ? 1 : Math.min(1, dt * 4.5));
}

// ---------- hands ----------
let press = null;
const fingers = new Map();
const stage = $("stage");
const throttleAt = (x) => {
  // On the beetle, or just behind him, still means pull. Braking is for well behind.
  const d = x - scene.X(v.bx) + scene.cam.s * 1.7, away = Math.sign(d) || 1;
  return away * Math.min(1, 0.55 + Math.abs(d) / (scene.w * 0.3) * 0.45);
};
stage.addEventListener("pointerdown", (e) => {
  e.preventDefault(); sound.wake(); $("panel").blur(); usesKeys = false;
  if (paused) { paused = false; return; }
  if (mode === "hatch") { hatch.t += 0.6; return; }
  if (mode === "yard") return pet(e.clientX, e.clientY);
  if (mode === "broken" && runaway.t > 0.4) return restart();
  if (mode !== "haul") return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (press && press.id !== e.pointerId) { hop(); return; }
  try { stage.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), moved: 0 };
  pull = throttleAt(e.clientX);
});
stage.addEventListener("pointermove", (e) => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!press || press.id !== e.pointerId || mode !== "haul") return;
  press.moved = Math.max(press.moved, Math.hypot(e.clientX - press.x, e.clientY - press.y));
  press.x0 = e.clientX; pull = throttleAt(e.clientX);
  // a flick upwards is a hop without letting go; a place counts until the finger leaves it
  const now = performance.now(), trail = press.trail ??= [{ y: press.y, left: now }];
  trail.at(-1).left = now; trail.push({ y: e.clientY, left: now });
  while (now - trail[0].left > 260) trail.shift();
  if (Math.max(...trail.map((q) => q.y)) - e.clientY > 34) { hop(); press.trail = [{ y: e.clientY, left: now }]; }
});
const release = (e) => {
  fingers.delete(e.pointerId);
  if (!press || press.id !== e.pointerId) return;
  if (e.type === "pointerup" && performance.now() - press.at < 190 && press.moved < 14 && mode === "haul") hop();
  press = null; pull = 0;
  // another finger is still down: it takes over
  for (const [id, q] of fingers) { press = { id, x: q.x, y: q.y, at: -1e9, moved: 99 }; pull = throttleAt(q.x); break; }
};
stage.addEventListener("pointerup", release);
stage.addEventListener("pointercancel", release);
stage.addEventListener("contextmenu", (e) => e.preventDefault());
function hop() { w.hop(); if (!lessons.hopped) { lessons.hopped = true; keepLessons(); } }

addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === "m") return void $("mute").click();
  if (paused) paused = false;
  if (mode === "haul") {
    usesKeys = true;
    if (["ArrowRight", "ArrowLeft", "ArrowUp", " ", "a", "d", "w", "ArrowDown"].includes(k)) { e.preventDefault(); sound.wake(); }
    if (k === "ArrowRight" || k === "d") keys.r = true;
    if (k === "ArrowLeft" || k === "a") keys.l = true;
    if ((k === "ArrowUp" || k === "w" || k === " ") && !e.repeat) hop();
    if (k === "r") restart();
    if (k === "Escape") yard();
  } else if (mode === "hatch" && $("card").hidden) { if (e.repeat) return; e.preventDefault(); sound.wake(); hatch.t += 0.6; }
  else if (k === "r" && (mode === "broken" || (mode === "over" && !$("card").hidden))) restart();
  else if (k === "Escape" && mode !== "yard" && !$("card").hidden) yard();
});
addEventListener("keyup", (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (k === "ArrowRight" || k === "d") keys.r = false; if (k === "ArrowLeft" || k === "a") keys.l = false; });
addEventListener("blur", () => { keys.l = keys.r = false; press = null; fingers.clear(); pull = 0; if (mode === "haul" && v.time > 0.3) paused = true; });
addEventListener("focus", () => { paused = false; });
addEventListener("storage", (e) => {
  if (e.key !== PRE + "save" || !sync()) return;
  if (mode === "yard") yard(tab);
  else if (!endless && (mode === "haul" || (mode === "hatch" && !hatch.done)) && w.waiting() !== kind) { yard(); say("That egg went home in another tab"); }
});
document.addEventListener("visibilitychange", () => { if (document.hidden) sound.hush(); });
addEventListener("resize", () => { scene.size(); if (v) aim(1, true); });
function restart() { begin(place, endless); }

// ---------- what happens on the way ----------
const DUST = ["#C9E8B0", "#EFE4DC", "#FFFFFF", "#FFD3C9", "#D9E6EC", "#9FD9A8"];
const PICK = [1, 1, 2, 3, 4, 5, 6];
const purse = () => { if (!endless) showPurse(crumbsBefore + v.crumbs * PICK[place]); };
function events() {
  const n = w.events(), a = floats(w.event_buffer(), n * 4).slice();
  for (let i = 0; i < n; i++) {
    let [e, p, x, y] = a.subarray(i * 4, i * 4 + 4), m = land.mat[scene.cell(x)];
    switch (e) {
      case 1: sound.play.thud(p, m); if (p > 0.3) { scene.puff(x, y, 3 + p * 8, { c: DUST[m], v: 1.5 + p * 3, r: 0.22 }); scene.bump(p * 0.45); } break;
      case 2: ring = 1.8; scene.shout(`-${Math.max(1, Math.round(p * 25))}`, x, y + v.shape.r + 0.6, p > 0.7 ? "#FF8A7A" : "#FFC73A", Math.min(1.5, 0.8 + p * 0.5)); p = Math.min(1.5, p); sound.play.crack(p); scene.puff(x, y, 3 + p * 6, { c: ["#FFF3D6", "#fff"], kind: 1, r: 0.14, v: 5, fade: 1.2 }); scene.bump(0.3 + p * 0.5); break;
      case 3: smash(x, y); break;
      case 4: sound.play.crumb(); scene.puff(x, y, 4, { c: "#FFC73A", r: 0.1, v: 3 }); readCrumbs(); purse(); break;
      case 5: sound.play.hop(); scene.puff(x, y - 0.4, 4, { c: DUST[m], v: 1.6 }); break;
      case 6: sound.play.splash(p); scene.puff(x, y, 8 + p * 10, { c: ["#BFE3FF", "#4F8DF0"], v: 2 + p * 3, vy: 3, r: 0.17 }); break;
      case 7: sound.play.bonk(); scene.bump(0.7); scene.puff(x, y, 7, { c: ["#FFC73A", "#fff"], kind: 1, v: 5, r: 0.17 }); break;
      case 8: sound.play.moth(); break;
      case 9: sound.play.airbag(); scene.puff(x, y, 18, { c: ["#FFC73A", "#F2483F", "#fff"], kind: 1, v: 7, r: 0.24 }); scene.bump(0.5); break;
      case 10: sound.play.kick(p); break;
      case 11: arrive(); break;
      case 12: sound.play.mown(); scene.bump(1); scene.puff(x, y, 40, { c: ["#FFF3D6", "#FFC73A", "#7FCB6B", "#fff"], kind: 1, v: 9, vy: 5, r: 0.24, fade: 0.7 }); scene.puff(x, y, 14, { c: "#FFC73A", v: 6, r: 0.3 }); setTimeout(over, settings.calm ? 200 : 900); mode = "ending"; break;
      case 13: sound.play.buy(); readCrumbs(); scene.puff(x, y, 8, { c: ["#FFD3C9", "#fff"], v: 4 }); break;
      case 14: sound.play.boing(p); scene.puff(x, y, 4, { c: "#F2483F", v: 2 }); break;
      case 15: if (p > 0.5) scene.puff(x, y, 3, { c: DUST[m], v: 1.6 }); sound.play.step(m); break;
      case 16: sound.play.flap(); break;
      case 17: sound.play.heave(p); break;
      case 18: sound.play.prick(); scene.puff(x, y - v.shape.r, 6, { c: ["#B48AE8", "#2F9E6E"], v: 4, r: 0.13 }); break;
      case 20:
        sound.play.skip(p); purse(); lessons.skips++; if (lessons.skips === 3) keepLessons();
        scene.shout(p < 2 ? "In time" : `${p} in time`, x, y + 1.6, p > 3 ? "#FFC73A" : "#FFF1C2", 0.8 + Math.min(p, 6) * 0.07);
        scene.puff(x, y - 0.4, 5 + p * 2, { c: ["#FFC73A", "#fff", "#F2616A"], kind: 1, v: 3 + p * 0.5, r: 0.15 }); break;
      case 21: sound.play.clear(p > 1); purse(); if (!endless) scene.shout(`${p > 1 ? "Bold" : "Clean"} +${p * PICK[place]}`, x, y + v.shape.r + 1, p > 1 ? "#FFC73A" : "#CFF5D8", p > 1 ? 1.2 : 0.95); break;
      case 19: sound.play.whistle(); break;
    }
  }
}
function smash(x, y) {
  mode = "broken"; pull = 0; press = null; sound.hush(); sound.play.smash(); scene.bump(1);
  const at = scene.ground(x);
  scene.puff(x, y, 24, { c: ["#FFF3D6", "#fff", "#FFE3D3"], kind: 1, v: 8, vy: 4, r: 0.26, fade: 0.55 });
  scene.puff(x, y, 14, { c: "#FFC73A", v: 5, r: 0.26, fade: 0.9 });
  runaway = { x, y: Math.max(at, y), k: kind, t: 0 };
  const was = v, hurts = [...floats(w.hurts(), 8)]; sync();
  const pay = [...words(w.settle(), 8)];
  save(); fails++;
  const mine = runaway;
  setTimeout(() => {
    if (mode !== "broken" || runaway !== mine) return;
    const left = Math.max(1, Math.round(was.home - was.ex));
    // the cause that took most, not only the last straw
    const total = hurts.slice(1).reduce((a, b) => a + b, 0) || 1, by = hurts.map((h, i) => [i ? h / total : 0, i]).filter((h) => h[0] > 0.08).sort((a, b) => b[0] - a[0]);
    const [head, how, , sign] = CAUSES[by[0]?.[1] ?? 0], lost = place < 7 ? meta().lost[place] : 0;
    card("broken", `<h2>${head}</h2><div class="why"><canvas width="116" height="116" data-sign="${sign}"></canvas><span>${how}</span></div>
      ${by.length > 1 ? `<div class="lost" role="img" aria-label="Shell lost to: ${by.map((b) => CAUSES[b[1]][2]).join(", ")}">${by.map((b) => `<span class="n${Math.max(1, Math.round(b[0] * 10))}">${CAUSES[b[1]][2]}</span>`).join("")}</div>` : ""}
      <p>${left < 25 ? `So close. ${left} cm from the door.` : `${left} cm from home.`}${lost > 1 ? ` The next egg gets wool: ${WOOL[lost]} times tougher.` : ""}</p>${pay[7] ? `<p class="sum"><i class="crumb"></i>+${pay[7]}</p>` : ""}
      <div class="acts"><button type="button" class="go" data-do="again">Try again</button>${fails > 1 && place < 6 ? `<button type="button" data-do="other">Different egg</button>` : ""}<button type="button" data-do="yard">Yard</button></div>`);
    showPurse(meta().crumbs);
  }, settings.calm ? 350 : 1000);
}
function arrive() {
  mode = "hatch"; pull = 0; press = null; fails = 0;
  firstEver = meta().hauls === 0;
  hatch = { t: 0, knocks: 0, done: false, x: 0 };
}
function hatchStep(dt) {
  hatch.t += dt;
  const last6 = place === 6, stops = last6 ? [0.9, 1.6, 2.2, 2.7, 3.1] : [0.8, 1.35, 1.8];
  while (!hatch.done && hatch.knocks < stops.length && hatch.t > stops[hatch.knocks]) { sound.play.knock(hatch.knocks); hatch.kick = 1; hatch.knocks++; scene.bump(0.25); scene.puff(v.ex, v.ey + v.shape.r, 4, { c: ["#fff"], kind: 1, r: 0.12, v: 3 }); }
  hatch.kick = (hatch.kick || 0) * Math.exp(-dt * 7);
  if (!hatch.done && hatch.t > stops.at(-1) + 0.55) {
    hatch.done = true; sync(); hatch.x = v.ex; hatch.born = clock;
    sound.play.hatch(); setTimeout(() => sound.play.squeak(kind + 3), 380); scene.bump(0.6);
    scene.puff(v.ex, v.ey, 26, { c: ["#FFF3D6", "#fff", "#FFC73A", "#F2616A"], kind: 1, v: 8, vy: 4, r: 0.22, fade: 0.7 });
    const before = meta(), a = [...words(w.settle(), 8)], after = meta();
    save();
    const opened = after.open.findIndex((o, i) => o && !before.open[i]);
    setTimeout(() => (a[0] === 24 ? ending(a, after) : hatched(a, after, opened)), settings.calm ? 500 : 1150);
  }
}
const sums = (a) => {
  const rows = [["Egg", a[2]], ["Still warm", a[3]], ["Not a scratch", a[5]], ["Picked up", a[4]], ["From the yard", a[6]]].filter((r) => r[1]);
  return `<dl>${rows.map(([n, x]) => `<div><dt>${n}</dt><dd>+${x}</dd></div>`).join("")}<div class="all"><dt>Crumbs</dt><dd><i class="crumb"></i>+${a[7]}</dd></div></dl>`;
};
function hatched(a, m, opened) {
  const k = KINDS[a[0]], fresh = !!a[1];
  const affordable = m.price.some((p) => p && p <= m.crumbs);
  card("hatched", `${label(a[0], m)}<p class="news">${opened > 0 ? `<b>${PLACES[opened]}</b> is open` : fresh ? `<b>New!</b> ${m.found} of 24` : `Number ${m.got[a[0]]} of its kind`}</p>${sums(a)}
    <div class="acts">${firstEver ? `<button type="button" class="go" data-do="shed">Spend the crumbs</button><button type="button" data-do="next">Next egg</button>` : opened > 0 ? `<button type="button" class="go" data-do="new" data-to="${opened}">${opened === 6 ? "The last egg" : "Go there"}</button><button type="button" data-do="yard">Yard</button>` : `<button type="button" class="go" data-do="next">Next egg</button><button type="button" ${affordable ? 'data-do="shed" class="hint"' : 'data-do="yard"'}>${affordable ? "Shed" : "Yard"}</button>`}</div>`);
  sound.play.stamp();
  live(k, a[0]);
  showPurse(m.crumbs);
}
function ending(a, m) {
  card("hatched end", `<h2>It’s another beetle</h2><canvas class="pic" width="560" height="300" data-beetle></canvas>
    <p>He was in there the whole time. He asks what the job is. You hand him the rope.</p>
    <p class="news"><b>${m.hauls}</b> eggs home, <b>${m.breaks}</b> broken, <b>${m.found}</b> of 24 in the yard</p>
    <div class="acts"><button type="button" class="go" data-do="mower">Start his first shift</button><button type="button" data-do="copy" data-text="Formerly Dung: ${m.hauls} eggs home, ${m.breaks} broken, ${m.found} of 24 creatures. The beetle has retired again. ${URL_HERE}">Copy result</button><button type="button" data-do="yard">Yard</button></div>
    <p class="fine">Any creatures you have not met are still out there. The new beetle runs from the mower.</p>`);
  sound.play.stamp(); showPurse(m.crumbs);
}
function over() {
  sync(); const old = meta(), score = w.settle_endless(daily ? endless : 0), m = meta();
  save(); mode = "over";
  const best = score > old.best && old.best > 0;
  const date = new Date((daily ? endless : 0) * 86400000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  card("broken", `<h2>${score} cm</h2><p>${best ? "Your longest run so far." : "The mower was not even angry."}</p><p class="news">Best ${m.best} cm${daily ? `, today ${m.dayBest} cm` : ""}</p>
    <div class="acts"><button type="button" class="go" data-do="again">Again</button><button type="button" data-do="copy" data-text="Formerly Dung: ${score} cm ahead of the mower${daily ? `, road of ${date}` : ""}. ${URL_HERE}">Copy result</button><button type="button" data-do="yard">Yard</button></div>`);
}

// ---------- cards ----------
let pics = [];
function card(cls, html) {
  const c = $("card"); c.className = `card ${cls}`; c.innerHTML = html; c.hidden = false;
  document.body.classList.add("carded");
  c.querySelectorAll("canvas[data-kind]").forEach((x) => live(KINDS[+x.dataset.kind], +x.dataset.kind));
  c.querySelectorAll("canvas[data-sign]").forEach((x) => { const g = x.getContext("2d"), k = +x.dataset.sign; g.fillStyle = SIGN_INK[k - 2]; g.fillRect(0, 0, 116, 116); g.translate(58, 58); g.scale(70, 70); g.lineCap = g.lineJoin = "round"; signIcon(g, k, 0.4); });
  const at = performance.now();
  c.onclick = (e) => { const b = e.target.closest("[data-do]"); if (b && performance.now() - at > 250) act(b); };
  c.querySelector(".go")?.focus({ preventScroll: true });
}
function act(b) {
  sound.wake(); sound.play.tick();
  switch (b.dataset.do) {
    case "again": return restart();
    case "next": return begin(best(meta()));
    case "new": return begin(+b.dataset.to);
    case "other": w.leave(place); fails = 0; save(); return begin(place);
    case "yard": return yard();
    case "shed": return yard("shed");
    case "mower": return begin(0, today());
    case "copy": return copy(b);
    case "close": $("card").hidden = true; document.body.classList.remove("carded"); return;
  }
}
async function copy(b) {
  const text = b.dataset.text;
  try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; }
  catch { const t = document.createElement("textarea"); t.className = "copytext"; t.readOnly = true; t.value = text; b.closest(".acts").after(t); t.select(); b.textContent = "Select and copy"; }
}
/** Furthest open place that still has somebody new. */
function best(m) {
  if (m.open[6] && !m.ended) return 6;
  for (let r = 5; r >= 0; r--) if (m.open[r] && m.got.slice(r * 4, r * 4 + 4).some((n) => !n)) return r;
  return 5;
}
function label(i, m) {
  const k = KINDS[i], p = i >> 2;
  return `<figure class="match p${p}"><figcaption><span>${PLACES[p]}</span><span>No. ${i + 1}</span></figcaption><canvas width="320" height="250" data-kind="${i}"></canvas><h2>${k.name}</h2><p>${k.line}</p><small>${YARD_HELP[i % 4]}</small></figure>`;
}
function live(k, i) { pics = [...document.querySelectorAll("#card canvas[data-kind]")].map((c) => ({ c, k: KINDS[+c.dataset.kind], i: +c.dataset.kind })); }
function drawPics(t) {
  if ($("card").hidden) return;
  for (const { c, k, i } of pics) if (c.isConnected) { const g = c.getContext("2d"); burst(g, c.width, c.height, PLACE_INK[i >> 2]); creature(g, k, c.width / 2 - (k.body === "long" ? 10 : 0), c.height * 0.9, c.height * 0.56, t, { walk: 0, shadow: true }); }
  const b = document.querySelector("#card canvas[data-beetle]");
  if (b) { const g = b.getContext("2d"); burst(g, b.width, b.height, "#A5CDF7"); beetle(g, 150, 225, 48, t, { speed: 0 }); beetle(g, 410, 225, 48, t + 1, { speed: 0, face: -1, coat: "#1F8F7A", cap: "#F2616A", air: false, grit: 0 }); }
}
function burst(g, W, H, ink) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = ink; g.fillRect(0, 0, W, H); g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; g.moveTo(W / 2, H * 0.62); g.lineTo(W / 2 + Math.cos(a) * W, H * 0.62 + Math.sin(a) * W); g.lineTo(W / 2 + Math.cos(a + 0.2) * W, H * 0.62 + Math.sin(a + 0.2) * W); } g.fill();
}

// ---------- the yard ----------
let tab = "go", walkers = [];
function yard(to = "go") {
  mode = "yard"; sound.hush(); pull = 0; press = null; endless = 0;
  $("card").hidden = true; $("yard").hidden = false; $("bar").hidden = false; $("leave").hidden = true; $("again").hidden = true; $("road").hidden = true;
  document.body.className = "home";
  const m = meta();
  walkers = m.got.flatMap((n, i) => (n ? [i] : [])).map((k, i) => { const o = walkers.find((x) => x.k === k); return o || { k, x: 2 + ((i * 3.7) % 12), to: 2 + ((i * 5.3) % 12), rest: i % 4, jump: 0, face: 1 }; });
  land = { h: new Float32Array(200), mat: new Uint8Array(200), region: new Uint8Array(200), water: new Float32Array(200).fill(-1e6) };
  scene.land = land; scene.bits = [];
  showPurse(m.crumbs); show(to);
}
function show(which) {
  tab = which; const m = meta(), p = $("panel");
  for (const t of ["go", "shed", "box"]) $("tab-" + t).setAttribute("aria-selected", t === which);
  if (which === "go") {
    const next = best(m);
    p.innerHTML = `<ul class="places">${PLACES.map((n, r) => {
      if (r === 6 && m.ended) return "";
      const open = m.open[r];
      if (!open) return `<li class="shut p${r}"><b>${n}</b><span>Opens with ${m.opens[r]} creatures. You have ${m.found}.</span></li>`;
      const odds = r < 6 ? m.odds(r) : null;
      return `<li><button type="button" class="place p${r} ${r === next ? "next" : ""}" data-go="${r}"><b>${n}</b><span>${LENGTHS[r]} cm, up to ${Math.floor(m.pay[r] * 1.6)} crumbs and what you pick up</span>${odds ? `<span class="odds">${odds.map((o, i) => `<em class="${m.got[r * 4 + i] ? "" : "new"}"><canvas width="56" height="56" data-mini="${r * 4 + i}" ${m.got[r * 4 + i] ? "" : "data-dark"}></canvas>${(o / 10).toFixed(0)}%</em>`).join("")}</span>` : ""}</button></li>`;
    }).join("")}
    <li class="run ${m.hauls ? "" : "shut"}"><b>Run from the mower</b><span>One egg, no home, same kit for everybody.${m.best ? ` Best ${m.best} cm${m.day === today() ? `, today ${m.dayBest} cm` : ""}.` : ""}</span>${m.hauls ? `<span class="two"><button type="button" data-mow="day">Today’s road</button><button type="button" data-mow="any">Any road</button></span>` : ""}</li></ul>
    <p class="fine">Percentages are the real chances. Creatures you do not have yet count three times. An egg stays the same until it is home.</p>
    <p class="fine"><label><input type="checkbox" id="calm" ${settings.calm ? "checked" : ""}> Less motion</label> <button type="button" class="text" id="wipe">Start over</button></p>
    <footer>Made by AI agents (Claude). <a href="https://github.com/kolesnikovvr/pocket-games" target="_blank" rel="noopener">Source</a>, AGPL-3.0-only. Nothing leaves this device.</footer>`;
    $("calm").onchange = (e) => { settings.calm = scene.calm = e.target.checked; keepSettings(); };
    let sure = false;
    $("wipe").onclick = (e) => { if (!sure) { sure = true; e.target.textContent = "Lose everything? Tap again"; return; } w.load(0, (Math.random() * 2 ** 32) >>> 0); save(); Object.assign(lessons, blank()); keepLessons(); walkers = []; begin(0); };
  } else if (which === "shed") {
    p.innerHTML = `<ul class="shed">${LINES.map((l, i) => {
      const lv = m.kit[i], it = l.items[lv], cost = m.price[i];
      return `<li><canvas width="112" height="112" data-icon="${i}" data-lv="${Math.min(3, lv + 1)}"></canvas><div><small>${l.name}<i class="pips">${[0, 1, 2].map((q) => `<u class="${q < lv ? "full" : ""}"></u>`).join("")}</i></small><b>${it ? it[0] : l.items[2][0]}</b><span>${it ? it[1] : "Nothing better exists."}</span></div>${it ? `<button type="button" data-buy="${i}" ${cost > m.crumbs ? "disabled" : ""} aria-label="Buy ${it[0]} for ${cost} crumbs"><i class="crumb"></i>${cost}</button>` : "<em>Done</em>"}</li>`;
    }).join("")}</ul><p class="fine">Yard help: +${m.yard[0]}% crumbs, +${m.yard[1]}% tougher shells, +${m.yard[2]}% pull.</p>`;
    p.querySelectorAll("[data-icon]").forEach((c) => icon(c, +c.dataset.icon, +c.dataset.lv));
  } else {
    p.innerHTML = `<p class="count"><b>${m.found}</b> of 24 matchboxes filled</p><div class="boxes">${KINDS.map((k, i) => `<button type="button" class="tiny p${i >> 2}" data-box="${i}" ${m.got[i] ? "" : "disabled"} aria-label="${m.got[i] ? k.name : "Not found yet"}"><canvas width="120" height="104" data-mini="${i}" ${m.got[i] ? "" : "data-dark"}></canvas><b>${m.got[i] ? k.name : "?"}</b></button>`).join("")}</div>`;
  }
  p.querySelectorAll("[data-mini]").forEach((c) => {
    const i = +c.dataset.mini, g = c.getContext("2d"), dark = "dark" in c.dataset, s = c.height * (KINDS[i].body === "long" ? 0.5 : 0.62);
    if (c.width > 60 && !dark) burst(g, c.width, c.height, PLACE_INK[i >> 2]);
    creature(g, KINDS[i], c.width / 2, c.height * 0.93, s, i * 0.37 + 0.6);
    if (dark) { g.globalCompositeOperation = "source-in"; g.fillStyle = INK; g.fillRect(0, 0, c.width, c.height); }
  });
  p.scrollTop = 0;
}
for (const t of ["go", "shed", "box"]) $("tab-" + t).onclick = () => { sound.wake(); sound.play.tick(); show(t); };
$("panel").onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  sound.wake();
  const d = b.dataset;
  if (d.go) begin(+d.go);
  else if (d.mow) begin(0, d.mow === "day" ? today() : 100000 + ((Math.random() * 2 ** 30) >>> 0));
  else if (d.buy) { sync(); if (w.buy(+d.buy)) { save(); sound.play.buy(); const m = meta(); showPurse(m.crumbs); const top = $("panel").scrollTop; show("shed"); $("panel").scrollTop = top; scene.puff(8, 2, 14, { c: ["#FFC73A", "#F2616A", "#fff"], kind: 1, v: 6, r: 0.18 }); walkers.forEach((q) => (q.jump = 1)); } }
  else if (d.box) { sound.play.squeak(+d.box + 3); const m = meta(); card("hatched", `${label(+d.box, m)}<p class="news">${m.got[+d.box]} in the yard</p><div class="acts"><button type="button" class="go" data-do="close">Close box</button></div>`); }
};
function icon(c, i, lv) {
  const g = c.getContext("2d"), S = 36; g.translate(56, 58); g.scale(S, S); g.lineJoin = g.lineCap = "round";
  if (i === 0) { if (lv === 1) { part(g, ell(0, 0, 1.05, 0.6, -0.4), null, 0.3); g.strokeStyle = "#F2616A"; g.lineWidth = 0.15; g.stroke(ell(0, 0, 1.05, 0.6, -0.4)); } else if (lv === 2) { part(g, poly(-0.6, -0.8, 0.6, -0.8, 0.6, 0.8, -0.6, 0.8), "#7ED0F2", 0.1); for (let q = -2; q < 3; q++) part(g, line(-0.6, q * 0.3 - 0.1, 0.6, q * 0.3 + 0.1), null, 0.06); for (const y of [-0.95, 0.95]) part(g, poly(-0.95, y - 0.17, 0.95, y - 0.17, 0.95, y + 0.17, -0.95, y + 0.17), "#E9A24C", 0.1); } else { const k = curve("M-1.1 .5Q-.2 -1.2 .4 -.2T-.3 .5Q-.9 -.1 0 -.6T1.1 .2"); part(g, k, null, 0.36); g.strokeStyle = "#FFC73A"; g.lineWidth = 0.18; g.stroke(k); } }
  if (i === 1) { if (lv === 1) { const k = curve("M-1.2 .3Q-1 .8 -.4 .7T.4 .1L1.2 -.8"); part(g, k, null, 0.22); part(g, ell(-0.6, 0.45, 0.62, 0.32, 0.25), "#D8D4E8", 0.1); } else { part(g, ell(0, 0, 0.95, 0.95), lv === 3 ? "#4F8DF0" : "#F2616A", 0.12, 0.08); part(g, ell(0, 0, 0.66, 0.66), null, 0.06); g.fillStyle = INK; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.fill(ell(a * 0.22, b * 0.22, 0.11, 0.11)); if (lv === 3) part(g, line(-1.2, -1.2, -0.9, -0.95, -1.25, -0.75, -0.9, -0.5), null, 0.1); } }
  if (i === 2) { if (lv === 1) { part(g, curve("M-.5 -1.1L.25 -1.1L.25 0Q1.1 .3 1 .75Q.8 1.1 -.1 1Q-.55 .9 -.5 .2Z"), "#F2616A", 0.12, 0.08); part(g, line(-0.5, -0.75, 0.25, -0.75), null, 0.08); } else if (lv === 2) { part(g, curve("M-.8 -.6Q-.8 -1 0 -1T.8 -.6L.8 .6Q.8 1 0 1T-.8 .6Z"), "#fff", 0.12, 0.08); part(g, ell(0, -0.65, 0.8, 0.32), "#FFE4EF", 0.08, 0); } else { part(g, poly(-0.75, -1, 0.75, -1, 0.9, 1, -0.9, 1), "#FFC73A", 0.12, 0.08); part(g, line(-0.78, -0.75, 0.78, -0.75), null, 0.07); part(g, ell(0, 0.15, 0.45, 0.4), "#F2483F", 0.08); } }
  if (i === 3) { if (lv === 1) { part(g, curve("M-.6 -.9L.1 -.9L.15 -.1Q1 0 1 .5L-.6 .5Z"), "#F2483F", 0.12, 0.08); for (const x of [-0.45, 0, 0.45, 0.85]) part(g, line(x, 0.55, x, 0.95), null, 0.1); } else if (lv === 2) { for (const a of [-0.5, 0.35]) { g.save(); g.rotate(a); part(g, ell(0.15, -0.1, 1, 0.36), "#fff", 0.1); part(g, line(-0.7, -0.05, 0.8, -0.1), null, 0.05); g.restore(); } } else { part(g, curve("M-.9 -.9Q.3 -1.2 .6 -.2Q.7 .4 .3 1L-.3 1Q0 .3 -.4 0Q-.9 -.2 -.9 -.9Z"), "#4B3AA0", 0.12, 0.08); part(g, curve("M-.2 -.5Q.2 -.5 .25 -.1"), null, 0.08); } }
  if (i === 4) { if (lv === 1) { for (const f of [-1, 1]) part(g, ell(f * 0.6, -0.1, 0.62, 0.42, f * 0.5), "#C9A48C", 0.1); part(g, ell(0, 0.05, 0.22, 0.6), "#8A5B52", 0.09); } else if (lv === 2) { part(g, curve("M0 .75C-1 .2 -1 -1.2 0 -1.2C1 -1.2 1 .2 0 .75Z"), "#F2616A", 0.12, 0.08); part(g, curve("M0 .75Q.3 1 0 1.3"), null, 0.07); } else { g.scale(1 / S, 1 / S); beetle(g, -4, 12, 27, 1, { coat: "#C24B8A", cap: "#7ED0F2", speed: 0 }); } }
}
function pet(x, y) {
  let hit = null;
  for (const q of walkers) { const sx = scene.X(q.x), sy = scene.Y(0); if (Math.abs(x - sx) < scene.cam.s * 0.7 && y < sy + 12 && y > sy - scene.cam.s * 2) hit = q; }
  if (hit) { hit.jump = 1; sound.play.squeak(hit.k + 3); scene.puff(hit.x, 1.2, 5, { c: "#fff", v: 3 }); }
}
function yardFrame(dt, t) {
  const c = scene.cam, wide = scene.w > 760, vw = wide ? scene.w - 420 : scene.w, vh = wide ? scene.h : scene.h * 0.4;
  c.s = Math.min(vw / 15.5, vh / 8); c.x = 8 - vw / c.s / 2; c.y = vh * (wide ? 0.72 : 0.74) / c.s; c.base = c.y;
  scene.tint(0, 1); scene.begin(dt, t);
  scene.h *= wide ? 1.05 : 0.86 * 0.7; scene.backdrop();
  scene.h = stage.getBoundingClientRect().height;
  scene.terrain(t); scene.home(2.5, t, [], false);
  beetle(scene.g, scene.X(4.4), scene.Y(0.56), c.s * 0.72, t, { speed: 0 });
  for (const q of [...walkers].sort((a, b) => (a.k % 3) - (b.k % 3))) {
    q.rest -= dt; let walk = 0;
    if (q.rest < 0) { const d = q.to - q.x; walk = 1; q.face = Math.sign(d) || 1; q.x += Math.sign(d) * dt * 1.1; if (Math.abs(d) < 0.1) { q.rest = 1 + Math.random() * 4; q.to = 1 + Math.random() * 14; } }
    q.jump = Math.max(0, q.jump - dt * 1.7);
    creature(scene.g, KINDS[q.k], scene.X(q.x), scene.Y(Math.sin(q.jump * Math.PI) * 1.3 - (q.k % 3) * 0.62) + c.s * 0.12, c.s * (scene.w < 760 ? 1.25 : 1.15), t + q.k, { face: q.face, walk, shadow: true });
  }
  scene.particles(dt);
}

// ---------- hints: each one only until it was done once ----------
const ahead = (kind, near, past = 0) => crumbList.some((c) => c.kind === kind && c.x < v.ex + near && c.x + past > v.ex);
/** The first red sign holds the world nearly still until somebody brakes. */
function teach(dt) {
  const red = lessons.dug < 0.35 && !endless && v.evx > 1.5 && crumbList.some((c) => c.kind === 3 && v.ex > c.x - 3 && v.ex < c.x + Math.min(3, c.y * 0.6));
  const on = red && teaching < 7;
  if (on) teaching += dt;
  const want = on && pull >= 0 ? 0.07 : 1;
  slow += (want - slow) * Math.min(1, dt * (want < slow ? 9 : 14));
  if (pull < 0 && v.evx > 1 && ahead(3, 4, 14) && lessons.dug < 0.35) { lessons.dug += dt; if (lessons.dug >= 0.35) { keepLessons(); sound.play.clear(true); scene.shout("That is braking", v.bx, v.by + 1.5); } }
  return on;
}
function hints(t, dt, stop) {
  const g = scene.g, S = scene.cam.s, bx = scene.X(v.bx), by = scene.Y(v.by);
  const note = (text, x, y, dir) => {
    g.font = `${Math.max(19, S * 0.8)}px Label, sans-serif`; g.textAlign = "center"; const wd = g.measureText(text).width / 2 + 16, h = Math.max(19, S * 0.8);
    x = Math.max(wd + 8, Math.min(scene.w - wd - 8, x));
    g.fillStyle = INK; g.beginPath(); g.roundRect(x - wd, y - h - 6, wd * 2, h + 18, 12); g.fill(); g.fillStyle = "#FFF1C2"; g.fillText(text, x, y - 1);
    if (dir) { const q = (t * 1.3) % 1; g.save(); g.translate(dir > 0 ? x + wd * 0.1 + q * 26 : 40 - q * 16, y + 44); g.scale(26, 26); part(g, curve(`M${-0.6 * dir} -.5L${0.5 * dir} 0L${-0.6 * dir} .5Z`), dir > 0 ? "#7ED0F2" : "#F2616A", 0.14, 0.08); g.restore(); }
  };
  if (paused) return note("Paused. Tap to go on", scene.w / 2, scene.h * 0.3, 0);
  if (endless) return;
  const high = by - S * 4.2;
  if (stop) return note(usesKeys ? "Hold left to brake" : "Hold behind to brake", bx - S * 4, high, -1);
  if (!meta().hauls && v.ex < startX + 2.5) return note(matchMedia("(pointer: coarse)").matches ? "Hold here to pull" : "Hold here, or press right", Math.min(scene.w * 0.76, bx + S * 5), high, 1);
  if (!lessons.hopped && crumbList.some((c) => c.kind === 2 && c.x > v.ex - 1 && c.x < v.ex + 9)) return note(usesKeys ? "Space to hop" : "Quick tap to hop", bx, high, 0);
  // the beat, once the first egg is home, on a calm bit of road
  if (meta().hauls && lessons.hopped && lessons.skips < 3 && v.evx > 3 && skipHint < 7 && ![2, 3, 4].some((k) => ahead(k, 11, 3))) { skipHint += dt; note(v.landing > 0 ? "Again as he lands" : usesKeys ? "Space, in time" : "Tap in time", bx, high, 0); }
}

// ---------- the loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; clock += dt;
  const t = clock;
  if (mode === "yard") { yardFrame(dt, t); drawPics(t); return; }
  let stop = false;
  if (mode === "haul") {
    if (keys.r || keys.l) pull = (keys.r ? 1 : 0) - (keys.l ? 1 : 0); else if (!press) pull = 0; else if (press) pull = throttleAt(press.x0 ?? press.x);
    stop = !paused && teach(dt);
  }
  // after a break only the beetle is left to come down
  if ((mode === "haul" && !paused) || ["hatch", "broken", "ending", "over"].includes(mode)) {
    acc += dt * (mode === "haul" ? slow : 1);
    const n = Math.floor(acc / DT); acc -= n * DT;
    if (n) w.step(n, pull);
    v = look(acc / DT);
    events();
  }
  aim(dt);
  scene.tint(scene.region(v.ex), Math.min(1, dt * 1.6));
  if (mode === "haul" && !paused) feel(dt, t);
  if (mode === "hatch") hatchStep(dt);

  scene.begin(dt, t);
  scene.backdrop();
  if (!endless) scene.home(v.home, t, folk, mode === "hatch" && hatch.done);
  scene.terrain(t);
  scene.crumbs(crumbList, t);
  const gone = mode === "broken" || mode === "ending" || mode === "over";
  if (gone || hatch?.done) { /* nothing left to pull */ } else { scene.rope(v); if (hatch) v.tell = hatch.kick; scene.load(v, endless ? 0 : kind, t); }
  if (hatch?.done) {
    const q = Math.min(1, (t - hatch.born) * 2.4), y = scene.ground(hatch.x) + Math.sin(q * Math.PI) * 1.8;
    if (place === 6) beetle(scene.g, scene.X(hatch.x), scene.Y(y + 0.56), scene.cam.s * 0.56 * (0.4 + 0.6 * q), t, { speed: 0, coat: "#1F8F7A", cap: "#F2616A" });
    else creature(scene.g, KINDS[kind], scene.X(hatch.x), scene.Y(y), scene.cam.s * 1.5 * (0.4 + 0.6 * q), t, { walk: q < 1 ? 1 : 0, shadow: true });
  }
  if (runaway) {
    runaway.t += dt; const go = Math.max(0, runaway.t - 0.7); runaway.x -= go > 0 ? dt * 3.4 : 0;
    if (place < 6) creature(scene.g, { ...KINDS[runaway.k], mouth: "flat" }, scene.X(runaway.x), scene.Y(scene.ground(runaway.x)), scene.cam.s * 1.2, t * 1.5, { face: go ? -1 : 1, walk: go ? 1 : 0 });
  }
  if (mode === "haul") {
    scene.beat(v); ring = Math.max(0, ring - dt);
    const a = Math.max(Math.min(1, ring * 2), v.hp < 40 ? 0.75 + Math.sin(t * 9) * 0.25 : 0); if (a > 0) scene.shell(v, a);
  }
  scene.beetle(v, t, endless ? "#1F8F7A" : undefined, endless ? "#F2616A" : undefined);
  if (endless) scene.mower(v.mower, t);
  scene.particles(dt);
  scene.wind(v, t);
  scene.shouts(dt);
  if (mode === "haul") hints(t, dt, stop);
  $("dot").className = v.hp > 60 ? "" : v.hp > 30 ? "worn" : "bad";
  $("dot").style.left = `${endless ? 0 : Math.min(100, (v.ex / v.home) * 100)}%`;
  if (endless) $("crumbs").textContent = `${Math.max(0, v.ex | 0)} cm`;
  drawPics(t);
}
function feel(dt, t) {
  const m = land.mat[scene.cell(v.ex)];
  sound.rolling(v.eggGround ? Math.hypot(v.evx, v.evy) : 0, m === 1 || m === 4, endless ? v.ex - v.mower : null);
  if (v.ground && !v.dig && Math.abs(v.bvx) > 0.5 && Math.abs(v.bx - lastStep) > 0.85) { lastStep = v.bx; sound.play.step(land.mat[scene.cell(v.bx)]); if (!settings.calm && Math.abs(v.bvx) > 4) scene.puff(v.bx - 0.4, v.by - 0.5, 1, { c: DUST[land.mat[scene.cell(v.bx)]], v: 1, r: 0.14, fade: 3 }); }
  if (v.dig && t > digAt) { digAt = t + 0.05; sound.play.dig(); scene.puff(v.bx + 0.5, v.by - 0.4, 2, { c: DUST[land.mat[scene.cell(v.bx)]], v: 2.4, vx: 2, r: 0.18, fade: 2.4 }); }
  if (v.grit > 0.8 && t > strainAt) { strainAt = t + 0.28; sound.play.strain(v.grit); scene.puff(v.bx + 0.4, v.by + 0.9, 1, { c: "#BFE3FF", v: 3, r: 0.13 }); }
  else if (v.tension > 45 && t > strainAt) { strainAt = t + 0.2 + Math.random() * 0.3; sound.play.creak(); }
}

// ---------- buttons ----------
const drawMute = () => { $("mute").setAttribute("aria-pressed", settings.muted); $("mute").setAttribute("aria-label", settings.muted ? "Unmute" : "Mute"); };
$("mute").onclick = () => { settings.muted = !settings.muted; sound.mute(settings.muted); if (!settings.muted) sound.wake(); keepSettings(); drawMute(); };
$("again").onclick = () => { sound.wake(); if (mode === "haul" || mode === "broken") restart(); };
$("leave").onclick = () => { sound.wake(); if (mode === "haul" || mode === "broken" || mode === "over") yard(); };
sound.mute(settings.muted); drawMute();
document.fonts?.load("20px Label").catch(() => {});

$("late").remove();
if (meta().hauls === 0) begin(0); else yard();
requestAnimationFrame((n) => { last = n; frame(n); });
