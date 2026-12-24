// Every sound is made here. Nothing exists, and nothing plays, before the first tap or key.
let ctx = null, out = null, roll = null, engine = null, hiss = null;
let muted = false;

export function wake() {
  if (ctx) { if (ctx.state === "suspended" && !muted) ctx.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return;
  try {
    ctx = new A();
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.5;
    const squash = ctx.createDynamicsCompressor();
    out.connect(squash).connect(ctx.destination);
    const len = ctx.sampleRate;
    hiss = ctx.createBuffer(1, len, len);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    roll = loop("lowpass", 160);
    engine = { gain: ctx.createGain(), osc: ctx.createOscillator(), chop: ctx.createOscillator() };
    const am = ctx.createGain(), low = ctx.createBiquadFilter();
    engine.gain.gain.value = 0;
    engine.osc.type = "sawtooth"; engine.osc.frequency.value = 62;
    engine.chop.type = "square"; engine.chop.frequency.value = 17;
    low.type = "lowpass"; low.frequency.value = 420;
    engine.chop.connect(am); am.connect(engine.gain.gain); am.gain.value = 0;
    engine.am = am;
    engine.osc.connect(low).connect(engine.gain).connect(out);
    engine.osc.start(); engine.chop.start();
  } catch { ctx = null; }
}
function loop(type, f) {
  const s = ctx.createBufferSource(), g = ctx.createGain(), q = ctx.createBiquadFilter();
  s.buffer = hiss; s.loop = true; q.type = type; q.frequency.value = f; g.gain.value = 0;
  s.connect(q).connect(g).connect(out); s.start();
  return { g, q };
}
export function mute(on) { muted = on; if (ctx) { out.gain.value = on ? 0 : 0.5; if (!on) ctx.resume(); } }
export function hush() { if (ctx) { roll.g.gain.value = 0; engine.gain.gain.value = 0; engine.am.gain.value = 0; } }

function tone(f0, f1, time, gain, type = "sine", wait = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, f0), t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + time);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  o.connect(g).connect(out); o.start(t); o.stop(t + time + 0.02);
}
function noise(f, q, time, gain, type = "bandpass", wait = 0, f1 = f) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + wait, s = ctx.createBufferSource(), g = ctx.createGain(), k = ctx.createBiquadFilter();
  s.buffer = hiss; k.type = type; k.Q.value = q;
  k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(f1, t + time);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + time);
  s.connect(k).connect(g).connect(out); s.start(t, Math.random() * 0.8, time + 0.02);
}

export function rolling(speed, hard, mower) {
  if (!ctx) return;
  const t = ctx.currentTime;
  roll.g.gain.setTargetAtTime(Math.min(0.5, speed * 0.055), t, 0.05);
  roll.q.frequency.setTargetAtTime((hard ? 420 : 170) + speed * 28, t, 0.05);
  const near = mower === null ? 0 : Math.max(0, 1 - mower / 26);
  engine.gain.gain.setTargetAtTime(near * near * 0.16, t, 0.1);
  engine.am.gain.setTargetAtTime(near * near * 0.12, t, 0.1);
}

let chain = 0, last = 0;
export const play = {
  thud: (p, m) => { tone(130 + 60 * p, 42, 0.12 + 0.12 * p, 0.2 + 0.5 * p); noise(m === 1 || m === 4 ? 1500 : 320, 0.8, 0.05 + 0.05 * p, 0.12 + 0.3 * p); if (m === 4) tone(410, 380, 0.25, 0.08 * p, "triangle"); },
  crack: (p) => { for (let i = 0; i < 4; i++) noise(2600 + Math.random() * 2600, 3, 0.03, 0.35 + 0.4 * p, "bandpass", i * 0.022 + Math.random() * 0.012); },
  smash: () => { for (let i = 0; i < 12; i++) noise(1400 + Math.random() * 4000, 4, 0.05, 0.6, "bandpass", i * 0.018); noise(500, 0.7, 0.35, 0.6, "lowpass", 0.05, 120); tone(240, 60, 0.4, 0.4, "triangle", 0.04); },
  crumb: () => { const now = performance.now(); chain = now - last < 700 ? Math.min(chain + 1, 9) : 0; last = now; const f = 520 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][chain] / 12); tone(f, f * 1.01, 0.12, 0.16, "triangle"); tone(f * 2, f * 2, 0.07, 0.07); },
  hop: () => tone(230, 520, 0.12, 0.2, "triangle"),
  flap: () => { for (let i = 0; i < 4; i++) noise(700, 1, 0.045, 0.3, "bandpass", i * 0.05); tone(300, 620, 0.16, 0.14, "triangle"); },
  heave: (p) => { tone(140, 220 + 90 * p, 0.12 + 0.05 * p, 0.08 + 0.17 * p, "square"); },
  splash: (p) => { noise(1500, 0.6, 0.35, 0.35 * p + 0.1, "bandpass", 0, 380); tone(500, 160, 0.16, 0.12, "sine", 0.03); tone(320, 700, 0.09, 0.1, "sine", 0.14); },
  bonk: () => { tone(420, 95, 0.2, 0.5, "triangle"); noise(300, 1, 0.12, 0.6); tone(950, 1250, 0.1, 0.1, "sine", 0.16); tone(1100, 1400, 0.1, 0.08, "sine", 0.3); },
  moth: () => { for (let i = 0; i < 9; i++) noise(420, 2, 0.04, 0.22, "bandpass", i * 0.06); tone(700, 1000, 0.25, 0.1, "sine"); },
  airbag: () => { noise(900, 0.5, 0.3, 0.8, "bandpass", 0, 3000); tone(90, 260, 0.28, 0.5, "square"); },
  skip: (n) => { const f = 330 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][Math.min(9, n)] / 12); tone(f, f, 0.13, 0.2, "triangle"); tone(f * 1.5, f * 1.5, 0.1, 0.1, "triangle", 0.05); },
  clear: (bold) => { for (const [i, n] of (bold ? [0, 4, 7, 12] : [0, 7]).entries()) tone(440 * 2 ** (n / 12), 440 * 2 ** (n / 12), 0.12, 0.14, "triangle", i * 0.06); },
  prick: () => { tone(1500, 700, 0.09, 0.25, "square"); noise(4200, 3, 0.05, 0.5); },
  whistle: () => { tone(620, 1250, 0.45, 0.12, "sine"); tone(1250, 760, 0.5, 0.12, "sine", 0.45); noise(900, 0.6, 1.6, 0.35, "bandpass", 0.9, 1800); },
  kick: (p) => { tone(190, 90, 0.09, 0.35 * p + 0.1, "square"); tone(700, 1100, 0.08, 0.1, "sine", 0.05); },
  boing: (p) => { tone(150, 430, 0.1, 0.35, "sine"); tone(430, 240, 0.22, 0.25 * p + 0.1, "sine", 0.09); },
  step: (m) => noise(m === 4 ? 2400 : m === 1 ? 1700 : 700, 1.5, 0.018, 0.05),
  strain: (p) => tone(90 + p * 40 + Math.random() * 30, 130 + p * 60, 0.09, 0.05 + 0.02 * p, "sawtooth"),
  creak: () => tone(300 + Math.random() * 160, 240, 0.06, 0.035, "sawtooth"),
  dig: () => noise(900, 0.7, 0.07, 0.12),
  knock: (i) => { tone(170 + i * 40, 120, 0.07, 0.4, "square"); noise(2200, 2, 0.04, 0.3); },
  hatch: () => { [0, 4, 7, 12, 16].forEach((n, i) => { const f = 392 * 2 ** (n / 12); tone(f, f, 0.3, 0.17, "triangle", i * 0.075); tone(f * 2, f * 2, 0.12, 0.05, "sine", i * 0.075); }); },
  stamp: () => { tone(110, 50, 0.12, 0.6); noise(600, 0.7, 0.05, 0.4); },
  buy: () => { [0, 7, 12].forEach((n, i) => tone(440 * 2 ** (n / 12), 440 * 2 ** (n / 12), 0.12, 0.14, "triangle", i * 0.06)); },
  tick: () => tone(600, 520, 0.04, 0.08, "triangle"),
  mown: () => { noise(700, 0.6, 0.9, 0.8, "bandpass", 0, 200); tone(140, 40, 0.8, 0.5, "sawtooth"); },
  squeak: (seed) => { const f = 260 + ((seed * 137) % 700), n = 1 + (seed % 3); for (let i = 0; i < n; i++) tone(f * (1 + i * 0.15), f * (seed % 2 ? 1.7 : 0.65) * (1 + i * 0.1), 0.11, 0.2, seed % 4 === 0 ? "square" : "triangle", i * 0.12); },
};
