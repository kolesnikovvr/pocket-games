// All sounds are made here. Nothing plays before the first touch.
let ctx, out, on = true, noise, scratch;
export const setSound = (v) => { on = v; if (out) out.gain.setTargetAtTime(v ? 0.8 : 0, ctx.currentTime, 0.02); };
export function wake() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return;
    try { ctx = new A(); } catch { return; }
    out = ctx.createGain(); out.gain.value = on ? 0.8 : 0; out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = b * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = b; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.8; g.gain.value = 0;
    s.connect(f).connect(g).connect(out); s.start(); scratch = { f, g };
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}
export const rest = () => { if (scratch) scratch.g.gain.setTargetAtTime(0, ctx.currentTime, 0.03); };
/** The pen on paper: louder and brighter the faster it goes. */
export function rub(speed, crayon) {
  if (!scratch) return;
  scratch.f.frequency.setTargetAtTime(crayon ? 700 + speed * 300 : 1900 + speed * 1500, ctx.currentTime, 0.03);
  scratch.g.gain.setTargetAtTime(Math.min(speed, 1.6) * (crayon ? 0.3 : 0.16), ctx.currentTime, 0.02);
}
function tone(f0, f1, len, vol, type = 'triangle', wait = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
function hiss(f0, f1, len, vol, wait = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + wait, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.Q.value = 0.7; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.3); g.gain.linearRampToValueAtTime(0, t + len);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + len);
}
export const tick = (n) => tone(n % 2 ? 900 : 760, 500, 0.06, 0.25, 'square');
export const bell = () => { tone(1320, 1300, 0.5, 0.25); tone(990, 980, 0.6, 0.2, 'triangle', 0.12); };
export const rustle = () => { hiss(900, 3200, 0.35, 0.7); hiss(2400, 800, 0.25, 0.4, 0.2); };
export const roll = (len) => { for (let t = 0; t < len; t += 0.055) tone(130 + Math.random() * 20, 80, 0.07, 0.1 + 0.25 * t / len, 'triangle', t); };
export const plaster = (i) => { hiss(3000, 1500, 0.07, 0.6); tone(260 + i * 45, 170 + i * 30, 0.12, 0.4, 'sine', 0.03); };
export const tada = () => [392, 523, 659, 784].forEach((f, i) => tone(f, f, i === 3 ? 0.7 : 0.16, 0.28, 'triangle', i * 0.09));
/** Every picture has its own voice: one syllable for each half, pitched by how it was drawn. */
export function voice(a, b, half) {
  const say = (v, wait) => {
    if (!ctx) return;
    const t = ctx.currentTime + wait, len = 0.13 + (v % 7) * 0.025, f = 95 + (v % 37) * 11, o = ctx.createOscillator(), m = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = v % 2 ? 'sawtooth' : 'square';
    o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (v % 3 ? 1.5 : 0.7), t + len * 0.5); o.frequency.linearRampToValueAtTime(f * 0.85, t + len);
    m.type = 'bandpass'; m.Q.value = 5; m.frequency.setValueAtTime(420, t); m.frequency.linearRampToValueAtTime(900 + (v % 11) * 130, t + len * 0.45); m.frequency.linearRampToValueAtTime(400, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.1, t + 0.02); g.gain.linearRampToValueAtTime(0, t + len);
    o.connect(m).connect(g).connect(out); o.start(t); o.stop(t + len);
  };
  if (half === undefined) { say(a, 0); say(b, 0.17); } else say(half ? b : a, 0);
}
