// All sound is made here from oscillators and noise. Nothing starts before the first tap.
let ac = null, out = null, noise = null, brush = null, muted = false, held = false;
export const sound = {
  wake() {
    if (ac) { if (ac.state === 'suspended' && !held) ac.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    try {
      ac = new A(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.8;
      const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(); s.buffer = noise; s.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.2; const g = ac.createGain(); g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(out); s.start(); brush = { f, g };
    } catch { ac = null; }
  },
  mute(v) { muted = v; if (ac) out.gain.setTargetAtTime(v ? 0 : 0.8, ac.currentTime, 0.02); },
  hold(v) { held = v; if (ac) v ? ac.suspend() : ac.resume(); },
  // wet bristles: faster hand, brighter hiss
  brush(speed, r) {
    if (!ac) return; const t = ac.currentTime, k = Math.min(1, speed / 500);
    brush.f.frequency.setTargetAtTime(500 + 1500 * k + 1200 / r, t, 0.03);
    brush.g.gain.setTargetAtTime(speed > 0 ? 0.05 + 0.22 * k : 0, t, speed > 0 ? 0.02 : 0.05);
  },
  tone(f, len = 0.12, vol = 0.2, type = 'triangle', to = f, wait = 0) {
    if (!ac) return; const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
  },
  puff(f, len = 0.15, vol = 0.3, wait = 0) {
    if (!ac) return; const t = ac.currentTime + wait, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; b.type = 'lowpass'; b.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + len);
  },
  pick(light) { this.tone(300 + light * 500, 0.09, 0.2, 'sine', 500 + light * 800); },
  tap() { this.puff(900, 0.05, 0.25); },
  dunk() { this.puff(700, 0.4, 0.6); this.tone(260, 0.3, 0.25, 'sine', 70); for (let i = 0; i < 4; i++) this.tone(300 + i * 130, 0.07, 0.1, 'sine', 600 + i * 160, 0.18 + i * 0.06); },
  tick(hi) { this.tone(hi ? 1250 : 950, 0.04, 0.14, 'square'); },
  freeze() { this.tone(700, 0.25, 0.2, 'triangle', 180); },
  fuse() { this.puff(3000, 0.12, 0.6); this.tone(120, 0.5, 0.3, 'sawtooth', 30); },
  step() { this.puff(260, 0.12, 0.8); },
  heart(v) { this.tone(62, 0.13, 0.25 + 0.5 * v, 'sine', 42); this.tone(56, 0.13, 0.2 + 0.4 * v, 'sine', 38, 0.17); },
  hum(k, up) { const f = [330, 150, 235][k] || 200; for (let i = 0; i < 3; i++) this.tone(f * (1 + 0.12 * Math.sin(i * 2 + k)), 0.13, 0.13, 'sawtooth', f * (up ? 1.25 : 0.9), i * 0.13); },
  caught() { this.tone(500, 0.12, 0.3, 'square', 900); this.tone(900, 0.1, 0.25, 'square', 900, 0.13); [392, 370, 349, 262].forEach((f, i) => this.tone(f, i === 3 ? 0.55 : 0.2, 0.2, 'sawtooth', f * (i === 3 ? 0.8 : 1), 0.55 + i * 0.22)); },
  peel() { this.puff(2200, 0.5, 0.35); },
  win(n) { [523, 659, 784, 1047, 1319].slice(0, 2 + n).forEach((f, i) => this.tone(f, 0.24, 0.2, 'triangle', f, i * 0.1)); },
};
