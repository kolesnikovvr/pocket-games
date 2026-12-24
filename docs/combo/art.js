// Drawing: washing, packet lettering, sky. Everything is a path; there are no image files.
export const INK = '#06323a';
export const CLOTH = ['#ffffff', '#e8323a', '#2a4fd0', '#ffd42e'];
const MARK = ['#b9dcdc', '#ffb3ae', '#a9c1ff', '#d88a00'];

// Packet lettering: single strokes on a 10 by 14 box, thickened when drawn.
const G = {
  0: [10, 'M5 1C1.500 1 1 5 1 7.500S1.500 14 5 14 9 10 9 7.500 8.500 1 5 1Z'], 1: [7.5, 'M1.500 4L5 1V14'],
  2: [10, 'M1 4.500C1 2 3 1 5 1S9 2.200 9 4.800C9 8 1 10.500 1 14H9'], 3: [10, 'M1.200 2.500C2.500 .5 8.600 0 8.600 4.200 8.600 7 5 7 4 7 5 7 9 7 9 10.500 9 15 2.500 14.500 1 12.500'],
  4: [10.5, 'M7 14V1L1 10H9.500'], 5: [10, 'M8.500 1H2.200L1.600 6.800C3 5.600 9 5 9 9.600 9 15 2.500 14.500 1 12.600'],
  6: [10, 'M8 1.300C4 1 1 5 1 9.500 1 12.500 2.500 14 5 14S9 12.500 9 9.800 7.500 5.800 5 5.800 1 7 1 9.500'], 7: [9.5, 'M1 1H9L4 14'],
  8: [10, 'M5 7C2.800 7 1.600 5.800 1.600 4S3 1 5 1 8.400 2.200 8.400 4 7.200 7 5 7C2.500 7 1 8.300 1 10.500S2.500 14 5 14 9 12.700 9 10.500 7.500 7 5 7Z'],
  9: [10, 'M2 13.700C6 14 9 10 9 5.500 9 2.500 7.500 1 5 1S1 2.500 1 5.200 2.500 9.200 5 9.200 9 8 9 5.500'],
  '%': [11, 'M10 1L1 14M2.800 1.200A1.600 1.900 0 102.900 1.200M8.200 10.200A1.600 1.900 0 108.300 10.200'],
  ',': [3.6, 'M2 13.500L1 16'], '.': [3.6, 'M1.500 13.800V14'], '\u00d7': [8, 'M1 6.500L7 12.500M7 6.500L1 12.500'], '+': [9, 'M4.500 5.500V12.500M1 9H8'], ' ': [5, ''],
  A: [10, 'M.5 14L5 1 9.500 14M2.300 9.500H7.700'], B: [10, 'M1 1V14H5.500C10.500 14 10 7 5.500 7H1M5.500 7C9.500 7 9 1 5 1H1'], C: [10, 'M9 3.500C7 .2 1-.3 1 7.500S7 14.800 9 11.500'],
  D: [10.5, 'M1 1V14H4C11.500 14 11.500 1 4 1Z'], E: [9.3, 'M8.500 1H1V14H8.500M1 7.300H7'], F: [9, 'M8.500 1H1V14M1 7.500H7'], G: [10, 'M8.800 3.500C7 .2 1-.3 1 7.500S9 15.500 9 9V8H5.500'],
  H: [10, 'M1 1V14M9 1V14M1 7.500H9'], I: [2.5, 'M1.200 1V14'], K: [10, 'M1 1V14M8.500 1L1.500 8.500 9 14'], M: [12, 'M1 14V1L6 9 11 1V14'], P: [9.6, 'M1 14V1H5C10.200 1 10.200 8.500 5 8.500H1'],
  S: [10, 'M8.800 2.800C7 .3 1.300 .2 1.300 4.200 1.300 8 9 6.500 9 10.500 9 15 2.500 14.700 1 12'], W: [13, 'M1 1L4 14 6.500 4 9 14 12 1'],
  L: [8.6, 'M1 1V14H8'], N: [10, 'M1 14V1L9 14V1'], O: [10, 'M5 1C1.500 1 1 5 1 7.500S1.500 14 5 14 9 10 9 7.500 8.500 1 5 1Z'], Q: [10, 'M5 1C1.500 1 1 5 1 7.500S1.500 14 5 14 9 10 9 7.500 8.500 1 5 1ZM6 10L9.500 14.500'],
  R: [10, 'M1 14V1H5C10 1 10 8 5 8H1M5 8L9 14'], T: [10, 'M.5 1H9.500M5 1V14'], U: [10, 'M1 1V9.500C1 15.500 9 15.500 9 9.500V1'], Y: [10, 'M.5 1L5 7.500 9.500 1M5 7.500V14'],
};
const paths = {};
const GAP = 3.1;
export const wide = s => [...s].reduce((w, c) => w + G[c][0] + GAP, -GAP);

/** Letters `size` px tall, centred on x (align 0.5), top at y. */
export function letters(c, s, x, y, size, fill, edge = INK, align = .5, most = Infinity) {
  let k = size / 14;
  const w = wide(s) * k;
  if (w > most) k *= most / w;
  c.save();
  c.translate(x - wide(s) * k * align, y + (size - 14 * k) / 2);
  c.transform(k, 0, -.18 * k, k, 1.3 * k, 0);
  c.lineCap = c.lineJoin = 'round';
  for (const [style, thick] of edge ? [[edge, 6], [fill, 2.9]] : [[fill, 2.9]]) {
    c.save();
    c.strokeStyle = style; c.lineWidth = thick;
    for (const ch of s) { c.stroke(paths[ch] ??= new Path2D(G[ch][1])); c.translate(G[ch][0] + GAP, 0); }
    c.restore();
  }
  c.restore();
}
/** The same lettering as SVG, for headings and buttons. */
export function lettersSvg(s) {
  let x = 0, d = '';
  for (const ch of s) { d += `<path transform="translate(${x.toFixed(1)} 0)" d="${G[ch][1]}"/>`; x += G[ch][0] + GAP; }
  return `<svg class="packet" viewBox="-5 -2.500 ${(x + 7).toFixed(1)} 20" aria-hidden="true"><g transform="skewX(-10) translate(2 0)">${d}</g></svg>`;
}

// Garments: outlines on a box one unit wide and tall, hung from y = 0.
const SHAPE = [
  [[-.2, 0], [.2, 0], [.2, .52], [.48, .76], [.46, .95], [.28, 1], [.02, .9], [-.2, .68]],
  [[-.2, .02], [-.08, .1], [.08, .1], [.2, .02], [.5, .26], [.4, .46], [.26, .37], [.27, 1], [-.27, 1], [-.26, .37], [-.4, .46], [-.5, .26]],
  [[-.28, 0], [.28, 0], [.36, 1], [.08, 1], [0, .36], [-.08, 1], [-.36, 1]],
  [[-.5, 0], [.5, 0], [.5, .86], [-.5, .86]],
  [[-.29, 0], [.29, 0], [.29, 1], [-.29, 1]],
];
const DETAIL = [[[[-.2, .12], [.2, .12]]], [[[-.08, .1], [0, .2], [.08, .1]]], [[[-.29, .09], [.29, .09]]], [[[-.5, .76], [.5, .76]]], [[[-.29, .8], [.29, .8]], [[-.29, .88], [.29, .88]]]];
export const TALL = 1.2;
const fine = pts => {
  const out = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .16));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  });
  return out;
};
const OUT = SHAPE.map(fine);

/**
 * A garment hung at x, y. `blow` bends it with the wind (0 rest, 1 flat out), `t` is the wave.
 */
export function garment(c, kind, colour, x, y, size, blow = 0, t = 0, turn = 0, stained = false) {
  const a = -blow * 1.25;
  const at = ([u, v]) => {
    const wave = Math.sin(t - v * 4.2 + u * 1.6) * (.035 + blow * .08) * v;
    const bend = a * v, s = v * (1 - blow * .1);
    return [u * size * (1 - Math.abs(blow) * .12) + (-Math.sin(bend) * s + wave) * size, (Math.cos(bend) * s + wave * .5) * size * TALL];
  };
  const trace = (pts, shut) => { pts.forEach((p, i) => { const [px, py] = at(p); i ? c.lineTo(px, py) : c.moveTo(px, py); }); if (shut) c.closePath(); };
  c.save();
  c.translate(x, y);
  if (turn) c.rotate(turn);
  c.lineJoin = c.lineCap = 'round';
  c.beginPath(); trace(OUT[kind], true);
  c.fillStyle = CLOTH[colour]; c.fill();
  c.save(); c.clip();
  // Each colour also has its own pattern, so colour is never the only sign.
  c.strokeStyle = c.fillStyle = MARK[colour]; c.lineWidth = size * .045;
  c.beginPath();
  if (colour === 1) for (let v = .16; v < 1; v += .2) for (let u = -.4 + (Math.round(v * 5) % 2) * .1; u < .5; u += .2) { const [px, py] = at([u, v]); c.moveTo(px + size * .035, py); c.arc(px, py, size * .035, 0, 7); }
  if (colour === 1) c.fill();
  c.beginPath();
  if (colour === 2) for (let v = .14; v < 1; v += .17) { trace([[-.5, v], [-.25, v], [0, v], [.25, v], [.5, v]]); }
  if (colour === 3) { for (let u = -.4; u < .5; u += .2) trace([[u, 0], [u, .25], [u, .5], [u, .75], [u, 1]]); }
  c.stroke();
  if (stained) { c.fillStyle = '#e8323a8c'; c.beginPath(); trace([[-.5, 0], [.5, 0], [.5, .62], [.3, .72], [.1, .58], [-.12, .78], [-.3, .6], [-.5, .7]], true); c.fill(); }
  c.restore();
  c.strokeStyle = INK; c.lineWidth = Math.max(1.6, size * .035);
  c.beginPath(); trace(OUT[kind], true); for (const d of DETAIL[kind]) trace(d); c.stroke();
  c.restore();
}

export function peg(c, x, y, s) {
  c.fillStyle = '#f7b06a'; c.strokeStyle = INK; c.lineWidth = 1.6;
  c.beginPath(); c.roundRect(x - s * .28, y - s * .5, s * .56, s * 1.25, s * .16); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(x, y - s * .1); c.lineTo(x, y + s * .75); c.stroke();
}

export function burst(c, x, y, r, spikes, turn, fill, edge) {
  c.beginPath();
  for (let i = 0; i < spikes * 2; i++) { const a = turn + i * Math.PI / spikes, q = i % 2 ? r * .74 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * .8); }
  c.closePath(); c.fillStyle = fill; c.fill();
  if (edge) { c.strokeStyle = edge; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); }
}

const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;
/** The packet's sun rays, darker and faster as `storm` goes from 0 to 1. */
export function sky(c, w, h, sx, sy, turn, storm) {
  c.fillStyle = mix([58, 187, 170], [18, 74, 92], storm); c.fillRect(0, 0, w, h);
  c.fillStyle = mix([92, 207, 186], [32, 100, 114], storm);
  const R = Math.hypot(w, h), n = 14;
  c.beginPath();
  for (let i = 0; i < n; i++) { const a = turn + i * Math.PI * 2 / n; c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a) * R, sy + Math.sin(a) * R); c.lineTo(sx + Math.cos(a + Math.PI / n) * R, sy + Math.sin(a + Math.PI / n) * R); }
  c.fill();
}

/** Things a strong gust carries past. 0 leaf, 1 hat, 2 umbrella, 3 shed, 4 cow. */
export function flyer(c, kind, x, y, s, turn) {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(s, s);
  c.lineWidth = .07; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round';
  const put = (f, d) => { const q = paths[d] ??= new Path2D(d); if (f) { c.fillStyle = f; c.fill(q); } c.stroke(q); };
  if (kind === 0) put('#8ed05a', 'M-.5 0Q0-.5 .5 0 0 .5-.5 0ZM-.5 0H.3');
  if (kind === 1) { put('#fff', 'M-.6 .2Q0 .4 .6 .2 .4 .1 .3 .1 .3-.4 0-.4T-.3 .1Q-.4 .1-.6 .2Z'); put('#e8323a', 'M-.3 .1Q0 .22 .3 .1V-.05Q0 .08-.3-.05Z'); }
  if (kind === 2) { put('#e8323a', 'M-.7 0Q-.6-.6 0-.6T.7 0Q.5-.15 .35 0 .2-.15 0 0-.2-.15-.35 0-.5-.15-.7 0Z'); put(null, 'M0-.7V.5Q0 .7 .15 .6'); }
  if (kind === 3) { put('#f7b06a', 'M-.6-.2H.6V.7H-.6Z'); put('#e8323a', 'M-.75-.2L0-.75 .75-.2Z'); put('#fff', 'M-.15 .1H.2V.7H-.15Z'); }
  if (kind === 4) { put('#fff', 'M-.6-.3H.45L.6-.55 .75-.45 1-.4 .95-.1 .7-.05 .6 .2 .55 .7H.4V.25H-.35V.7H-.5L-.6 .1Z'); put(INK, 'M-.4-.3H-.05Q0 .05-.25 .05T-.4-.3ZM.2 .2Q.1-.05 .3-.05T.4 .2Z'); put('#ffb3ae', 'M.88-.4L1-.4 .95-.1 .84-.1Z'); }
  c.restore();
}
