// All sound is made here. Nothing plays before the first tap, because the context does not exist yet.
let ctx = null, out = null, noise = null, on = true;

export function wake() {
  if (!on) return;
  if (!ctx) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try { ctx = new Audio(); } catch { return; }
    const squeeze = ctx.createDynamicsCompressor();
    out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(squeeze).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
}
export function sound(yes) {
  on = yes;
  if (ctx) (yes ? ctx.resume() : ctx.suspend()).catch(() => {});
}
const live = () => on && ctx && ctx.state === "running";

function envelope(peak, attack, length, at = 0) {
  const g = ctx.createGain(), t = ctx.currentTime + at;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  return g;
}

// "Oo": a hum through the two resonances of that vowel.
export function boo(kind, chain, at = 0) {
  if (!live()) return;
  const t = ctx.currentTime + at;
  const climb = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(chain - 1, 10)];
  const pitch = 620 * 0.8 ** kind * 2 ** (climb / 12);
  const length = 0.28 + kind * 0.06;
  const voice = ctx.createOscillator();
  voice.type = "sawtooth";
  voice.frequency.setValueAtTime(pitch * 0.8, t);
  voice.frequency.exponentialRampToValueAtTime(pitch * 1.12, t + length * 0.35);
  voice.frequency.exponentialRampToValueAtTime(pitch * 0.94, t + length);
  const e = envelope(0.5 + kind * 0.05, 0.025, length, at);
  for (const [f, q, v] of [[Math.max(330, pitch), 3, 0.9], [Math.max(760, pitch * 2), 6, 0.3]]) {
    const b = ctx.createBiquadFilter(), g = ctx.createGain();
    b.type = "bandpass";
    b.frequency.value = f;
    b.Q.value = q;
    g.gain.value = v;
    voice.connect(b).connect(g).connect(e);
  }
  e.connect(out);
  voice.start(t);
  voice.stop(t + length + 0.05);
}

export function thud(kind, speed) {
  if (!live()) return;
  const o = ctx.createOscillator(), t = ctx.currentTime, f = 210 * 0.86 ** kind;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.12);
  o.connect(envelope(Math.min(0.5, 0.02 * speed + 0.03 * kind), 0.004, 0.15)).connect(out);
  o.start(t);
  o.stop(t + 0.17);
}

function hiss(from, to, q, peak, length, at = 0) {
  const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), t = ctx.currentTime + at;
  s.buffer = noise;
  b.type = "bandpass";
  b.Q.value = q;
  b.frequency.setValueAtTime(from, t);
  b.frequency.exponentialRampToValueAtTime(to, t + length);
  s.connect(b).connect(envelope(peak, 0.01, length, at)).connect(out);
  s.start(t, Math.random() * 0.4);
  s.stop(t + length + 0.02);
}

export function splash(kind) {
  if (!live()) return;
  hiss(1800, 260, 0.7, 0.7, 0.55 + kind * 0.04);
  hiss(500, 1500, 5, 0.25, 0.25, 0.32);
}

export function creak(amount) {
  if (!live()) return;
  const o = ctx.createOscillator(), b = ctx.createBiquadFilter(), t = ctx.currentTime;
  o.type = "sawtooth";
  o.frequency.setValueAtTime(34, t);
  o.frequency.linearRampToValueAtTime(52, t + 0.18);
  o.frequency.linearRampToValueAtTime(30, t + 0.34);
  b.type = "bandpass";
  b.frequency.value = 900;
  b.Q.value = 7;
  o.connect(b).connect(envelope(Math.min(0.35, amount), 0.05, 0.36)).connect(out);
  o.start(t);
  o.stop(t + 0.4);
}

// The ferryman lands on the rim, and the whole boat answers.
export function heave() {
  if (!live()) return;
  hiss(260, 900, 1.2, 0.3, 0.32);
  const o = ctx.createOscillator(), t = ctx.currentTime;
  o.type = "triangle";
  o.frequency.setValueAtTime(130, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.3);
  o.connect(envelope(0.8, 0.006, 0.34)).connect(out);
  o.start(t);
  o.stop(t + 0.36);
  creak(0.35);
}
// Coins shaken out: a bright run on top of the "oo", longer with each link.
export function swept(chain) {
  if (!live()) return;
  [0, 4, 7, 12, 16, 19].slice(0, 2 + Math.min(4, chain)).forEach((n, i) => {
    const o = ctx.createOscillator(), at = i * 0.055, t = ctx.currentTime + at;
    o.type = "triangle";
    o.frequency.value = 784 * 2 ** ((n + (chain - 1) * 2) / 12);
    o.connect(envelope(0.22, 0.004, 0.2, at)).connect(out);
    o.start(t);
    o.stop(t + 0.22);
  });
}
export function winded() { if (live()) hiss(900, 400, 1.5, 0.12, 0.22); }
export function warn() {
  if (!live()) return;
  for (const at of [0, 0.13]) {
    const o = ctx.createOscillator(), t = ctx.currentTime + at;
    o.type = "square";
    o.frequency.value = 1180;
    o.connect(envelope(0.05, 0.004, 0.07, at)).connect(out);
    o.start(t);
    o.stop(t + 0.08);
  }
}

export function letGo() { if (live()) hiss(700, 1400, 2, 0.06, 0.09); }

export function landfall(arrived) {
  if (!live()) return;
  (arrived ? [4, 3, 2, 1, 0] : [2, 4, 6]).forEach((k, i) => boo(k, 1, i * (arrived ? 0.14 : 0.24)));
}
