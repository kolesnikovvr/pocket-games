// Ink and crayon on canvas. Halves use (d, s): d from the fold, s along it; see src/geom.rs.
export const DEPTH = 768, ALONG = 1024, LIP = 52;
export const INK = '#211a4d', TINT = ['#ff6658', '#0fa08d'];

/** Where (d, s) of a half lands on a picture whose fold lies `fold` units from its start. */
export const place = (half, tall, fold) => (half === 0
  ? (tall ? (d, s) => [s, fold - d] : (d, s) => [fold - d, s])
  : (tall ? (d, s) => [s, fold + d] : (d, s) => [fold + d, s]));

let grain;
function grains() {
  if (grain) return grain;
  grain = document.createElement('canvas'); grain.width = grain.height = 160;
  const c = grain.getContext('2d'); let r = 7;
  const next = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(0,0,0,${0.25 + next() * 0.6})`; c.fillRect(next() * 160, next() * 160, 1 + next() * 2.4, 1 + next() * 1.4); }
  return grain;
}
const layer = document.createElement('canvas');

/** Paints strokes. `k` is pixels per unit, `bend(x, y, i, j)` may move points, `frame` makes the line breathe. */
export function strokes(c, list, at, k, tint, bend, frame = 0) {
  const colour = list.filter((s) => s.crayon), ink = list.filter((s) => !s.crayon);
  const spot = (p, j, i) => {
    let [x, y] = at(p[j], p[j + 1]);
    if (frame) { x += 2.6 * Math.sin(j * 0.045 + frame * 2.1 + i); y += 2.6 * Math.cos(j * 0.037 + frame * 1.7 + i * 2); }
    return bend ? bend(x, y) : [x, y];
  };
  if (colour.length) {
    const w = c.canvas.width, h = c.canvas.height;
    if (layer.width !== w || layer.height !== h) { layer.width = w; layer.height = h; }
    const l = layer.getContext('2d');
    l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, w, h);
    l.setTransform(c.getTransform()); l.lineCap = l.lineJoin = 'round'; l.strokeStyle = l.fillStyle = tint;
    colour.forEach((s, i) => {
      l.beginPath(); l.lineWidth = s.p[2] * k;
      for (let j = 0; j < s.p.length; j += 3) { const [x, y] = spot(s.p, j, i); j ? l.lineTo(x * k, y * k) : l.moveTo(x * k, y * k); }
      if (s.p.length === 3) { const [x, y] = spot(s.p, 0, i); l.lineTo(x * k + 0.01, y * k); }
      l.stroke();
    });
    l.setTransform(1, 0, 0, 1, frame * 31 % 160, frame * 57 % 160); l.globalCompositeOperation = 'destination-out';
    l.fillStyle = l.createPattern(grains(), 'repeat'); l.fillRect(-160, -160, w + 320, h + 320);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 0.85; c.drawImage(layer, 0, 0); c.restore();
  }
  c.beginPath();
  ink.forEach((s, i) => ribbon(c, s.p, (j) => spot(s.p, j, i), k));
  c.fillStyle = INK; c.fill();
}
/** A line of changing width as one closed outline, wound the same way everywhere so that it never cancels itself. */
function ribbon(c, p, spot, k) {
  const n = p.length / 3, q = [];
  for (let i = 0; i < n; i++) { const [x, y] = spot(i * 3), l = q[q.length - 1]; if (!l || Math.hypot(x - l[0], y - l[1]) > 0.3) q.push([x, y, p[i * 3 + 2] / 2]); }
  const cap = ([x, y, r]) => { c.moveTo((x + r) * k, y * k); c.arc(x * k, y * k, r * k, 0, Math.PI * 2, true); };
  cap(q[0]);
  if (q.length < 2) return;
  cap(q[q.length - 1]);
  const a = [], b = [];
  let px = 0, py = 0;
  q.forEach((t, i) => {
    const u = q[Math.max(0, i - 1)], v = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1;
    const dx = (v[0] - u[0]) / l, dy = (v[1] - u[1]) / l;
    if (i && dx * px + dy * py < 0.8) cap(t);
    px = dx; py = dy;
    a.push([t[0] - dy * t[2], t[1] + dx * t[2]]); b.push([t[0] + dy * t[2], t[1] - dx * t[2]]);
  });
  c.moveTo(a[0][0] * k, a[0][1] * k);
  for (const t of a) c.lineTo(t[0] * k, t[1] * k);
  for (let i = b.length - 1; i >= 0; i--) c.lineTo(b[i][0] * k, b[i][1] * k);
  c.closePath();
}

/** The sheet in front of whoever draws: their half, and a strip of the other one at the fold. */
export function desk(c, k, half, tall, mine, other) {
  const W = tall ? ALONG : DEPTH + LIP, H = tall ? DEPTH + LIP : ALONG, fold = half === 0 ? DEPTH : LIP;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  c.fillStyle = '#fdfdff'; c.fillRect(0, 0, W * k, H * k);
  const lip = half === 0 ? fold : 0;
  c.save(); c.beginPath(); tall ? c.rect(0, lip * k, W * k, LIP * k) : c.rect(lip * k, 0, LIP * k, H * k); c.clip();
  c.fillStyle = '#ddd5f3'; c.fillRect(0, 0, W * k, H * k);
  strokes(c, other, place(1 - half, tall, fold), k, TINT[1 - half]);
  // the paper bends away from us here
  const e = half === 0 ? [fold, fold + LIP] : [fold, 0], g = tall ? c.createLinearGradient(0, e[0] * k, 0, e[1] * k) : c.createLinearGradient(e[0] * k, 0, e[1] * k, 0);
  g.addColorStop(0, '#6a55b000'); g.addColorStop(1, '#6a55b0a0'); c.fillStyle = g; c.fillRect(0, 0, W * k, H * k);
  c.restore();
  c.strokeStyle = '#a08cd4'; c.lineWidth = Math.max(1, 2.5 * k); c.setLineDash([16 * k, 12 * k]); c.beginPath();
  tall ? (c.moveTo(0, fold * k), c.lineTo(W * k, fold * k)) : (c.moveTo(fold * k, 0), c.lineTo(fold * k, H * k)); c.stroke(); c.setLineDash([]);
  strokes(c, mine, place(half, tall, fold), k, TINT[half]);
}

/** Sticking plasters over line ends that met nothing. `n` limits how many are on, `last` is the size of the newest. */
export function plasters(c, k, tall, loose, n, last = 1, bend) {
  loose.slice(0, n).forEach((s, i) => {
    let [x, y] = tall ? [s, DEPTH] : [DEPTH, s];
    if (bend) [x, y] = bend(x, y);
    const z = i === n - 1 ? last : 1, tilt = Math.sin(s * 12.9) * 0.5;
    c.save(); c.translate(x * k, y * k); c.rotate((tall ? Math.PI / 2 : 0) + tilt); c.scale(k * z, k * z);
    const bar = (w, h, r) => { c.beginPath(); c.moveTo(-w + r, -h); c.arcTo(w, -h, w, h, r); c.arcTo(w, h, -w, h, r); c.arcTo(-w, h, -w, -h, r); c.arcTo(-w, -h, w, -h, r); c.closePath(); };
    bar(62, 23, 20); c.fillStyle = '#f3bd92'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#a8683f'; c.stroke();
    bar(21, 22, 3); c.fillStyle = '#fbdcc0'; c.fill();
    c.fillStyle = '#c98a5e'; for (const a of [-46, -34, 34, 46]) for (const b of [-8, 8]) { c.beginPath(); c.arc(a, b, 2.6, 0, 7); c.fill(); }
    c.restore();
  });
}

/** Both halves on one open sheet, drawn at the origin of the current transform. */
export function whole(c, k, tall, halves, loose, o = {}) {
  const W = tall ? ALONG : DEPTH * 2, H = tall ? DEPTH * 2 : ALONG;
  c.fillStyle = '#fdfdff'; c.fillRect(0, 0, W * k, H * k);
  const g = tall ? c.createLinearGradient(0, (DEPTH - 46) * k, 0, (DEPTH + 46) * k) : c.createLinearGradient((DEPTH - 46) * k, 0, (DEPTH + 46) * k, 0);
  g.addColorStop(0, '#b9a8e400'); g.addColorStop(0.49, '#b9a8e455'); g.addColorStop(0.5, '#fff'); g.addColorStop(1, '#fff0'); c.fillStyle = g; c.fillRect(0, 0, W * k, H * k);
  for (const h of [0, 1]) strokes(c, halves[h], place(h, tall, DEPTH), k, TINT[h], o.bend, o.frame);
  plasters(c, k, tall, loose, o.n ?? loose.length, o.last, o.bend);
}
