// The garden: sky, far things, ground, water, the haul itself.
import { INK, part, ell, poly, line, curve, beetle, egg, creature } from "./creatures.js";
import { KINDS } from "./words.js";

// sky, sky ray, far shapes, near shapes, ground top, soil, soil marks
const INKS = [
  ["#9FE3D0", "#B2EBDB", "#7FD0BA", "#58B99B", "#2F9E6E", "#1D6A58", "#2A8068"],
  ["#A5CDF7", "#B9D9FA", "#86B6EC", "#6296DB", "#5B8E4E", "#33479B", "#4459B0"],
  ["#FFC49A", "#FFD2AF", "#F4A67B", "#DF8465", "#E8D9D0", "#8E3F5C", "#A5506B"],
  ["#FFC9DD", "#FFD9E7", "#F7A5C5", "#EC83AD", "#FFF6FA", "#B9693C", "#CE8250"],
  ["#C6B2F4", "#D4C4F8", "#A98FE4", "#8D70D3", "#6E9C4B", "#46358A", "#5A48A0"],
  ["#FFD55A", "#FFDF7E", "#F5BB35", "#E09B2C", "#7FA6B3", "#31566F", "#426B85"],
].map((l) => l.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))));
const MAT = ["", "#E8D9D0", "#FFF6FA", "#F2483F", "#8FB4C1", "#1F6B4F"];
/** The picture on a sign: hop, brake, or keep running. */
export function signIcon(g, kind, t) {
  if (kind === 2) { const j = Math.abs(Math.sin(t * 4)) * 0.14; part(g, curve(`M-.5 .45Q0 ${-0.75 - j} .42 .2`), null, 0.17); part(g, line(0.1, 0.1, 0.45, 0.28, 0.55, -0.12), null, 0.17); }
  else if (kind === 3) { const j = Math.abs(Math.sin(t * 3)) * 0.1; part(g, line(0.5, -0.16, -0.42 - j, -0.16), null, 0.17); part(g, line(-0.1 - j, -0.5, -0.46 - j, -0.16, -0.1 - j, 0.18), null, 0.17); for (const d of [-0.5, -0.05, 0.4]) part(g, line(d, 0.5, d + 0.2, 0.5), null, 0.15); }
  else { const j = ((t * 2) % 1) * 0.14; for (const d of [-0.42, 0.06]) part(g, line(d + j, -0.42, d + 0.36 + j, 0, d + j, 0.42), null, 0.17); }
}
export const SIGN_INK = ["#FFC73A", "#F2616A", "#7ED0F2"];
const hash = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
export const css = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d", { alpha: false });
    this.ink = INKS[0].map((c) => [...c]);
    this.cam = { x: 0, y: 0, s: 30 };
    this.bits = [];
    this.words = [];
    this.shake = 0;
    this.calm = false;
    this.land = null;
    this.ropeSag = 0;
    this.size();
  }
  size() {
    const r = this.canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height); this.d = d;
    this.canvas.width = Math.round(this.w * d); this.canvas.height = Math.round(this.h * d);
  }
  X(x) { return (x - this.cam.x) * this.cam.s; }
  Y(y) { return (this.cam.y - y) * this.cam.s; }
  ground(x) { const l = this.land; if (!l) return 0; const s = Math.max(0, x * 4), i = Math.min(l.h.length - 2, s | 0), f = Math.min(1, s - i); return l.h[i] * (1 - f) + l.h[i + 1] * f; }
  cell(x) { return Math.max(0, Math.min(this.land.h.length - 1, (x * 4) | 0)); }
  region(x) { return this.land ? this.land.region[this.cell(x)] : 0; }

  tint(region, k) { const to = INKS[region]; for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) this.ink[i][j] += (to[i][j] - this.ink[i][j]) * k; }
  bump(p) { if (!this.calm) this.shake = Math.min(1, Math.max(this.shake, p)); }

  puff(x, y, n, o = {}) {
    if (this.calm) n = Math.ceil(n / 3);
    for (let i = 0; i < n && this.bits.length < 170; i++) {
      const a = Math.random() * Math.PI * 2, v = (o.v || 3) * (0.3 + Math.random());
      this.bits.push({ x, y, vx: Math.cos(a) * v + (o.vx || 0), vy: Math.abs(Math.sin(a)) * v + (o.vy || 0), r: (o.r || 0.15) * (0.5 + Math.random()), life: 1, fade: o.fade || 1.8, g: o.g ?? 12, c: Array.isArray(o.c) ? o.c[i % o.c.length] : o.c || "#fff", kind: o.kind || 0, a, w: (Math.random() - 0.5) * 14 });
    }
  }

  begin(dt, t) {
    const g = this.g;
    g.setTransform(this.d, 0, 0, this.d, 0, 0);
    const { w, h } = this;
    g.fillStyle = css(this.ink[0]); g.fillRect(0, 0, w, h);
    // the sunburst of an old matchbox
    const cx = w * 0.68, cy = h * 0.5, turn = this.calm ? 0 : t * 0.015, far = Math.hypot(w, h);
    g.fillStyle = css(this.ink[1]); g.beginPath();
    for (let i = 0; i < 14; i++) { const a = turn + (i / 14) * Math.PI * 2; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far); g.lineTo(cx + Math.cos(a + 0.22) * far, cy + Math.sin(a + 0.22) * far); }
    g.fill();
    if (this.shake > 0.01) { const k = this.shake * 9; g.translate(Math.sin(t * 91) * k, Math.cos(t * 77) * k); this.shake *= Math.exp(-dt * 9); }
  }

  backdrop() {
    const { cam } = this;
    for (const [par, gap, size, tone, lift] of [[0.12, 9, 6, 2, 3.4], [0.32, 8, 4.6, 3, 1.4]]) {
      const left = cam.x * par, span = this.w / cam.s;
      const base = this.h * 0.62 - lift * cam.s * 0.5 + (cam.y - cam.base) * par * cam.s * 0.4;
      this.g.fillStyle = css(this.ink[tone]);
      for (let i = Math.floor(left / gap) - 1; i <= (left + span) / gap + 1; i++) {
        const bx = i * gap + hash(i + par) * 4, sx = (bx - left) * cam.s;
        const at = Math.max(0, (bx - span / 2) / par);
        this.thing(this.region(at + cam.x * 0 ), sx, base, size * (0.75 + hash(i * 3.1) * 0.6) * cam.s * 0.5, i, tone);
      }
      this.g.fillStyle = css(this.ink[tone]);
      this.g.fillRect(-20, base, this.w + 40, this.h);
    }
  }
  thing(region, x, y, s, i, tone) {
    const g = this.g, light = css(this.ink[tone === 3 ? 2 : 1]);
    g.save(); g.translate(x, y + 2); g.scale(s, s);
    const f = (p) => g.fill(p), cut = (p, w = 0.05) => { g.strokeStyle = light; g.lineWidth = w; g.stroke(p); };
    switch (region) {
      case 0: f(ell(0, -0.6, 1, 0.8)); f(ell(-0.6, -0.4, 0.7, 0.6)); f(ell(0.65, -0.4, 0.7, 0.6)); cut(curve("M0 0Q-.1 -.7 0 -1.2M-.1 -.5Q-.5 -.7 -.7 -.6M.0 -.6Q.4 -.9 .6 -.7")); break;
      case 1: f(poly(-0.7, 0, -0.8, -1.3, 0.6, -1.3, 0.7, 0)); f(poly(0.6, -0.5, 1.5, -1.6, 1.65, -1.45, 0.65, -0.1)); f(ell(1.6, -1.6, 0.3, 0.14, -0.8)); cut(curve("M-.8 -1.2C-1.7 -1.2 -1.5 -.2 -.75 -.3"), 0.14); break;
      case 2: f(poly(-0.6, 0, -0.85, -1.3, 0.85, -1.3, 0.6, 0)); f(poly(-1, -1.3, -1, -1.65, 1, -1.65, 1, -1.3)); if (i % 2) { f(ell(0, -2.2, 0.35, 0.7)); f(ell(-0.4, -2, 0.25, 0.55, -0.6)); f(ell(0.4, -2, 0.25, 0.55, 0.6)); } cut(line(-0.8, -1.25, 0.8, -1.25)); break;
      case 3: g.rotate((i % 3) * 0.3 - 0.3); f(poly(-0.6, -1.2, 0.6, -1.2, 0, 0.6)); f(ell(0, -1.5, 0.75, 0.65)); f(ell(-0.4, -1.1, 0.25, 0.4)); f(ell(0.35, -1.1, 0.2, 0.3)); cut(line(-0.4, -0.8, 0.2, -0.1)); cut(line(0.4, -0.8, -0.2, -0.1)); break;
      case 4: f(poly(-0.2, 0, -0.15, -1.5, 0.15, -1.5, 0.25, 0)); f(curve("M-1 -1.3C-1 -2.4 1 -2.4 1 -1.3Q0 -1.55 -1 -1.3Z")); g.fillStyle = light; f(ell(-0.4, -1.75, 0.15, 0.11)); f(ell(0.2, -1.95, 0.19, 0.13)); f(ell(0.6, -1.6, 0.12, 0.09)); break;
      default: f(poly(-1.1, 0, -1.1, -1.6, 0, -2.4, 1.1, -1.6, 1.1, 0)); cut(line(-0.55, 0, -0.55, -1.9)); cut(line(0, 0, 0, -2.3)); cut(line(0.55, 0, 0.55, -1.9)); g.fillStyle = light; f(poly(-0.3, -0.9, 0.3, -0.9, 0.3, -1.4, -0.3, -1.4));
    }
    g.restore();
  }

  terrain(t) {
    const { g, cam, land } = this, S = cam.s, x0 = Math.max(0, cam.x - 1), x1 = cam.x + this.w / S + 1;
    const a = this.cell(x0), b = this.cell(x1);
    const p = new Path2D(); p.moveTo(this.X(a / 4) - 60, this.h + 40); p.lineTo(this.X(a / 4) - 60, this.Y(land.h[a]));
    for (let i = a; i <= b; i++) p.lineTo(this.X(i / 4), this.Y(land.h[i]));
    p.lineTo(this.X(b / 4) + 60, this.Y(land.h[b])); p.lineTo(this.X(b / 4) + 60, this.h + 40); p.closePath();
    // water sits behind the front edge of the ground
    for (let i = a; i < b; i++) if (land.water[i + 1] > -1e5 && land.water[i + 1] > land.h[i]) {
      let j = i; while (j < b && land.water[j + 1] > land.h[j + 1]) j++;
      const top = this.Y(land.water[i + 1]);
      const q = new Path2D(); q.moveTo(this.X(i / 4), this.h);
      for (let k = i; k <= j + 1; k++) q.lineTo(this.X(k / 4), top + Math.sin(k * 0.9 + t * 3) * S * 0.05);
      q.lineTo(this.X((j + 1) / 4), this.h); g.fillStyle = "rgba(59,102,217,.62)"; g.fill(q);
      i = j + 1;
    }
    g.fillStyle = css(this.ink[5]); g.fill(p);
    g.save(); g.clip(p);
    // things people lost in the garden
    g.fillStyle = g.strokeStyle = css(this.ink[6]); g.lineWidth = S * 0.12;
    for (let i = Math.floor(x0 / 3); i <= x1 / 3; i++) {
      const hx = i * 3 + hash(i) * 2, y = this.ground(hx) - 1.8 - hash(i + 9) * 7, k = (hash(i * 7.7) * 6) | 0, z = S * (0.3 + hash(i * 2.2) * 0.35);
      g.save(); g.translate(this.X(hx), this.Y(y)); g.rotate(hash(i * 5) * 6);
      if (k === 0) { g.stroke(ell(0, 0, z, z)); g.fill(ell(-z * 0.3, 0, z * 0.14, z * 0.14)); g.fill(ell(z * 0.3, 0, z * 0.14, z * 0.14)); }
      else if (k === 1) { g.stroke(curve(`M${-z} 0Q${-z * 0.5} ${-z} 0 0T${z} 0T${z * 2} 0`)); }
      else if (k === 2) { g.fill(poly(-z, z * 0.6, 0, -z * 0.7, z, z * 0.5)); }
      else if (k === 3) { g.stroke(line(-z, 0, z, 0)); g.stroke(line(-z, -z * 0.3, -z, z * 0.3)); g.stroke(ell(z * 1.3, 0, z * 0.35, z * 0.35)); }
      else g.fill(ell(0, 0, z * 0.6, z * 0.4));
      g.restore();
    }
    g.restore();
    // the surface, one ribbon per material
    for (let i = a; i < b; ) {
      const m = land.mat[i + 1]; let j = i; while (j < b && land.mat[j + 1] === m) j++;
      const q = new Path2D(); for (let k = i; k <= j; k++) q.lineTo(this.X(k / 4), this.Y(land.h[k]) + S * 0.13);
      const reg = land.region[i + 1];
      const top = m === 0 ? css(reg === 5 || reg === 2 || reg === 3 ? INKS[0][4] : INKS[reg][4]) : MAT[m];
      g.lineJoin = "round"; g.lineCap = "butt";
      g.lineWidth = S * 0.42; g.strokeStyle = INK; g.stroke(q); g.lineWidth = S * 0.27; g.strokeStyle = top; g.stroke(q);
      for (let k = i + 1; k < j; k++) {
        const v = hash(k * 1.7), sx = this.X(k / 4), sy = this.Y(land.h[k]);
        if (m === 0 && v < 0.3) { g.lineWidth = S * 0.09; g.strokeStyle = INK; g.lineCap = "round"; const s = S * (0.2 + v * 0.9), sway = Math.sin(t * 2 + k) * s * 0.15; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx - s * 0.3 + sway, sy - s); g.moveTo(sx + 1, sy); g.lineTo(sx + s * 0.35 + sway, sy - s * 0.8); g.stroke(); }
        else if (m === 1 && k % 9 === 0) { g.lineWidth = S * 0.07; g.strokeStyle = INK; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + S * 0.12, sy + S * 0.3); g.stroke(); }
        else if (m === 2 && v < 0.35) { g.fillStyle = ["#F2483F", "#4F8DF0", "#FFC73A", "#2F9E6E"][k % 4]; g.save(); g.translate(sx, sy + S * 0.12); g.rotate(v * 20); g.fillRect(-S * 0.12, -S * 0.035, S * 0.24, S * 0.07); g.restore(); }
        else if (m === 3 && k % 2 === 0) { g.fillStyle = "#fff"; g.fill(ell(sx, sy + S * 0.12, S * 0.1, S * 0.08)); }
        else if (m === 5 && k % 2 === 0) this.thistle(sx, sy, S * (0.75 + v * 0.35), k);
        else if (m === 4 && k % 3 === 0) { g.fillStyle = INK; g.fill(ell(sx, sy + S * 0.13, S * 0.045, S * 0.045)); }
      }
      i = Math.max(j, i + 1);
    }
  }

  thistle(x, y, s, k) {
    const g = this.g; g.save(); g.translate(x, y + s * 0.1); g.scale(s, s); g.rotate((hash(k) - 0.5) * 0.4); g.lineCap = g.lineJoin = "round";
    part(g, poly(-0.12, 0, -0.42, -0.35, -0.14, -0.3, -0.34, -0.72, -0.03, -0.55, 0, -0.85, 0.05, -0.55, 0.36, -0.7, 0.15, -0.3, 0.42, -0.33, 0.12, 0), "#58B99B", 0.09, 0.03);
    part(g, curve("M-.2 -.85L-.24 -1.2L-.1 -1.05L0 -1.26L.1 -1.05L.24 -1.2L.2 -.85Q0 -.7 -.2 -.85Z"), "#C76BE0", 0.09, 0.03);
    g.restore();
  }
  /** Lolly sticks: hop, dig in, or let it run. */
  sign(c, t) {
    const at = c.kind === 2 ? c.x - 1.2 : c.x - 5, x = this.X(at); if (x < -60 || x > this.w + 60) return;
    const g = this.g, S = this.cam.s; g.save(); g.translate(x, this.Y(this.ground(at))); g.scale(S, S); g.lineCap = g.lineJoin = "round";
    part(g, poly(-0.13, 0.1, -0.13, -2.4, 0.13, -2.4, 0.13, 0.1), "#E9A24C", 0.09, 0.03);
    part(g, curve("M-.85 -2.1L-.85 -3.2Q-.85 -3.9 0 -3.9T.85 -3.2L.85 -2.1Z"), SIGN_INK[c.kind - 2], 0.12, 0.07);
    g.translate(0, -2.95);
    signIcon(g, c.kind, t);
    g.restore();
  }

  /** Words that jump out of what just happened. */
  shout(text, x, y, c = "#FFF1C2", big = 1) { this.words.push({ text, x, y, c, big, life: 1 }); if (this.words.length > 8) this.words.shift(); }
  shouts(dt) {
    const g = this.g; g.textAlign = "center"; g.lineJoin = "round";
    for (const q of this.words) {
      q.life -= dt / 1.1; if (q.life <= 0) continue;
      const z = Math.max(20, this.cam.s * 0.85) * q.big * (1 + Math.max(0, q.life - 0.85) * 2.5), up = (1 - q.life) * 1.5;
      g.globalAlpha = Math.min(1, q.life * 4); g.font = `${z}px Label, sans-serif`; g.lineWidth = z * 0.28; g.strokeStyle = INK; g.fillStyle = q.c;
      const half = g.measureText(q.text).width / 2 + 8, x = Math.max(half, Math.min(this.w - half, this.X(q.x))), y = Math.max(96, this.Y(q.y + up));
      g.strokeText(q.text, x, y); g.fillText(q.text, x, y);
    }
    g.globalAlpha = 1; this.words = this.words.filter((q) => q.life > 0);
  }
  /** What is left of the shell, as a ring around the egg. */
  shell(v, a) {
    const g = this.g, S = this.cam.s, r = (v.shape.r * Math.max(1, v.shape.long) + 0.42) * S, x = this.X(v.ex), y = this.Y(v.ey), k = v.hp / 100;
    g.globalAlpha = a; g.lineCap = "round";
    g.strokeStyle = INK; g.lineWidth = S * 0.3; g.beginPath(); g.arc(x, y, r, -Math.PI * 0.95, -Math.PI * 0.05); g.stroke();
    g.strokeStyle = k > 0.6 ? "#FFF1C2" : k > 0.3 ? "#FFC73A" : "#F2483F"; g.lineWidth = S * 0.16; g.beginPath(); g.arc(x, y, r, -Math.PI * 0.95, -Math.PI * (0.95 - 0.9 * Math.max(0.02, k))); g.stroke();
    g.globalAlpha = 1;
  }
  /** Closes in on the beetle as he lands; gold means now. */
  beat(v) {
    if (v.landing <= 0 || v.landing > 0.45) return;
    const g = this.g, S = this.cam.s, now = v.landing < 0.2, r = S * (0.62 + v.landing * 3.2);
    g.save(); g.translate(this.X(v.bx), this.Y(this.ground(v.bx))); g.scale(1, 0.34); g.lineWidth = S * (now ? 0.24 : 0.14); g.strokeStyle = now ? "#FFC73A" : "rgba(255,255,255,.8)"; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); g.restore();
  }

  crumbs(list, t) {
    const g = this.g, S = this.cam.s;
    for (const c of list) {
      if (c.taken) continue;
      if (c.kind > 1) { this.sign(c, t); continue; }
      const x = this.X(c.x); if (x < -40 || x > this.w + 40) continue;
      const y = this.Y(c.y) + Math.sin(t * 3 + c.x) * S * 0.08;
      g.save(); g.translate(x, y); g.scale(S, S); g.rotate(Math.sin(t * 2 + c.x) * 0.3);
      if (c.kind === 1) { part(g, curve("M-.6 -.2L.6 -.2Q.8 0 .6 .2L-.6 .2Q-.8 0 -.6 -.2Z"), "#FFD3C9", 0.09, 0.05); part(g, poly(-0.22, -0.2, 0.22, -0.2, 0.22, 0.2, -0.22, 0.2), "#fff", 0.06, 0); }
      else part(g, poly(-0.24, 0.1, -0.12, -0.2, 0.14, -0.22, 0.26, 0.04, 0.06, 0.24), "#FFC73A", 0.08, 0.05);
      g.restore();
    }
  }

  home(x, t, folk, cheer) {
    const g = this.g, S = this.cam.s, sx = this.X(x); if (sx > this.w + 260 || sx < -400) return;
    g.save(); g.translate(this.X(x + 6.2), this.Y(this.ground(x + 1))); g.scale(S, S);
    // a flowerpot, upside down, with a door
    part(g, poly(-2.4, 0, -1.7, -3.5, 1.7, -3.5, 2.4, 0), "#E8734F", 0.13, 0.1);
    part(g, poly(-2.75, 0, -2.6, -1, 2.6, -1, 2.75, 0), "#F2906B", 0.13, 0.1);
    part(g, curve("M-.75 0L-.75 -1.3Q0 -2.3 .75 -1.3L.75 0Z"), "#4B3AA0", 0.12, 0.05);
    part(g, ell(0.42, -0.75, 0.09, 0.09), "#FFC73A", 0.05, 0);
    part(g, ell(-1.25, -2.4, 0.38, 0.38), "#FFE27A", 0.1, 0.03); part(g, line(-1.25, -2.78, -1.25, -2.02), null, 0.07);
    part(g, poly(0.7, -3.5, 0.75, -4.3, 1.25, -4.3, 1.25, -3.5), "#9FB8C2", 0.12, 0.06);
    g.restore();
    g.save(); g.translate(sx, this.Y(this.ground(x)) + S * 0.05); g.scale(S, S);
    part(g, poly(-1.1, 0, -0.9, -0.24, 2.9, -0.24, 3.1, 0), "#F2616A", 0.1, 0.05);
    for (let i = 0; i < 9; i++) part(g, line(-0.75 + i * 0.43, -0.24, -0.8 + i * 0.44, 0), null, 0.05);
    g.restore();
    folk.forEach((k, i) => { const fx = x + 3.4 + ((i * 1.13) % 7.5), hop = cheer ? Math.abs(Math.sin(t * 7 + i * 1.9)) * 0.7 : 0; creature(g, KINDS[k], this.X(fx), this.Y(this.ground(fx) + hop) + S * 0.1, S * 1.1, t + i * 0.7, { face: -1 }); });
  }

  rope(v) {
    const g = this.g, S = this.cam.s, lv = v.kit[0];
    const x0 = this.X(v.bx - 0.45), y0 = this.Y(v.by + 0.15), x1 = this.X(v.hx), y1 = this.Y(v.hy);
    const d = Math.hypot(v.bx - v.hx, v.by - v.hy), slack = Math.max(0, v.rope - d);
    this.ropeSag += (slack * 0.75 - this.ropeSag) * 0.25;
    const my = (y0 + y1) / 2 + this.ropeSag * S, low = this.Y(this.ground((v.bx + v.hx) / 2)) + 2;
    const over = Math.max(0, d - v.rope), thin = 1 / (1 + over * 0.6), hum = v.tension > 40 ? Math.sin(performance.now() * 0.09) * Math.min(3, v.tension * 0.02) : 0;
    const p = new Path2D(); p.moveTo(x0, y0); p.quadraticCurveTo((x0 + x1) / 2, Math.min(my, low + S * 0.3) + hum, x1, y1);
    g.lineCap = "round"; g.lineWidth = S * 0.2 * thin; g.strokeStyle = INK; g.stroke(p);
    g.lineWidth = S * 0.1 * thin; g.strokeStyle = ["#FFF1C2", "#F2616A", "#7ED0F2", "#FFC73A"][lv]; g.stroke(p);
  }

  load(v, kind, t) {
    const g = this.g, S = this.cam.s, [, ride, pad, , help] = v.kit, e = { ...v.shape, pad, wool: v.wool };
    if (help >= 2) {
      const bx = this.X(v.ex - v.evx * 0.05) + Math.sin(t * 1.4) * S * 0.2, by = this.Y(v.ey + e.r + 3.1);
      part(g, line(this.X(v.ex), this.Y(v.ey + e.r * 0.7), bx, by + S * 0.9), null, S * 0.06);
      g.save(); g.translate(bx, by); g.scale(S, S); part(g, curve("M0 .95C-.95 .4 -1 -1 0 -1C1 -1 .95 .4 0 .95Z"), "#F2616A", 0.1, 0.07); g.fillStyle = "rgba(255,255,255,.5)"; g.fill(ell(-0.35, -0.45, 0.14, 0.26, 0.4)); g.restore();
    }
    g.save(); g.translate(this.X(v.ex), this.Y(v.ey)); g.scale(S, S);
    if (v.tell > 0) g.translate(Math.sin(t * 90) * 0.07 * v.tell, 0);
    g.rotate(-v.ea);
    const { footX: fx, footY: fy, footR: fr } = v;
    if (ride === 1) part(g, curve(`M${-fx * 1.25} ${-fy - 0.25}Q${-fx} ${-fy + fr} 0 ${-fy + fr}L${fx * 0.9} ${-fy + fr}Q${fx * 1.15} ${-fy + fr} ${fx * 1.35} ${-fy - 0.35}L${fx * 1.9} ${-fy - 0.55}`), null, 0.3);
    if (ride === 1) part(g, curve(`M${-fx * 1.25} ${-fy - 0.25}Q${-fx} ${-fy + fr} 0 ${-fy + fr}L${fx * 0.9} ${-fy + fr}Q${fx * 1.15} ${-fy + fr} ${fx * 1.35} ${-fy - 0.35}L${fx * 1.9} ${-fy - 0.55}`), null, 0.0);
    egg(g, e, kind, v.hp, t);
    if (ride >= 2) {
      part(g, poly(-fx * 1.2, -fy - 0.42, fx * 1.2, -fy - 0.42, fx * 1.1, -fy - 0.2, -fx * 1.1, -fy - 0.2), "#E9A24C", 0.09, 0.04);
      for (const d of [-1, 1]) {
        const sag = ride === 3 && v.eggGround ? Math.sin(t * 25) * 0.03 * Math.min(1, Math.abs(v.evx) / 5) : 0;
        if (ride === 3) part(g, line(d * fx, -fy - 0.4, d * fx - 0.14, -fy - 0.25, d * fx + 0.14, -fy - 0.12, d * fx - 0.12, -fy), null, 0.07);
        g.save(); g.translate(d * fx, -fy + sag); g.rotate((v.ex / fr) + v.ea);
        part(g, ell(0, 0, fr, fr), ride === 3 ? "#4F8DF0" : "#F2616A", 0.09, 0.04); part(g, ell(0, 0, fr * 0.68, fr * 0.68), null, 0.05);
        g.fillStyle = INK; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.fill(ell(a * fr * 0.24, b * fr * 0.24, fr * 0.11, fr * 0.11));
        g.restore();
      }
    }
    // the knot
    if (ride === 0) part(g, line(-e.r * 0.2, -e.r * 1.02, e.r * 0.05, e.r * 1.02), null, 0.1);
    g.restore();
    if (v.moth > 0) for (const d of [-1, 1]) { g.save(); g.translate(this.X(v.ex) + d * S * 0.5 * e.r, this.Y(v.ey + e.r + 0.8)); g.scale(S, S); const q = Math.sin(t * 55) * 0.5; for (const f of [-1, 1]) { g.save(); g.rotate(f * (0.5 + q)); part(g, ell(f * 0.5, -0.1, 0.5, 0.26), "#C9A48C", 0.07); g.restore(); } part(g, ell(0, 0, 0.17, 0.35), "#8A5B52", 0.07); g.fillStyle = "#fff"; g.fill(ell(0.05, -0.18, 0.07, 0.07)); g.restore(); }
  }

  mower(x, t) {
    const sx = this.X(x); if (sx < -this.cam.s * 12) return;
    const g = this.g, S = this.cam.s, y = this.Y(this.ground(Math.max(0, x))), j = Math.sin(t * 80) * 2;
    g.save(); g.translate(sx, y + j); g.scale(S, S);
    part(g, line(-3, -5, -11, -14), null, 0.6);
    part(g, curve("M-9 -1.2L-9 -4.8Q-6 -8 -1.4 -7Q.4 -5 .4 -2.2L-.6 -2.2Z"), "#F2483F", 0.2, 0.15);
    part(g, poly(-6.5, -7.3, -6.3, -9.6, -3.4, -9.6, -3.2, -7.3), "#D8D4E8", 0.2, 0.12);
    part(g, ell(-7.4, -1.8, 1.8, 1.8), "#4B3AA0", 0.2, 0.1); part(g, ell(-7.4, -1.8, 0.6, 0.6), "#FFC73A", 0.14, 0.05);
    g.translate(-1.4, -2); g.rotate(t * 14);
    for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); part(g, curve("M0 0Q1 .2 1.9 -.5L1.9 -.1Q1 .7 0 .3Z"), "#D8D4E8", 0.12, 0.04); }
    g.restore();
    if (!this.calm && Math.random() < 0.6) this.puff(x, this.ground(Math.max(0, x)) + 0.5, 1, { v: 6, vy: 5, c: ["#2F9E6E", "#7FCB6B"], r: 0.2, kind: 1 });
  }

  particles(dt) {
    const g = this.g, S = this.cam.s;
    for (const b of this.bits) {
      b.life -= dt * b.fade; b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
      if (b.g > 4 && b.y < this.ground(b.x) && b.vy < 0) { b.y = this.ground(b.x); b.vy *= -0.35; b.vx *= 0.6; b.w *= 0.5; }
      if (b.life <= 0) continue;
      const r = b.r * S * (b.kind === 1 ? 1 : Math.min(1, b.life * 1.6));
      g.save(); g.translate(this.X(b.x), this.Y(b.y));
      if (b.kind === 1) { g.rotate(b.a); g.globalAlpha = Math.min(1, b.life * 3); g.fillStyle = b.c; g.strokeStyle = INK; g.lineWidth = 1.5; const p = poly(-r, r * 0.6, -r * 0.3, -r, r, -r * 0.2, r * 0.4, r * 0.8); g.fill(p); g.stroke(p); }
      else { g.fillStyle = b.c; g.fill(ell(0, 0, r, r)); }
      g.restore();
    }
    this.bits = this.bits.filter((b) => b.life > 0);
  }
  beetle(v, t, coat, cap) {
    const [, , , legs, help] = v.kit;
    const s = this.cam.s * 0.62;
    if (help >= 3 && v.cousin) beetle(this.g, this.X(v.ex - v.shape.r * v.shape.long - 0.75), this.Y(this.ground(v.ex - v.shape.r - 0.8) + 0.5), s * 0.85, t, { slope: -Math.atan(v.slope), legs: v.ex, speed: 4, pull: 0.8, coat: "#C24B8A", cap: "#7ED0F2" });
    beetle(this.g, this.X(v.bx), this.Y(v.by), s, t, { slope: v.ground ? -Math.atan(v.slope) : 0, legs: v.bx, speed: v.bvx, grit: v.grit, flat: v.flat, air: !v.ground, dig: v.dig, face: v.face, boots: legs >= 1, wings: legs >= 2, pull: Math.min(1, v.tension / 60), coat, cap });
  }
  wind(v, t) {
    if (v.wind < 0.4) return;
    const loud = v.wind > 0.8;
    const g = this.g; g.strokeStyle = loud ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.6)"; g.lineCap = "round"; g.lineWidth = loud ? 5 : 2.5;
    for (let i = 0; i < (loud ? 13 : 6); i++) { const q = ((hash(i) * 3 + t * (loud ? 1.5 : 0.5) * (1 + hash(i * 3))) % 1 + 1) % 1, y = this.h * (0.12 + i * 0.07); g.beginPath(); g.moveTo(q * this.w * 1.3 - 60, y); g.quadraticCurveTo(q * this.w * 1.3 - 30, y - 8, q * this.w * 1.3 + 30 * Math.abs(v.wind), y); g.stroke(); }
  }
}
