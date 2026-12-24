// Draws docs/label.ttf, the lettering of the matchbox labels. Every letter is a few strokes that
// get heavier towards the bottom, the way an egg sits. Usage: node tools/font.mjs
import { writeFileSync } from "node:fs";

const TOP = 52, BOTTOM = 88; // half stroke width at cap height and at the baseline
const CAP = 700, IN = 80;
const arc = (cx, cy, rx, ry, a, b) => {
  const n = Math.max(4, Math.ceil(Math.abs(b - a) / 15));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = ((a + ((b - a) * i) / n) * Math.PI) / 180;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });
};
const L = (...p) => { const o = []; for (let i = 0; i + 3 < p.length; i += 2) o.push([[p[i], p[i + 1]], [p[i + 2], p[i + 3]]]); return o; };
// Letters live between x 0 and w, y 0 and 540 plus the stroke.
const H = 545, M = 275;
const G = {
  A: [330, ...L(0, 0, 150, H, 180, H, 330, 0), ...L(55, 165, 275, 165)],
  B: [290, ...L(0, 0, 0, H), arc(120, 410, 145, 135, 90, -90), arc(120, 137, 170, 138, 90, -90), ...L(0, H, 120, H), ...L(0, M, 120, M), ...L(0, 0, 120, 0)],
  C: [290, arc(170, M, 170, 275, 50, 310)],
  D: [310, ...L(0, 0, 0, H), arc(110, M, 200, 272, 90, -90), ...L(0, H, 110, H), ...L(0, 0, 110, 0)],
  E: [250, ...L(250, H, 0, H, 0, 0, 250, 0), ...L(0, M, 200, M)],
  F: [240, ...L(240, H, 0, H, 0, 0), ...L(0, M, 190, M)],
  G: [310, arc(170, M, 170, 275, 50, 270), ...L(170, 0, 310, 0, 310, 240, 190, 240)],
  H: [300, ...L(0, 0, 0, H), ...L(300, 0, 300, H), ...L(0, M, 300, M)],
  I: [0, ...L(0, 0, 0, H)],
  J: [230, ...L(230, H, 230, 130), arc(105, 130, 125, 132, 0, -160)],
  K: [290, ...L(0, 0, 0, H), ...L(270, H, 0, 230), ...L(90, 310, 290, 0)],
  L: [230, ...L(0, H, 0, 0, 230, 0)],
  M: [400, ...L(0, 0, 30, H, 200, 170, 370, H, 400, 0)],
  N: [310, ...L(0, 0, 0, H, 310, 0, 310, H)],
  O: [340, arc(170, M, 170, 275, 0, 360)],
  P: [290, ...L(0, 0, 0, H, 125, H), arc(125, 385, 165, 160, 90, -90), ...L(0, 225, 125, 225)],
  Q: [340, arc(170, M, 170, 275, 0, 360), ...L(210, 130, 350, -40)],
  R: [300, ...L(0, 0, 0, H, 125, H), arc(125, 395, 160, 150, 90, -90), ...L(0, 245, 125, 245, 300, 0)],
  S: [270, arc(140, 405, 135, 140, 35, 255), arc(135, 135, 140, 138, 80, -145)],
  T: [310, ...L(0, H, 310, H), ...L(155, H, 155, 0)],
  U: [300, ...L(0, H, 0, 160), arc(150, 160, 150, 162, 180, 360), ...L(300, 160, 300, H)],
  V: [320, ...L(0, H, 150, 0, 170, 0, 320, H)],
  W: [440, ...L(0, H, 90, 0, 110, 0, 220, 400, 330, 0, 350, 0, 440, H)],
  X: [310, ...L(0, 0, 300, H), ...L(10, H, 310, 0)],
  Y: [310, ...L(0, H, 155, 240, 310, H), ...L(155, 240, 155, 0)],
  Z: [280, ...L(10, H, 270, H, 0, 0, 280, 0)],
  0: [300, arc(150, M, 150, 275, 0, 360)],
  1: [120, ...L(0, 440, 120, H, 120, 0)],
  2: [270, arc(130, 400, 135, 145, 165, -40), ...L(233, 307, 0, 0, 270, 0)],
  3: [260, arc(115, 410, 135, 135, 150, -90), arc(110, 137, 155, 138, 90, -150)],
  4: [300, ...L(210, 0, 210, H, 0, 150, 300, 150)],
  5: [270, ...L(240, H, 30, H, 10, 300), arc(115, 170, 155, 172, 130, -145)],
  6: [290, arc(145, 170, 145, 170, 0, 360), arc(260, 190, 260, 355, 180, 100)],
  7: [270, ...L(0, H, 270, H, 90, 0)],
  8: [280, arc(140, 415, 120, 130, 0, 360), arc(140, 142, 145, 143, 0, 360)],
  9: [290, arc(145, 375, 145, 170, 0, 360), arc(30, 355, 260, 355, 0, -80)],
  " ": [60],
  ".": [0, ...L(0, 0, 0, 1)],
  ",": [20, ...L(20, 0, 0, -90)],
  "!": [0, ...L(0, H, 0, 200), ...L(0, 0, 0, 1)],
  "?": [250, arc(120, 410, 130, 135, 160, -60), ...L(185, 293, 120, 190), ...L(120, 0, 120, 1)],
  "'": [0, ...L(0, H, 0, 450)],
  "\u2019": [0, ...L(0, H, -10, 450)],
  "-": [160, ...L(0, 250, 160, 250)],
  "+": [220, ...L(0, 250, 220, 250), ...L(110, 140, 110, 360)],
  ":": [0, ...L(0, 60, 0, 61), ...L(0, 370, 0, 371)],
  "/": [200, ...L(0, -30, 200, H)],
  "%": [380, ...L(60, 0, 320, H), arc(65, 430, 65, 95, 0, 360), arc(315, 110, 65, 95, 0, 360)],
  "&": [330, arc(140, 430, 95, 115, -40, 220), ...L(60, 360, 330, 0), arc(130, 135, 130, 137, 120, 360)],
};

const half = (y) => { const t = Math.max(0, Math.min(1, y / H)); return BOTTOM + (TOP - BOTTOM) * t; };
/** One stroke becomes one closed outline with round ends. */
function outline(p) {
  const closed = p.length > 4 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 1;
  const dir = p.map((_, i) => {
    const a = p[closed && i === 0 ? p.length - 2 : Math.max(0, i - 1)], b = p[closed && i === p.length - 1 ? 1 : Math.min(p.length - 1, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  });
  const side = (s) => p.map(([x, y], i) => [x - dir[i][1] * half(y) * s, y + dir[i][0] * half(y) * s]);
  if (closed) return [side(-1), side(1).reverse()]; // ring and its hole
  const cap = ([x, y], [dx, dy], s) => Array.from({ length: 5 }, (_, i) => {
    const a = Math.atan2(-dx * s, dy * s) + (s > 0 ? 1 : 1) * ((i + 1) * Math.PI) / 6;
    return [x + Math.cos(a) * half(y), y + Math.sin(a) * half(y)];
  });
  return [[...side(-1), ...cap(p.at(-1), dir.at(-1), 1), ...side(1).reverse(), ...cap(p[0], dir[0], -1)]];
}
const area = (c) => c.reduce((s, [x, y], i) => { const [u, v] = c[(i + 1) % c.length]; return s + x * v - u * y; }, 0);

const glyphs = [{ adv: 400, cs: [] }];
const map = [];
for (const [ch, [w, ...strokes]] of Object.entries(G)) {
  const cs = [];
  for (const s of strokes) {
    const parts = outline(s);
    parts.forEach((c, i) => {
      const want = i === 0 && parts.length === 1 ? -1 : 0; // outer outlines run clockwise
      if (want && area(c) > 0) c.reverse();
      cs.push(c);
    });
    if (parts.length === 2) { // outer clockwise, hole the other way
      const [a, b] = parts;
      const outer = Math.abs(area(a)) > Math.abs(area(b)) ? a : b, inner = outer === a ? b : a;
      if (area(outer) > 0) outer.reverse();
      if (area(inner) < 0) inner.reverse();
    }
  }
  const pad = ch === " " ? 60 : 105;
  const id = glyphs.push({ adv: Math.round(w + pad * 2), cs: cs.map((c) => c.map(([x, y]) => [Math.round(x + pad), Math.round(y + IN)])) }) - 1;
  map.push([ch.codePointAt(0), id]);
  if (/[A-Z]/.test(ch)) map.push([ch.toLowerCase().codePointAt(0), id]);
}
map.sort((a, b) => a[0] - b[0]);

const W = () => { const b = []; const o = { b, u8: (v) => (b.push(v & 255), o), u16: (v) => (b.push((v >> 8) & 255, v & 255), o), u32: (v) => o.u16(v >>> 16).u16(v & 65535), str: (s) => (b.push(...Buffer.from(s, "latin1")), o) }; return o; };
const glyf = W(), loca = [];
let box = [1e4, 1e4, -1e4, -1e4], maxPts = 0, maxCs = 0;
for (const g of glyphs) {
  loca.push(glyf.b.length);
  if (!g.cs.length) { g.x0 = 0; continue; }
  const pts = g.cs.flat(), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  g.x0 = bb[0];
  box = [Math.min(box[0], bb[0]), Math.min(box[1], bb[1]), Math.max(box[2], bb[2]), Math.max(box[3], bb[3])];
  maxPts = Math.max(maxPts, pts.length); maxCs = Math.max(maxCs, g.cs.length);
  glyf.u16(g.cs.length); bb.forEach((v) => glyf.u16(v));
  let end = -1; for (const c of g.cs) glyf.u16((end += c.length));
  glyf.u16(0);
  pts.forEach((_, i) => glyf.u8(i === 0 ? 0x41 : 1));
  for (const k of [0, 1]) { let last = 0; for (const p of pts) { glyf.u16(p[k] - last); last = p[k]; } }
  while (glyf.b.length % 4) glyf.u8(0);
}
loca.push(glyf.b.length);
const n = glyphs.length, advs = glyphs.map((g) => g.adv);
const T = {};
T["OS/2"] = W().u16(4).u16(420).u16(900).u16(5).u16(0);
for (const v of [650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0]) T["OS/2"].u16(v);
for (let i = 0; i < 10; i++) T["OS/2"].u8(0);
T["OS/2"].u32(1).u32(0).u32(0).u32(0).str("NONE").u16(0x20).u16(32).u16(0x2019).u16(800).u16(-200).u16(0).u16(900).u16(250).u32(1).u32(0).u16(500).u16(CAP).u16(0).u16(32).u16(1);
const segs = []; for (const [c, g] of map) { const s = segs.at(-1); if (s && s[1] === c - 1 && s[2] === g - c) s[1] = c; else segs.push([c, c, g - c]); }
segs.push([65535, 65535, 1]);
const sc = segs.length, pow = 2 ** Math.floor(Math.log2(sc));
const cm = W().u16(0).u16(1).u16(3).u16(1).u32(12).u16(4).u16(16 + sc * 8).u16(0).u16(sc * 2).u16(pow * 2).u16(Math.log2(pow)).u16(sc * 2 - pow * 2);
segs.forEach((s) => cm.u16(s[1])); cm.u16(0); segs.forEach((s) => cm.u16(s[0])); segs.forEach((s) => cm.u16(s[2])); segs.forEach(() => cm.u16(0));
T.cmap = cm;
T.glyf = glyf;
T.head = W().u32(65536).u32(65536).u32(0).u32(0x5f0f3cf5).u16(3).u16(1000).u32(0).u32(0).u32(0).u32(0); box.forEach((v) => T.head.u16(v)); T.head.u16(1).u16(8).u16(2).u16(1).u16(0);
T.hhea = W().u32(65536).u16(900).u16(-250).u16(0).u16(Math.max(...advs)).u16(0).u16(0).u16(box[2]).u16(1).u16(0).u16(0).u32(0).u32(0).u16(0).u16(n);
T.hmtx = W(); glyphs.forEach((g) => T.hmtx.u16(g.adv).u16(g.x0));
T.loca = W(); loca.forEach((v) => T.loca.u32(v));
T.maxp = W().u32(65536).u16(n).u16(maxPts).u16(maxCs); [0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0].forEach((v) => T.maxp.u16(v));
const names = [[0, "Drawn for this game by AI agents (Claude). AGPL-3.0-only."], [1, "Bottom Heavy"], [2, "Regular"], [4, "Bottom Heavy"], [6, "BottomHeavy"]];
T.name = W().u16(0).u16(names.length).u16(6 + names.length * 12);
let at = 0; for (const [id, s] of names) { T.name.u16(3).u16(1).u16(0x409).u16(id).u16(s.length * 2).u16(at); at += s.length * 2; }
for (const [, s] of names) for (const c of s) T.name.u16(c.charCodeAt(0));
T.post = W().u32(0x30000).u32(0).u16(-50).u16(50).u32(0).u32(0).u32(0).u32(0).u32(0);
const tags = Object.keys(T).sort(), p2 = 2 ** Math.floor(Math.log2(tags.length));
const file = W().u32(65536).u16(tags.length).u16(p2 * 16).u16(Math.log2(p2)).u16(tags.length * 16 - p2 * 16);
const sum = (b) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + ((b[i] << 24) | ((b[i + 1] || 0) << 16) | ((b[i + 2] || 0) << 8) | (b[i + 3] || 0))) >>> 0; return s; };
let off = 12 + tags.length * 16, headAt = 0;
for (const t of tags) { const b = T[t].b; if (t === "head") headAt = off; file.str(t.padEnd(4)).u32(sum(b)).u32(off).u32(b.length); off += (b.length + 3) & ~3; }
for (const t of tags) { file.b.push(...T[t].b); while (file.b.length % 4) file.u8(0); }
const adj = (0xb1b0afba - sum(file.b)) >>> 0;
file.b.splice(headAt + 8, 4, adj >>> 24, (adj >> 16) & 255, (adj >> 8) & 255, adj & 255);
writeFileSync(new URL("../docs/label.ttf", import.meta.url), Buffer.from(file.b));
console.log(n, "glyphs", file.b.length, "bytes");
