// Every sound is synthesised; nothing plays before the first press.
let ac, out, noise;
let on = true;
export function setSound(v) { on = v; if (out) out.gain.value = on ? 0.5 : 0; }
export function wake() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      out = ac.createGain(); out.gain.value = on ? 0.5 : 0;
      const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== "running") ac.resume().catch(() => {});
  } catch { ac = null; }
}
export function rest() { if (ac && ac.state === "running") ac.suspend().catch(() => {}); }
function tone(f0, f1, t, v, type = "sine", at = 0) {
  if (!ac || !on) return;
  const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + t);
  g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(v, n + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, n + t);
  o.connect(g); g.connect(out); o.start(n); o.stop(n + t + 0.02);
}
function hiss(f, q, t, v, f1 = f, at = 0) {
  if (!ac || !on) return;
  const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), n = ac.currentTime + at;
  s.buffer = noise; s.loop = true; b.type = "bandpass"; b.Q.value = q;
  b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(f1, n + t);
  g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.0008, n + t);
  s.connect(b); b.connect(g); g.connect(out); s.start(n, Math.random() * 0.5); s.stop(n + t + 0.02);
}
const r = () => 0.94 + Math.random() * 0.12;
export const play = {
  fling(p) { const k = r(); hiss(500, 1.5, 0.09, 0.5, 1800); tone(150 * k, (420 + 380 * p) * k, 0.13, 0.7); tone(90, 60, 0.1, 0.5); },
  stick(h) { const v = Math.min(1, 0.35 + h / 22), k = r(); tone(330 * k, 95 * k, 0.12, 0.8 * v); hiss(900, 2, 0.05, 0.5 * v, 300); tone(70, 50, 0.16, 0.7 * v); },
  wood(h) { const v = Math.min(1, 0.35 + h / 22); tone(210 * r(), 90, 0.09, 0.8 * v, "triangle"); hiss(420, 3, 0.06, 0.5 * v); },
  clack(h) { const v = Math.min(1, h / 12), k = r(); tone(820 * k, 610 * k, 0.05, 0.5 * v, "triangle"); tone(1330 * k, 990 * k, 0.03, 0.25 * v, "triangle"); },
  bonk(h) { const v = Math.min(1, h / 12); tone(190 * r(), 75, 0.13, 0.7 * v); },
  sponge(h) { const k = r(); tone(120 * k, 460 * k, 0.26, 0.7, "triangle"); tone(240 * k, 700 * k, 0.2, 0.2, "sine", 0.03); },
  puff() { hiss(1400, 1.2, 0.2, 0.8, 350); tone(260, 120, 0.16, 0.3, "sawtooth"); },
  slip() { tone(700, 260, 0.3, 0.25, "sine"); },
  drop() { tone(240, 120, 0.12, 0.5, "triangle"); hiss(2400, 3, 0.1, 0.3, 900); },
  fall(m) { const n = Math.min(4, 2 + (m / 15 | 0)); for (let i = 0; i < n; i++) tone(330 - i * 48, 300 - i * 48, 0.2, 0.35, "triangle", 0.1 + i * 0.17); },
  floor() { [392, 494, 587].forEach((f, i) => tone(f, f, 0.3, 0.3, "triangle", i * 0.08)); },
  win() { [392, 494, 587, 784, 988].forEach((f, i) => tone(f, f, 0.5, 0.35, "triangle", 0.35 + i * 0.12)); hiss(300, 1, 0.5, 0.8, 90); },
  flush() { hiss(500, 0.8, 2.4, 0.9, 140); tone(120, 48, 2.2, 0.4); },
  drip() { tone(1300 * r(), 2100, 0.05, 0.05); },
};
