// All sound is synthesised. Nothing is created before the first touch or key.
let ac = null, out = null, on = true, noiseBuf = null;
export const setOn = v => { on = v; if (out) out.gain.setTargetAtTime(v ? .5 : 0, ac.currentTime, .02); };
export function wake() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try { ac = new A(); } catch { return; }
    out = ac.createGain(); out.gain.value = on ? .5 : 0; const k = ac.createDynamicsCompressor(); out.connect(k); k.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate / 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume().catch(() => {});
}
export const sleep = () => { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); };
const ok = () => ac && on && ac.state === 'running';
function tone(f, d, { type = 'triangle', v = .2, to = 0, at = 0, a = .005 } = {}) {
  if (!ok()) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .02);
}
function hiss(d, { f = 1200, q = 1, v = .2, to = 0, at = 0, type = 'bandpass' } = {}) {
  if (!ok()) return; const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true;
  b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * .3); s.stop(t + d);
}
const n = m => 440 * 2 ** ((m - 69) / 12);
export const play = {
  step(kind, loud) { kind === 'gravel' ? hiss(.07, { f: 3200, v: loud ? .16 : .05 }) : hiss(.05, { f: 700 + Math.random() * 250, q: 2, v: loud ? .16 : .035 }); },
  thud() { tone(90, .16, { type: 'sine', v: .4, to: 45 }); }, jingle() { for (let i = 0; i < 3; i++) tone(n(88 + [0, 4, 7][i] + (Math.random() < .5 ? 12 : 0)), .5, { type: 'sine', v: .05, at: i * .05 }); }, squeak() { tone(900, .09, { type: 'square', v: .05, to: 1500 }); tone(1500, .08, { type: 'square', v: .04, to: 1000, at: .09 }); }, drip() { tone(700 + Math.random() * 500, .08, { type: 'sine', v: .08, to: 1700 }); },
  take(i) { tone(n(60 + i % 5), .12, { v: .25 }); tone(n(67 + i % 5), .18, { v: .25, at: .07 }); hiss(.12, { f: 900, to: 2600, v: .08 }); },
  place(first, q) { tone(110, .12, { type: 'sine', v: .4, to: 60 }); (first ? [0, 4, 7, 12, 16] : [0, 7, 12]).forEach((k, i) => tone(n(64 + k + q), .32, { v: .16, at: .05 + i * .065 })); },
  hmm() { tone(n(62), .14, { v: .12 }); tone(n(65), .18, { v: .12, at: .11 }); }, alert(heard) { tone(n(heard ? 70 : 76), .09, { type: 'square', v: .11 }); tone(n(heard ? 76 : 82), .26, { type: 'square', v: .11, at: .08 }); },
  caught() { [67, 64, 60, 55].forEach((k, i) => tone(n(k), .2, { type: 'sawtooth', v: .1, at: i * .11, to: n(k - 1) })); tone(80, .2, { type: 'sine', v: .4, to: 40 }); }, phew() { [72, 76, 79].forEach((k, i) => tone(n(k), .13, { v: .1, at: i * .06 })); hiss(.4, { f: 1800, to: 500, v: .05, at: .1 }); },
  bell() { tone(n(79), .6, { type: 'sine', v: .2 }); tone(n(75), .8, { type: 'sine', v: .2, at: .28 }); }, grab() { tone(n(58), .2, { v: .2, to: n(52) }); }, lost() { [62, 58, 53].forEach((k, i) => tone(n(k), .3, { v: .16, at: i * .16 })); }, tag() { tone(500, .08, { type: 'square', v: .12, to: 900 }); [72, 79].forEach((k, i) => tone(n(k), .16, { v: .18, at: .08 + i * .08 })); },
  coin(k) { tone(n(72 + k * .6), .06, { v: .07 }); }, buy() { [60, 64, 67, 72, 76].forEach((k, i) => tone(n(k), .3, { v: .16, at: i * .06 })); hiss(.3, { f: 2000, to: 6000, v: .06 }); }, defence(k) { k === 1 ? hiss(1.6, { f: 4000, v: .12, q: .6 }) : k === 2 ? (tone(1200, .12, { type: 'square', v: .12, to: 200 }), tone(140, .3, { type: 'sine', v: .4, to: 60, at: .05 })) : k === 4 ? [0, .22, .5].forEach(a => tone(320, .16, { type: 'sawtooth', v: .13, to: 210, at: a })) : tone(300, .3, { v: .2, to: 120 }); },
  bump() { tone(170, .1, { type: 'sine', v: .3, to: 90 }); }, gust() { hiss(1.1, { f: 400, to: 1300, v: .12, q: .8 }); }, tug() { tone(180, .22, { type: 'sawtooth', v: .07, to: 300 }); }, rustle() { hiss(.16, { f: 2600, v: .1, q: .7 }); }, coo() { hiss(.3, { f: 1500, to: 3500, v: .08 }); }, thump() { tone(160, .14, { type: 'sine', v: .06, to: 260 }); },
  win() { [60, 64, 67, 72, 67, 72, 76, 79, 84].forEach((k, i) => { tone(n(k), .5, { v: .16, at: i * .13 }); tone(n(k - 12), .5, { type: 'sine', v: .14, at: i * .13 }); }); },
};
// A tiptoeing bass line: quiet in the lane, quicker when somebody is after you.
const LINE = [40, null, 43, null, 46, 45, null, 43, 40, null, 47, null, 46, null, 43, 42], TOP = [null, 64, null, 67, null, null, 70, null, null, 64, null, 71, null, 70, null, null];
let next = 0, at = 0;
export function music(mode) { // 0 off, 1 sneaking, 2 chased, 3 rolling
  if (!ok() || !mode) { next = 0; return; }
  const now = ac.currentTime, len = [0, .24, .125, .115][mode]; if (next < now) next = now + .03;
  while (next < now + .12) { const t = next - now, a = LINE[at % 16], b = TOP[at % 16], up = mode > 1 ? 2 : 0; if (a) tone(n(a + up), .16, { v: .16, at: t, type: 'triangle' }); if (b && (mode > 1 || (at >> 4) % 2)) tone(n(b + up), .09, { v: .045, at: t, type: 'square' }); if (mode > 1) hiss(.03, { f: 7000, v: .03, at: t }); next += len; at++; }
}
