// The passengers. Each face is drawn in a circle of radius 1, on top of a soft body.
const INK = "#43173d";
export const NAMES = ["the Flicker", "the Hiccup", "the Mumbler", "the Baker", "Aunt Sprout", "the Soprano", "the Bosun", "the Judge", "the Queen", "the Moon"];
export const COLOURS = ["#ffe14d", "#ff7a59", "#7cc8ff", "#fff1da", "#74dfa2", "#f25a9e", "#ff9f2e", "#ab8dff", "#e8414f", "#ffd98a"];
const SHADES = ["#f2bd2c", "#e2553a", "#4fa3e6", "#e8cba6", "#45bf80", "#cf3480", "#e07812", "#8462e6", "#ba2438", "#e8ad4c"];

const dot = (c, x, y, r, ry = r) => { c.beginPath(); c.ellipse(x, y, r, ry, 0, 0, 7); c.fill(); };
const line = (c, w, ...p) => {
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(p[0], p[1]);
  if (p.length === 6) c.quadraticCurveTo(p[2], p[3], p[4], p[5]);
  else c.lineTo(p[2], p[3]);
  c.stroke();
};

// mood: 0 calm .. 1 terrified. shut: eyes closed. glance: where the pupils go, -1..1
function eyes(c, gap, y, r, m) {
  c.fillStyle = INK;
  c.strokeStyle = INK;
  for (const s of [-1, 1]) {
    if (m.shut) line(c, r * 0.55, s * gap - r, y, s * gap, y + r * 0.9, s * gap + r, y);
    else if (m.mood > 0.5) {
      c.fillStyle = "#fff";
      dot(c, s * gap, y, r * 1.75);
      c.fillStyle = INK;
      dot(c, s * gap + m.glance * r * 0.6, y, r * 0.75);
    } else {
      dot(c, s * gap, y, r, r * 1.25);
      c.fillStyle = "#fff";
      dot(c, s * gap + r * 0.3 + m.glance * r * 0.2, y - r * 0.5, r * 0.35);
      c.fillStyle = INK;
    }
  }
}
function mouth(c, y, w, m, calm) {
  c.fillStyle = INK;
  c.strokeStyle = INK;
  if (m.mood > 0.5) dot(c, 0, y + 0.05, w * 0.6, w * 0.9);
  else if (calm === "o") dot(c, 0, y, w * 0.5, w * 0.62);
  else line(c, 0.075, -w, y, 0, y + w * calm, w, y);
}
const cheeks = (c, x, y, colour) => { c.fillStyle = colour; dot(c, -x, y, 0.13, 0.09); dot(c, x, y, 0.13, 0.09); };

const FACES = [
  (c, m) => { eyes(c, 0.3, -0.05, 0.13, m); mouth(c, 0.28, 0.12, m, 0.9); },
  (c, m) => { eyes(c, 0.32, -0.12, 0.12, m); mouth(c, 0.26, 0.24, m, "o"); },
  (c, m) => {
    eyes(c, 0.34, -0.08, 0.11, m);
    line(c, 0.09, -0.52, -0.36, -0.36, -0.42, -0.16, -0.28);
    line(c, 0.09, 0.52, -0.36, 0.36, -0.42, 0.16, -0.28);
    if (m.mood > 0.5) return mouth(c, 0.32, 0.18, m, 0);
    c.fillStyle = INK; // a moustache does the mumbling
    c.beginPath();
    c.moveTo(0, 0.2);
    c.quadraticCurveTo(-0.3, 0.1, -0.52, 0.36);
    c.quadraticCurveTo(-0.2, 0.46, 0, 0.32);
    c.quadraticCurveTo(0.2, 0.46, 0.52, 0.36);
    c.quadraticCurveTo(0.3, 0.1, 0, 0.2);
    c.fill();
  },
  (c, m) => {
    c.fillStyle = "#fff"; // the hat
    dot(c, -0.34, -0.82, 0.27); dot(c, 0.34, -0.82, 0.27); dot(c, 0, -0.92, 0.32);
    c.fillRect(-0.46, -0.84, 0.92, 0.32);
    c.strokeStyle = "#e8cba6";
    line(c, 0.05, -0.46, -0.52, 0.46, -0.52);
    cheeks(c, 0.52, 0.16, "#ffb08a");
    eyes(c, 0.28, -0.08, 0.1, m); mouth(c, 0.24, 0.2, m, 0.9);
  },
  (c, m) => {
    c.fillStyle = "#2f8f5b"; // two leaves
    c.beginPath(); c.ellipse(-0.24, -0.98, 0.28, 0.13, 0.5, 0, 7); c.fill();
    c.beginPath(); c.ellipse(0.24, -0.98, 0.28, 0.13, -0.5, 0, 7); c.fill();
    eyes(c, 0.31, -0.1, 0.09, m);
    c.strokeStyle = "#c2417a"; c.lineWidth = 0.06;
    for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 0.31, -0.1, 0.25, 0, 7); c.stroke(); }
    line(c, 0.06, -0.06, -0.12, 0.06, -0.12);
    mouth(c, 0.32, 0.17, m, 0.7);
  },
  (c, m) => {
    c.fillStyle = "#6b1a52"; // a proper hairdo
    c.beginPath(); c.arc(0, -0.05, 1, Math.PI * 1.12, Math.PI * 1.88);
    c.quadraticCurveTo(0.3, -0.72, 0, -0.5); c.quadraticCurveTo(-0.3, -0.72, -0.93, -0.42); c.fill();
    eyes(c, 0.33, -0.12, 0.11, m);
    if (m.mood <= 0.5) for (const s of [-1, 1]) { line(c, 0.05, s * 0.42, -0.2, s * 0.58, -0.3); line(c, 0.05, s * 0.44, -0.12, s * 0.61, -0.16); }
    c.fillStyle = INK; dot(c, 0.5, 0.2, 0.04);
    c.fillStyle = "#a80f4d"; dot(c, 0, 0.32, 0.22, m.sing || m.mood > 0.5 ? 0.3 : 0.12);
    c.fillStyle = "#5c0a30"; dot(c, 0, 0.32, 0.13, m.sing || m.mood > 0.5 ? 0.2 : 0.03);
  },
  (c, m) => {
    c.fillStyle = "#2b3f8f"; // a woolly cap
    c.beginPath(); c.arc(0, 0, 1.01, Math.PI * 1.17, Math.PI * 1.83); c.closePath(); c.fill();
    c.fillStyle = "#4460c4"; c.fillRect(-0.88, -0.58, 1.76, 0.18);
    eyes(c, 0.33, -0.12, 0.1, m);
    c.fillStyle = INK; dot(c, 0.33, -0.12, 0.23);
    line(c, 0.05, 0.12, -0.24, -0.84, -0.42); line(c, 0.05, 0.54, -0.16, 0.9, -0.34);
    c.fillStyle = "#fff6e6"; // beard
    for (let i = -3; i <= 3; i++) dot(c, i * 0.17, 0.62 - Math.abs(i) * 0.075, 0.2);
    mouth(c, 0.34, 0.18, m, 0.5);
  },
  (c, m) => {
    c.fillStyle = "#f4efff"; // the wig
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) dot(c, s * (0.84 - (i > 2 ? 0.02 : 0) - (i === 0 ? 0.2 : 0)), -0.5 + i * 0.27, 0.18);
    for (let i = -2; i <= 2; i++) dot(c, i * 0.26, -0.8 + Math.abs(i) * 0.08, 0.21);
    c.strokeStyle = "#cdbef7";
    for (let i = -2; i <= 2; i++) { c.lineWidth = 0.035; c.beginPath(); c.arc(i * 0.26, -0.8 + Math.abs(i) * 0.08, 0.1, 0, 4.5); c.stroke(); }
    eyes(c, 0.28, -0.14, 0.085, m);
    line(c, 0.07, -0.46, -0.32, -0.12, -0.26); line(c, 0.07, 0.46, -0.32, 0.12, -0.26);
    line(c, 0.05, 0, -0.06, 0.1, 0.12, -0.02, 0.13);
    mouth(c, 0.36, 0.2, m, -0.45);
  },
  (c, m) => {
    c.fillStyle = "#ffcb45"; // the crown
    c.beginPath(); c.moveTo(-0.56, -0.62); c.lineTo(-0.66, -1.1); c.lineTo(-0.3, -0.86); c.lineTo(0, -1.18);
    c.lineTo(0.3, -0.86); c.lineTo(0.66, -1.1); c.lineTo(0.56, -0.62); c.quadraticCurveTo(0, -0.78, -0.56, -0.62); c.fill();
    c.fillStyle = "#74dfa2"; dot(c, 0, -0.86, 0.07); dot(c, -0.36, -0.78, 0.05); dot(c, 0.36, -0.78, 0.05);
    cheeks(c, 0.55, 0.14, "#ff8d8d");
    eyes(c, 0.3, -0.14, 0.085, m);
    if (m.mood <= 0.5) { c.fillStyle = "#e8414f"; c.fillRect(-0.45, -0.28, 0.9, 0.12); }
    c.fillStyle = "#8c0f24"; dot(c, 0, 0.27, 0.11, m.mood > 0.5 ? 0.14 : 0.07);
  },
  (c, m) => {
    c.fillStyle = "#e8ad4c";
    dot(c, -0.62, -0.42, 0.15); dot(c, 0.6, 0.42, 0.18); dot(c, 0.42, -0.68, 0.1); dot(c, -0.5, 0.56, 0.1); dot(c, 0.76, -0.12, 0.07);
    c.fillStyle = "#fff4d6"; dot(c, -0.12, -0.78, 0.1); dot(c, 0.12, 0.76, 0.12);
    cheeks(c, 0.5, 0.14, "#ff9f6b");
    eyes(c, 0.27, -0.1, 0.075, m); mouth(c, 0.18, 0.2, m, 0.9);
  },
];

export const POINTS = 28;
export const ROUND = new Float32Array(POINTS).fill(1);
const COS = Array.from({ length: POINTS }, (_, i) => Math.cos((i / POINTS) * Math.PI * 2));
const SIN = Array.from({ length: POINTS }, (_, i) => Math.sin((i / POINTS) * Math.PI * 2));

function outline(c, shape) {
  const at = (i) => { const k = i % POINTS; return [COS[k] * shape[k], SIN[k] * shape[k]]; };
  let [px, py] = at(POINTS - 1), [x, y] = at(0);
  c.beginPath();
  c.moveTo((px + x) / 2, (py + y) / 2);
  for (let i = 0; i < POINTS; i++) {
    const [nx, ny] = at(i + 1);
    c.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    x = nx; y = ny;
  }
  c.closePath();
}

// Draws one ghost at pixel x, y. `turn` is clockwise on screen.
export function ghost(c, kind, x, y, r, turn, mood, shape = ROUND, sx = 1, sy = 1) {
  c.save();
  c.translate(x, y);
  c.scale(r * sx, r * sy);
  outline(c, shape);
  c.fillStyle = COLOURS[kind];
  c.fill();
  c.save();
  c.clip();
  c.rotate(turn);
  // The hem of the sheet: what makes a ball a ghost.
  c.fillStyle = SHADES[kind];
  c.beginPath();
  c.moveTo(-1.2, 1.2);
  c.lineTo(-1.2, 0.6);
  for (let i = 0; i < 4; i++) {
    const a = -1.05 + i * 0.525;
    c.quadraticCurveTo(a + 0.13, 0.36, a + 0.2625, 0.62);
    c.quadraticCurveTo(a + 0.39, 0.86, a + 0.525, 0.6);
  }
  c.lineTo(1.2, 1.2);
  c.fill();
  c.restore();
  c.rotate(turn);
  c.lineCap = "round";
  FACES[kind](c, mood);
  c.restore();
}
