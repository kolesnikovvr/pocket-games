import { INK, FLOORS, mosaic, mosaicW, room, fitting, throne, plunger } from "./art.js";
import { setSound, wake, rest as hush, play } from "./sound.js";

const $ = (id) => document.getElementById(id);
const TOP = 240, HZ = 120, PERIOD = 480, HOLD = 190;
const EV = { FLING: 1, STICK: 2, CLACK: 4, BONK: 8, SPONGE: 16, PUFF: 32, DROP: 64, FALL: 128, FINISH: 256, NET: 512, SECTION: 1024, SLIP: 2048 };
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const cv = $("c"), g = cv.getContext("2d");

/* ---------- storage: every read is checked, every write may fail ---------- */
const mem = {};
const KEY = "thwup.";
function get(k) { try { const v = localStorage.getItem(KEY + k); return v === null ? mem[k] ?? null : v; } catch { return mem[k] ?? null; } }
function put(k, v) { mem[k] = v; try { localStorage.setItem(KEY + k, v); } catch { /* full or blocked: this tab still remembers */ } }
const num = (v, lo, hi, d) => (typeof v === "number" && v >= lo && v <= hi ? v : d);
function readJson(k) { try { const v = JSON.parse(get(k)); return v && typeof v === "object" ? v : {}; } catch { return {}; } }
const opt = (() => { const o = readJson("opt"); return { sound: o.sound !== false, calm: o.calm === true, push: o.push === true, offered: o.offered === true, stopped: o.stopped === true, still: typeof o.still === "boolean" ? o.still : matchMedia("(prefers-reduced-motion: reduce)").matches }; })();
const saveOpt = () => put("opt", JSON.stringify(opt));
function readBest() {
  const b = readJson("best");
  return { peak: num(b.peak, 0, TOP, 0), ticks: num(b.ticks, 1, 1e8, 0), falls: num(b.falls, 0, 1e6, 0), calmPeak: num(b.calmPeak, 0, TOP, 0), calmTicks: num(b.calmTicks, 1, 1e8, 0), log: typeof b.log === "string" ? b.log : "", id: typeof b.id === "string" ? b.id : "" };
}
let best = readBest();
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
function unb64(s) { try { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, (c) => c.charCodeAt(0)); } catch { return null; } }

/* ---------- rules in WASM ---------- */
const wasm = (await WebAssembly.instantiate(await (await fetch("thwup.wasm")).arrayBuffer(), {})).instance.exports;
const F = (p, n) => new Float32Array(wasm.memory.buffer, p, n);
const N = 37;
function read(which) {
  const p = wasm.state(which); if (!p) return null;
  const v = F(p, N);
  return { tick: v[0], stuck: v[1] > 0, x: v[2], y: v[3], a: v[4], vx: v[5], vy: v[6], om: v[7], nx: v[8], ny: v[9], fx: v[10], fy: v[11], puffed: v[12] > 0, done: v[13] > 0, calm: v[14] > 0, cp: v[15], section: v[16], flings: v[17], falls: v[18], worst: v[19], fallen: v[20], peak: v[21], hit: v[22], mat: v[23], miss: v[24], loose: Array.from(v.slice(25, 37)) };
}
const saveBytes = () => { const n = wasm.save(); return b64(new Uint8Array(wasm.memory.buffer, wasm.bytes(), n)); };
function give(s) { const u = unb64(s); if (!u || !u.length || u.length > 1 << 20) return false; const p = wasm.buffer(u.length); new Uint8Array(wasm.memory.buffer, p, u.length).set(u); return true; }

const shapes = (() => {
  let p = wasm.shapes(); const n = F(p, 1)[0], v = F(p, 1 + n * 13), out = [];
  for (let i = 0; i < n; i++) { const o = 1 + i * 13, c = v[o], pts = []; for (let j = 0; j < c; j++) pts.push([v[o + 1 + j * 2], v[o + 2 + j * 2]]); out.push({ i, p: pts, m: v[o + 9], mv: [v[o + 10], v[o + 11]], loose: v[o + 12] }); }
  return out;
})();
const zones = (() => { const p = wasm.zones(), n = F(p, 1)[0], v = F(p, 1 + n * 6), out = []; for (let i = 0; i < n; i++) { const o = 1 + i * 6; out.push({ i, x0: v[o], y0: v[o + 1], x1: v[o + 2], y1: v[o + 3], vy: v[o + 4] }); } return out; })();
const seen = shapes.filter((s) => s.p[0][0] > -1 && s.p[0][0] < 12.5 && !(s.m === 2 && s.p[1][0] > 13) && !(s.p[0][0] === 12 && s.p[1][0] === 14));
const isMover = (s) => s.mv[0] !== 0 || s.mv[1] !== 0;
const fixed = seen.filter((s) => !isMover(s) && !s.loose && s.m !== 6);
const movers = seen.filter(isMover), loose = seen.filter((s) => s.loose);
const ys = (s) => s.p.map((q) => q[1]);

/* ---------- view ---------- */
let W = 0, H = 0, S = 30, dpr = 1, ox = 0, cam = 7, rooms = new Map(), roomQueue = [];
function resize() {
  W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const s = clamp(Math.min((W - 20) / 12, H / 17), 12, 60);
  const q = Math.round(s * dpr) / dpr;
  if (q !== S || !rooms.size) { S = q; rooms.clear(); }
  ox = Math.round(Math.min((W - 12 * S) / 2, Math.max(3, W - 12 * S - 17))); // room for the height rail
  cancelAim();
}
const low = () => (H * 0.4 - 150) / S; // camera height that keeps the ground above the hint
const X = (x) => ox + x * S, Y = (y) => H * 0.6 - (y - cam) * S;

/* ---------- game state ---------- */
let cur = null, prev = null, ghost = null, ghostName = "";
let acc = 0, last = performance.now(), frozen = true, fresh = true, other = false;
let trail = [], flight = [], cause = null, mark = null;
let wob = 0, wobV = 0, shake = 0, dizzy = 0, squash = 0, lean = 0, blinkAt = 3, slowNow = 0;
let parts = [], toastT = 0, flushing = null, won = null, section = 0, lastSave = 0, dirty = false, hinted = new Set();
let rival = "", rivalLen = 0;
let runId = Math.random().toString(36).slice(2);

function toast(html, bad = false, secs = 2.6) { const t = $("toast"); t.replaceChildren(...html); t.className = bad ? "bad show" : "show"; toastT = secs; }
const B = (s) => { const b = document.createElement("b"); b.textContent = s; return b; };
function hint(s) { if (s) $("hint").textContent = s; $("hint").classList.toggle("show", !!s); }
const clock = (t) => { const s = Math.floor(t / HZ), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };

function sync() { cur = read(0); prev = cur; ghost = read(1); }
function persist(force) {
  if (other || !dirty) return;
  const now = performance.now(); if (!force && now - lastSave < 900) return;
  lastSave = now; dirty = false; put("run", JSON.stringify({ id: runId, log: saveBytes(), rival }));
}
function newRun() {
  wasm.restart(); runId = Math.random().toString(36).slice(2);
  if (opt.calm) wasm.calm();
  fresh = true; frozen = true; won = null; trail = []; flight = []; mark = null; cause = null; offer = 0; section = 0; parts = []; dizzy = 0; hinted.clear(); hinted.add(0);
  setGhost(); sync(); dirty = true; persist(true); cam = low(); hud(true);
  hint(opt.push ? "Drag towards the jump, let go" : "Pull back anywhere, let go");
  $("foot").classList.remove("gone");
}
function setGhost() {
  wasm.drop_ghost(); ghostName = "";
  if (rival && give(rival) && (rivalLen = wasm.load_ghost())) { ghostName = "Rival"; return; }
  if (!opt.calm && best.log && best.id !== runId && give(best.log) && wasm.load_ghost()) ghostName = "Your best";
}
function record() {
  // Another tab may have written a better one meanwhile.
  const b = readBest(); let ch = false;
  if (cur.calm) {
    if (cur.peak > b.calmPeak) { b.calmPeak = Math.min(TOP, cur.peak); ch = true; }
    if (cur.done && (!b.calmTicks || cur.tick < b.calmTicks)) { b.calmTicks = cur.tick; ch = true; }
  } else {
    if (cur.done && (!b.ticks || cur.tick < b.ticks)) { b.ticks = cur.tick; b.falls = cur.falls; b.log = saveBytes(); b.id = runId; ch = true; }
    if (cur.peak > b.peak) { b.peak = Math.min(TOP, cur.peak); if (!b.ticks) { b.log = saveBytes(); b.id = runId; } ch = true; }
  }
  best = b; if (ch) put("best", JSON.stringify(b));
}

/* ---------- time ---------- */
function pump(now) {
  const dt = clamp(now - last, 0, 250); if (now > last) last = now;
  if (frozen || flushing || won || other || !cur) { acc = 0; return; }
  acc += dt * HZ / 1000;
  const n = Math.floor(acc); if (!n) return;
  acc -= n;
  let e = n > 1 ? wasm.step(n - 1) : 0, hit = 0;
  if (n > 1) { prev = read(0); hit = prev.hit; } else prev = cur;
  e |= wasm.step(1); cur = read(0); cur.hit = Math.max(hit, cur.hit); ghost = read(1);
  if (!cur.stuck) { flight.push(cur.x, cur.y); if (flight.length > 900) flight.splice(0, 2); }
  if (!cause && !cur.stuck && cur.vy < -9 && zones.some((z) => z.vy < 0 && cur.x > z.x0 && cur.x < z.x1 && cur.y > z.y0 && cur.y < z.y1 && wasm.zone_on(z.i, cur.tick))) cause = { t: "The water washed you down", x: cur.x, y: cur.y };
  if (e) happen(e);
}
function burst(x, y, n, color, v, up = 0) { if (opt.still) n = Math.ceil(n / 3); for (let i = 0; i < n && parts.length < 160; i++) { const a = Math.random() * 6.3, s = v * (0.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + up, t: 0.35 + Math.random() * 0.4, r: 0.05 + Math.random() * 0.09, c: color }); } }
const MATC = ["#ffffff", "#d79a5a", "#87979a", "#d8fbe6", "#ffcb3d", "#fff2c4"];

const MISS = ["", "Shelves hold only on top", "Bare stone does not hold", "The cup came in too flat", "Too fast for a shelf", "The cup clipped the corner"];
function begin() { flight = [cur.x, cur.y]; cause = null; }
function happen(e) {
  if (e & EV.FLING) begin();
  if (e & EV.DROP) {
    begin();
    if (e & EV.SLIP) { play.slip(); cause = { t: "The soap ran out", x: cur.x, y: cur.y }; }
    else { play.drop(); shake = 0.15; burst(cur.x, cur.y - 0.5, 10, "#fff2c4", 3); cause = { t: "The tile came loose", x: cur.x, y: cur.y }; }
  }
  if (e & EV.CLACK) { play.clack(cur.hit); burst(cur.x, cur.y, 4, "#e8b062", 3); if (!cause) cause = { t: "Handle first: the cup needs time to turn", x: cur.x, y: cur.y }; }
  if (e & EV.BONK) { play.bonk(cur.hit); burst(cur.x, cur.y, 5, "#87979a", 3); if (!cause) cause = { t: MISS[cur.miss] || MISS[3], x: cur.x, y: cur.y }; }
  if (e & EV.SPONGE) { play.sponge(cur.hit); burst(cur.fx, cur.fy, 12, "#d8fbe6", 4, 2); squash = 0.8; }
  if (e & EV.PUFF) puffed();
  if (e & EV.NET) { toast([B("Back to floor " + (cur.cp + 1)), cause ? cause.t : "Nothing there to hold"], false, 2.4); play.fall(10); landed(); }
  if (e & EV.STICK) landed(e);
  if (e & EV.FALL) {
    const c = cause || { t: section >= 4 && !opt.stopped ? "Nothing there to hold. A tap in mid-air stops you" : "Nothing there to hold", x: flight[0], y: flight[1] };
    let hi = 0; for (let i = 0; i < flight.length; i += 2) if (flight[i + 1] > flight[hi + 1]) hi = i;
    if (!cause) { c.x = flight[hi]; c.y = flight[hi + 1]; }
    mark = { ...c, path: flight.slice() }; dizzy = 1.6; play.fall(cur.fallen);
    toast([B("−" + Math.round(cur.fallen) + " m"), c.t], true, 3);
    if (cur.fallen > 20 && !cur.calm && !opt.offered) offer = 1.8;
  }
  if (e & EV.SECTION && cur.section !== section) { section = cur.section; floorSign(true); }
  if (e & EV.FINISH) win();
  if (e & (EV.STICK | EV.FLING | EV.NET | EV.FINISH)) { dirty = true; if (e & (EV.STICK | EV.FINISH)) record(); persist(!!(e & EV.FINISH)); }
  hud();
}
function floorSign(sound) { if (hinted.has(section)) return; hinted.add(section); if (sound) play.floor(); toast([B((section + 1) + " · " + FLOORS[section][0][0] + FLOORS[section][0].slice(1).toLowerCase()), FLOORS[section][3]], false, 3.6); }
function landed(e = 0) {
  trail = flight; flight = [];
  const h = cur.hit; if (e) (cur.mat === 1 ? play.wood : play.stick)(h);
  wobV += (prev && prev.vx < 0 ? -1 : 1) * (4 + h * 0.8); squash = Math.min(1, 0.35 + h / 26); if (h > 14) shake = Math.min(0.3, h / 70);
  burst(cur.fx + cur.nx * 0.1, cur.fy + cur.ny * 0.1, 5 + h / 2 | 0, MATC[cur.mat] || "#fff", 2.5 + h / 9);
  if (navigator.vibrate && navigator.userActivation?.hasBeenActive && opt.sound) try { navigator.vibrate(h > 14 ? 18 : 7); } catch { /* not allowed */ }
}
function puffed() { play.puff(); burst(cur.x, cur.y, 14, "#ffffff", 5); squash = 1; }

/* ---------- aiming: one gesture, whoever started it owns it ---------- */
let aim = null; // {id, sx, sy, x, y, t0, angle, power, live, air}
let keyA = null, keyT = 0, held = new Set();
function cancelAim() { if (aim && aim.id !== "key") try { cv.releasePointerCapture(aim.id); } catch { /* already gone */ } aim = null; keyT = 0; }
function measure() {
  if (!aim || aim.id === "key") return;
  let dx = aim.x - aim.sx, dy = aim.y - aim.sy; const d = Math.hypot(dx, dy);
  aim.live = d > 12; if (!aim.live) return;
  // The same pull is the same strength everywhere, so that the thumb can learn it.
  const full = 92; aim.short = d < full && (aim.x < 9 || aim.y < 9 || aim.x > W - 9 || aim.y > H - 9);
  if (!opt.push) { dx = -dx; dy = -dy; }
  aim.angle = Math.atan2(-dy, dx); aim.power = clamp((d - 12) / (full - 12), 0, 1);
}
function thaw() { if (!frozen) return false; frozen = false; last = performance.now(); acc = 0; hint(""); return true; }
const blocked = () => flushing || won || other || !$("menu").hidden || !$("ask").hidden || !cur;
function let_go() {
  const a = aim; aim = null; if (!a || !a.live || !cur || !cur.stuck) return;
  if (frozen) thaw();
  lean = 0; squash = 0;
  if (a.short && !roomTold) { roomTold = true; toast(["No room to pull further: start away from the edge"], false, 3); }
  if (wasm.fling(a.angle, a.power)) {
    cur = read(0); prev = cur; begin(); play.fling(a.power); burst(cur.fx, cur.fy, 6 + a.power * 8 | 0, "#ffffff", 3); wobV = 0; wob = 0;
    if (fresh) { fresh = false; hint(""); $("foot").classList.add("gone"); }
    dirty = true; hud();
  }
}
let roomTold = false;
function airTap() { if (cur && !cur.stuck && wasm.puff()) { if (!opt.stopped) { opt.stopped = true; saveOpt(); } cur = read(0); puffed(); dirty = true; } }
cv.addEventListener("pointerdown", (e) => {
  if (flushing) { flushing.t = Math.max(flushing.t, 2.2); return; } // in a hurry
  if (e.button > 0 || blocked()) return;
  e.preventDefault(); cv.focus({ preventScroll: true }); wake();
  if (aim) return; // a second finger changes nothing
  const woke = !fresh && thaw(); pump(performance.now());
  aim = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t0: e.timeStamp, live: false, woke, angle: 0, power: 0 };
  try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic or already released */ }
});
addEventListener("pointermove", (e) => { if (aim && e.pointerId === aim.id) { aim.x = e.clientX; aim.y = e.clientY; measure(); } });
addEventListener("pointerup", (e) => {
  if (!aim || e.pointerId !== aim.id) return;
  aim.x = e.clientX; aim.y = e.clientY; measure(); pump(performance.now());
  if (!aim.live) { const tap = e.timeStamp - aim.t0 < 260 && !aim.woke; aim = null; if (tap) airTap(); return; }
  let_go();
});
for (const n of ["pointercancel", "lostpointercapture"]) cv.addEventListener(n, (e) => { if (aim && e.pointerId === aim.id) aim = null; });
cv.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("blur", () => { cancelAim(); held.clear(); });
addEventListener("resize", resize);
function pause() { cancelAim(); held.clear(); hush(); pump(performance.now()); if (!fresh && cur && !won && !flushing) { frozen = true; dirty = true; } persist(true); }
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); else { last = performance.now(); if (frozen && !fresh && !blocked()) hint("Tap to go on"); } });
addEventListener("pagehide", pause);

addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "Escape") { e.preventDefault(); if (aim) cancelAim(); else if (!$("menu").hidden && !won) closeMenu(); else if (!blocked()) openMenu(); return; }
  if (blocked() || /^(INPUT|A)$/.test(e.target.tagName)) return;
  if (e.target.tagName === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
  if (e.key === "m" || e.key === "M") { $("bsound").click(); return; }
  const k = { ArrowLeft: "l", a: "l", A: "l", ArrowRight: "r", d: "r", D: "r", " ": "go", Enter: "go", ArrowUp: "go" }[e.key]; if (!k) return;
  e.preventDefault(); if (e.repeat) return; wake();
  held.add(e.shiftKey && k !== "go" ? k + "s" : k);
  if (k !== "go") return;
  const woke = !fresh && thaw(); pump(performance.now());
  if (cur.stuck) { if (!aim) { keyT = performance.now(); aim = { id: "key", live: true, angle: keyAngle(), power: 0 }; } } else if (!woke) airTap();
});
addEventListener("keyup", (e) => {
  const k = { ArrowLeft: "l", a: "l", A: "l", ArrowRight: "r", d: "r", D: "r", " ": "go", Enter: "go", ArrowUp: "go" }[e.key]; if (!k) return;
  held.delete(k); held.delete(k + "s");
  if (k === "go" && aim && aim.id === "key") { const now = performance.now(); aim.power = clamp((now - keyT) / 900, 0, 1); pump(now); if (aim) let_go(); }
});
function keyAngle() { if (keyA === null) keyA = Math.atan2(cur.ny, cur.nx); return keyA; }
function keys(dt) {
  if (!cur || !cur.stuck) { keyA = null; return; }
  const v = (held.has("r") ? 1.7 : held.has("rs") ? 0.45 : 0) - (held.has("l") ? 1.7 : held.has("ls") ? 0.45 : 0);
  if (v) { const n = Math.atan2(cur.ny, cur.nx); keyA = wasm.aim(keyAngle() - v * dt * (cur.ny < -0.5 ? -1 : 1)); void n; }
  if (aim && aim.id === "key") { aim.angle = keyAngle(); aim.power = clamp((performance.now() - keyT) / 900, 0, 1); }
}

/* ---------- menus ---------- */
const where = () => `${Math.floor(Math.min(TOP, cur.done ? TOP : Math.max(0, cur.stuck ? cur.fy + 0.05 : cur.y - 0.5)))} m`;
function resultText() {
  const top = cur.done ? TOP : Math.floor(cur.peak), f = Math.min(10, Math.floor(top / 24)), bar = "■".repeat(f) + "□".repeat(10 - f);
  const s = `${cur.falls} ${cur.falls === 1 ? "fall" : "falls"}` + (cur.worst ? `, worst ${Math.round(cur.worst)} m` : "") + `, ${clock(cur.tick)}` + (cur.calm ? ", calm mode" : "");
  return (cur.done ? `Thwup: I plugged the leak, all ${TOP} m` : `Thwup: ${top} of ${TOP} m, floor ${Math.min(10, Math.floor(top / 24) + 1)}`) + `\n${bar}\n${s}\n${location.href.split("#")[0]}`;
}
function note(s) { $("mnote").textContent = s; $("mnote").hidden = !s; }
async function copy(text, btn, said) {
  let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch { /* fall back to a field to copy by hand */ }
  if (!ok) { const o = $("mout"); o.hidden = false; o.value = text; o.focus(); o.select(); try { ok = document.execCommand("copy"); } catch { ok = false; } if (ok) o.hidden = true; }
  const old = btn.dataset.t || (btn.dataset.t = btn.textContent); btn.textContent = ok ? said : "Select and copy"; setTimeout(() => { btn.textContent = old; }, 1800);
}
$("mcopy").onclick = (e) => copy(resultText(), e.currentTarget, "Result copied");
$("mlink").onclick = (e) => {
  // The run itself travels in the link: finished run first, then the best climb.
  const log = cur.done && !cur.calm ? saveBytes() : best.log; const url = location.href.split("#")[0];
  if (!log) { note("Plain link: a challenge needs a climb without calm mode."); return copy(url, e.currentTarget, "Plain link copied"); }
  const l = url + "#g=" + log;
  note(l.length >= 12000 ? "This climb is too long to fit in a link." : l.length > 3500 ? `Long climb, long link: ${l.length} characters. Some messengers cut links that long.` : "");
  copy(l.length < 12000 ? l : url, e.currentTarget, l.length < 12000 ? "Link copied" : "Plain link copied");
};
let sure = 0;
function openMenu() {
  if (!cur) return; cancelAim(); pump(performance.now()); if (!fresh) frozen = true; persist(true); sure = 0; $("mout").hidden = true; note("");
  $("mt").textContent = won ? "Leak plugged" : fresh ? "Thwup" : "Paused at " + where();
  const l = [];
  if (won || !fresh) l.push(`${cur.falls} ${cur.falls === 1 ? "fall" : "falls"}${cur.worst ? ", worst " + Math.round(cur.worst) + " m" : ""}, ${clock(cur.tick)}${cur.calm ? ", calm" : ""}.`);
  if (won && won.rec) l.push("Your fastest yet."); else if (best.ticks) l.push(`Best climb: ${clock(best.ticks)}.`); else if (best.peak >= 1) l.push(`Highest: ${Math.floor(best.peak)} m of ${TOP}.`);
  if (best.calmTicks && !won) l.push(`Calm: ${clock(best.calmTicks)}.`);
  $("ms").textContent = l.join(" ");
  $("mgo").textContent = won ? "Flush and climb again" : fresh ? "Climb" : "Keep climbing"; $("mnew").hidden = !!won || fresh; $("mnew").textContent = "Flush: start from the bottom";
  $("ocalm").checked = opt.calm; $("opush").checked = opt.push; $("ostill").checked = opt.still;
  $("menu").hidden = false; $("mgo").focus({ preventScroll: true });
}
function closeMenu() { $("menu").hidden = true; cv.focus({ preventScroll: true }); if (!fresh && !won) hint("Tap to go on"); }
$("bmenu").onclick = () => { wake(); if (!$("menu").hidden && !won) closeMenu(); else if (!blocked()) openMenu(); };
$("mgo").onclick = () => { if (won) { $("menu").hidden = true; flush(); } else { closeMenu(); if (!fresh) thaw(); } };
$("mnew").onclick = (e) => { if (cur.peak > 8 && !sure) { sure = 1; e.currentTarget.textContent = `Tap again: lose ${where()}`; return; } $("menu").hidden = true; flush(); };
$("ocalm").onchange = (e) => {
  opt.calm = e.target.checked; saveOpt();
  if (opt.calm && !won) { if (fresh) newRun(); else { calmOn(); $("mt").textContent = "Paused at " + where(); } }
  else if (fresh) newRun(); else if (!won && cur.calm) note("This climb stays calm. The next one will not be.");
  hud(true);
};
$("opush").onchange = (e) => { opt.push = e.target.checked; saveOpt(); if (fresh) hint(opt.push ? "Drag towards the jump, let go" : "Pull back anywhere, let go"); };
$("ostill").onchange = (e) => { opt.still = e.target.checked; saveOpt(); };
$("bsound").onclick = (e) => { opt.sound = !opt.sound; saveOpt(); setSound(opt.sound); wake(); e.currentTarget.setAttribute("aria-pressed", opt.sound); e.currentTarget.blur(); };
setSound(opt.sound); $("bsound").setAttribute("aria-pressed", opt.sound);

function ask(title, text, a, b, fa, fb) {
  $("askt").textContent = title; $("askp").textContent = text; $("ask1").textContent = a; $("ask2").textContent = b; $("ask2").hidden = !b;
  $("ask1").onclick = () => { $("ask").hidden = true; fa(); }; $("ask2").onclick = () => { $("ask").hidden = true; fb && fb(); };
  $("ask").hidden = false; $("ask1").focus({ preventScroll: true });
}
/** Once ever, after the first long fall. */
let offer = 0;
function offerCalm() {
  offer = 0; opt.offered = true; saveOpt(); frozen = true; persist(true); const n = cur.cp + 1;
  const back = () => { frozen = true; cv.focus({ preventScroll: true }); hint("Tap to go on"); };
  ask("That was a long way down", `Calm mode would put you back on floor ${n} and catch you there from now on. It is in the menu too, whenever you like.`, "Climb on as before", "Turn on calm mode", back, () => { opt.calm = true; saveOpt(); calmOn(); back(); });
}
function calmOn() { wasm.calm(); sync(); mark = null; begin(); dirty = true; persist(true); hud(true); }
function win() {
  const rec = !cur.calm && (!best.ticks || cur.tick < best.ticks); won = { t: 0, rec, shown: false }; play.win(); shake = 0.4;
  burst(6, 239.6, 60, "#59b7dd", 9, 6); burst(6, 239.6, 30, "#ffcb3d", 7, 7);
}
/** The tower flushes and takes everyone back down. */
function flush() { hint(""); if (opt.still || cam < low() + 3) { won = null; newRun(); return; } play.flush(); flushing = { t: 0, from: cam }; won = null; cancelAim(); }

/* ---------- two tabs ---------- */
const me = Math.random().toString(36).slice(2);
addEventListener("storage", (e) => {
  if (e.key === KEY + "tab" && e.newValue && e.newValue !== me && !other) {
    cancelAim(); other = true; $("menu").hidden = true; hint("");
    ask("Playing in another tab", "This one is resting so your climb is not saved twice.", "Play here instead", "", () => { other = false; put("tab", me); best = readBest(); restore(); });
  }
});

/* ---------- drawing ---------- */
function roomOf(k) { let c = rooms.get(k); if (!c) { const y0 = 24 * k; c = room(k, S * dpr, fixed.filter((s) => { const y = ys(s); return Math.max(...y) > y0 - 0.3 && Math.min(...y) < y0 + 24.3; })); rooms.set(k, c); if (rooms.size > 4) rooms.delete([...rooms.keys()].sort((a, b) => Math.abs(b - k) - Math.abs(a - k))[0]); } return c; }
let shownH = "";
function hud(force) {
  if (!cur) return; const h = String(cur.done ? TOP : Math.max(0, Math.floor(cur.stuck ? cur.fy + 0.05 : cur.y - 0.5)));
  $("time").textContent = clock(cur.tick) + (cur.calm ? " calm" : "") + (cur.falls ? ` · ${cur.falls} ${cur.falls === 1 ? "fall" : "falls"}` : "");
  if (h === shownH && !force) return; shownH = h;
  const n = $("num"), c = 4, t = h + "M", w = mosaicW(t, c); n.width = w * 2; n.height = 56; n.style.width = w + "px"; const q = n.getContext("2d"); q.scale(2, 2); mosaic(q, h, 0, 0, c, "#c4392f", 0.25); mosaic(q, "M", h.length * 6 * c, 0, c, INK, 0.25);
}
const moverScreen = (s, tick) => [wasm.offset(s.i, tick, 0), wasm.offset(s.i, tick, 1)];
function dots(p, from, step, color, r0, r1) { g.fillStyle = color; for (let i = from; i < p.length; i += step * 2) { const u = i / p.length; g.globalAlpha = 0.25 + 0.6 * (1 - u); g.beginPath(); g.arc(X(p[i]), Y(p[i + 1]), (r0 + (r1 - r0) * u) * S, 0, 7); g.fill(); } g.globalAlpha = 1; }

function draw(t, dt) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sx = shake > 0 && !opt.still ? Math.sin(t * 90) * shake * S * 0.5 : 0; if (sx) g.translate(sx, sx * 0.6);
  const lo = cam - H * 0.4 / S, hi = cam + H * 0.6 / S, k0 = Math.floor(lo / 24), k1 = Math.floor(hi / 24);
  for (let k = k0; k <= k1; k++) {
    const y = Y(24 * k + 24), h = 24 * S;
    if (k < 0) { g.fillStyle = "#3b4d52"; g.fillRect(-20, Y(-1) - 1, W + 40, h); g.fillStyle = FLOORS[0][2]; g.fillRect(-20, Y(0), W + 40, S); continue; }
    if (k > 9) { const q = g.createLinearGradient(0, Y(262), 0, Y(240)); q.addColorStop(0, "#8fd0ea"); q.addColorStop(1, "#d8f0f6"); g.fillStyle = q; g.fillRect(-20, y, W + 40, h + 1); g.fillStyle = "#fff"; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(X(1 + i * 2.7 + Math.sin(t * 0.1 + i)), Y(246 + (i * 3) % 7), S * 1.3, S * 0.45, 0, 0, 7); g.fill(); } continue; }
    if (ox > 0) { g.fillStyle = FLOORS[k][2]; g.fillRect(-20, y, W + 40, h + 1); g.fillStyle = INK; g.globalAlpha = 0.16; g.fillRect(-20, y, ox + 20, h + 1); g.fillRect(X(12), y, W - X(12) + 20, h + 1); g.globalAlpha = 1; }
    const c = roomOf(k); g.drawImage(c, X(0), y, 12 * S, h);
  }
  // Tower walls.
  g.fillStyle = "#6d7d80"; const wt = Math.min(ox, 0.5 * S); if (wt > 1) { const y = Math.max(-10, Y(240)); g.fillRect(X(0) - wt, y, wt, H + 20 - y); g.fillRect(X(12), y, wt, H + 20 - y); g.fillStyle = INK; const l = Math.max(1.5, 0.07 * S); g.fillRect(X(0) - l, y, l, H + 20 - y); g.fillRect(X(12), y, l, H + 20 - y); }
  // Best height.
  const line = best.peak; if (!cur.calm && line > 5 && line < TOP && line > lo && line < hi && cur.peak < line - 0.5) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.setLineDash([8, 7]); g.beginPath(); g.moveTo(X(0), Y(line)); g.lineTo(X(12), Y(line)); g.stroke(); g.setLineDash([]); label("Highest " + Math.floor(line) + " m", X(6), Y(line) - 12); }
  // Steam and water.
  for (const z of zones) if (z.y1 > lo && z.y0 < hi) {
    const up = z.vy > 0, on = wasm.zone_on(z.i, cur.tick) && !cur.done, w = (z.x1 - z.x0) * S, x = X(z.x0), y = Y(z.y1), h = (z.y1 - z.y0) * S;
    const next = !on && !cur.done && wasm.zone_on(z.i, cur.tick + 70); // warns before it pours
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    if (up) { g.fillStyle = "rgba(255,255,255,.28)"; g.fillRect(x, y, w, h); g.fillStyle = "#fff"; for (let i = 0; i < h / S * 1.5; i++) { const u = (i * 0.618 + t * (opt.still ? 0.1 : 0.55)) % 1, q = (i * 0.37) % 1; g.globalAlpha = 0.5 * Math.sin(u * 3.1); g.beginPath(); g.arc(x + (0.15 + 0.7 * q) * w + Math.sin(t * 2 + i) * 4, y + h * (1 - u), S * (0.15 + 0.32 * u), 0, 7); g.fill(); } }
    else if (on) { g.fillStyle = "rgba(60,164,210,.62)"; g.fillRect(x, y, w, h); g.strokeStyle = "#e4f7ff"; g.lineWidth = 0.08 * S; g.globalAlpha = 0.85; g.beginPath(); for (let i = 0; i < 26; i++) { const q = (i * 0.618) % 1, yy = ((i * 0.37 + t * 1.5) % 1) * h; g.moveTo(x + q * w, y + yy); g.lineTo(x + q * w, y + yy + S * 1.3); } g.stroke(); }
    else if (!cur.done) { g.fillStyle = next ? "rgba(60,164,210,.35)" : "rgba(60,164,210,.12)"; g.fillRect(x, y, w, h); if (next) { g.fillStyle = "#3ca4d2"; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x + ((i * 0.37) % 1) * w, y + (((i * 0.23 + t * 1.2) % 1)) * h, S * 0.1, 0, 7); g.fill(); } } }
    g.restore();
    if (up) { g.fillStyle = INK; g.fillRect(x, Y(z.y0) - S * 0.16, w, S * 0.16); g.fillStyle = "#cfe3ea"; for (let i = 0; i < 5; i++) g.fillRect(x + w * (0.08 + i * 0.18), Y(z.y0) - S * 0.12, w * 0.1, S * 0.08); }
  }
  // Rails and what rides on them.
  for (const s of movers) {
    const y = ys(s), a = Math.min(...y, ...y.map((v) => v + s.mv[1])), b = Math.max(...y, ...y.map((v) => v + s.mv[1])); if (b < lo || a > hi) continue;
    const cx = (s.p[0][0] + s.p[1][0]) / 2, cy = (y[0] + y[2]) / 2; for (const [w, c] of [[0.24, INK], [0.11, "#e6eef0"]]) { g.strokeStyle = c; g.lineWidth = w * S; g.lineCap = "round"; g.beginPath(); g.moveTo(X(cx), Y(cy)); g.lineTo(X(cx + s.mv[0]), Y(cy + s.mv[1])); g.stroke(); }
    const o = moverScreen(s, cur.tick); g.save(); g.translate(X(o[0]), Y(o[1])); fitting(g, s, S, 0, 0, 8); g.restore();
  }
  for (const s of loose) {
    const y = ys(s); if (y[2] < lo || y[0] > hi) continue; const v = cur.loose[s.loose - 1]; if (v > HOLD + 60) { if (v > HOLD + 240) { g.globalAlpha = (v - HOLD - 240) / 60; g.save(); g.translate(X(0), Y(0)); fitting(g, s, S, 0, 0, 6); g.restore(); g.globalAlpha = 1; } else { g.strokeStyle = INK; g.globalAlpha = 0.35; g.setLineDash([4, 5]); g.lineWidth = 1.5; g.strokeRect(X(s.p[0][0]), Y(y[2]), (s.p[1][0] - s.p[0][0]) * S, (y[2] - y[0]) * S); g.setLineDash([]); g.globalAlpha = 1; } continue; }
    const cx = X((s.p[0][0] + s.p[1][0]) / 2), cy = Y(y[2]); g.save(); if (v > HOLD) { const u = (v - HOLD) / HZ; g.translate(0, 11 * u * u * S * 2); g.translate(cx, cy); g.rotate(u * 1.4); g.translate(-cx, -cy); } else if (v) { g.translate(cx, cy); g.rotate(Math.sin(t * 45) * 0.045 * v / HOLD + 0.09 * (v / HOLD) ** 3); g.translate(-cx, -cy); }
    g.translate(X(0), Y(0)); fitting(g, s, S, 0, 0, 6); g.restore();
  }
  if (hi > 236) { g.save(); g.translate(X(6), Y(238)); throne(g, S, cur.done ? 0 : t); g.restore(); }
  // Where the last fall went wrong.
  if (mark) { dots(mark.path, 0, 9, "#fff", 0.09, 0.05); const x = X(mark.x), y = Y(mark.y), r = 0.3 * S; for (const [w, c] of [[0.3, "#fff"], [0.15, "#c4392f"]]) { g.strokeStyle = c; g.lineWidth = w * S; g.lineCap = "round"; g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); } if (y > -20 && y < H + 20) label(mark.t, clamp(x, 120, W - 120), y - S * 0.8); }
  for (const p of parts) { g.fillStyle = p.c; g.globalAlpha = clamp(p.t * 3, 0, 1); g.beginPath(); g.arc(X(p.x), Y(p.y), p.r * S, 0, 7); g.fill(); } g.globalAlpha = 1;
  if (ghost && !fresh && !flushing) { body(ghost, true, 0); if (Math.hypot(ghost.x - cur.x, ghost.y - cur.y) > 2) label(ghostName, clamp(X(ghost.x), 40, W - 40), Y(ghost.y) - S * 1.7); }
  if (flushing) return drawFlush(t);
  // Aim.
  let ang = null, pow = 0;
  if (aim && aim.live && cur.stuck) {
    ang = wasm.aim(aim.angle); pow = aim.power;
    const n = cur.calm ? 40 : 11, p = wasm.preview(ang, pow, n, 6), c = F(p, 1)[0], v = F(p, 1 + c * 2);
    for (let i = 0; i < c; i++) { const r = (0.15 - 0.09 * i / n) * S; g.globalAlpha = 1 - 0.75 * i / n; g.fillStyle = INK; g.beginPath(); g.arc(X(v[1 + i * 2]), Y(v[2 + i * 2]), r + 1.5, 0, 7); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.arc(X(v[1 + i * 2]), Y(v[2 + i * 2]), r, 0, 7); g.fill(); } g.globalAlpha = 1;
    if (aim.id !== "key") { g.globalAlpha = 0.75; g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.moveTo(aim.sx, aim.sy); g.lineTo(aim.x, aim.y); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.arc(aim.sx, aim.sy, 6, 0, 7); g.fill(); g.beginPath(); g.arc(aim.x, aim.y, 20, 0, 7); g.stroke(); g.globalAlpha = 1; }
    const f = [X(cur.fx + cur.nx * 0.3), Y(cur.fy + cur.ny * 0.3)]; g.lineCap = "round"; for (const [w, c] of [[8, INK], [4, pow >= 1 ? "#ffcb3d" : "#fff"]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(f[0], f[1], S * 1.45, -ang - Math.PI * 0.42 * pow - 0.01, -ang + Math.PI * 0.42 * pow + 0.01); g.stroke(); }
  } else if (cur.stuck && keyA !== null && held.size) { ang = keyA; const a = keyA; dots([1, 2, 3, 4].flatMap((i) => [cur.x + Math.cos(a) * i * 0.6, cur.y + Math.sin(a) * i * 0.6]), 0, 1, "#fff", 0.12, 0.06); }
  if (!won || won.t < 0.1) body(cur, false, acc, ang, pow, t);
  else { g.save(); g.beginPath(); g.rect(0, 0, W, Y(239.42)); g.clip(); plunger(g, S, { x: X(6), y: Y(239.05 - 0.25 * Math.abs(Math.sin(Math.min(won.t, 1.2) * 13))), a: Math.PI / 2, squash: 0.2, lean: 0.12 * Math.sin(t * 3), fear: 0, lx: 0, ly: -1 }); g.restore(); }
  if (fresh && !aim && $("menu").hidden) lesson(t);
  if (cur.stuck || !flight.length) { /* resting */ } else dots(flight.slice(-60), 0, 5, "#fff", 0.02, 0.08);
  offscreen();
  rail();
}
function offscreen() { const y = Y(cur.y); if (y > -10 && y < H + 10) return; g.fillStyle = "#c4392f"; g.beginPath(); const x = X(cur.x), e = y < 0 ? 100 : H - 20, d = y < 0 ? -1 : 1; g.moveTo(x - 12, e); g.lineTo(x + 12, e); g.lineTo(x, e + d * 14); g.fill(); }
function label(s, x, y) { g.font = `700 13px ${getComputedStyle(document.body).fontFamily}`; g.textAlign = "center"; g.textBaseline = "middle"; const w = g.measureText(s).width + 14; x = clamp(x, w / 2 + 4, W - w / 2 - 18); g.fillStyle = INK; g.globalAlpha = 0.88; g.beginPath(); g.roundRect(x - w / 2, y - 11, w, 22, 6); g.fill(); g.globalAlpha = 1; g.fillStyle = "#fff"; g.fillText(s, x, y + 0.5); g.textAlign = "left"; }
function body(w, isGhost, ac, ang = null, pow = 0, t = 0) {
  const st = w.stuck, u = !isGhost && prev && !st && !prev.stuck ? ac : 1;
  const x = u < 1 ? prev.x + (w.x - prev.x) * u : w.x, y = u < 1 ? prev.y + (w.y - prev.y) * u : w.y, a = u < 1 ? prev.a + wrap(w.a - prev.a) * u : w.a;
  const th = -a, fx = x + Math.cos(a) * 0.54, fy = y + Math.sin(a) * 0.54;
  if (isGhost) return plunger(g, S * 1.12, { x: X(fx), y: Y(fy), a: th, squash: 0, lean: 0, fear: 0, ghost: true });
  let gz = [0, 0]; if (ang !== null) { lean += (clamp(wrap(-ang - (th + Math.PI)), -1.25, 1.25) - lean) * 0.4; gz = [Math.cos(ang), Math.sin(ang)]; } else { lean *= 0.7; if (!st) { const v = Math.hypot(w.vx, w.vy) || 1; gz = [w.vx / v, w.vy / v]; } else gz = [Math.sin(t * 0.6) * 0.7, 0.5]; }
  const r = -(th - Math.PI / 2), c = Math.cos(r), s = Math.sin(r), sx = gz[0], sy = -gz[1];
  const fast = !st && w.vy < -9 ? clamp((-w.vy - 9) / 8, 0, 1) : 0;
  plunger(g, S * 1.12, { x: X(fx), y: Y(fy), a: th, squash: Math.max(squash, pow * 0.95), lean: clamp(lean * (0.35 + 0.65 * (ang !== null)) + (st ? wob : 0), -1.3, 1.3), fear: fast, dizzy: dizzy > 0 && st, blink: st && t % 3.7 < 0.12 && pow === 0, lx: sx * c - sy * s, ly: sx * s + sy * c });
}
/** A finger shows the first pull. */
function lesson(t) {
  const u = opt.still ? 0.8 : (t % 2.6) / 2.6, p = clamp(u / 0.55, 0, 1), e = p * p * (3 - 2 * p), done = u > 0.62 && !opt.still, x = X(6.4), y = Y(5.2), d = opt.push ? -1 : 1, ex = x - 34 * e * d, ey = y + 74 * e * d;
  if (!done) { g.strokeStyle = "#fff"; g.lineWidth = 3; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke(); g.globalAlpha = 1; const a = Math.atan2(74, 34); for (let i = 1; i < 7 * e; i++) { const q = i * 0.09, v = 12 * e; g.fillStyle = "#fff"; g.beginPath(); g.arc(X(cur.x + Math.cos(a) * v * q), Y(cur.y + Math.sin(a) * v * q - 11 * q * q), S * (0.14 - i * 0.012), 0, 7); g.fill(); } }
  g.save(); g.translate(done ? ex : ex, ey); g.rotate(-0.35); g.globalAlpha = done ? clamp(1 - (u - 0.62) * 5, 0, 1) : 1; g.fillStyle = "#fff"; g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-8, 4); g.arc(0, 4, 8, Math.PI, 0); g.lineTo(8, 26); g.quadraticCurveTo(26, 26, 24, 42); g.lineTo(20, 56); g.lineTo(-8, 56); g.lineTo(-18, 38); g.quadraticCurveTo(-20, 28, -8, 34); g.closePath(); g.fill(); g.stroke(); g.restore();
}
function rail() {
  const x = W - 11, y0 = 72, y1 = H - 44, h = y1 - y0, at = (m) => y1 - clamp(m / TOP, 0, 1) * h; if (h < 120) return;
  g.fillStyle = INK; g.beginPath(); g.roundRect(x - 2, y0 - 2, 9, h + 4, 4); g.fill();
  FLOORS.forEach((f, k) => { g.fillStyle = f[1]; g.fillRect(x, at(24 * k + 24) + 0.5, 5, h / 10 - 1); });
  if (!cur.calm && best.peak > 1) { g.fillStyle = "#fff"; g.fillRect(x - 5, at(best.peak) - 1, 11, 3); }
  if (ghost && !fresh) { g.fillStyle = "#e9f6fb"; g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.arc(x + 2, at(ghost.y), 4.5, 0, 7); g.fill(); g.stroke(); }
  g.fillStyle = "#c4392f"; g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(x + 2, at(cur.y), 6, 0, 7); g.fill(); g.stroke();
}
function drawFlush(t) {
  const u = flushing.t, top = H * clamp(1.05 - u * 1.6, -0.1, 1);
  g.fillStyle = "rgba(60,164,210,.72)"; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 12) g.lineTo(x, top + Math.sin(x * 0.03 + t * 9) * 10); g.lineTo(W, H); g.fill();
  g.strokeStyle = "#e4f7ff"; g.lineWidth = 3; g.globalAlpha = 0.7; g.beginPath(); for (let i = 0; i < 22; i++) { const x = ((i * 0.618) % 1) * W, y = H - ((i * 0.37 + t * 2.2) % 1) * (H - top); g.moveTo(x, y); g.lineTo(x, y - 50); } g.stroke(); g.globalAlpha = 1;
  const r = Math.min(W, H) * 0.2; plunger(g, S * 1.2, { x: W / 2 + Math.cos(t * 7) * r, y: H * 0.5 + Math.sin(t * 7) * r * 0.45, a: t * 9, squash: 0, lean: 0, fear: 1, lx: 0, ly: 0 });
}

/* ---------- frame ---------- */
let prevT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || !cur) { prevT = now; return; }
  const dt = clamp((now - prevT) / 1000, 0, 0.1), t = now / 1000; prevT = now;
  keys(dt); pump(now);
  // Small springs, integrated in fixed slices so that they look the same at any frame rate.
  for (let i = 0, n = Math.max(1, Math.round(dt * 240)); i < n; i++) { const h = dt / n; wobV += (-wob * 420 - wobV * 9) * h; wob += wobV * h * 0.35; }
  squash *= Math.exp(-dt * 9); shake *= Math.exp(-dt * 9); if (shake < 0.01) shake = 0; dizzy -= dt;
  if (opt.still) wob = 0;
  for (const p of parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 14 * dt; } parts = parts.filter((p) => p.t > 0);
  if (offer > 0 && !aim && !blocked() && cur.stuck && (offer -= dt) <= 0) offerCalm();
  if (toastT > 0 && (toastT -= dt) <= 0) $("toast").classList.remove("show");
  if (flushing) { flushing.t += dt; const u = clamp(flushing.t / 2.3, 0, 1), e = u * u * (3 - 2 * u); cam = flushing.from + (low() - flushing.from) * e; if (u >= 1) { flushing = null; newRun(); } }
  else {
    const f = won ? 237 : cur.stuck ? cur.fy + 2.2 : cur.y + 1.6 + clamp(cur.vy * 0.12, -3.2, 0.8);
    const want = Math.max(f, low()); cam += (want - cam) * (1 - Math.exp(-dt * (cur.stuck ? 5 : cur.vy < -8 ? 11 : 6)));
  }
  if (won) { won.t += dt; if (won.t > 1.7 && !won.shown) { won.shown = true; openMenu(); } }
  if (Math.floor(t * 4) !== slowNow) { slowNow = Math.floor(t * 4); if (!frozen) hud(); persist(); const k = Math.floor(cam / 24) + (cam % 24 > 12 ? 1 : -1); if (k >= 0 && k < 10 && !rooms.has(k) && cur.stuck && !aim) roomOf(k); }
  if (!opt.still && Math.random() < dt * 0.5) { parts.push({ x: 0.5 + Math.random() * 11, y: cam + H * 0.6 / S, vx: 0, vy: -3, t: 1.6, r: 0.07, c: "#59b7dd" }); if (!frozen && Math.random() < 0.3) play.drip(); }
  draw(t, dt);
}

/* ---------- start ---------- */
function restore() {
  const r = readJson("run"); let ok = false;
  if (typeof r.log === "string" && give(r.log)) ok = wasm.load() === 1;
  if (!ok) { newRun(); return; }
  runId = typeof r.id === "string" ? r.id : runId; sync();
  if (cur.done || !cur.flings) { newRun(); return; }
  rival = typeof r.rival === "string" ? r.rival : ""; setGhost(); sync(); fresh = false; frozen = true; section = cur.section; for (let i = 0; i <= section; i++) hinted.add(i);
  cam = cur.y + 2; hud(true); hint("Tap to go on"); $("foot").classList.add("gone");
}
resize(); put("tab", me); restore();
/** A challenge in the address. Whatever messengers glue on after it is ignored. */
function challenge() {
  if (!/^#g\b/.test(location.hash)) return;
  const log = (/^#g=([\w-]*)/.exec(location.hash) || ["", ""])[1];
  try { history.replaceState(null, "", location.pathname + location.search); } catch { /* sandboxed frame */ }
  if (other || won || flushing) return;
  cancelAim(); $("menu").hidden = true;
  const good = log.length < 40000 && give(log) && (rivalLen = wasm.load_ghost());
  if (!good) { setGhost(); sync(); toast([B("This challenge link is damaged"), "Part of it is missing, or it is from an older tower. Ask for it again."], true, 6); return; }
  const to = rivalLen % 2 ? clock((rivalLen - 1) / 2) + " to the top" : Math.floor(wasm.ghost_peak()) + " m in " + clock(rivalLen / 2);
  const race = () => { rival = log; newRun(); toast([B("Race the pale plunger"), to + ". It starts when you do"], false, 5); };
  if (fresh) race(); else { frozen = true; setGhost(); sync(); ask("A challenge: " + to, "Racing starts from the bottom and ends your climb at " + where() + ".", "Race", "Keep my climb", race, () => hint("Tap to go on")); }
}
addEventListener("hashchange", challenge);
challenge();
requestAnimationFrame(frame);
