// All sound is made here. Nothing exists until the first tap.
let ctx, out, hiss, hissGain, noise, muted = false;
export function wake() {
  if (muted) return;
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try { ctx = new AC(); } catch { return; }
  const squash = ctx.createDynamicsCompressor();
  out = ctx.createGain(); out.gain.value = .5;
  out.connect(squash).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
  hiss = ctx.createBiquadFilter(); hiss.type = 'bandpass'; hiss.frequency.value = 300; hiss.Q.value = 1.2;
  hissGain = ctx.createGain(); hissGain.gain.value = 0;
  src.connect(hiss).connect(hissGain).connect(out); src.start();
}
export function mute(v) { muted = v; if (ctx) v ? ctx.suspend() : ctx.resume(); else if (!v) wake(); }
export function rest(v) { if (ctx && !muted) v ? ctx.suspend() : ctx.resume(); }
const live = () => ctx && !muted;

/** Wind behind the washing, 0 to 1. */
export function wind(v) {
  if (!live()) return;
  hissGain.gain.setTargetAtTime(v * .3, ctx.currentTime, .15);
  hiss.frequency.setTargetAtTime(260 + v * 900, ctx.currentTime, .2);
}
function tone(f, at, len, vol, type = 'triangle', to = f) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0005, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + .02);
}
function puff(at, len, vol, f) {
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
  s.buffer = noise; b.type = 'lowpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(120, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + len);
  s.connect(b).connect(g).connect(out); s.start(t, Math.random() * .7); s.stop(t + len);
}
const SCALE = [0, 2, 4, 7, 9];
const note = i => 196 * 2 ** ((SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12);
/** The n-th flap of a line: cloth and a note that climbs. */
export function flap(n) { if (live()) { puff(0, .12, .5, 1600); const f = note(Math.min(n, 19)); tone(f, 0, .28, .3); tone(f * 2, 0, .12, .08, 'square'); } }
export function push(n) { if (live()) { const f = note(Math.min(n, 19)); tone(f / 2, 0, .16, .16, 'sawtooth', f); } }
export function clip(v = 1) { if (live()) { puff(0, .03, .5, 4000); tone(700 * v, 0, .05, .2, 'square'); } }
export function shuffle() { if (live()) for (let i = 0; i < 4; i++) puff(i * .06, .09, .35, 900 + i * 300); }
export function pass() { if (live()) [0, 4, 7, 12, 16].forEach((s, i) => { tone(392 * 2 ** (s / 12), i * .08, .7, .24); }); }
export function fail() { if (live()) [0, -2, -5, -9].forEach((s, i) => tone(330 * 2 ** (s / 12), i * .2, .4, .26, 'triangle', 320 * 2 ** (s / 12))); }
export function take() { if (live()) { tone(520, 0, .1, .2); tone(780, .07, .18, .2); } }
/** The last line of the last day: a roll before the wind. */
export function roll() { if (live()) for (let i = 0; i < 16; i++) puff(i * .055, .07, .12 + i * .025, 260 + i * 14); }
/** All dry: the wind sweeps through, then bells over full chords. */
export function win() {
  if (!live()) return;
  puff(0, 1.6, .8, 5200);
  [[0, 4, 7], [5, 9, 12], [7, 11, 14], [12, 16, 19]].forEach((ch, i) => ch.forEach(s => { const f = 261.6 * 2 ** (s / 12), at = .15 + i * .42, len = i === 3 ? 2.2 : .5; tone(f, at, len, .15); tone(f / 2, at, len, .07, 'sawtooth'); }));
  [24, 28, 31, 36, 31, 36, 40, 43].forEach((s, i) => tone(261.6 * 2 ** (s / 12), 1.5 + i * .13, 1, .1, 'sine'));
}
