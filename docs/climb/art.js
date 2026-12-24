// Everything drawn: ten bathrooms, their fittings and one plunger. World units, y up.
export const INK = "#17323b";
export const FLOORS = [
  ["HARVEST GOLD", "#d9a441", "#c48e2d", "Pull back and let go"],
  ["AVOCADO", "#93a255", "#7e8d42", "Shiny tile holds the cup, even on walls"],
  ["SKY BLUE", "#86b9d6", "#6da4c4", "It holds from underneath too"],
  ["BURGUNDY", "#a04a60", "#8b3a4f", "Soap slides"],
  ["AQUA", "#5fb5ac", "#4a9f96", "Tap in mid-air to stop once"],
  ["MEXICAN PINK", "#e58aa6", "#d47490", "Sponges throw you up"],
  ["PRIMROSE", "#e3d06a", "#cfba50", "Loose tiles do not wait"],
  ["PEACH", "#edae88", "#dc976f", "Steam lifts"],
  ["LILAC", "#a893c9", "#937db8", "Rails move"],
  ["PORCELAIN", "#c3d7de", "#aac4cd", "Plug the leak"],
];
const FONT = {};
("A14,17,17,31,17,17,17 B30,17,17,30,17,17,30 C14,17,16,16,16,17,14 D30,17,17,17,17,17,30 E31,16,16,30,16,16,31 F31,16,16,30,16,16,16 " +
"G14,17,16,23,17,17,14 H17,17,17,31,17,17,17 I14,4,4,4,4,4,14 J1,1,1,1,17,17,14 K17,18,20,24,20,18,17 L16,16,16,16,16,16,31 M17,27,21,21,17,17,17 " +
"N17,25,21,19,17,17,17 O14,17,17,17,17,17,14 P30,17,17,30,16,16,16 Q14,17,17,17,21,18,13 R30,17,17,30,20,18,17 S15,16,16,14,1,1,30 T31,4,4,4,4,4,4 " +
"U17,17,17,17,17,17,14 V17,17,17,17,17,10,4 W17,17,17,21,21,27,17 X17,17,10,4,10,17,17 Y17,17,10,4,4,4,4 Z31,1,2,4,8,16,31 " +
"014,17,19,21,25,17,14 14,12,4,4,4,4,14 214,17,1,6,8,16,31 330,1,1,14,1,1,30 42,6,10,18,31,2,2 531,16,30,1,1,17,14 614,16,30,17,17,17,14 " +
"731,1,2,4,4,4,4 814,17,17,14,17,17,14 914,17,17,15,1,1,14").split(" ").forEach((s) => { FONT[s[0]] = s.slice(1).split(",").map(Number); });
const rnd = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Lettering laid in small tiles. */
export function mosaic(g, text, x, y, c, color, vary = 0.18) {
  g.fillStyle = color;
  const a = g.globalAlpha;
  [...text].forEach((ch, i) => (FONT[ch] || []).forEach((row, r) => {
    for (let b = 0; b < 5; b++) if (row >> (4 - b) & 1) {
      g.globalAlpha = a * (1 - vary * rnd(i * 5 + b, r));
      g.beginPath(); g.roundRect(x + (i * 6 + b) * c, y + r * c, c * 0.88, c * 0.88, c * 0.2); g.fill();
    }
  }));
  g.globalAlpha = a;
}
export const mosaicW = (t, c) => (t.length * 6 - 1) * c;

function wall(g, k, S, H) {
  const [, base, dark] = FLOORS[k];
  g.fillStyle = base; g.fillRect(-3 * S, 0, 18 * S, H);
  g.strokeStyle = dark; g.lineWidth = Math.max(1, S * 0.035); g.globalAlpha = 0.55; g.beginPath();
  const L = (a, b, c, d) => { g.moveTo(a * S, b * S); g.lineTo(c * S, d * S); };
  const h = H / S;
  if (k === 0 || k === 6) { const u = k ? 0.6 : 0.8; for (let y = 0, r = 0; y <= h; y += u, r++) { L(0, y, 12, y); for (let x = r % 2 ? u : 0; x <= 12; x += u * 2) L(x, y, x, y + u); } }
  else if (k === 1 || k === 5) for (let x = -h; x < 12; x += 1.2) { L(x, 0, x + h, h); L(x + h, 0, x, h); }
  else if (k === 2 || k === 8) for (let y = 0, r = 0; y < h + 1; y += 0.6, r++) for (let x = r % 2 ? 0 : -0.6; x < 12.6; x += 1.2) { g.moveTo((x + 1.2) * S, y * S); g.arc((x + 0.6) * S, y * S, 0.6 * S, 0, Math.PI); }
  else if (k === 4) for (let x = 0; x <= 12; x += 0.5) { L(x, 0, x, h); for (let y = (x * 2) % 2 ? 0 : 0.75; y < h; y += 1.5) L(x, y, x + 0.5, y); }
  else { const u = k === 3 ? 1.2 : 1; for (let x = 0; x <= 12; x += u) L(x, 0, x, h); for (let y = 0; y <= h; y += u) L(0, y, 12, y); }
  g.stroke(); g.globalAlpha = 1;
  // A few glazed tiles catch the light.
  g.fillStyle = "#fff"; for (let i = 0; i < 26; i++) { g.globalAlpha = 0.05 + 0.07 * rnd(i, k); g.beginPath(); g.ellipse(rnd(i, k + 9) * 12 * S, rnd(i, k + 40) * H, 0.35 * S, 0.12 * S, -0.7, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}

function pipes(g, k, S, H) {
  // Plumbing behind the tiles, tone on tone.
  const [, , dark] = FLOORS[k];
  g.lineCap = "round"; g.lineJoin = "round";
  const x = [9.2, 10.4, 6.8, 2.2, 10.6, 1.6, 9, 3.6, 10.8, 1.4][k], x2 = [2.4, 1.6, 9.8, 9.6, 6.2, 8.2, 2.6, 9.8, 5.8, 8.2][k];
  for (const [w, c, a] of [[0.62, dark, 0.8], [0.18, "#fff", 0.16]]) {
    g.globalAlpha = a; g.lineWidth = w * S; g.strokeStyle = c; const o = w < 0.3 ? -0.12 : 0;
    g.beginPath(); g.moveTo((x + o) * S, 0); g.lineTo((x + o) * S, H * 0.4); g.quadraticCurveTo((x + o) * S, (H * 0.4 + S * 1.2 + o * S), (x + (x2 > x ? 1.2 : -1.2)) * S, H * 0.4 + (1.2 + o) * S);
    g.lineTo((x2 - (x2 > x ? 1.2 : -1.2)) * S, H * 0.4 + (1.2 + o) * S); g.quadraticCurveTo((x2 + o) * S, H * 0.4 + (1.2 + o) * S, (x2 + o) * S, H * 0.4 + 2.4 * S); g.lineTo((x2 + o) * S, H); g.stroke();
  }
  g.globalAlpha = 1;
}

function path(g, p, S, H, y0) { g.beginPath(); p.forEach((q, i) => g[i ? "lineTo" : "moveTo"](q[0] * S, H - (q[1] - y0) * S)); g.closePath(); }

/** One fitting. p: corners in world units; drawn with the world point (0,y0) at (0,H). */
export function fitting(g, sh, S, H, y0, k) {
  const p = sh.p, xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const x0 = Math.min(...xs) * S, x1 = Math.max(...xs) * S, t = H - (Math.max(...ys) - y0) * S, b = H - (Math.min(...ys) - y0) * S, w = x1 - x0, h = b - t;
  const lw = Math.max(1.5, S * 0.07);
  g.save(); g.lineJoin = "round"; g.lineCap = "butt";
  if (sh.m === 1) { // wood shelf on brackets
    g.strokeStyle = INK; g.lineWidth = lw * 1.2;
    for (const x of [x0 + w * 0.18, x1 - w * 0.18]) { g.beginPath(); g.moveTo(x, b); g.quadraticCurveTo(x, b + S * 0.45, x - S * 0.0, b + S * 0.5); g.stroke(); }
  }
  path(g, p, S, H, y0); g.save(); g.clip();
  if (sh.m === 0 || sh.m === 5) {
    g.fillStyle = sh.m ? "#fff2c4" : "#f7fbfc"; g.fillRect(x0, t, w, h);
    g.fillStyle = sh.m ? "#e9cf85" : "#cfe3ea"; g.fillRect(x0, b - Math.min(h, S) * 0.22, w, S); g.fillRect(x1 - Math.min(w, S) * 0.14, t, S, h);
    g.strokeStyle = sh.m ? "#c9a94e" : "#8fb9c6"; g.lineWidth = Math.max(1, S * 0.04); g.beginPath();
    const u = 0.5 * S; for (let x = x0 + u; x < x1 - 2; x += u) { g.moveTo(x, t); g.lineTo(x, b); } for (let y = t + u; y < b - 2; y += u) { g.moveTo(x0, y); g.lineTo(x1, y); } g.stroke();
    g.strokeStyle = "#fff"; g.lineWidth = S * 0.09; g.beginPath();
    if (w >= h) { g.moveTo(x0 + S * 0.14, t + S * 0.14); g.lineTo(x1 - S * 0.4, t + S * 0.14); } else { g.moveTo(x0 + S * 0.12, t + S * 0.16); g.lineTo(x0 + S * 0.12, b - S * 0.4); } g.stroke();
    if (sh.m === 5) { g.strokeStyle = INK; g.lineWidth = lw * 0.7; const c = (x0 + x1) / 2; g.beginPath(); g.moveTo(c - S * 0.2, t); g.lineTo(c, t + h * 0.4); g.lineTo(c - S * 0.1, t + h * 0.6); g.lineTo(c + S * 0.2, b); g.stroke(); }
  } else if (sh.m === 1) {
    g.fillStyle = "#b9783f"; g.fillRect(x0, t, w, h); g.fillStyle = "#d79a5a"; g.fillRect(x0, t, w, h * 0.34);
    g.strokeStyle = "#8d562a"; g.lineWidth = Math.max(1, S * 0.035); g.beginPath();
    for (let i = 0; i < 3; i++) { const y = t + h * (0.5 + i * 0.17); g.moveTo(x0, y); g.bezierCurveTo(x0 + w * 0.3, y - 3, x0 + w * 0.6, y + 3, x1, y); } g.stroke();
  } else if (sh.m === 2) {
    g.fillStyle = "#6d7d80"; g.fillRect(x0, t, w, h); g.fillStyle = "#87979a";
    for (let i = 0, n = Math.min(900, w * h / (S * S) * 22); i < n; i++) g.fillRect(x0 + rnd(i, k) * w, t + rnd(i, k + 7) * h, S * 0.09, S * 0.06);
    g.fillStyle = "#56676b"; for (let i = 0, n = Math.min(600, w * h / (S * S) * 12); i < n; i++) g.fillRect(x0 + rnd(i, k + 3) * w, t + rnd(i, k + 5) * h, S * 0.08, S * 0.05);
  } else if (sh.m === 3) {
    g.fillStyle = "#a8ecc6"; g.fillRect(x0, t, w, h); g.fillStyle = "#d8fbe6"; g.strokeStyle = "#4fae83"; g.lineWidth = Math.max(1, S * 0.035);
    for (let i = 0, n = w * h / (S * S) * 7 + 4; i < n; i++) { g.beginPath(); g.arc(x0 + rnd(i, k) * w, t + rnd(i, k + 7) * h, S * (0.05 + 0.13 * rnd(i, 2)), 0, 7); g.fill(); g.stroke(); }
  } else if (sh.m === 4) {
    g.fillStyle = "#ffcb3d"; g.fillRect(x0, t, w, h); g.fillStyle = "#e0a31c";
    for (let i = 0, n = w * h / (S * S) * 11; i < n; i++) { g.beginPath(); g.ellipse(x0 + rnd(i, k) * w, t + rnd(i, k + 7) * h, S * (0.05 + 0.07 * rnd(i, 2)), S * 0.05, 0, 0, 7); g.fill(); }
    if (p.length === 4) { g.fillStyle = "#3f9b5b"; g.fillRect(x0, b - h * 0.28, w, h); }
  }
  g.restore(); g.strokeStyle = INK; g.lineWidth = lw; path(g, p, S, H, y0); g.stroke();
  if (sh.m === 5) { g.fillStyle = INK; for (const x of [x0 + S * 0.16, x1 - S * 0.16]) { g.beginPath(); g.arc(x, t + h * 0.5, S * 0.06, 0, 7); g.fill(); } }
  if (sh.m === 3 && h > w) { g.fillStyle = "#a8ecc6"; g.strokeStyle = INK; for (let i = 0; i < 1; i++) { g.beginPath(); g.ellipse(x0 + w / 2, b + S * 0.16, w * 0.35, S * 0.2, 0, 0, 7); g.fill(); g.stroke(); } }
  g.restore();
}

/** One bathroom, 24 units tall plus nothing else, ready to be blitted. */
export function room(k, S, fixed) {
  const c = document.createElement("canvas"), H = Math.round(24 * S), y0 = 24 * k;
  c.width = Math.ceil(12 * S); c.height = H;
  const g = c.getContext("2d"); wall(g, k, S, H); pipes(g, k, S, H);
  const F = FLOORS[k];
  g.globalAlpha = 0.5;
  // Each sign hangs where no fitting covers its sentence.
  const num = String(k + 1), y = H - [0, 3.7, 4.2, 2.8, 5.5, 3, 4.2, 4.2, 2.7, 4.2][k] * S, cc = 0.3 * S;
  if (k) {
    mosaic(g, num, 0.7 * S, y, cc, "#fff");
    let s = 0.115 * S; mosaic(g, F[0], 0.7 * S + mosaicW(num, cc) + 0.5 * S, y + 0.1 * S, s, "#fff");
    g.globalAlpha = 0.92; g.fillStyle = k === 3 ? "#fff" : INK; g.font = `700 ${0.42 * S}px ${getComputedStyle(document.body).fontFamily}`; g.textBaseline = "top";
    const words = F[3].split(" "); let line = "", ly = y + 1.15 * S; const lx = k === 9 ? 7.3 * S : 0.7 * S + mosaicW(num, cc) + 0.5 * S, max = 11.6 * S - lx;
    for (const wd of words) { if (g.measureText(line + wd).width > max) { g.fillText(line, lx, ly); ly += 0.5 * S; line = ""; } line += wd + " "; } g.fillText(line, lx, ly);
  } else { g.globalAlpha = 1; mosaic(g, "THWUP", (12 * S - mosaicW("THWUP", 0.31 * S)) / 2, H - 12.24 * S, 0.31 * S, "#fff6df", 0.1); }
  g.globalAlpha = 1;
  for (const s of fixed) fitting(g, s, S, H, y0, k);
  return c;
}

export function throne(g, S, t) {
  // Origin at the middle of its base, y down.
  g.save(); g.lineJoin = "round"; g.strokeStyle = INK; g.lineWidth = Math.max(1.5, 0.07 * S); g.fillStyle = "#f7fbfc";
  const R = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x * S, y * S, w * S, h * S, r * S); g.fill(); g.stroke(); };
  R(-1.05, -3.3, 2.1, 1.7, 0.2); g.fillStyle = "#ffcb3d"; R(-1.15, -3.55, 2.3, 0.32, 0.12); R(0.5, -2.95, 0.35, 0.14, 0.06);
  g.fillStyle = "#f7fbfc"; g.beginPath(); g.moveTo(-0.95 * S, -1.4 * S); g.quadraticCurveTo(-0.9 * S, -0.5 * S, -0.45 * S, -0.35 * S); g.lineTo(-0.55 * S, 0); g.lineTo(0.55 * S, 0); g.lineTo(0.45 * S, -0.35 * S); g.quadraticCurveTo(0.9 * S, -0.5 * S, 0.95 * S, -1.4 * S); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "#59b7dd"; g.beginPath(); g.ellipse(0, -1.42 * S, 0.9 * S, (0.2 + 0.04 * Math.sin(t * 5)) * S, 0, 0, 7); g.fill(); g.stroke();
  g.strokeStyle = "#ffcb3d"; g.lineWidth = 0.13 * S; g.beginPath(); g.ellipse(0, -1.45 * S, 1.02 * S, 0.28 * S, 0, 0, 7); g.stroke();
  g.restore();
}

/** The hero. x,y: cup foot on screen; a: screen angle of the axis from handle to cup. */
export function plunger(g, S, o) {
  g.save(); g.translate(o.x, o.y); g.rotate(o.a - Math.PI / 2); // now "down" is where the cup points
  const sq = o.squash, w = 0.44 * (1 + sq * 0.55) * S, h = 0.56 * (1 - sq * 0.5) * S, L = 0.98 * S;
  const ln = Math.max(1.5, 0.07 * S), col = o.ghost ? "#e9f6fb" : "#c4392f";
  if (o.ghost) g.globalAlpha = 0.5;
  // handle: leans and wobbles about the top of the cup
  const lean = o.lean, cx = Math.sin(lean * 0.35) * L * 0.55, cy = -h - Math.cos(lean * 0.35) * L * 0.55, ex = Math.sin(lean) * L, ey = -h - Math.cos(lean) * L;
  g.lineCap = "round";
  for (const [lw, c] of [[0.24 * S + ln, INK], [0.24 * S - ln, o.ghost ? "#cfe6ee" : "#e8b062"]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(0, -h * 0.8); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke(); }
  if (!o.ghost) { g.strokeStyle = "#2f8f9d"; g.lineWidth = 0.24 * S - ln; g.lineCap = "butt"; const u = 0.82, bx = 2 * (1 - u) * u * cx + u * u * ex, by = (1 - u) * (1 - u) * -h * 0.8 + 2 * (1 - u) * u * cy + u * u * ey, dx = ex - cx, dy = ey - cy, dl = Math.hypot(dx, dy) || 1; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + dx / dl * 0.13 * S, by + dy / dl * 0.13 * S); g.stroke(); }
  // cup
  g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = ln; g.lineJoin = "round";
  g.beginPath(); g.moveTo(-w, 0); g.bezierCurveTo(-w * 0.98, -h * 0.55, -w * 0.72, -h, 0, -h); g.bezierCurveTo(w * 0.72, -h, w * 0.98, -h * 0.55, w, 0); g.quadraticCurveTo(0, 0.1 * S, -w, 0); g.closePath(); g.fill(); g.stroke();
  if (!o.ghost) {
    g.strokeStyle = "#ea7a66"; g.lineWidth = 0.07 * S; g.beginPath(); g.ellipse(-w * 0.18, -h * 0.38, w * 0.52, h * 0.42, 0, Math.PI * 1.02, Math.PI * 1.38); g.stroke();
    const ey0 = -h * 0.52, r = 0.135 * S * (1 + o.fear * 0.35);
    for (const s of [-1, 1]) {
      const x = s * 0.17 * S;
      if (o.dizzy) { g.strokeStyle = "#fff"; g.lineWidth = 0.06 * S; const d = r * 0.7; g.beginPath(); g.moveTo(x - d, ey0 - d); g.lineTo(x + d, ey0 + d); g.moveTo(x + d, ey0 - d); g.lineTo(x - d, ey0 + d); g.stroke(); continue; }
      if (o.blink) { g.strokeStyle = INK; g.lineWidth = 0.05 * S; g.beginPath(); g.moveTo(x - r, ey0); g.lineTo(x + r, ey0); g.stroke(); continue; }
      g.fillStyle = "#fff"; g.beginPath(); g.ellipse(x, ey0, r, r * (1 - 0.45 * sq), 0, 0, 7); g.fill();
      g.fillStyle = INK; g.beginPath(); g.arc(x + o.lx * r * 0.45, ey0 + o.ly * r * 0.45 * (1 - 0.4 * sq), r * (0.52 - 0.2 * o.fear), 0, 7); g.fill();
    }
    if (o.fear > 0.3) { g.fillStyle = INK; g.beginPath(); g.ellipse(0, -h * 0.18, 0.07 * S, 0.09 * S * o.fear, 0, 0, 7); g.fill(); }
  }
  g.restore();
}
