// Draws everything. World units come from the rules; y goes up there and down here.
import { ghost, COLOURS, POINTS, ROUND } from "./ghosts.js";

const HULL = [[-5.1, 5.8], [-4.3, 1.3], [-3, 0], [3, 0], [4.3, 1.3], [5.1, 5.8]];
const WATER = 1, DROP = 10.8, ROPE = 12.7;
const PLUM = "#43173d", INSIDE = "#7a3a6d";
const still = { mood: 0, shut: false, glance: 0, sing: false };

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext("2d");
    this.motion = true;
    this.clear();
    this.resize();
  }
  clear() {
    this.soft = new Map();
    this.bits = [];
    this.words = [];
    this.swimmers = [];
    this.sail = 0;
    this.scare = 0;
    this.fresh = 0;
    this.walk = 0;
    this.lastHold = 0;
    this.danger = [0, 0]; // seconds of alarm left on each rim
    this.jump = 0;
    this.jumpSide = 1;
    this.gasp = 0;
    this.teach = false;
  }
  leap(side) { this.jump = 1; this.jumpSide = side; }
  say(at, text) {
    const far = this.w / 2 / this.u - 2.1;
    this.words.push({ x: Math.max(-far, Math.min(far, at)), y: 2.6, text, under: "", size: 0.85, life: 1.5, colour: "#ffb9b0" });
  }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2);
    this.w = w; this.h = h;
    this.canvas.width = Math.round(w * d);
    this.canvas.height = Math.round(h * d);
    this.c.setTransform(d, 0, 0, d, 0, 0);
    const flat = h < 440, below = flat ? 104 : 148, above = 56;
    this.flat = flat;
    this.u = Math.max(8, Math.min(w / 13.6, (h - below - above) / 14.1));
    this.cx = w / 2;
    this.wy = h - below;
  }
  X(x) { return this.cx + x * this.u; }
  Y(y) { return this.wy - (y - WATER) * this.u; }
  worldX(px) { return (px - this.cx) / this.u; }

  body(id) {
    let s = this.soft.get(id);
    if (!s) this.soft.set(id, s = { shape: new Float32Array(ROUND), squash: 0, v: 0, blink: Math.random() * 300, seen: 0 });
    return s;
  }
  poke(x, y, amount) { // jelly for whoever is close to a point
    this.near = { x, y, amount };
  }
  splash(at, kind) {
    const far = this.w / 2 / this.u - 1.1, x = Math.max(-far, Math.min(far, at)); // where it can be seen
    const n = this.motion ? 26 : 6;
    for (let i = 0; i < n; i++) this.bits.push({ x, y: WATER, vx: (Math.random() - 0.5) * 9, vy: 5 + Math.random() * 9, r: 0.08 + Math.random() * 0.16, life: 1, fall: 26, colour: "#d9f7e4" });
    this.swimmers.push({ x, kind, dir: x > 0 ? 1 : -1, t: 0 });
  }
  puff(x, y, kind, r, coins, chain, swept) {
    if (swept) this.bits.push({ x, y, vx: 0, vy: 0, r: r * 1.9, life: 1, fall: 0, colour: "#ffc23d", ring: true });
    const n = this.motion ? 10 + kind * 2 : 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, v = 3 + r * 2.5;
      this.bits.push({ x: x + Math.cos(a) * r * 0.8, y: y + Math.sin(a) * r * 0.8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.1 + r * 0.09, life: 1, fall: 3, colour: COLOURS[kind] });
    }
    const far = this.w / 2 / this.u - 1;
    this.words.push({ x: Math.max(-far, Math.min(far, x)), y: y + r * 0.6, text: `${coins}`, under: swept ? (chain > 1 ? `swept! chain ${chain}` : "swept!") : chain > 1 ? `chain ${chain}` : "", size: Math.min(1.5, (swept ? 0.95 : 0.62) + chain * 0.1 + kind * 0.03), life: swept ? 1.4 : 1, colour: swept ? "#ffc23d" : "#fff6e6" });
  }

  // s: what the rules say. dt in seconds. time in seconds.
  draw(s, dt, time) {
    this.now = time;
    const { c, w, h, u } = this;
    const calm = !this.motion;
    const bob = calm ? 0 : Math.sin(time * 1.5) * 0.06;
    this.sail += (s.progress - this.sail) * Math.min(1, dt * 2);
    this.scenery(time);
    this.river(s, time, 0);

    // boat, back half
    const lean = -s.lean, px = this.X(0), py = this.Y(bob);
    c.save();
    c.translate(px, py);
    this.poles(s, lean);
    c.rotate(lean);
    this.hullPath(0);
    c.fillStyle = INSIDE;
    c.fill();
    c.strokeStyle = "#6a2e5e"; // ribs of the boat
    c.lineWidth = u * 0.16;
    for (const y of [1.5, 3, 4.5]) {
      const e = y < 1.3 ? 4 : 4.3 + ((y - 1.3) / 4.5) * 0.8 - 0.1;
      c.beginPath(); c.moveTo(-e * u, -y * u); c.lineTo(e * u, -y * u); c.stroke();
    }
    c.restore();

    this.aim(s, time);
    this.pile(s, dt, bob);
    this.swim(dt, time);

    // boat, front edge
    c.save();
    c.translate(px, py);
    c.rotate(lean);
    this.planks(s, time);
    c.restore();
    this.river(s, time, 1);
    this.effects(dt);
    this.ferryman(s, time, dt);
    this.sides(s, time, dt);
    if (!this.flat) this.family(s);
    this.rings(s);
  }

  scenery(time) {
    const { c, w, h, wy, u } = this;
    const sky = c.createLinearGradient(0, 0, 0, wy);
    sky.addColorStop(0, "#f7b9c4");
    sky.addColorStop(1, "#ffe3d3");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, wy + u);
    // Hills slide by as the crossing goes on.
    for (const [colour, height, speed, step, seed] of [["#f2a0b4", 5.4, 0.5, 4.6, 1], ["#dd829f", 3.4, 1.1, 3.4, 5]]) {
      c.fillStyle = colour;
      const off = this.sail * w * speed + 9e4;
      const wide = step * u;
      const first = Math.floor((off - wide) / wide);
      for (let i = first; i * wide - off < w + wide; i++) {
        const k = Math.abs(Math.sin(i * 12.9898 + seed) * 43758.5) % 1;
        const r = wide * (0.7 + k * 0.35), top = height * u * (0.55 + k * 0.45);
        c.beginPath();
        c.ellipse(i * wide - off, wy, r, top, 0, Math.PI, 0);
        c.fill();
      }
    }
    // The two banks: one leaves on the left, the other comes in on the right.
    this.bank(-this.sail * w * 2.2, -1);
    this.bank(w + (1 - this.sail) * w * 2.2, 1);
  }
  bank(x, side) {
    const { c, w, wy, u } = this;
    if (x < -w || x > w * 2) return;
    c.fillStyle = "#8c3f6d";
    c.beginPath();
    c.ellipse(x, wy, w * 0.42, u * 1.5, 0, Math.PI, 0);
    c.fill();
    c.strokeStyle = "#8c3f6d"; // asphodels
    c.fillStyle = "#fff6e6";
    c.lineWidth = u * 0.08;
    for (let i = 0; i < 5; i++) {
      const fx = x + (i - 2) * u * 1.05, tall = u * (2 + ((i * 7) % 3) * 0.5);
      c.beginPath(); c.moveTo(fx, wy - u); c.lineTo(fx, wy - tall); c.stroke();
      for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(fx + (k % 2 ? 1 : -1) * u * 0.13, wy - tall + k * u * 0.24, u * 0.13, 0, 7); c.fill(); }
    }
  }

  hullPath(grow) {
    const { c, u } = this;
    c.beginPath();
    HULL.forEach(([x, y], i) => {
      const gx = (x + Math.sign(x) * grow) * u, gy = -(y - (i > 0 && i < 5 ? grow : 0)) * u;
      i ? c.lineTo(gx, gy) : c.moveTo(gx, gy);
    });
    c.closePath();
  }
  // Two whippy poles hold the rope; they bend, so they stay in the picture.
  poles(s, lean) {
    const { c, u } = this;
    c.strokeStyle = PLUM;
    c.lineCap = "round";
    this.tops = [];
    for (const side of [-1, 1]) {
      const a = 5.1 * side, sin = Math.sin(lean), cos = Math.cos(lean);
      const x = (a * cos + 5.6 * sin) * u, y = (a * sin - 5.6 * cos) * u;
      const tx = (5.35 * side + sin * 2.2) * u, ty = -(ROPE + 0.5 - side * sin * 2.4) * u;
      c.lineWidth = u * 0.2;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + sin * 3.4 * u, y - 3.4 * u, tx, ty);
      c.stroke();
      this.tops.push([this.X(0) + tx, this.Y(0) + ty]);
    }
  }
  planks(s, time) {
    const { c, u } = this;
    c.strokeStyle = PLUM;
    c.lineJoin = "round";
    c.lineCap = "round";
    c.lineWidth = u * 0.34;
    c.beginPath();
    HULL.forEach(([x, y], i) => {
      const gx = (x + Math.sign(x) * 0.02) * u, gy = -(y - (i > 0 && i < 5 ? 0.05 : 0)) * u;
      i ? c.lineTo(gx, gy) : c.moveTo(gx, gy);
    });
    c.stroke();
    // Keel and the curl at each end.
    c.fillStyle = PLUM;
    c.beginPath();
    c.moveTo(-4.4 * u, -1.3 * u);
    c.quadraticCurveTo(-3.4 * u, 1.15 * u, 0, 1.15 * u);
    c.quadraticCurveTo(3.4 * u, 1.15 * u, 4.4 * u, -1.3 * u);
    c.lineTo(3 * u, 0.05 * u);
    c.lineTo(-3 * u, 0.05 * u);
    c.fill();
    c.fillStyle = "#ffc23d";
    for (const side of [-1, 1]) {
      const hot = this.danger[side > 0 ? 1 : 0] > 0;
      const beat = hot ? (this.motion ? 0.5 + 0.5 * Math.sin(time * 24) : 1) : 0;
      c.fillStyle = hot ? (beat > 0.5 ? "#ffffff" : "#e8414f") : "#ffc23d";
      c.beginPath(); c.arc(side * 5.12 * u, -5.86 * u, (0.27 + beat * 0.2) * u, 0, 7); c.fill();
    }
    c.fillStyle = "#ffc23d";
    // She has an eye, and an opinion.
    const worry = Math.min(1, Math.abs(s.lean) / 0.3);
    c.fillStyle = "#fff6e6";
    c.beginPath(); c.ellipse(0, 0.55 * u, 0.62 * u, (0.26 + worry * 0.14) * u, 0, 0, 7); c.fill();
    c.fillStyle = PLUM;
    c.beginPath(); c.arc(Math.max(-0.34, Math.min(0.34, s.hold * 0.09)) * u, 0.52 * u, 0.19 * u, 0, 7); c.fill();
  }

  river(s, time, front) {
    const { c, w, h, wy, u } = this;
    const t = this.motion ? time : 0;
    const [colour, dy, size, speed] = front ? ["#17514c", 1.85, 0.12, -0.7] : ["#2c7a6f", 0, 0.13, 0.9];
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w + 12; x += 12) c.lineTo(x, wy + dy * u + Math.sin(x / u * 1.4 + t * speed * 2) * size * u);
    c.lineTo(w, h);
    c.fill();
    if (front) return;
    c.strokeStyle = "#d9f7e4aa";
    c.lineWidth = u * 0.07;
    for (const side of [-1, 1]) {
      const x = this.X(side * 4.6);
      c.beginPath();
      c.moveTo(x, wy + u * 0.1);
      c.quadraticCurveTo(x + side * u * 0.7, wy - u * (0.12 + Math.abs(s.lean) * 0.6), x + side * u * 1.4, wy + u * 0.12);
      c.stroke();
    }
  }

  pile(s, dt, bob) {
    const { c, u } = this;
    const list = s.bodies;
    for (const b of list) {
      const k = this.body(b.id);
      k.seen = s.tick;
      k.want = k.want || new Float32Array(POINTS);
      k.want.fill(1.045);
    }
    for (const t of s.touches) {
      const b = list[t.i];
      if (!b) continue;
      const want = this.body(b.id).want, a = Math.atan2(-t.y, t.x);
      for (let i = 0; i < POINTS; i++) {
        const d = Math.cos((i / POINTS) * Math.PI * 2 - a);
        if (d > 0.5) want[i] = Math.min(want[i], 0.99 / d);
      }
    }
    const near = this.near;
    this.near = null;
    const ease = 1 - Math.exp(-dt * 18);
    const over = Math.min(1, Math.abs(s.lean) / 0.34);
    for (const b of list) {
      const k = this.body(b.id);
      for (let i = 0; i < POINTS; i++) k.shape[i] += (k.want[i] - k.shape[i]) * ease;
      if (near) {
        const d = Math.hypot(b.x - near.x, b.y - near.y) - b.r;
        if (d < 1.2) k.v += near.amount * (1.2 - Math.max(0, d)) / 1.2;
      }
      if (b.age < 3 && k.squash === 0) k.v += 4;
      for (let i = 0; i < 2; i++) { // a jelly spring
        const hdt = Math.min(dt, 0.033) / 2;
        k.v += (-420 * k.squash - 13 * k.v) * hdt;
        k.squash += k.v * hdt;
      }
      const q = this.motion ? Math.max(-0.22, Math.min(0.22, k.squash)) : 0;
      k.blink -= dt * 60;
      if (k.blink < -8) k.blink = 120 + Math.random() * 320;
      const edge = b.risk || (Math.abs(b.x) > 3.7 && b.y > 5.2);
      const mood = { mood: edge || over > 0.72 ? 1 : 0, shut: k.blink < 0, glance: Math.max(-1, Math.min(1, (s.hold - b.x) / 4)), sing: b.age < 40 };
      const shake = b.risk && this.motion ? Math.sin(this.now * 60) * 0.05 * u : 0;
      ghost(c, b.kind, this.X(b.x) + shake, this.Y(b.y + bob), b.r * u, -b.angle, mood, k.shape, 1 + q, 1 - q);
      if (b.risk) this.alarm(b);
    }
    if (this.soft.size > list.length + 20) for (const [id, k] of this.soft) if (k.seen !== s.tick) this.soft.delete(id);
  }

  // Over a ghost that is about to go.
  alarm(b) {
    const { c, u } = this, x = this.X(b.x), y = this.Y(b.y + b.r + 0.75);
    c.fillStyle = "#e8414f";
    c.beginPath(); c.arc(x, y, u * 0.48, 0, 7); c.fill();
    c.fillStyle = "#fff";
    c.fillRect(x - u * 0.075, y - u * 0.29, u * 0.15, u * 0.34);
    c.fillRect(x - u * 0.075, y + u * 0.14, u * 0.15, u * 0.14);
  }

  // Beside the boat: a push to either side, and how many he has the breath for.
  sides(s, time, dt) {
    const { c, u, w } = this;
    this.gasp = Math.max(0, this.gasp - dt);
    this.danger = this.danger.map((d) => Math.max(0, d - dt));
    const x = Math.min(w / 2 - 21, 7.4 * u), y = this.Y(8.6), can = s.breath >= 1;
    const beat = this.teach && this.motion ? 1 + 0.12 * Math.sin(time * 6) : 1;
    for (const side of [-1, 1]) {
      const cx = this.cx + side * x, r = 17 * beat;
      c.globalAlpha = can ? 1 : 0.4;
      c.fillStyle = s.heave === side ? "#ffc23d" : this.teach ? "#ffc23d" : "#fff6e6";
      c.beginPath(); c.arc(cx, y, r, 0, 7); c.fill();
      c.strokeStyle = PLUM;
      c.lineWidth = 3.5;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath(); c.moveTo(cx - 6, y - 4); c.lineTo(cx, y + 3); c.lineTo(cx + 6, y - 4); c.stroke();
      c.globalAlpha = 1;
      for (let i = 0; i < 3; i++) {
        const full = Math.max(0, Math.min(1, s.breath - i));
        c.fillStyle = this.gasp > 0 ? "#e8414f" : "#43173d44";
        c.beginPath(); c.arc(cx + (i - 1) * 9, y + 27, 3.2, 0, 7); c.fill();
        if (full > 0) { c.fillStyle = full === 1 ? PLUM : "#43173d88"; c.beginPath(); c.arc(cx + (i - 1) * 9, y + 27, 3.2 * full, 0, 7); c.fill(); }
      }
    }
    if (this.teach) {
      c.font = `700 ${Math.max(15, u * 0.55)}px ${this.font}`;
      c.textAlign = "center";
      c.lineJoin = "round";
      c.lineWidth = 4;
      c.strokeStyle = "#fbd0cd";
      c.fillStyle = PLUM;
      ["Tap beside the boat to heave it.", "Roll two of a kind together: 3× coins."].forEach((t, i) => {
        c.strokeText(t, this.cx, this.Y(7.9) + i * Math.max(19, u * 0.72));
        c.fillText(t, this.cx, this.Y(7.9) + i * Math.max(19, u * 0.72));
      });
    }
  }

  aim(s) {
    if (s.kind === null) return;
    const { c, u } = this;
    // How far down until it meets somebody (or the boards).
    let y = 0.2;
    for (const b of s.bodies) {
      const d = Math.abs(b.x - s.aim);
      if (b.age > 0 && d < b.r + s.radius && b.y < DROP - 1.5) y = Math.max(y, b.y + Math.sqrt((b.r + s.radius) ** 2 - d * d) - s.radius);
    }
    c.strokeStyle = "#43173d66";
    c.lineWidth = Math.max(1.5, u * 0.07);
    c.setLineDash([u * 0.12, u * 0.3]);
    c.beginPath();
    c.moveTo(this.X(s.aim), this.Y(DROP - s.radius - 0.2));
    c.lineTo(this.X(s.aim), this.Y(y));
    c.stroke();
    c.setLineDash([]);
  }

  ferryman(s, time, dt) {
    const { c, u } = this;
    const hook = this.X(s.aim), rope = this.Y(ROPE);
    // On a heave he leaves the rope, lands on the rim with both feet and hops back.
    this.jump = Math.max(0, this.jump - dt / 1.05);
    const p = 1 - this.jump, away = this.jump > 0 ? Math.min(1, p / 0.16, (1 - p) / 0.2) : 0;
    const sn = Math.sin(-s.lean), cs = Math.cos(-s.lean), rim = 5.12 * this.jumpSide;
    const most = this.w / 2 - 0.75 * u; // he stays in the picture even when the rim does not
    const rx = this.X(0) + Math.max(-most, Math.min(most, (rim * cs + 6.1 * sn) * u)), ry = this.Y(0) + (rim * sn - 6.1 * cs) * u;
    const x = hook + (rx - hook) * away;
    const y = rope + (ry - rope) * away - Math.sin(Math.min(1, away) * Math.PI) * u * 0.9;
    const moved = s.aim - this.lastHold;
    this.lastHold = s.aim;
    this.walk += moved * 3;
    this.tip = (this.tip || 0) + ((Math.max(-0.35, Math.min(0.35, moved * 1.4)) + s.lean * 0.5) - (this.tip || 0)) * Math.min(1, dt * 10);
    c.strokeStyle = PLUM;
    c.lineWidth = u * 0.09;
    c.beginPath();
    c.moveTo(...this.tops[0]);
    c.lineTo(hook, rope);
    c.lineTo(...this.tops[1]);
    c.stroke();
    // The passenger, by the scruff.
    this.fresh = s.kind === null ? 0 : Math.min(1, this.fresh + dt * 7);
    const gy = this.Y(DROP);
    c.lineWidth = u * 0.16;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(hook, rope - u * 0.2);
    c.lineTo(hook, s.kind === null ? rope + u * 0.7 : gy - s.radius * u * 0.9);
    c.stroke();
    if (s.kind !== null) {
      const k = this.fresh, swing = this.motion ? this.tip * 0.8 : 0;
      ghost(c, s.kind, hook, gy, s.radius * u * (0.4 + 0.6 * k), swing, still, ROUND, 0.94, 1.06);
    }
    // Himself: a robe, two shins and very little patience.
    c.save();
    c.translate(x, y);
    c.strokeStyle = "#fff6e6";
    c.lineWidth = u * 0.13;
    for (const f of [0, Math.PI]) {
      const a = Math.sin(this.walk + f) * 0.3;
      c.beginPath(); c.moveTo(0, -u * 0.75); c.lineTo(a * u, -u * 0.08); c.stroke();
    }
    c.rotate(-this.tip);
    c.fillStyle = PLUM;
    c.beginPath();
    c.moveTo(-0.62 * u, -0.45 * u);
    c.quadraticCurveTo(-0.62 * u, -2.3 * u, 0.05 * u, -2.35 * u);
    c.quadraticCurveTo(0.6 * u, -2.3 * u, 0.62 * u, -0.45 * u);
    c.quadraticCurveTo(0.3 * u, -0.65 * u, 0, -0.45 * u);
    c.quadraticCurveTo(-0.3 * u, -0.65 * u, -0.62 * u, -0.45 * u);
    c.fill();
    c.fillStyle = "#fff6e6";
    c.beginPath(); c.ellipse(0, -1.65 * u, 0.36 * u, 0.42 * u, 0, 0, 7); c.fill();
    c.fillStyle = PLUM;
    const look = Math.max(-1, Math.min(1, moved * 9));
    const wide = this.scare > 0 ? 1.5 : 1;
    this.scare = Math.max(0, this.scare - dt);
    for (const e of [-1, 1]) { c.beginPath(); c.arc((e * 0.14 + look * 0.06) * u, -1.68 * u, 0.085 * wide * u, 0, 7); c.fill(); }
    c.fillRect(-0.12 * u, -1.42 * u, 0.24 * u, 0.05 * u);
    // Arms out for balance.
    c.strokeStyle = PLUM;
    c.lineWidth = u * 0.17;
    const flap = Math.abs(this.tip) * 1.6;
    c.beginPath(); c.moveTo(-0.4 * u, -1.15 * u); c.lineTo(-1.25 * u, (-1.05 - flap) * u); c.moveTo(0.4 * u, -1.15 * u); c.lineTo(1.25 * u, (-1.05 + flap * 0.5) * u); c.stroke();
    c.restore();
  }

  swim(dt, time) {
    const { c, u } = this;
    this.swimmers = this.swimmers.filter((m) => {
      m.t += dt;
      const t = Math.max(0, m.t - 0.55);
      m.x += m.dir * dt * (t > 0.9 ? 1.3 : 0);
      const up = Math.min(1, t * 2.5), r = 0.62;
      const y = WATER - 1.6 + up * 1.85 + (this.motion ? Math.sin(m.t * 5) * 0.08 : 0);
      ghost(c, m.kind, this.X(m.x), this.Y(y), r * u, Math.sin(m.t * 5) * 0.12, { mood: m.t < 1.4 ? 1 : 0, shut: false, glance: m.dir, sing: false });
      c.strokeStyle = "#fff6e6";
      c.lineWidth = u * 0.24;
      c.beginPath(); c.ellipse(this.X(m.x), this.Y(y - 0.32), u * 0.72, u * 0.2, 0, 0, 7); c.stroke();
      c.strokeStyle = "#e8414f";
      c.setLineDash([u * 0.35, u * 0.5]);
      c.beginPath(); c.ellipse(this.X(m.x), this.Y(y - 0.32), u * 0.72, u * 0.2, 0, 0, 7); c.stroke();
      c.setLineDash([]);
      return Math.abs(m.x) * u < this.w / 2 + 2 * u;
    });
  }

  effects(dt) {
    const { c, u } = this;
    this.bits = this.bits.filter((b) => {
      b.life -= dt * 1.7;
      b.vy -= b.fall * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0) return false;
      if (b.ring) {
        c.strokeStyle = b.colour;
        c.lineWidth = u * 0.28 * b.life;
        c.beginPath(); c.arc(this.X(b.x), this.Y(b.y), b.r * u * (1.35 - b.life * 0.6), 0, 7); c.stroke();
        return true;
      }
      c.fillStyle = b.colour;
      c.beginPath(); c.arc(this.X(b.x), this.Y(b.y), b.r * u * b.life, 0, 7); c.fill();
      return true;
    });
    c.textAlign = "center";
    c.lineJoin = "round";
    this.words = this.words.filter((t) => {
      t.life -= dt * 1.1;
      if (t.life <= 0) return false;
      t.age = (t.age || 0) + dt;
      const pop = Math.min(1, t.age * 10);
      c.font = `800 ${t.size * u * pop}px ${this.font}`;
      c.globalAlpha = Math.min(1, t.life * 2.5);
      c.lineWidth = u * 0.2;
      c.strokeStyle = PLUM;
      c.fillStyle = t.colour;
      const y = this.Y(t.y + t.age * 1.5);
      c.strokeText(t.text, this.X(t.x), y);
      c.fillText(t.text, this.X(t.x), y);
      if (t.under) {
        c.font = `800 ${t.size * u * pop * 0.55}px ${this.font}`;
        c.strokeText(t.under, this.X(t.x), y + t.size * u * 0.62);
        c.fillText(t.under, this.X(t.x), y + t.size * u * 0.62);
      }
      c.globalAlpha = 1;
      return true;
    });
  }

  // Who becomes whom, along the bottom. Those not met yet are only a shape.
  family(s) {
    const { c, w, h } = this;
    const gap = Math.min(34, (w - 24) / 10), y = h - 78;
    for (let k = 0; k < 10; k++) {
      const x = w / 2 + (k - 4.5) * gap, r = 6.5 + k * 0.62;
      if (k <= s.biggest) ghost(c, k, x, y, r, 0, still);
      else { c.fillStyle = "#0d3b38"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    }
  }

  // Top right: the next passenger, and one lifebelt for each splash still allowed.
  rings(s) {
    const { c, w } = this;
    const right = Math.min(w, w / 2 + 272) - 16;
    for (let i = 0; i < 3; i++) {
      const x = right - 11 - i * 27, y = 21, there = i < 3 - s.lost;
      c.globalAlpha = there ? 1 : 0.28;
      c.lineWidth = 7;
      c.strokeStyle = "#fff6e6";
      c.beginPath(); c.arc(x, y, 8, 0, 7); c.stroke();
      if (there) {
        c.strokeStyle = "#e8414f";
        c.setLineDash([6.28, 6.28]);
        c.beginPath(); c.arc(x, y, 8, 0.4, 6.68); c.stroke();
        c.setLineDash([]);
      }
      c.globalAlpha = 1;
    }
    if (s.next !== null) {
      ghost(c, s.next, right - 14, 53, 7 + s.next * 1.5, 0, still);
      c.font = `600 13px ${this.font}`;
      c.textAlign = "right";
      c.fillStyle = PLUM;
      c.fillText("next", right - 34, 57);
    }
  }
}
