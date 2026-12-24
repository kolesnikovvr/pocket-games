// Plays crossings in the built module with a simple hand and checks that a saved log replays to the same bits.
// node tests/play.mjs [rounds] [save.json seed drops]   (the last form writes a round to look at in the page)
import { readFileSync, writeFileSync } from "node:fs";
const bytes = readFileSync(new URL("../docs/overboo.wasm", import.meta.url));
const load = async () => (await WebAssembly.instantiate(bytes)).instance.exports;
const R = [0.40, 0.51, 0.64, 0.79, 0.96, 1.15, 1.37, 1.62, 1.90, 2.22];

function look(w) {
  const at = w.view() >> 2, f = new Float32Array(w.memory.buffer);
  const list = [];
  for (let i = 0; i < f[at + 11]; i++) { const p = at + 32 + i * 7; list.push({ kind: f[p + 1], x: f[p + 2], y: f[p + 3], r: f[p + 4] }); }
  return { frame: f[at], coins: f[at + 1], lost: f[at + 2], dropped: f[at + 3], end: f[at + 7], ready: f[at + 14], idle: f[at + 15], lean: f[at + 16], reach: f[at + 18], list };
}
function pick(s, kind) {
  let best = -1e9, at = 0;
  for (let i = -12; i <= 12; i++) {
    const x = (i / 12) * s.reach;
    let y = R[kind], k = 99;
    for (const b of s.list) {
      const d = Math.abs(b.x - x), t = b.r + R[kind];
      if (d < t && b.y + Math.sqrt(t * t - d * d) > y) { y = b.y + Math.sqrt(t * t - d * d); k = b.kind; }
    }
    const v = -2.2 * y + (k === kind ? 22 : k === kind + 1 ? 4 : 0) + s.lean * x * 9;
    if (v > best) { best = v; at = Math.round(x * 64); }
  }
  return at;
}
function play(w, seed, most = Infinity) {
  w.start(seed);
  const log = [];
  let s = look(w), held = 0;
  while (s.end === 0 && s.dropped < most) {
    if (s.dropped < 100 && s.ready) {
      const at = pick(s, w.passenger(s.dropped));
      if (held === 0 && s.dropped % 7 === 5) { const side = s.lean > 0 ? 512 : -512; w.aim(side); log.push(s.frame, side * 2); }
      if (held++ < 40) { if (held % 8 === 1) { w.aim(at); log.push(s.frame, at * 2); } }
      else { log.push(s.frame, at * 2 + 1); w.drop_at(at); held = 0; }
    }
    w.step();
    s = look(w);
  }
  return { log, s, digest: w.digest() };
}
function replay(w, seed, log, until) {
  w.start(seed);
  let frame = 0;
  for (let i = 0; i < log.length; i += 2) {
    while (frame < log[i]) frame = w.step();
    if (log[i + 1] & 1) w.drop_at(log[i + 1] >> 1); else w.aim(log[i + 1] >> 1);
  }
  while (frame < until) frame = w.step();
  return w.digest();
}

const [rounds = "6", file, seed, drops] = process.argv.slice(2);
const a = await load(), b = await load();
if (file) {
  const r = play(a, Number(seed), Number(drops));
  writeFileSync(file, JSON.stringify({ seed: Number(seed), day: 0, log: r.log }));
  console.log(r.s.dropped, "aboard", r.s.coins, "coins", r.s.lost, "lost");
} else {
  let bad = 0, steps = 0;
  const start = performance.now();
  for (let n = 0; n < Number(rounds); n++) {
    const r = play(a, n);
    const same = replay(b, n, r.log, r.s.frame) === r.digest;
    steps += r.s.frame * 2;
    bad += !same || r.s.end === 0;
    console.log(`round ${n}: ${r.s.dropped} aboard, ${r.s.coins} coins, ${(r.s.frame / 60).toFixed(0)} s, ${same ? "same" : "DIFFERENT"} on replay, ${r.log.length} numbers saved`);
  }
  console.log(`${((performance.now() - start) * 1000 / steps).toFixed(1)} microseconds per step`);
  process.exitCode = bad ? 1 : 0;
}
