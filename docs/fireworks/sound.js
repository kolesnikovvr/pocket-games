// All sound is synthesised. A bell rings with the light; the thump arrives later, as it does outdoors.
const SCALE = [0, 2, 4, 7, 9]; // pentatonic: any two shells sound well together
export function makeSound() {
  let ac, out, wet, booms = [], crackle, hiss, muted = false;
  const noise = (sec, f) => { const b = ac.createBuffer(1, sec * ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); f(d, ac.sampleRate); return b; };
  function build() {
    out = ac.createGain(); out.gain.value = muted ? 0 : .85;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 8; lim.attack.value = .002; lim.release.value = .2;
    out.connect(lim); lim.connect(ac.destination);
    // echo from the hills
    const ir = ac.createBuffer(2, 2.4 * ac.sampleRate, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0;
      for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; const a = .06 + .1 * Math.max(0, 1 - t); l += ((Math.random() * 2 - 1) - l) * a; d[i] = l * Math.exp(-t * 2.3) * (t < .04 ? t / .04 : 1) * (1 + .8 * Math.max(0, Math.sin(t * 9 + c))); } }
    const rev = ac.createConvolver(); rev.buffer = ir; wet = ac.createGain(); wet.gain.value = 1.1; wet.connect(rev); rev.connect(out);
    for (let k = 0; k < 4; k++) booms.push(noise(1.5, (d, r) => { let l = 0, m = 0, ph = 0;
      for (let i = 0; i < d.length; i++) { const t = i / r, w = Math.random() * 2 - 1;
        l += (w - l) * (.5 * Math.exp(-t * 26) + .035); m += (l - m) * .3;
        ph += 2 * Math.PI * (34 + 58 * Math.exp(-t * 17)) / r;
        d[i] = Math.tanh((Math.sin(ph) * Math.exp(-t * 7.5) * .95 + m * 2.6 * Math.exp(-t * (4 + k * .6)) + w * .25 * Math.exp(-t * 90)) * 1.3); } }));
    crackle = noise(1.5, (d, r) => { for (let n = 0; n < 110; n++) { const u = Math.random(), at = Math.floor((.02 + 1.2 * u) * r), a = (.25 + .75 * Math.random()) * (1 - u * .5), len = r * (.002 + .005 * Math.random());
      for (let i = 0; i < len * 5 && at + i < d.length; i++) d[at + i] += (Math.random() * 2 - 1) * a * Math.exp(-i / len); } });
    hiss = noise(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < .02 ? 1 : .35); });
  }
  function play(buf, when, gain, pan, cut, rate = 1, echo = .5, dur) {
    const s = ac.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut;
    const g = ac.createGain(); g.gain.value = gain; const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
    s.connect(f); f.connect(g); g.connect(p); p.connect(out); const e = ac.createGain(); e.gain.value = echo; p.connect(e); e.connect(wet);
    s.start(when); if (dur) { s.loop = true; g.gain.setTargetAtTime(0, when + dur, .3); s.stop(when + dur + 1.5); }
    return { s, g, f };
  }
  function bell(when, x, y, vol, len = 1.6) {
    const n = Math.max(0, Math.min(10, Math.round((x + 1) * 5))), semi = SCALE[n % 5] + 12 * Math.floor(n / 5) + (y > .72 ? 12 : 0);
    const f = 293.66 * 2 ** (semi / 12);
    for (const [m, a, l] of [[1, 1, len], [2.76, .28, len * .45], [5.4, .1, len * .2]]) {
      const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.frequency.value = f * m; p.pan.value = x * .7;
      g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol * a, when + .006); g.gain.exponentialRampToValueAtTime(1e-4, when + l);
      o.connect(g); g.connect(p); p.connect(out); p.connect(wet); o.start(when); o.stop(when + l + .05);
    }
  }
  return {
    get on() { return !!ac && ac.state === 'running'; },
    get ready() { return !!ac; },
    unlock() {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { ac = new C({ latencyHint: 'interactive' }); build(); } catch { ac = null; return; } }
      if (ac.state !== 'running') ac.resume().catch(() => {});
    },
    mute(m) { muted = m; if (ac) out.gain.setTargetAtTime(m ? 0 : .85, ac.currentTime, .03); },
    rest() { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); },
    /** kind, x, y, size, shell; half: half the width of the stage; near: shorter distances while composing */
    hear(kind, x, y, size, shell, half, near) {
      if (!ac || ac.state !== 'running' || muted) return;
      const t = ac.currentTime + .005, pan = x / half, far = Math.hypot(90, 170 * y, 130 * x), late = far / 343 * (near ? .45 : 1.15);
      const v = Math.random();
      if (kind === 0) {
        play(booms[0], t + .12, .22, pan, 420, 1.9, .3);
        if (size > .55) { const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); p.pan.value = pan;
          o.frequency.setValueAtTime(620 + 500 * v, t); o.frequency.exponentialRampToValueAtTime(1500 + 900 * v, t + 1.2);
          g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.016, t + .3); g.gain.linearRampToValueAtTime(0, t + 1.25); o.connect(g); g.connect(p); p.connect(out); p.connect(wet); o.start(t); o.stop(t + 1.3); }
      } else if (kind === 1) {
        bell(t, pan, y, .075, shell === 2 ? 2.6 : 1.5);
        play(booms[1 + Math.floor(v * 3)], t + late, .62 * (.75 + .35 * size) * [1, 1.05, 1.15, .95, .9, .75, .75, .9][shell], pan * .8, 2600 - 1500 * Math.min(1, far / 260), .82 + .36 * v, .75);
        if (shell === 1 || shell === 2) play(hiss, t + late + .15, .03, pan, 5200, 1.3, .3, shell === 2 ? 1.6 : .7);
      } else if (kind === 2) {
        play(crackle, t + late + shell, .5, pan, 7500, .9 + .3 * v, .35);
      } else if (kind === 3) {
        for (let i = 0; i < 6; i++) play(booms[1], t + late + shell + Math.random() * .1, .13, pan, 3400, 2.2 + Math.random(), .4);
      } else if (kind === 4) {
        play(booms[2], t + late, .72, 0, 2400, .6, 1);
        [-.9, -.5, -.1, .3, .7].forEach((n, i) => bell(t + .5 + i * .13, n, i > 2 ? .9 : .5, .085, 3.4));
      } else if (kind === 5) play(hiss, t, .05, 0, 6500, 1, .3, shell);
    },
    tick(last) { if (ac && ac.state === 'running' && !muted) { bell(ac.currentTime, last ? .5 : -.5, .5, .12, 1); play(booms[0], ac.currentTime, .3, 0, 700, 1.5, .4); } },
  };
}
