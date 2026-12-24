// Everything with a face, and the lettering.
export const PLUM = '#4a2140';
export const EYES = [[0, -31, 11, 1], [-33, -2, 11, 1], [0, -40, 10, 1], [0, -52, 10, 1]]; // per pose: x, y, half distance
const TAU = Math.PI * 2;
const dot = (c, x, y, r, f) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = f; c.fill(); };
const line = (c, w, s, pts) => { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.lineWidth = w; c.strokeStyle = s; c.lineCap = c.lineJoin = 'round'; c.stroke(); };
const egg = (c, x, y, a, b, f, r = 0) => { c.beginPath(); c.ellipse(x, y, a, b, r, 0, TAU); c.fillStyle = f; c.fill(); };

/** o: open 0..1, lx, ly look -1..1, fear */
export function creatureEyes(c, pose, o) {
  const [ex, ey, d] = EYES[pose];
  for (const s of [-1, 1]) {
    const x = ex + s * d, y = ey;
    if (o.open < 0.15) { c.beginPath(); c.arc(x, y - 1.5, 3.4, 0.15 * Math.PI, 0.85 * Math.PI); c.lineWidth = 1.3; c.strokeStyle = o.ink || PLUM; c.lineCap = 'round'; c.stroke(); continue; }
    const r = o.fear ? 7.5 : 5.2;
    egg(c, x, y, r + 1.1, (r + 1.1) * o.open, PLUM); egg(c, x, y, r, r * o.open, '#fff');
    c.save(); c.beginPath(); c.ellipse(x, y, r, r * o.open, 0, 0, TAU); c.clip();
    dot(c, x + (o.lx || 0) * r * 0.45, y + (o.ly || 0) * r * 0.45, o.fear ? 2 : 2.9, PLUM); c.restore();
  }
  if (o.fear) { egg(c, ex, ey + 15, 4.5, 6.5, PLUM); }
}

const SKIN = ['#f3b79b', '#d99a7a', '#eec3a6'], COAT = ['#e0555f', '#3d6f8e', '#6a5aa8'];
/** head about 100 units tall, centred on the nose bridge. mood: 0 bored, 1 suspicious, 2 triumphant, -1 baffled */
export function inspector(c, k, mood = 0, lx = 0, ly = 0, t = 0) {
  const s = SKIN[k], brow = mood * 3;
  if (k === 0) { // Miss Tint: colour. Paint-chart fringe, one lens of each colour
    egg(c, 0, -14, 43, 44, '#5b2a4c'); 
    ['#e0555f', '#f0a03c', '#ffd25e', '#7bb662', '#4aa3b8', '#6a5aa8'].forEach((f, i) => { c.save(); c.translate(-30 + i * 12, -36 + Math.abs(i - 2.5) * 5); c.rotate((i - 2.5) * 0.13); c.fillStyle = f; c.beginPath(); c.roundRect(-6.5, -14, 13, 26, 4); c.fill(); c.restore(); });
    egg(c, 0, 4, 33, 36, s);
    ['#e0555f', '#f0a03c', '#ffd25e', '#7bb662', '#4aa3b8', '#6a5aa8'].forEach((f, i) => { c.save(); c.translate(-28 + i * 11.2, -27 + Math.abs(i - 2.5) * 3.4); c.rotate((i - 2.5) * 0.13); c.fillStyle = f; c.beginPath(); c.roundRect(-6, -10, 12, 21, 4); c.fill(); c.restore(); });
    for (const q of [-1, 1]) { dot(c, q * 15, 2, 13.5, PLUM); dot(c, q * 15, 2, 10.5, q < 0 ? '#ffe3ea' : '#dcf3f7'); dot(c, q * 15 + lx * 5, 2 + ly * 5, 4.2, PLUM); }
    line(c, 3, PLUM, [-3, 1, 3, 1]); line(c, 3, PLUM, [-24, -14 + brow, -8, -15 - brow * 0.3]); line(c, 3, PLUM, [24, -14 - brow * 0.6, 8, -15 + brow * 0.3]);
    egg(c, 0, 17, 5, 8, '#e59a80');
  } else if (k === 1) { // Mr Plumb: pattern. A spirit level for a moustache
    egg(c, 0, 0, 33, 41, s); egg(c, -34, 3, 6, 10, s); egg(c, 34, 3, 6, 10, s);
    c.fillStyle = PLUM; c.beginPath(); c.roundRect(-38, -30, 76, 9, 4); c.fill(); c.beginPath(); c.roundRect(-26, -54, 52, 27, 7); c.fill(); c.fillStyle = '#ffd25e'; c.fillRect(-26, -38, 52, 6);
    for (const q of [-1, 1]) { egg(c, q * 13, -8, 8, mood < 0 ? 9 : 6.5, '#fff'); dot(c, q * 13 + lx * 4, -8 + ly * 3, 3.6, PLUM); line(c, 4, PLUM, [q * 22, -17 - (mood > 0 ? 3 : 0), q * 6, -17 + brow]); }
    egg(c, 0, 5, 9, 14, '#c97f62');
    const tilt = Math.sin(t * 2) * 0.05 + (mood < 0 ? 0.18 : 0);
    c.save(); c.translate(0, 21); c.rotate(tilt); c.fillStyle = PLUM; c.beginPath(); c.roundRect(-32, -7, 64, 14, 5); c.fill(); c.fillStyle = '#c9ef6a'; c.beginPath(); c.roundRect(-13, -4.5, 26, 9, 4.5); c.fill(); egg(c, -tilt * 40, 0, 4.5, 3.4, '#fff'); line(c, 1.2, PLUM, [-6.5, -4, -6.5, 4]); line(c, 1.2, PLUM, [6.5, -4, 6.5, 4]); c.restore();
  } else { // Dame Selvage: outline. Hair like a pin cushion, opera glasses
    egg(c, 0, -30, 39, 30, '#e9e4ee'); egg(c, 0, -52, 21, 16, '#e9e4ee');
    [[-22, -52, '#e0555f'], [18, -68, '#ffd25e'], [-6, -72, '#4aa3b8'], [32, -46, '#7bb662']].forEach(([x, y, f]) => { line(c, 1.8, PLUM, [x * 0.6, y * 0.75, x, y]); dot(c, x, y, 4.2, f); });
    egg(c, 0, 2, 29, 38, s); line(c, 4, '#e9e4ee', [-26, -12, 0, -25, 26, -12]);
    line(c, 3.4, '#c9962b', [27, 3, 44, 30]);
    for (const q of [-1, 1]) { dot(c, q * 13, 0, 12.5, '#c9962b'); dot(c, q * 13, 0, 9, '#fff'); dot(c, q * 13 + lx * 4.5, ly * 4.5, 4, PLUM); line(c, 2.6, '#a99fb3', [q * 23, -15 - brow, q * 8, -16 + brow]); }
    egg(c, 0, 14, 4.5, 9, '#d79c7f');
  }
  const y = k === 1 ? 34 : 29;
  c.beginPath(); c.lineWidth = 3; c.strokeStyle = PLUM; c.lineCap = 'round';
  if (mood === 2) { egg(c, 0, y, 9, 6, PLUM); } else if (mood < 0) { c.arc(0, y + 5, 7, 1.15 * Math.PI, 1.85 * Math.PI); c.stroke(); } else { c.moveTo(-6, y); c.lineTo(6, y - mood * 2); c.stroke(); }
}

/** neck from the floor to the head, the hand and the glass. All in wall units. */
export function inspectorBody(c, k, base, head, lens, R, mood, t) {
  const bend = Math.sin(t * 1.7) * 6;
  c.lineCap = 'round';
  const tube = (w, f, a, b, d, e) => { c.beginPath(); c.moveTo(...a); c.bezierCurveTo(...b, ...d, ...e); c.lineWidth = w; c.strokeStyle = f; c.stroke(); };
  const neck = [[base.x, base.y + 60], [base.x + bend, base.y - 70], [head.x + 28 - bend, head.y + 110], [head.x, head.y + 22]];
  tube(28, PLUM, ...neck); tube(22, COAT[k], ...neck);
  c.setLineDash([3, 13]); tube(22, '#ffffff33', ...neck); c.setLineDash([]);
  const el = [[base.x - 4, base.y + 10], [base.x + 40, lens.y + 100], [lens.x + 70, lens.y + R + 70], [lens.x + R * 0.72 + 14, lens.y + R * 0.72 + 14]];
  tube(17, PLUM, ...el); tube(12, COAT[k], ...el);
  line(c, 9, PLUM, [lens.x + R * 0.72, lens.y + R * 0.72, lens.x + R * 0.72 + 17, lens.y + R * 0.72 + 17]);
  dot(c, lens.x + R * 0.72 + 15, lens.y + R * 0.72 + 15, 8.5, SKIN[k]);
  c.save(); c.translate(head.x, head.y); c.scale(0.62, 0.62); c.rotate(bend * 0.012);
  const dx = lens.x - head.x, dy = lens.y - head.y, l = Math.hypot(dx, dy) || 1;
  inspector(c, k, mood, dx / l, dy / l, t); c.restore();
}

// lettering: one thick stroke drawn four times, like the arches in room 19
const L = {
  A: ['M4 60V26a18 18 0 0 1 36 0V60M4 42H40', 44], C: ['M40 20a18 18 0 0 0-36 4V42a18 18 0 0 0 36 4', 44], T: ['M2 8H42M22 8V60', 44], L: ['M6 8V60H34', 38],
  I: ['M6 8V60', 12], K: ['M6 8V60M36 8L8 34L38 60', 42], E: ['M36 8H6V60H36M6 34H30', 40], W: ['M4 8V42a14 14 0 0 0 28 0V20M32 42a14 14 0 0 0 28 0V8', 64],
  P: ['M6 60V8H22a16 16 0 0 1 0 32H6', 42], R: ['M6 60V8H22a15 15 0 0 1 0 30H6M22 38L38 60', 42],
};
export function lettering(svg, rows, calm) {
  const ns = 'http://www.w3.org/2000/svg', cols = [[27, PLUM], [19, '#d9532c'], [12.5, '#efa63c'], [5.5, '#f7e3b5']];
  svg.textContent = '';
  for (const [w, col] of cols) for (const [word, y0, s] of rows) {
    const wide = [...word].reduce((a, ch) => a + (ch === ' ' ? 26 : L[ch][1] + 24), -20), x0 = 320 - wide * s / 2; let x = 0;
    for (const ch of word) {
      if (ch === ' ') { x += 26; continue; }
      const p = document.createElementNS(ns, 'path'); p.setAttribute('d', L[ch][0]);
      p.setAttribute('transform', `translate(${x0 + x * s} ${y0}) scale(${s})`); p.setAttribute('stroke', col); p.setAttribute('stroke-width', w);
      svg.append(p); x += L[ch][1] + 24;
    }
  }
}
