// Creatures, the beetle and the eggs, all drawn from parts. One unit is one creature height.
export const INK = "#2A1B4A";
const TAU = Math.PI * 2;

/** Matchbox printing: the colour never lands quite where the outline is. */
function part(g, path, fill, w = 0.05, slip = 0.035) {
  if (fill) { g.save(); g.translate(slip, slip * 0.8); g.fillStyle = fill; g.fill(path); g.restore(); }
  if (w) { g.lineWidth = w; g.strokeStyle = INK; g.stroke(path); }
}
const ell = (x, y, a, b, r = 0) => { const p = new Path2D(); p.ellipse(x, y, a, b, r, 0, TAU); return p; };
const poly = (...n) => { const p = new Path2D(); p.moveTo(n[0], n[1]); for (let i = 2; i < n.length; i += 2) p.lineTo(n[i], n[i + 1]); p.closePath(); return p; };
const line = (...n) => { const p = new Path2D(); p.moveTo(n[0], n[1]); for (let i = 2; i < n.length; i += 2) p.lineTo(n[i], n[i + 1]); return p; };
const curve = (d) => new Path2D(d);

// Half width, height, and the outline with its foot at y 0 (up is negative).
const BODIES = {
  blob: [0.52, 0.62, curve("M-.52 -.22C-.56 -.55 -.3 -.64 0 -.63C.32 -.62 .55 -.5 .52 -.2C.5 .02 .3 0 0 0C-.32 0 -.5 .02 -.52 -.22Z")],
  pear: [0.42, 0.85, curve("M-.24 -.62C-.24 -.9 .24 -.9 .24 -.62C.24 -.45 .44 -.38 .42 -.18C.4 .02 .2 0 0 0C-.2 0 -.4 .02 -.42 -.18C-.44 -.38 -.24 -.45 -.24 -.62Z")],
  tall: [0.28, 1.0, curve("M-.27 -.75C-.27 -1.06 .27 -1.06 .27 -.75L.29 -.16C.28 .03 -.28 .03 -.29 -.16Z")],
  long: [0.85, 0.42, curve("M-.7 -.42C-.3 -.36 .2 -.34 .5 -.46C.85 -.58 .98 -.2 .8 -.06C.6 .03 -.5 .02 -.72 -.02C-.98 -.08 -.95 -.42 -.7 -.42Z")],
  box: [0.4, 0.72, curve("M-.36 -.7L.34 -.74Q.42 -.74 .41 -.66L.39 -.06Q.38 .01 .3 0L-.32 .02Q-.4 .01 -.4 -.08L-.42 -.62Q-.42 -.7 -.36 -.7Z")],
  ball: [0.36, 0.72, ell(0, -0.36, 0.37, 0.36)],
  cone: [0.42, 0.95, curve("M0 -.98C.14 -.98 .3 -.5 .42 -.14C.46 .03 .2 0 0 0C-.2 0 -.46 .03 -.42 -.14C-.3 -.5 -.14 -.98 0 -.98Z")],
  drop: [0.44, 0.8, curve("M.04 -.84C.1 -.6 .46 -.42 .46 -.14C.48 .04 .38 -.02 .3 0C.2 .06 .1 -.02 0 0C-.12 .06 -.2 -.02 -.3 .01C-.42 .02 -.48 0 -.44 -.18C-.42 -.44 -.04 -.56 .04 -.84Z")],
  shard: [0.42, 0.75, poly(-0.4, -0.05, -0.3, -0.62, 0.08, -0.8, 0.44, -0.4, 0.3, 0)],
  disc: [0.55, 0.62, curve("M-.55 -.4C-.4 -.68 .4 -.68 .55 -.4C.5 -.08 .3 0 0 0C-.3 0 -.5 -.08 -.55 -.4Z")],
  cloud: [0.58, 0.7, curve("M-.4 -.02C-.66 -.04 -.68 -.36 -.44 -.4C-.46 -.68 -.12 -.78 .02 -.6C.2 -.8 .5 -.64 .44 -.4C.7 -.34 .64 -.02 .4 -.02C.2 .05 -.2 .04 -.4 -.02Z")],
};

export function creature(g, k, x, y, size, t, { face = 1, walk = 0, shadow = false } = {}) {
  const [w, h, path] = BODIES[k.body];
  const go = walk > 0 ? 1 : 0.35;
  let dy = 0, rot = 0, sx = 1, sy = 1, dx = 0;
  const f = t * (walk > 0 ? 9 : 2.4);
  switch (k.gait) {
    case "hop": dy = -Math.abs(Math.sin(f * 0.7)) * 0.26 * go; sy = 1 + Math.sin(f * 1.4) * 0.05; break;
    case "bounce": dy = -Math.abs(Math.sin(f * 0.6)) * 0.55 * (walk > 0 ? 1 : 0.6); sy = 1 - Math.max(0, Math.cos(f * 1.2)) * 0.18; break;
    case "waddle": rot = Math.sin(f) * 0.13 * go; break;
    case "wobble": rot = Math.sin(f * 0.6) * 0.17 * go; sx = 1 + Math.sin(f) * 0.03; break;
    case "slide": sx = 1 + Math.sin(f * 0.7) * 0.1 * go; break;
    case "roll": rot = walk > 0 ? t * 5 : Math.sin(t) * 0.2; break;
    case "shake": dx = Math.sin(t * 60) * 0.018 * (Math.sin(t * 1.7) > 0.2 ? 1 : 0); rot = Math.sin(f) * 0.06; break;
    case "float": dy = -0.18 - Math.sin(t * 1.8) * 0.1; break;
  }
  sx /= Math.sqrt(sy);
  g.save();
  g.translate(x, y);
  g.scale(size * face, size);
  g.lineJoin = g.lineCap = "round";
  if (shadow) { g.fillStyle = "rgba(42,27,74,.18)"; g.fill(ell(0, 0.02, w * (1 + dy * 0.5), 0.07)); }
  const legs = k.legs, lift = legs ? 0.17 : 0;
  if (k.gait === "roll") { g.translate(0, -0.36); g.rotate(rot); g.translate(0, 0.36); rot = 0; }
  g.translate(dx, dy);
  if (legs) {
    for (let i = 0; i < legs; i++) {
      const at = legs === 1 ? 0 : (i / (legs - 1) - 0.5) * w * 1.3;
      const s = Math.sin(f + i * 2.4) * 0.09 * go, up = Math.max(0, Math.cos(f + i * 2.4)) * 0.06 * go;
      if (k.tail === "spring") part(g, line(0, -0.25, -0.1, -0.2, 0.1, -0.14, -0.1, -0.08, 0.1, -0.02, 0, 0), null, 0.055);
      else { part(g, line(at, -lift - 0.06, at + s, -up), null, 0.075); part(g, ell(at + s + 0.05, -up, 0.075, 0.04), k.a, 0.035, 0.01); }
    }
  }
  g.translate(0, -lift);
  g.rotate(rot); g.scale(sx, sy);
  tail(g, k, w, h, t);
  if (k.top === "brolly" || k.top === "leaf" || k.top === "hair" || k.top === "crest") topping(g, k, h, t);
  part(g, path, k.a);
  g.save(); g.clip(path); pattern(g, k, w, h); g.restore();
  part(g, path, null, 0.055);
  if (!(k.top === "brolly" || k.top === "leaf" || k.top === "hair" || k.top === "crest")) topping(g, k, h, t);
  faceOf(g, k, w, h, t);
  g.restore();
}

function pattern(g, k, w, h) {
  g.fillStyle = k.b;
  switch (k.pat) {
    case "belly": g.fill(ell(0.06, -h * 0.12, w * 0.62, h * 0.32)); break;
    case "spots": for (let i = 0; i < 9; i++) g.fill(ell(((i * 0.37) % 1) * 2 * w - w, -((i * 0.61) % 1) * h, 0.05 + (i % 3) * 0.025, 0.05 + (i % 3) * 0.02)); break;
    case "stripes": for (let i = 0; i < 6; i++) k.body === "long" ? g.fillRect(-0.8 + i * 0.32, -1, 0.13, 1.1) : g.fillRect(-1, -h + 0.02 + i * 0.2, 2, 0.085); break;
    case "layers": g.fillRect(-1, -h * 0.36, 2, h); g.fillStyle = "#FFF6E0"; g.fillRect(-1, -h * 0.62, 2, h * 0.27); break;
    case "checks": g.strokeStyle = k.b; g.lineWidth = 0.035; for (let i = -6; i < 7; i++) { g.stroke(line(i * 0.18, 0.1, i * 0.18 + 0.8, -0.8)); g.stroke(line(i * 0.18, 0.1, i * 0.18 - 0.8, -0.8)); } break;
    case "bricks": g.strokeStyle = k.b; g.lineWidth = 0.035; for (let i = 0; i < 4; i++) { g.stroke(line(-1, -i * 0.2, 1, -i * 0.2)); for (let j = -2; j < 3; j++) g.stroke(line(j * 0.3 + (i % 2) * 0.15, -i * 0.2, j * 0.3 + (i % 2) * 0.15, -i * 0.2 - 0.2)); } break;
  }
}
function tail(g, k, w, h, t) {
  const s = Math.sin(t * 5) * 0.08;
  switch (k.tail) {
    case "stub": part(g, ell(-w * 0.98, -h * 0.25, 0.1, 0.08, s * 3), k.a); break;
    case "curl": { const p = new Path2D(); p.moveTo(-w * 0.8, -0.15); p.bezierCurveTo(-w - 0.3, -0.1, -w - 0.3, -0.5 + s, -w - 0.08, -0.42 + s); p.bezierCurveTo(-w + 0.02, -0.36, -w - 0.12, -0.26, -w - 0.16, -0.34 + s); part(g, p, null, 0.06); break; }
    case "fin": part(g, poly(-w * 0.9, -h * 0.4, -w - 0.28, -h * 0.75 + s, -w - 0.22, -h * 0.1 + s), k.b); break;
    case "key": { const q = Math.cos(t * 3); part(g, line(-w * 0.8, -h * 0.45, -w - 0.12, -h * 0.45), null, 0.07); part(g, ell(-w - 0.2, -h * 0.45 - 0.09 * q, 0.07, 0.09 * Math.abs(q) + 0.02), "#FFC73A"); part(g, ell(-w - 0.2, -h * 0.45 + 0.09 * q, 0.07, 0.09 * Math.abs(q) + 0.02), "#FFC73A"); break; }
    case "arrow": part(g, line(-w * 0.8, -h * 0.5, -w - 0.3, -h * 0.75 + s), null, 0.06); part(g, poly(-w - 0.42, -h * 0.85 + s, -w - 0.16, -h * 0.92 + s, -w - 0.26, -h * 0.6 + s), k.b); break;
  }
}
function topping(g, k, h, t) {
  const s = Math.sin(t * 3) * 0.05;
  switch (k.top) {
    case "hair": { const p = new Path2D(); p.moveTo(0, -h + 0.06); p.bezierCurveTo(-0.02, -h - 0.2, 0.05 + s, -h - 0.34, 0.24 + s * 2, -h - 0.22); part(g, p, null, 0.05); break; }
    case "leaf": for (const d of [-1, 1]) part(g, curve(`M0 ${-h + 0.04}Q${0.1 * d} ${-h - 0.28} ${0.34 * d} ${-h - 0.2 + s * d}Q${0.24 * d} ${-h + 0.02} 0 ${-h + 0.04}Z`), "#7FCB6B"); break;
    case "antenna": for (const d of [-1, 1]) { const x = (k.body === "long" ? 0.55 : 0) + d * 0.1; part(g, line(x, -h + 0.05, x + d * 0.08 + s, -h - 0.2), null, 0.045); part(g, ell(x + d * 0.08 + s, -h - 0.23, 0.055, 0.055), "#FFC73A", 0.04); } break;
    case "brows": for (const d of [-1, 1]) part(g, line(d * 0.1, -h - 0.02, d * 0.34, -h - 0.13), null, 0.09); break;
    case "bolt": part(g, curve(`M-.1 ${-h + 0.06}L-.08 ${-h - 0.1}L.08 ${-h - 0.1}L.1 ${-h + 0.06}`), "#D8D4E8"); part(g, curve(`M-.17 ${-h - 0.1}Q0 ${-h - 0.24} .17 ${-h - 0.1}Z`), "#D8D4E8"); break;
    case "cup": part(g, curve(`M-.22 ${-h - 0.3}L.22 ${-h - 0.3}Q.22 ${-h} .08 ${-h + 0.03}L-.08 ${-h + 0.03}Q-.22 ${-h} -.22 ${-h - 0.3}Z`), k.a); part(g, ell(0.27, -h - 0.17, 0.08, 0.08), null, 0.05); break;
    case "cherry": part(g, ell(0.03, -h - 0.06, 0.11, 0.11), "#F2483F"); part(g, line(0.05, -h - 0.16, 0.16 + s, -h - 0.32), null, 0.04); break;
    case "hat": part(g, curve(`M-.3 ${-h + 0.12}Q-.24 ${-h - 0.24} .12 ${-h - 0.3}Q.24 ${-h - 0.1} .3 ${-h + 0.1}Z`), "#F2616A"); part(g, ell(0.14 + s, -h - 0.32, 0.08, 0.08), "#fff"); part(g, line(-0.32, -h + 0.12, 0.32, -h + 0.1), null, 0.1); break;
    case "cap": part(g, curve(`M-.42 ${-h + 0.14}Q-.38 ${-h - 0.3} 0 ${-h - 0.3}Q.38 ${-h - 0.3} .42 ${-h + 0.14}Q0 ${-h + 0.02} -.42 ${-h + 0.14}Z`), "#F2483F"); g.fillStyle = "#fff"; for (const [x, y] of [[-0.18, -0.06], [0.06, -0.17], [0.22, 0]]) g.fill(ell(x, -h + y, 0.055, 0.045)); break;
    case "brolly": { const o = 0.55 + Math.max(0, Math.sin(t * 1.3)) * 0.25; part(g, line(0, -h + 0.05, 0, -h - 0.4), null, 0.06); part(g, curve(`M${-o} ${-h - 0.08}Q${-o * 0.8} ${-h - 0.45} 0 ${-h - 0.46}Q${o * 0.8} ${-h - 0.45} ${o} ${-h - 0.08}Q${o * 0.66} ${-h - 0.2} ${o * 0.33} ${-h - 0.08}Q0 ${-h - 0.2} ${-o * 0.33} ${-h - 0.08}Q${-o * 0.66} ${-h - 0.2} ${-o} ${-h - 0.08}Z`), k.a); break; }
    case "crest": for (const [x, r] of [[-0.14, 0.1], [0.02, 0.13], [0.18, 0.1]]) part(g, ell(x, -h - 0.02 + s * 0.3, r, r), k.a); break;
  }
}
function faceOf(g, k, w, h, t) {
  const n = k.eyes, r = 0.095 * k.es, fy = -h * (k.body === "cone" ? 0.42 : k.body === "drop" ? 0.36 : 0.62), fx = k.body === "long" ? 0.62 : k.body === "cone" ? 0.02 : 0.07;
  const shut = (t * 0.7 + k.name.length * 0.31) % 3 < 0.12;
  for (let i = 0; i < n; i++) {
    const x = fx + (n === 1 ? 0 : (i / (n - 1) - 0.5) * r * 2.15 * (n - 1)), y = fy - (n > 2 ? (i % 2) * r * 1.4 : 0) - (k.body === "blob" ? 0.12 : 0);
    if (shut) { part(g, line(x - r * 0.7, y, x + r * 0.7, y), null, 0.05); continue; }
    part(g, ell(x, y, r, r * 1.08), "#fff", 0.045, 0);
    g.fillStyle = INK; g.fill(ell(x + r * 0.3 + Math.sin(t * 0.9) * r * 0.2, y + r * 0.1, r * 0.48, r * 0.55));
  }
  const my = fy + r + 0.11 - (k.body === "blob" ? 0.1 : 0);
  switch (k.mouth) {
    case "flat": part(g, line(fx - 0.08, my, fx + 0.1, my - 0.01), null, 0.05); break;
    case "wide": part(g, curve(`M${fx - 0.32} ${my}Q${fx} ${my + 0.12} ${fx + 0.32} ${my - 0.02}`), null, 0.05); break;
    case "grin": part(g, curve(`M${fx - 0.13} ${my - 0.02}Q${fx} ${my + 0.2} ${fx + 0.14} ${my - 0.03}Z`), "#7A1F3D", 0.045, 0); break;
    case "o": part(g, ell(fx + 0.02, my + 0.03, 0.055, 0.065), "#7A1F3D", 0.045, 0); break;
    case "tooth": part(g, line(fx - 0.12, my, fx + 0.13, my), null, 0.05); part(g, poly(fx - 0.02, my, fx + 0.07, my, fx + 0.06, my + 0.1, fx - 0.01, my + 0.1), "#fff", 0.035, 0); break;
    case "teeth": part(g, poly(fx - 0.17, my - 0.03, fx + 0.18, my - 0.03, fx + 0.16, my + 0.1, fx - 0.15, my + 0.1), "#fff", 0.045, 0); for (let i = -1; i < 2; i++) part(g, line(fx + i * 0.08, my - 0.03, fx + i * 0.08, my + 0.1), null, 0.03); break;
    case "beak": part(g, poly(fx + 0.12, my - 0.12, fx + 0.42, my - 0.02, fx + 0.12, my + 0.07), k.b, 0.045); break;
  }
}

/** The beetle. Size is its radius in pixels; o carries what it is going through. */
export function beetle(g, x, y, size, t, o) {
  const { slope = 0, legs = 0, speed = 0, grit = 0, flat = 0, air = false, dig = false, face = 1, boots = false, wings = false, pull = 0, coat = "#4B3AA0", cap = "#FFC73A" } = o;
  g.save();
  g.translate(x, y); g.scale(size, size);
  g.lineJoin = g.lineCap = "round";
  g.translate(0, 0.98); g.rotate(slope); g.scale(face, 1);
  const quiver = grit > 1.2 ? Math.sin(t * 70) * 0.05 : 0;
  if (flat > 0) { g.translate(0, 0.02); g.scale(1.45, 0.26 + 0.05 * Math.sin(t * 40)); }
  g.translate(quiver, 0);
  const lean = flat > 0 ? 0 : dig ? -0.32 : air ? -0.22 : Math.min(0.42, pull * 0.42);
  // legs: three pairs, far ones first
  for (let i = 0; i < 6; i++) {
    const far = i < 3, j = i % 3, base = (j - 1) * 0.52 + (far ? 0.12 : 0);
    const ph = legs * 3.2 + j * 2.1 + (far ? 3.14 : 0);
    let sx = Math.sin(ph) * 0.34 * Math.min(1, Math.abs(speed) / 2 + 0.05), up = Math.max(0, Math.cos(ph)) * 0.24 * Math.min(1, Math.abs(speed) / 2);
    if (dig) { sx = 0.42; up = 0; }
    if (air) { sx = Math.sin(t * 22 + j * 2) * 0.24; up = 0.22; }
    const foot = -up;
    const p = new Path2D(); p.moveTo(base, -0.62); p.lineTo(base + 0.14 + sx * 0.4, -0.52 - up * 0.4); p.lineTo(base + sx, foot);
    part(g, p, null, far ? 0.12 : 0.15);
    if (boots) part(g, ell(base + sx + 0.07, foot - 0.05, 0.16, 0.1), "#F2483F", 0.06, 0.02);
  }
  g.translate(0, -0.55); g.rotate(lean); g.translate(0, 0.55);
  if (wings && (air || flat > 0)) for (const d of [0.25, -0.1]) { g.save(); g.translate(-0.1, -1.25); g.rotate(-0.6 + d + Math.sin(t * 60) * 0.35); part(g, ell(-0.75, 0, 0.8, 0.24), "rgba(255,255,255,.8)", 0.05); g.restore(); }
  // shell
  const shell = curve("M-1 -.55C-1.05 -1.35 -.35 -1.75 .15 -1.62C.62 -1.5 .8 -1 .76 -.5C.4 -.34 -.7 -.3 -1 -.55Z");
  part(g, shell, coat, 0.11, 0.06);
  g.save(); g.clip(shell); g.fillStyle = "rgba(255,255,255,.2)"; g.fill(ell(-0.25, -1.45, 0.5, 0.2, -0.3)); g.restore();
  part(g, curve("M.28 -1.58C-.05 -1.2 -.1 -.8 -.02 -.38"), null, 0.08);
  // head
  const hot = Math.min(1, grit / 3);
  const headFill = hot > 0.1 ? `rgb(${Math.round(75 + 170 * hot)},${Math.round(58 + 20 * hot)},${Math.round(160 - 70 * hot)})` : coat;
  part(g, ell(0.88, -0.86, 0.42, 0.4), headFill, 0.1, 0.05);
  part(g, curve("M1.12 -1.14Q1.5 -1.25 1.42 -1.6"), null, 0.09);
  if (flat > 0) { for (const ex of [0.82, 1.1]) { part(g, line(ex - 0.1, -1.05, ex + 0.1, -0.8), null, 0.07); part(g, line(ex + 0.1, -1.05, ex - 0.1, -0.8), null, 0.07); } }
  else {
    const squint = grit > 1 ? 0.35 : air ? 1.25 : 1;
    for (const ex of [0.84, 1.13]) { part(g, ell(ex, -0.93, 0.16, 0.19 * squint), "#fff", 0.06, 0); g.fillStyle = INK; g.fill(ell(ex + (dig ? -0.05 : 0.05), -0.92, 0.075, 0.1 * Math.min(1, squint + 0.3))); }
    if (grit > 1) part(g, line(0.9, -0.62, 1.16, -0.62), null, 0.07); else part(g, curve("M.95 -.66Q1.08 -.58 1.18 -.67"), null, 0.06);
  }
  // the cap from the old job
  part(g, curve("M.5 -1.2C.5 -1.62 1.08 -1.66 1.16 -1.24Z"), cap, 0.09, 0.05);
  part(g, line(0.46, -1.2, 1.42, -1.2), null, 0.13);
  g.restore();
}

export function eggPath(r, long, boxy, lop, lift) {
  const p = new Path2D();
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * TAU, c = Math.cos(t), s = Math.sin(t);
    const k = 1 + (Math.min(1.36, 1 / Math.max(Math.abs(c), Math.abs(s))) - 1) * boxy;
    p.lineTo(c * k * r * long - lop * r, -(s * k * r * (1 - 0.16 * c * (1 - boxy)) + lift));
  }
  p.closePath();
  return p;
}
const EGG_LOOK = [["#FFF3D6", "#F2A65A"], ["#DDF0FF", "#4F8DF0"], ["#FFE3D3", "#C9604F"], ["#FFE4EF", "#FF7FAE"], ["#EBDDFF", "#F2483F"], ["#FFEFA8", "#5D8C9C"], ["#FFFFFF", "#FFC73A"]];

/** Drawn in world units, y down, at the body origin and already turned. */
export function egg(g, e, kind, hp, t) {
  const { r, long, boxy, lop, lift, pad } = e;
  const place = Math.floor(kind / 4), [a, b] = EGG_LOOK[Math.min(place, 6)];
  const p = eggPath(r, long, boxy, lop, lift);
  g.lineJoin = g.lineCap = "round";
  if (pad >= 2) part(g, eggPath(r * 1.13 + Math.sin(t * 6) * 0.01, long, boxy * 0.5, lop, lift), pad >= 3 ? "#FFC73A" : "#FFF", 0.06, 0.04);
  part(g, p, a, 0, 0.05);
  g.save(); g.clip(p);
  g.translate(-lop * r, -lift);
  g.fillStyle = b; g.strokeStyle = b;
  const s = r * long, m = kind % 4;
  if (kind === 24) { for (let i = 0; i < 12; i++) { g.save(); g.rotate((i / 12) * TAU); g.fill(poly(0, 0, s * 1.3, -s * 0.16, s * 1.3, s * 0.16)); g.restore(); } g.fillStyle = "#F2616A"; g.fill(ell(0, 0, r * 0.45, r * 0.45)); }
  else if (m === 0) for (let i = 0; i < 11; i++) g.fill(ell((((i * 0.618) % 1) * 2 - 1) * s, (((i * 0.37) % 1) * 2 - 1) * r, r * (0.09 + (i % 3) * 0.06), r * (0.09 + (i % 3) * 0.05)));
  else if (m === 1) for (let i = -2; i < 3; i++) g.fillRect(i * s * 0.42 - r * 0.08, -2 * r, r * 0.18, 4 * r);
  else if (m === 2) { g.lineWidth = r * 0.13; for (let j = -1; j < 2; j++) { const z = new Path2D(); for (let i = -6; i <= 6; i++) z.lineTo(i * s * 0.18, j * r * 0.62 + (i % 2 ? 0.12 : -0.12) * r); g.stroke(z); } }
  else { g.fillRect(-2 * s, -r * 0.22, 4 * s, r * 0.44); g.fillStyle = "#FFC73A"; for (let i = -2; i < 3; i++) g.fill(ell(i * s * 0.42, 0, r * 0.13, r * 0.13)); }
  if (pad >= 1) { g.fillStyle = "#F2616A"; g.fillRect(-2 * s, r * 0.12, 4 * s, r * 2); g.strokeStyle = "#FFD3C9"; g.lineWidth = r * 0.09; for (let j = 0; j < 2; j++) { const z = new Path2D(); for (let i = -9; i <= 9; i++) z.lineTo(i * s * 0.13, r * (0.36 + j * 0.34) + (i % 2 ? 0.07 : -0.07) * r); g.stroke(z); } }
  g.fillStyle = "rgba(255,255,255,.55)"; g.fill(ell(-s * 0.3, -r * 0.55, s * 0.3, r * 0.14, -0.2));
  // wool from the beetle, after bad luck: one more turn of the scarf each time
  for (let i = 0; i < (e.wool || 0); i++) {
    const x = [0.1, -0.62, 0.72, -0.2][i] * s, wide = r * 0.34;
    g.fillStyle = i % 2 ? "#4B3AA0" : "#2F9E6E"; g.fillRect(x - wide / 2, -2 * r, wide, 4 * r);
    g.strokeStyle = "#FFF1C2"; g.lineWidth = r * 0.05;
    for (let y = -1.2; y < 1.3; y += 0.24) { const q = new Path2D(); q.moveTo(x - wide * 0.36, y * r); q.lineTo(x, (y + 0.12) * r); q.lineTo(x + wide * 0.36, y * r); g.stroke(q); }
  }
  // damage is on the egg itself; the page draws a ring around it when it matters
  const n = Math.floor((100 - hp) / 7);
  g.strokeStyle = INK; g.lineWidth = 0.045;
  for (let i = 0; i < n; i++) {
    const z = new Path2D(); let an = i * 2.4 + kind, x = Math.cos(an) * s * 0.98, y = Math.sin(an) * r * 0.98; z.moveTo(x, y);
    for (let j = 0; j < 4; j++) { const q = Math.sin(i * 12.9 + j * 78.2) * 0.9; x -= Math.cos(an + q) * s * 0.2; y -= Math.sin(an + q) * r * 0.2; z.lineTo(x, y); }
    g.stroke(z);
  }
  g.restore();
  part(g, p, null, 0.075);
}
export { part, ell, poly, line, curve };
